import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { runProductionBackupRecoveryCheck } from "./check-production-backup-recovery.mjs";

const POSTGRES = "supabase/postgres@sha256:af083ef64d0408c8f098ee6f5c364a59b26f36fbc0f3a334a62c5c1d57362e9b";
// linux/amd64 child of the reviewed PostgREST v14.5 registry index.
const POSTGREST = "postgrest/postgrest@sha256:bb289d00570b569525e1e22fb77c49cd17c17ca3f41da9ee2b4351a35027551b";
const POSTGREST_IMAGE = "sha256:af0a6dad76305650c215449d905a124ae5ad3bcd0f04c01845a0cea17d4e0960";
const ORIGIN = "http://127.0.0.1:3001";
const LABEL = "com.faolla.backup-recovery-postgrest-acceptance";
const VOLUME = "/var/lib/postgresql/data";
const SYNTHETIC_JWT = "faolla-synthetic-backup-projection-jwt-not-a-production-credential";
const ID = /^[0-9a-f]{64}$/;
const NOW = new Date("2026-07-27T12:00:00.000Z");
const INIT = `set -eu
umask 077
printf '%s\n' 'faolla-synthetic-backup-admin-not-a-production-password' >/tmp/fixture-password
initdb -D '${VOLUME}/fixture' -U postgres --auth-local=trust --auth-host=scram-sha-256 --pwfile=/tmp/fixture-password --encoding=UTF8 --locale=C >/dev/null
rm -- /tmp/fixture-password
exec postgres -D '${VOLUME}/fixture' -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp -c shared_buffers=32MB -c max_connections=12 -c log_statement=none`;

function admitted(env) {
  return process.platform === "linux" && process.argv.length === 2 && env.GITHUB_ACTIONS === "true" &&
    env.RUNNER_OS === "Linux" && env.RUNNER_ENVIRONMENT === "github-hosted" && env.GITHUB_EVENT_NAME === "pull_request" &&
    env.GITHUB_REPOSITORY === "fafona/space" && env.GITHUB_BASE_REF === "main" &&
    env.GITHUB_HEAD_REF === "review/snapshot-backup-copy-content-20261210" &&
    env.FAOLLA_BACKUP_RECOVERY_POSTGREST_ACCEPTANCE === "1" && typeof env.RUNNER_TEMP === "string" &&
    env.RUNNER_TEMP.startsWith("/") && /^[0-9a-f]{40}$/.test(env.GITHUB_SHA ?? "");
}

