import assert from "node:assert/strict";
import test from "node:test";

import {
  runProductionBackupRecoveryCheck,
  validatePlatformAdminBackupRows,
} from "./check-production-backup-recovery.mjs";

const NOW = new Date("2026-07-27T12:00:00.000Z");

function createSnapshot() {
  return {
    platformState: {
      version: 1,
      tenants: [],
      sites: [{ id: "site-1" }],
      planTemplates: [],
      industryCategories: [],
      roles: [],
      users: [{ id: "user-1" }],
      pageAssets: [],
      publishRecords: [],
      approvals: [],
      alerts: [],
      audits: [],
    },
    merchantSnapshot: {
      revision: "snapshot-1",
      snapshot: [{ merchantId: "10000000" }],
      defaultSortRule: "created_desc",
      merchantConfigHistoryBySiteId: {},
    },
    merchantConfigArchive: {
      audits: [],
      backups: [{ id: "config-1" }],
    },
    supportInbox: {
      threads: [{ id: "thread-1", messages: [] }],
    },
    merchantAccounts: [{ merchantId: "10000000" }],
  };
}

function createEntry(overrides = {}) {
  return {
    id: "backup-1",
    at: "2026-07-27T06:00:00.000Z",
    source: "auto",
    operator: "synthetic operator",
    scheduleDateKey: "2026-07-27",
    summary: "synthetic backup",
    userManageCounts: {
      siteCount: 1, userCount: 1, roleCount: 0, merchantAccountCount: 1,
      merchantSnapshotCount: 1, merchantConfigBackupCount: 1,
    },
    supportCounts: { threadCount: 1, messageCount: 0 },
    snapshot: createSnapshot(),
    ...overrides,
  };
}

function createRow(slug, entries = [createEntry()]) {
  return {
    slug,
    updated_at: "2026-07-27T06:00:00.000Z",
    blocks: [
      {
        id: "__platform_admin_data_backup__",
        type: "common",
        props: {
          isPlatformAdminDataBackup: true,
          version: 1,
          payload: { backups: entries },
        },
      },
    ],
  };
}

function createProjectedRow(slug, entry = createEntry()) {
  return {
    slug,
    latest_backup: entry,
  };
}

const PRIMARY = "__platform_admin_data_backup__";
const SECONDARY = "__platform_admin_data_backup_backup__";

test("backup recovery rehearsal validates both copies and both supported scopes", () => {
  const report = validatePlatformAdminBackupRows(
    [createRow(PRIMARY), createRow(SECONDARY)],
    { now: NOW },
  );

  assert.equal(report.status, "healthy");
  assert.equal(report.redundantCopies, 2);
  assert.equal(report.latestBackupAgeHours, 6);
  assert.deepEqual(report.restoreScopesValidated, [
    "user_manage",
    "support_messages",
  ]);
  assert.equal(report.snapshotCounts.sites, 1);
  assert.equal(report.fullBusinessDatabaseCovered, false);
  assert.equal(report.coverage, "platform_admin_only");
});

test("backup recovery rehearsal validates projected latest backup rows", () => {
  const report = validatePlatformAdminBackupRows(
    [createProjectedRow(PRIMARY), createProjectedRow(SECONDARY)],
    { now: NOW },
  );

  assert.equal(report.status, "healthy");
  assert.equal(report.validBackupCount, 1);
  assert.equal(report.redundantCopies, 2);
  assert.equal(report.latestBackupAgeHours, 6);
});

test("backup recovery rehearsal reports a missing redundant copy without rejecting a valid backup", () => {
  const report = validatePlatformAdminBackupRows([createRow(PRIMARY)], {
    now: NOW,
  });

  assert.equal(report.status, "degraded");
  assert.deepEqual(report.warnings, ["latest_backup_not_redundant"]);
  assert.equal(report.redundantCopies, 1);
});

test("backup recovery rehearsal fails a stale latest backup", () => {
  const staleEntry = createEntry({ at: "2026-07-20T00:00:00.000Z" });
  const report = validatePlatformAdminBackupRows(
    [createRow(PRIMARY, [staleEntry]), createRow(SECONDARY, [staleEntry])],
    { now: NOW, maximumAgeHours: 96 },
  );

  assert.equal(report.status, "critical");
  assert.equal(report.warnings.includes("latest_backup_too_old"), true);
});