function fixtureToken() {
  const json = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${json({ alg: "HS256", typ: "JWT" })}.${json({ role: "snapshot_backup_reader" })}`;
  return `${unsigned}.${createHmac("sha256", SYNTHETIC_JWT).update(unsigned).digest("base64url")}`;
}

const COMMON = ["--platform", "linux/amd64", "--pull", "never", "--read-only", "--cap-drop", "ALL",
  "--security-opt", "no-new-privileges", "--pids-limit", "128", "--memory", "512m"];
const enabledVolumes = {
  [VOLUME]: "rw,nosuid,nodev,noexec,size=256m,mode=1777", "/tmp": "rw,nosuid,nodev,noexec,size=16m,mode=1777",
};

async function main() {
  if (!admitted(process.env) || !lstatSync(process.env.RUNNER_TEMP).isDirectory()) throw new Error("opt_in");
  const temp = mkdtempSync(join(realpathSync(process.env.RUNNER_TEMP), "faolla-snapshot-rehearsal-"));
  const nonce = randomUUID(), token = fixtureToken(), owned = [];
  let phase = "images", outcome, failed, rejectedHttp;
  const docker = (args, { input, timeout = 8_000 } = {}) => {
    const result = spawnSync("docker", ["--host", "unix:///var/run/docker.sock", "--config", temp, ...args], {
      encoding: "utf8", env: { PATH: "/usr/bin:/bin", LANG: "C" }, input, timeout, maxBuffer: 1_048_576,
    });
    if (result.error || result.status !== 0 || typeof result.stdout !== "string") throw new Error("fixture_transport");
    return result.stdout.trim();
  };
  const inspectOne = (args) => {
    const [item, extra] = JSON.parse(docker(args));
    assert.ok(item && !extra);
    return item;
  };
  const image = (ref) => {
    const config = inspectOne(["image", "inspect", ref]);
    assert.match(config.Id, /^sha256:[0-9a-f]{64}$/);
    assert.ok(config.RepoDigests.includes(ref));
    assert.equal(config.Os, "linux");
    assert.equal(config.Architecture, "amd64");
    return config.Id;
  };
  const inspect = (container, states) => {
    const row = inspectOne(["inspect", container.id]);
    const host = row.HostConfig;
    assert.equal(row.Id, container.id);
    assert.equal(row.Name, `/${container.name}`);
    assert.equal(row.Image, container.image);
    assert.equal(row.Config.Labels[LABEL], nonce);
    assert.equal(row.Config.User, container.user);
    assert.equal(host.NetworkMode, container.network);
    assert.equal(host.ReadonlyRootfs, true);
    assert.equal(host.Privileged, false);
    assert.deepEqual(host.CapDrop, ["ALL"]);
    assert.equal(host.PidMode, "");
    assert.ok(host.SecurityOpt.includes("no-new-privileges"));
    assert.equal(host.PublishAllPorts, false);
    assert.deepEqual(Object.keys(host.PortBindings ?? {}), []);
    assert.deepEqual(Object.keys(host.Tmpfs ?? {}).sort(), Object.keys(container.volumes).sort());
    assert.ok(row.Mounts.every((mount) => mount.Type === "tmpfs" && Object.hasOwn(container.volumes, mount.Destination)));
    assert.ok(states.includes(row.State.Status));
  };
  const create = (kind, imageId, network, user, volumes, entrypoint, args, env = []) => {
    const name = `faolla-snapshot-rehearsal-${kind}-${nonce}`;
    const id = docker(["create", ...COMMON, "--name", name, "--label", `${LABEL}=${nonce}`, "--network", network,
      "--user", user, ...Object.entries(volumes).flatMap(([path, value]) => ["--tmpfs", `${path}:${value}`]),
      ...env.flatMap((item) => ["--env", item]), "--entrypoint", entrypoint, imageId, ...args]);
    assert.match(id, ID);
    const container = { id, name, image: imageId, network, user, volumes };
    owned.push(container);
    inspect(container, ["created"]);
    docker(["start", id]);
    return container;
  };
  const untilReady = async (probe) => {
    const until = Date.now() + 30_000;
    while (true) {
      try { probe(); return; } catch { if (Date.now() > until) throw new Error("fixture_not_ready"); }
      await delay(250);
    }
  };

  try {
    const dbImage = image(POSTGRES), restImage = image(POSTGREST);
    assert.equal(restImage, POSTGREST_IMAGE);
    phase = "postgres";
    const db = create("db", dbImage, "none", "postgres", enabledVolumes, "/bin/sh", ["-c", INIT]);
    const sql = (input) => {
      inspect(db, ["running"]);
      return docker(["exec", "-i", db.id, "psql", "-h", "/tmp", "-p", "5432", "-U", "postgres", "-d", "postgres",
        "-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-f", "-"], { input });
    };
    await untilReady(() => assert.equal(sql("select 1;"), "1"));
    const freshCluster = sql("select current_setting('server_version_num'), current_database(), current_user, current_setting('data_directory'), to_regclass('public.pages') is null;");
    assert.equal(freshCluster, `150008|postgres|postgres|${VOLUME}/fixture|t`);
    sql(readFileSync(new URL("./test-fixtures/backup-recovery-postgrest.sql", import.meta.url), "utf8"));
    assert.equal(sql("select has_table_privilege('snapshot_backup_reader','public.pages','SELECT'), has_table_privilege('snapshot_backup_reader','public.pages','INSERT'), has_table_privilege('snapshot_backup_reader','public.pages','UPDATE');"), "t|f|f");

    phase = "postgrest";
    const rest = create("rest", restImage, `container:${db.id}`, "1000", {}, "/bin/postgrest", [], [
      "PGRST_DB_URI=postgresql://snapshot_backup_gateway:faolla-synthetic-postgrest-only@127.0.0.1:5432/postgres",
      "PGRST_DB_ANON_ROLE=snapshot_backup_reader", "PGRST_DB_SCHEMAS=public", "PGRST_DB_POOL=1",
      "PGRST_SERVER_HOST=127.0.0.1", "PGRST_SERVER_PORT=3001", `PGRST_JWT_SECRET=${SYNTHETIC_JWT}`,
    ]);
    assert.match(docker(["exec", rest.id, "/bin/postgrest", "--version"]), /^PostgREST 14\.5(?:\b)/i);
    const get = (url) => {
      inspect(db, ["running"]);
      inspect(rest, ["running"]);
      assert.equal(url.origin, ORIGIN);
      assert.equal(url.pathname, "/pages");
      assert.ok(!url.username && !url.password && !url.hash);
      const raw = docker(["exec", db.id, "/usr/bin/curl", "-q", "--noproxy", "*", "--silent", "--show-error", "--request", "GET",
        "--connect-timeout", "2", "--max-time", "5", "--max-filesize", "1048576", "--header", `Authorization: Bearer ${token}`,
        "--header", `apikey: ${token}`, "--header", "Accept: application/json",
        "--output", "-", "--write-out", "\n%{http_code}\n%{content_type}", "--url", url.href]);
      const typeAt = raw.lastIndexOf("\n"), statusAt = raw.lastIndexOf("\n", typeAt - 1);
      const status = raw.slice(statusAt + 1, typeAt), type = raw.slice(typeAt + 1);
      assert.ok(statusAt >= 0 && /^[1-5]\d\d$/.test(status) && /^application\/json(?:;[^\r\n]*)?$/i.test(type));
      return new Response(raw.slice(0, statusAt), { status: Number(status), headers: { "content-type": type } });
    };
    await untilReady(() => assert.equal(get(new URL("/pages?select=id&limit=1", ORIGIN)).status, 200));

    let projections = 0;
    const rehearse = (beforeRequest = () => {}) => runProductionBackupRecoveryCheck({
      supabaseUrl: ORIGIN, serviceRoleKey: token, now: NOW, requestAttempts: 1, timeoutMs: 8_000,
      fetchImpl: async (target, init) => {
        const url = new URL(target);
        assert.equal(url.origin, ORIGIN);
        assert.equal(url.pathname, "/rest/v1/pages");
        assert.ok(!url.username && !url.password && !url.hash);
        assert.ok(!init.method || init.method === "GET");
        const headers = new Headers(init.headers);
        assert.equal(headers.get("accept"), "application/json");
        assert.equal(headers.get("apikey"), token);
        assert.equal(headers.get("authorization"), `Bearer ${token}`);
        beforeRequest(url);
        url.pathname = "/pages"; // Adapt the gateway mount point only. Do not rewrite any query or response JSON.
        projections += 1;
        const response = get(url);
        // A server-side parse/authorization error must never satisfy a negative case.
        if (response.status !== 200) {
          const json = await response.clone().json().catch(() => null);
          const code = typeof json?.code === "string" && /^PGRST[0-9]{3}$/.test(json.code) ? json.code : null;
          rejectedHttp = { request: projections, status: response.status, code };
        }
        assert.equal(response.status, 200);
        return response;
      },
    });
    phase = "matched_including_json_null";
    sql("select snapshot_fixture.populate('match');");
    assert.equal(sql("select ((blocks->0->'props'->'payload'->'backups'->0->'snapshot'->'merchantSnapshot') is not null)::text || '|' || (blocks->1 is null)::text from public.pages where id=2;"), "true|true");
    const matched = await rehearse();
    assert.equal(matched.status, "healthy");
    assert.equal(matched.redundantCopies, 2);
    assert.deepEqual(matched.restoreScopesValidated, ["user_manage", "support_messages"]);
    assert.equal(projections, 8);

    const cases = [
      ["content", "latest_backup_copy_conflict"], ["metadata", "latest_backup_copy_conflict"],
      ["duplicate_id", "latest_backup_copy_conflict"], ["duplicate_destination", "metadata"],
      ["missing_json_member", "merchant_snapshot"], ["json_null_second_block", "platform_state"],
      ["over_limit", "history_bound"],
    ];
    const assertRefused = (result, stageOrConflict) => {
      assert.equal(result.status, "critical");
      assert.ok(!result.restoreScopesValidated?.length);
      if (stageOrConflict === "latest_backup_copy_conflict") {
        assert.equal(result.error, stageOrConflict);
        assert.equal(result.redundantCopies, 0);
      } else {
        assert.equal(result.error, "platform_admin_backup_read_failed");
        assert.equal(result.detail, "backup_projection_unconfirmed");
        assert.equal(result.stage, stageOrConflict);
      }
    };
    for (const [fixture, expected] of cases) {
      phase = fixture;
      sql(`select snapshot_fixture.populate('${fixture}');`);
      assertRefused(await rehearse(), expected);
    }

    phase = "same_id_generation_drift";
    sql("select snapshot_fixture.populate('match');");
    let drifted = false;
    const drift = await rehearse((url) => {
      if (drifted || !url.searchParams.get("select")?.endsWith("->snapshot->platformState")) return;
      drifted = true;
      sql("update public.pages set updated_at=updated_at+interval '1 second' where id=2;");
    });
    assert.equal(drifted, true);
    assertRefused(drift, "platform_state");
    const afterDrift = await rehearse();
    assert.equal(afterDrift.status, "healthy");
    assert.equal(afterDrift.roundTripDigest, matched.roundTripDigest);
    outcome = { status: "passed", evidence: "real_postgrest_direct_synthetic_fixture_only", revision: process.env.GITHUB_SHA,
      postgres: "15.8", postgrest: "14.5", postgresImage: dbImage, postgrestImage: restImage,
      network: "shared_disposable_network_none", projections, scenarios: ["matched_including_json_null", ...cases.map(([name]) => name),
        "same_id_generation_drift", "stable_after_drift"] };
  } catch { failed = phase; }
  finally {
    // Clean up exact owned IDs only; never prune images, containers, networks or volumes.
    for (const container of owned.reverse()) {
      try {
        inspect(container, ["created", "running", "exited"]);
        docker(["rm", "--force", container.id]);
      } catch { failed = "cleanup"; }
    }
    try { rmdirSync(temp); } catch { failed = "cleanup"; }
  }
  if (failed) {
    if (rejectedHttp) console.error(JSON.stringify({ stage: failed, postgrest: rejectedHttp }));
    throw new Error(failed);
  }
  console.log(JSON.stringify(outcome));
}

main().catch((error) => {
  const stage = typeof error.message === "string" && /^[a-z_]{1,48}$/.test(error.message) ? error.message : "unexpected";
  console.error(`backup_recovery_postgrest_acceptance_failed:${stage}`);
  process.exitCode = 1;
});