test("backup recovery rehearsal rejects malformed snapshots", () => {
  const malformed = createEntry({
    snapshot: {
      platformState: { sites: [] },
      merchantConfigArchive: {},
      supportInbox: {},
      merchantAccounts: [],
    },
  });
  const report = validatePlatformAdminBackupRows(
    [createRow(PRIMARY, [malformed])],
    { now: NOW },
  );

  assert.equal(report.status, "critical");
  assert.equal(report.error, "no_valid_platform_admin_backup");
});

function reverseJsonKeys(value) {
  if (Array.isArray(value)) return value.map(reverseJsonKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).reverse().map(([key, inner]) => [key, reverseJsonKeys(inner)]));
  }
  return value;
}

function assertCopyConflict(report) {
  assert.equal(report.status, "critical");
  assert.equal(report.error, "latest_backup_copy_conflict");
  assert.equal(report.redundantCopies, 0);
  assert.deepEqual(report.restoreScopesValidated, []);
  assert.equal(Object.hasOwn(report, "roundTripDigest"), false);
  assert.equal(Object.hasOwn(report, "snapshotCounts"), false);
  assert.equal(JSON.stringify(report).includes("do-not-report-record-content"), false);
}

test("identical backup content ignores object-key order (including immutable metadata)", () => {
  const entry = createEntry();
  const report = validatePlatformAdminBackupRows([
    createRow(PRIMARY, [entry]), createRow(SECONDARY, [reverseJsonKeys(entry)]),
  ], { now: NOW });
  assert.equal(report.status, "healthy");
  assert.equal(report.redundantCopies, 2);
});

test("same ID with different content or immutable metadata does not count as redundant", () => {
  for (const makeDivergent of [
    (entry) => { entry.snapshot.merchantAccounts[0].displayName = "do-not-report-record-content"; },
    (entry) => { entry.at = "2026-07-27T07:00:00.000Z"; },
    (entry) => { entry.source = "manual"; },
    (entry) => { entry.summary = "do-not-report-record-content"; },
    (entry) => { entry.supportCounts.threadCount = 2; },
  ]) {
    const entry = createEntry();
    const divergent = structuredClone(entry);
    makeDivergent(divergent);
    assertCopyConflict(validatePlatformAdminBackupRows([
      createRow(PRIMARY, [entry]), createRow(SECONDARY, [divergent]),
    ], { now: NOW }));
  }
});

test("reordering snapshot arrays is a content conflict even when counts agree", () => {
  const entry = createEntry();
  entry.snapshot.merchantAccounts.push({ merchantId: "99999999" });
  const divergent = structuredClone(entry);
  divergent.snapshot.merchantAccounts.reverse();
  assertCopyConflict(validatePlatformAdminBackupRows([
    createRow(PRIMARY, [entry]), createRow(SECONDARY, [divergent]),
  ], { now: NOW }));
});

test("matching raw ID with a malformed counterpart or repeated entries refuses positive evidence", () => {
  const entry = createEntry();
  for (const rows of [
    [createRow(PRIMARY, [entry]), createRow(SECONDARY, [{ ...entry, snapshot: {} }])],
    [createRow(PRIMARY, [entry, entry]), createRow(SECONDARY, [entry])],
    [createRow(PRIMARY, [entry, { ...entry, source: null }]), createRow(SECONDARY, [entry])],
    [createRow(PRIMARY, [entry]), createRow(PRIMARY, [entry]), createRow(SECONDARY, [entry])],
    [createRow(PRIMARY, [entry, ...Array.from({ length: 8 }, (_, index) => createEntry({ id: `other-${index}` }))]), createRow(SECONDARY, [entry])],
  ]) assertCopyConflict(validatePlatformAdminBackupRows(rows, { now: NOW }));
});

test("malformed backup envelopes and silently rolled calendar dates never pass redundancy", () => {
  for (const change of [
    (row) => row.blocks.push(structuredClone(row.blocks[0])),
    (row) => row.blocks.push(null),
    (row) => { row.blocks[0].props.version = 2; },
    (row) => { delete row.blocks[0].props.isPlatformAdminDataBackup; },
    (row) => { row.blocks[0].props.payload.backups[0].scheduleDateKey = "2026-02-31"; },
    (row) => { row.blocks[0].props.payload.backups[0].at = "2026-02-31T12:00:00.000Z"; },
  ]) {
    const row = createRow(SECONDARY);
    change(row);
    assertCopyConflict(validatePlatformAdminBackupRows([createRow(PRIMARY), row], { now: NOW }));
  }
});

test("stale conflicting backups still report staleness without claiming either scope", () => {
  const stale = createEntry({ at: "2026-07-20T00:00:00.000Z" });
  const report = validatePlatformAdminBackupRows([
    createRow(PRIMARY, [stale]), createRow(SECONDARY, [{ ...stale, summary: "different" }]),
  ], { now: NOW });
  assertCopyConflict(report);
  assert.deepEqual(report.warnings, ["latest_backup_too_old"]);
});

test("production backup recovery read failure is bounded and does not expose credentials", async () => {
  const report = await runProductionBackupRecoveryCheck({
    supabaseUrl: "https://project.supabase.co",
    serviceRoleKey: "secret-service-key",
    requestAttempts: 1,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          code: "PGRST301",
          message: "secret-service-key must not be reported",
        }),
        {
          status: 401,
          headers: { "content-type": "application/json" },
        },
      ),
  });
  const serialized = JSON.stringify(report);

  assert.equal(report.status, "critical");
  assert.equal(report.error, "platform_admin_backup_read_failed");
  assert.equal(report.detail, "http_error");
  assert.equal(report.httpStatus, 401);
  assert.equal(report.errorCode, "PGRST301");
  assert.equal(report.stage, "metadata");
  assert.equal(serialized.includes("secret-service-key"), false);
});

function projectedBackupCheck({ primary = createEntry(), secondary = createEntry(), secondaryHasExtraBlock = false, transform } = {}) {
  const requestUrls = [];
  let metadataReads = 0;
  const report = runProductionBackupRecoveryCheck({
    supabaseUrl: "https://project.supabase.co",
    serviceRoleKey: "secret-service-key",
    now: NOW,
    requestAttempts: 1,
    fetchImpl: async (url) => {
      requestUrls.push(String(url));
      const parsedUrl = new URL(String(url));
      const select = parsedUrl.searchParams.get("select") ?? "";
      const snapshotKey = /->snapshot->(\w+)$/.exec(select)?.[1];
      const stage = select === "slug" ? "history_bound" : snapshotKey ?? (++metadataReads === 1 ? "metadata" : "metadata_readback");
      const rows = stage === "history_bound" ? [] : [[PRIMARY, primary], [SECONDARY, secondary]].flatMap(([slug, entry], index) => {
        if (snapshotKey && (!entry || !Object.hasOwn(entry.snapshot, snapshotKey) || !Object.hasOwn(entry, "scheduleDateKey") ||
          (index === 1 && secondaryHasExtraBlock && parsedUrl.searchParams.get("blocks->1") === "is.null"))) return [];
        const row = { slug, row_id: `dest-${index}`, updated_at: "2026-07-27T07:00:00.000Z", latest_id: entry?.id ?? null, latest_source: entry?.source ?? null };
        if (snapshotKey) return { ...row, snapshot_value: entry.snapshot[snapshotKey] };
        Object.assign(row, { block_type: "common", backup_flag: true, backup_version: 1 });
        for (const key of ["at", "operator", "scheduleDateKey", "summary", "userManageCounts", "supportCounts"]) {
          row[`latest_${key}`] = entry?.[key] ?? null;
        }
        for (let index = 0; index < 8; index += 1) row[`history_id_${index}`] = index === 0 ? entry?.id ?? null : null;
        return row;
      });
      return new Response(
        JSON.stringify(transform ? transform(rows, stage) : rows),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    },
  });
  return { requestUrls, report };
}

test("production backup recovery reads only latest content plus bounded identity metadata by destination", async () => {
  const { requestUrls, report: pending } = projectedBackupCheck();
  const report = await pending;

  assert.equal(report.status, "healthy");
  assert.equal(requestUrls.length, 8);
  requestUrls.forEach((requestUrl) => {
    const parsedUrl = new URL(requestUrl);
    assert.equal(parsedUrl.searchParams.get("merchant_id"), "is.null");
    assert.equal(parsedUrl.searchParams.get("limit"), "3");
  });
  assert.match(
    new URL(requestUrls[0]).searchParams.get("select") ?? "",
    /latest_id:blocks->0->props->payload->backups->0->id/,
  );
  assert.match(new URL(requestUrls[0]).searchParams.get("select"), /history_id_7:blocks->0->props->payload->backups->7->id/);
  assert.match(new URL(requestUrls[0]).searchParams.get("select"), /backup_version:blocks->0->props->version/);
  assert.equal(new URL(requestUrls[1]).searchParams.get("blocks->0->props->payload->backups->8"), "not.is.null");
  assert.equal(requestUrls.filter((url) => new URL(url).searchParams.get("select").includes("->snapshot->")).length, 5);
  assert.ok(requestUrls.every((url) => !/latest_backup:|backups->[^0]->snapshot/.test(new URL(url).searchParams.get("select"))));
  const merchantSnapshot = requestUrls.map((url) => new URL(url).searchParams).find((params) => params.get("select").endsWith("->snapshot->merchantSnapshot"));
  assert.equal(merchantSnapshot.get("blocks->0->props->payload->backups->0->snapshot->merchantSnapshot"), "not.is.null");
  assert.equal(merchantSnapshot.get("blocks->0->props->payload->backups->0->scheduleDateKey"), "not.is.null");
  assert.equal(merchantSnapshot.get("blocks->1"), "is.null");
});

test("projected reads reject unmarked versions or an extra physical block", async () => {
  const extraBlock = await projectedBackupCheck({ secondaryHasExtraBlock: true }).report;
  assert.equal(extraBlock.status, "critical");
  assert.equal(extraBlock.detail, "backup_projection_unconfirmed");
  assert.equal(extraBlock.stage, "platform_state");
  for (const invalid of [{ backup_flag: "true" }, { backup_version: 2 }, { block_type: null }]) {
    const report = await projectedBackupCheck({ transform: (rows, stage) => stage === "metadata" ?
      [rows[0], { ...rows[1], ...invalid }] : rows }).report;
    assert.equal(report.status, "critical");
    assert.equal(report.detail, "backup_projection_unconfirmed");
    assert.equal(report.stage, "metadata");
  }
});

test("projected reads refuse true same-ID disagreement and a repeated ID from a historical position", async () => {
  assertCopyConflict(await projectedBackupCheck({ secondary: createEntry({ summary: "do-not-report-record-content" }) }).report);
  const divergent = createEntry();
  divergent.snapshot.merchantAccounts[0].name = "do-not-report-record-content";
  assertCopyConflict(await projectedBackupCheck({ secondary: divergent }).report);
  assertCopyConflict(await projectedBackupCheck({ transform: (rows, stage) => {
    if (stage.startsWith("metadata")) rows[1].history_id_1 = rows[1].history_id_0;
    return rows;
  } }).report);
});

test("projected reads distinguish an empty copy, malformed omissions and legitimate JSON nulls", async () => {
  const { report: emptyCopy } = projectedBackupCheck({ secondary: null });
  assert.equal((await emptyCopy).status, "degraded");
  assert.equal((await emptyCopy).redundantCopies, 1);
  assert.equal((await projectedBackupCheck({ primary: null, secondary: null }).report).error, "no_valid_platform_admin_backup");
  const entry = createEntry({ scheduleDateKey: null });
  entry.snapshot.merchantSnapshot = null;
  assert.equal((await projectedBackupCheck({ primary: entry, secondary: entry }).report).status, "healthy");
  const omitted = structuredClone(entry);
  delete omitted.snapshot.merchantSnapshot;
  assert.equal((await projectedBackupCheck({ primary: entry, secondary: omitted }).report).detail, "backup_projection_unconfirmed");
  delete entry.scheduleDateKey;
  assert.equal((await projectedBackupCheck({ primary: entry }).report).detail, "backup_projection_unconfirmed");
});

test("projected reads fail closed on duplicate destinations, unknown history bound and generation drift", async () => {
  for (const [failureStage, mutate] of [
    ["metadata", (rows) => [...rows, rows[0]]],
    ["history_bound", () => [{ slug: PRIMARY }]],
    ["merchantAccounts", (rows) => [{ ...rows[0], updated_at: "2026-07-27T07:01:00.000Z" }, rows[1]]],
    ["merchantConfigArchive", (rows) => [rows[0], { ...rows[1], latest_source: "manual" }]],
    ["supportInbox", (rows) => [rows[0]]],
    ["metadata_readback", (rows) => [rows[0], { ...rows[1], latest_summary: "do-not-report-record-content" }]],
  ]) {
    const report = await projectedBackupCheck({ transform: (rows, stage) => stage === failureStage ? mutate(rows) : rows }).report;
    assert.equal(report.status, "critical");
    assert.equal(report.error, "platform_admin_backup_read_failed");
    assert.equal(report.detail, "backup_projection_unconfirmed");
    assert.equal(report.stage?.replaceAll("_", "").toLowerCase(), failureStage.replaceAll("_", "").toLowerCase());
    assert.equal(JSON.stringify(report).includes("do-not-report-record-content"), false);
  }
});
