import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import {
  canWriteBusinessCardShareExpandedIntroImageEdit,
  findShareOwnerMerchantIdInSnapshotPayload,
  isStorageObjectMissingError,
  loadStoredShareManifestForMutation,
  resolveBusinessCardShareContactActionManifestFields,
  resolveBusinessCardShareIntroImageEditAcknowledgment,
  resolveBusinessCardShareIntroImageManifestFields,
  resolveBusinessCardSharePollManifestFields,
} from "@/app/api/business-card-share/route-handler";
import { createDefaultMerchantPermissionConfig } from "@/data/platformControlStore";
import { normalizeMerchantBusinessCardSharePayload } from "@/lib/merchantBusinessCardShare";
import * as share from "@/lib/merchantBusinessCardShare";
import { createDefaultMerchantBusinessCardDraft } from "@/lib/merchantBusinessCards";
import { isMerchantBusinessCardRichIntroImageEffect } from "@/lib/merchantBusinessCardIntroImageEffect";

const conversationShareKey = "fixture-card";
const conversationShareOrigin = "https://faolla.com";
const conversationShareInput = {
  key: conversationShareKey,
  targetUrl: "https://fixture.faolla.com/",
  imageUrl: `${conversationShareOrigin}/storage/v1/object/public/page-assets/front.webp`,
  introImageUrl: `${conversationShareOrigin}/storage/v1/object/public/page-assets/intro.webp`,
  introImageEffect: "none",
  reuseOrCreateOnly: true,
};
const savedConversationShare = {
  ...conversationShareInput,
  ownerMerchantId: "12345678",
  introImageEffect: "light-sweep",
  introImageEffectDurationMs: 2000,
  updatedAt: "2026-01-02T03:04:05.000Z",
};

function conversationShareFixture(options: {
  missing?: boolean;
  concurrentSave?: boolean;
  actorMerchantId?: string;
  snapshotOwner?: string;
  richIntroEffect?: boolean;
} = {}) {
  const source = ts.createSourceFile("route-handler.ts", readFileSync(new URL("./route-handler.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
  const names = ["POST", "jsonError", "normalizeText", "normalizeOptionalBoolean", "normalizeMerchantId", "normalizeImageDimension", "canActorManageShare", "createJsonBlob"];
  const declarations = names.map(name => {
    const node = source.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === name);
    assert.ok(node, name);
    return node.getText(source).replace(/^export /, "");
  }).join("\n");
  const compiled = ts.transpileModule(`${declarations}\nPOST;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  let manifest: typeof savedConversationShare | null = options.missing ? null : options.richIntroEffect
    ? { ...savedConversationShare, introImageEffect: "ember-lift" }
    : savedConversationShare;
  const writes: Array<{ bucket: string; path: string; upsert: boolean }> = [];
  const removals: string[] = [];
  const post = runInNewContext(compiled, {
    ...share, Blob, NextResponse: Response,
    process: { env: { NEXT_PUBLIC_SUPABASE_URL: "https://test.invalid", SUPABASE_SERVICE_ROLE_KEY: "test-only" } },
    isTrustedSameOriginMutationRequest: () => true,
    resolveShareActorContext: () => ({ kind: "merchant", merchantId: options.actorMerchantId ?? "12345678" }),
    loadStoredShareManifestForMutation: () => manifest ? { state: "present", manifest } : { state: "missing" },
    findSnapshotShareOwnerMerchantId: () => options.snapshotOwner ?? "",
    canWriteBusinessCardShareExpandedIntroImageEdit,
    MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED: false,
    isMerchantBusinessCardRichIntroImageEffect,
    resolveBusinessCardShareIntroImageManifestFields,
    resolveBusinessCardSharePollManifestFields,
    resolveBusinessCardShareContactActionManifestFields,
    PRIMARY_SHARE_BUCKET: "page-assets",
    BUCKET_CANDIDATES: ["page-assets", "assets", "uploads", "public"],
    createClient: () => ({ storage: { from: (bucket: string) => ({
      async upload(path: string, blob: Blob, { upsert }: { upsert: boolean }) {
        writes.push({ bucket, path, upsert });
        if (options.concurrentSave) manifest = savedConversationShare;
        if (manifest && !upsert) return { error: { message: "already exists" } };
        manifest = JSON.parse(await blob.text());
        return { error: null };
      },
      async remove(paths: string[]) { removals.push(...paths); },
    }) } }),
  }) as (request: Request) => Promise<Response>;
  return {
    writes, removals, read: () => manifest,
    post: (patch: Record<string, unknown> = {}) => post(new Request(`${conversationShareOrigin}/api/business-card-share`, {
      method: "POST", body: JSON.stringify({ ...conversationShareInput, ...patch }),
    })),
  };
}

test("sharing an already-published contact card returns its short link without changing the saved effect", async () => {
  const fixture = conversationShareFixture();
  const response = await fixture.post();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).shareUrl, `${conversationShareOrigin}/card/${conversationShareKey}`);
  assert.strictEqual(fixture.read(), savedConversationShare);
  assert.deepEqual(fixture.writes, []);
  assert.deepEqual(fixture.removals, []);
});

test("sharing a card without a manifest can create only in the canonical bucket and never undoes revocation", async () => {
  for (const concurrentSave of [false, true]) {
    const fixture = conversationShareFixture({ missing: true, concurrentSave });
    const response = await fixture.post();
    assert.equal(response.status, concurrentSave ? 409 : 200);
    assert.deepEqual(fixture.writes, [{ bucket: "page-assets", path: share.buildMerchantBusinessCardShareManifestObjectPath(conversationShareKey), upsert: false }]);
    assert.deepEqual(fixture.removals, []);
    assert.equal(fixture.read()?.introImageEffect, concurrentSave ? "light-sweep" : "none");
    assert.equal(fixture.read()?.updatedAt, concurrentSave ? savedConversationShare.updatedAt : share.MERCHANT_BUSINESS_CARD_SHARE_RECOVERY_VERSION);
  }
});

test("conversation sharing keeps owner checks and cannot request an explicit effect edit", async () => {
  for (const fixture of [
    conversationShareFixture({ actorMerchantId: "87654321" }),
    conversationShareFixture({ missing: true, snapshotOwner: "12345678", actorMerchantId: "87654321" }),
  ]) {
    assert.equal((await fixture.post()).status, 403);
    assert.deepEqual(fixture.writes, []);
  }
  const fixture = conversationShareFixture();
  assert.equal((await fixture.post({ introImageEffectEditVersion: 2 })).status, 400);
  assert.deepEqual(fixture.writes, []);
});

test("compatible reader refuses rich effect creation and removal before writing anything", async () => {
  for (const [fixture, effect] of [
    [conversationShareFixture(), "ember-lift"],
    [conversationShareFixture({ richIntroEffect: true }), "none"],
  ] as const) {
    const response = await fixture.post({
      reuseOrCreateOnly: undefined, introImageEffectEditVersion: 2, introImageEffect: effect,
      introImageEffectDurationMs: effect === "none" ? undefined : 2000,
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error, "share_rich_intro_edit_unavailable");
    assert.deepEqual(fixture.writes, []);
    assert.deepEqual(fixture.removals, []);
  }
});

test("enabled share manifest writer changes explicit presets and preserves a matching owned value on omission", () => {
  const origin = "https://faolla.com";
  const introImageUrl = `${origin}/storage/v1/object/public/page-assets/intro.webp`;
  const still = { targetUrl: "https://fafona.faolla.com", introImageUrl, introImageEffect: "zoom", introImageDurationSeconds: 4 };
  const normalize = (patch: Record<string, unknown> = {}) =>
    normalizeMerchantBusinessCardSharePayload({ ...still, ...patch }, origin);
  const stored = normalize({ introImageEffectDurationMs: 2000 });
  const fields = (patch: Record<string, unknown>, previous = stored) =>
    resolveBusinessCardShareIntroImageManifestFields(normalize(patch), previous);
  const oldFields = { introImageUrl, introImageDurationSeconds: 4, introImageEffect: "zoom" };
  assert.deepEqual(fields({}, null), oldFields);
  assert.deepEqual(fields({ introImageEffectDurationMs: 1500 }, null), { ...oldFields, introImageEffectDurationMs: 1500 });
  assert.deepEqual(fields({ introImageEffectDurationMs: "1500" }, normalize()), { ...oldFields, introImageEffectDurationMs: 1500 });
  assert.deepEqual(fields({ introImageEffectDurationMs: 750 }, normalize()), oldFields);
  const preserved = { ...oldFields, introImageEffectDurationMs: 2000 };
  assert.deepEqual(fields({}), preserved);
  assert.deepEqual(fields({ introImageEffectDurationMs: 750 }), preserved);
  assert.deepEqual(fields({ introImageEffectDurationMs: 1500 }), { ...preserved, introImageEffectDurationMs: 1500 });
  assert.deepEqual(fields({ introImageEffectDurationMs: 1000 }), { ...preserved, introImageEffectDurationMs: 1000 });
  assert.deepEqual(fields({ introImageDurationSeconds: 6 }), { ...preserved, introImageDurationSeconds: 6 });
  assert.deepEqual(fields({ introImageEffect: "fade" }), { ...oldFields, introImageEffect: "fade" });
  assert.deepEqual(fields({ introImageEffectDurationMs: 1500, introImageEffect: "fade" }), {
    ...oldFields, introImageEffect: "fade", introImageEffectDurationMs: 1500,
  });
  const replacementUrl = `${origin}/storage/v1/object/public/page-assets/replaced.webp`;
  assert.deepEqual(fields({ introImageUrl: replacementUrl }), { ...oldFields, introImageUrl: replacementUrl });
  assert.deepEqual(fields({ introImageEffectDurationMs: 1500, introImageUrl: replacementUrl }), {
    ...oldFields, introImageUrl: replacementUrl, introImageEffectDurationMs: 1500,
  });
  assert.deepEqual(fields({ introImageEffectDurationMs: 1500, introImageEffect: "none" }), { ...oldFields, introImageEffect: "none" });
  assert.deepEqual(fields({ introImageEffectDurationMs: 1500, introVideoUrl: `${origin}/storage/v1/object/public/page-assets/intro.mp4` }), {});
});

test("unmarked share writes preserve verified expanded motion only on the same owned still image", () => {
  const origin = "https://faolla.com";
  const introImageUrl = `${origin}/storage/v1/object/public/page-assets/intro.webp`;
  const still = { targetUrl: "https://fafona.faolla.com", introImageUrl, introImageDurationSeconds: 6 };
  const normalize = (patch: Record<string, unknown> = {}) =>
    normalizeMerchantBusinessCardSharePayload({ ...still, ...patch }, origin);
  const stored = normalize({ introImageEffect: "lens-focus", introImageEffectDurationMs: 4500 });
  assert.ok(stored);
  assert.equal(stored.introImageEffect, "lens-focus");
  assert.equal(stored.introImageEffectDurationMs, 4500);

  const preserved = { introImageUrl, introImageDurationSeconds: 6, introImageEffect: "lens-focus", introImageEffectDurationMs: 4500 };
  const fields = (patch: Record<string, unknown>, previous = stored) =>
    resolveBusinessCardShareIntroImageManifestFields(normalize(patch), previous);
  assert.deepEqual(fields({}), preserved);
  assert.deepEqual(fields({ introImageEffect: "none" }), preserved);
  assert.deepEqual(fields({ introImageEffect: "zoom", introImageEffectDurationMs: 3000 }), preserved);
  assert.deepEqual(fields({ introImageEffect: "lens-focus", introImageEffectDurationMs: 3000 }), preserved);

  const expanded = { introImageEffect: "lens-focus", introImageEffectDurationMs: 4500 };
  const noTrustedEarlierCard = resolveBusinessCardShareIntroImageManifestFields(normalize(expanded), null);
  assert.equal(noTrustedEarlierCard.introImageEffect, "none");
  assert.equal(noTrustedEarlierCard.introImageEffectDurationMs, undefined);
  const changedImage = fields({ ...expanded, introImageUrl: `${origin}/storage/v1/object/public/page-assets/replaced.webp` });
  assert.equal(changedImage.introImageEffect, "none");
  assert.equal(changedImage.introImageEffectDurationMs, undefined);
  const legacyPreset = { introImageEffect: "zoom", introImageEffectDurationMs: 2000 };
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(
    normalize({ ...legacyPreset, introImageEffectDurationMs: 4500 }), normalize(legacyPreset),
  ), { introImageUrl, introImageDurationSeconds: 6, ...legacyPreset });
  assert.deepEqual(fields({ ...expanded, introImageUrl: "" }), {});
  assert.deepEqual(fields({ ...expanded, introVideoUrl: `${origin}/storage/v1/object/public/page-assets/intro.mp4` }), {});
});

test("expanded share edits require an exact protocol marker and an authorized resolved owner", () => {
  const owner = "12345678";
  const actor = { kind: "merchant", merchantId: owner } as const;
  const another = { kind: "personal", merchantId: "87654321", allowLinkMode: true } as const;
  const administrator = { kind: "super-admin", merchantId: "" } as const;
  for (const badMarker of [undefined, null, "2", true, [2], { version: 2 }, 1, 3]) {
    assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(badMarker, actor, owner, true), false);
  }
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, actor, owner, true), true);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, actor, owner, false), true);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, another, owner, true), false);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, another, owner, false), false);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, actor, "", false), true);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, administrator, owner, true), true);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, administrator, "", true), false);
  assert.equal(canWriteBusinessCardShareExpandedIntroImageEdit(2, administrator, "", false), false);
});

test("authorized explicit share edits can set 5s, replace a still's effect, or select no effect", () => {
  const origin = "https://faolla.com";
  const introImageUrl = `${origin}/storage/v1/object/public/page-assets/intro.webp`;
  const replacementUrl = `${origin}/storage/v1/object/public/page-assets/replaced.webp`;
  const image = { introImageUrl, introImageDurationSeconds: 6 };
  const expand = { introImageEffect: "lens-focus", introImageEffectDurationMs: 5000 };
  const normalize = (patch: Record<string, unknown> = {}) =>
    normalizeMerchantBusinessCardSharePayload({ targetUrl: "https://fafona.faolla.com", ...image, ...patch }, origin);
  const actor = { kind: "merchant", merchantId: "12345678" } as const;
  const option = (version: unknown, hasExistingManifest: boolean) => ({
    explicitExpandedEdit: canWriteBusinessCardShareExpandedIntroImageEdit(
      version, actor, hasExistingManifest ? actor.merchantId : "", hasExistingManifest,
    ),
  });
  const stored = normalize(expand);
  assert.ok(stored);
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(stored, null, option(2, false)), { ...image, ...expand });
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(stored, null, option("2", false)), { ...image, introImageEffect: "none" });

  const replacement = { ...expand, introImageUrl: replacementUrl, introImageEffect: "light-sweep" };
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(normalize(replacement), stored, option(2, true)), {
    ...image, ...replacement,
  });
  const disabled = normalize({ introImageEffect: "none", introImageEffectDurationMs: 5000 });
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(disabled, stored, option(2, true)), { ...image, introImageEffect: "none" });
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(disabled, stored, option("2", true)), { ...image, ...expand });
});

const mutationStorageInput = {
  supabaseUrl: "https://private-storage.invalid/api/",
  serviceRoleKey: "test-storage-service-key",
  shareKey: "verified-card",
  preferredOrigin: "https://faolla.com",
};
const storedShareBase = {
  targetUrl: "https://fafona.faolla.com",
  imageUrl: "https://faolla.com/storage/v1/object/public/page-assets/front.webp",
  introImageUrl: "https://faolla.com/storage/v1/object/public/page-assets/intro.webp",
  introImageEffect: "zoom",
  ownerMerchantId: "12345678",
  updatedAt: "2026-07-18T00:00:00.000Z",
};

function mutationStorageFixture(overrides: Record<string, () => Response | Promise<Response>>) {
  const reads: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://private-storage.invalid");
    const match = /^\/api\/storage\/v1\/object\/(page-assets|assets|uploads|public)\/merchant-shares\/verified-card\.json$/.exec(url.pathname);
    assert.ok(match);
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.method, "GET");
    assert.ok(url.searchParams.get("_ts"));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("apikey"), mutationStorageInput.serviceRoleKey);
    assert.equal(headers.get("authorization"), `Bearer ${mutationStorageInput.serviceRoleKey}`);
    const bucket = match[1];
    reads.push(bucket);
    return overrides[bucket]?.() ?? Response.json({ code: "NoSuchKey" }, { status: 404 });
  };
  return { fetchImpl, reads };
}

test("the expanded share acknowledgment requires the exact persisted owned mutation", async () => {
  const requested = { introImageEffect: "lens-focus", introImageEffectDurationMs: 5000 } as const;
  const origin = mutationStorageInput.preferredOrigin;
  const normalized = normalizeMerchantBusinessCardSharePayload({ ...storedShareBase, ...requested }, origin);
  assert.ok(normalized);
  const written = { ...normalized, ownerMerchantId: storedShareBase.ownerMerchantId, updatedAt: storedShareBase.updatedAt };
  const confirmation = async (persisted: Record<string, unknown>) => {
    const fixture = mutationStorageFixture({ "page-assets": () => Response.json(persisted) });
    return loadStoredShareManifestForMutation(mutationStorageInput, fixture);
  };
  const acknowledge = (prior: Awaited<ReturnType<typeof confirmation>>) =>
    resolveBusinessCardShareIntroImageEditAcknowledgment(mutationStorageInput.shareKey, requested, written, prior, origin);
  assert.deepEqual(acknowledge(await confirmation(written)), {
    version: 2, shareKey: mutationStorageInput.shareKey, effect: "lens-focus", durationMs: 5000,
  });
  for (const mismatch of [
    { updatedAt: "2026-07-17T00:00:00.000Z" }, { ownerMerchantId: "87654321" },
    { introImageEffectDurationMs: 3000 }, { introImageEffect: "light-sweep" }, { introImageDurationSeconds: 30 },
  ]) {
    assert.equal(acknowledge(await confirmation({ ...written, ...mismatch })), undefined);
  }
  assert.equal(acknowledge({ state: "absent" }), undefined);
  assert.equal(acknowledge({ state: "unavailable" }), undefined);
  assert.equal(resolveBusinessCardShareIntroImageEditAcknowledgment(
    mutationStorageInput.shareKey, { introImageEffect: "zoom" }, written, await confirmation(written), origin,
  ), undefined);
  const disabled = { ...written, introImageEffect: "none" as const, introImageEffectDurationMs: undefined };
  assert.deepEqual(resolveBusinessCardShareIntroImageEditAcknowledgment(
    mutationStorageInput.shareKey, disabled, disabled, await confirmation(disabled), origin,
  ), { version: 2, shareKey: mutationStorageInput.shareKey, effect: "none", durationMs: null });
});

test("manifest mutation reads private authority and distinguishes true absence from unavailable", async () => {
  const missing = mutationStorageFixture({
    assets: () => Response.json({ statusCode: "404", message: "Bucket not found" }, { status: 400 }),
    uploads: () => Response.json({ statusCode: "404", message: "Object not found" }, { status: 404 }),
  });
  assert.deepEqual(await loadStoredShareManifestForMutation(mutationStorageInput, missing), { state: "absent" });
  assert.deepEqual(missing.reads, ["page-assets", "assets", "uploads", "public"]);
  const cases: Array<() => Response | Promise<Response>> = [
    () => new Response("proxy could not resolve the route", { status: 404 }),
    () => Response.json({ code: "NoSuchKey" }, { status: 403 }),
    () => Response.json({}, { status: 500 }),
    () => new Response("broken json"),
    () => Response.json({ ...storedShareBase, introImageEffectDurationMs: 1350 }),
    () => new Response(" ".repeat(128 * 1024 + 1)),
    () => Promise.reject(new Error("network unavailable")),
  ];
  for (const fail of cases) {
    const fixture = mutationStorageFixture({
      "page-assets": () => Response.json({ ...storedShareBase, introImageEffectDurationMs: 2000 }),
      assets: fail,
    });
    assert.deepEqual(await loadStoredShareManifestForMutation(mutationStorageInput, fixture), { state: "unavailable" });
  }
});

test("manifest mutation chooses the newest proven copy and refuses equivocation or uncertain order", async () => {
  const newest = { ...storedShareBase, introImageEffectDurationMs: 2000 };
  const old = { ...storedShareBase, updatedAt: "2026-07-17T00:00:00.000Z" };
  const fixture = mutationStorageFixture({
    "page-assets": () => Response.json(old),
    assets: () => Response.json(newest),
    uploads: () => Response.json(newest),
  });
  const loaded = await loadStoredShareManifestForMutation(mutationStorageInput, fixture);
  assert.equal(loaded.state, "present");
  if (loaded.state !== "present") throw new Error("expected present manifest");
  assert.equal(loaded.manifest.introImageEffectDurationMs, 2000);
  const oldClientPayload = normalizeMerchantBusinessCardSharePayload(storedShareBase, mutationStorageInput.preferredOrigin);
  assert.deepEqual(resolveBusinessCardShareIntroImageManifestFields(oldClientPayload, loaded.manifest), {
    introImageUrl: oldClientPayload?.introImageUrl,
    introImageDurationSeconds: oldClientPayload?.introImageDurationSeconds,
    introImageEffect: oldClientPayload?.introImageEffect,
    introImageEffectDurationMs: 2000,
  });
  const cleared = mutationStorageFixture({
    "page-assets": () => Response.json({ ...old, introImageEffectDurationMs: 2000 }),
    assets: () => Response.json(storedShareBase),
  });
  const latestCleared = await loadStoredShareManifestForMutation(mutationStorageInput, cleared);
  assert.equal(latestCleared.state, "present");
  if (latestCleared.state !== "present") throw new Error("expected present manifest");
  assert.equal(latestCleared.manifest.introImageEffectDurationMs, undefined);
  for (const conflicting of [
    storedShareBase,
    { ...old, updatedAt: undefined },
    { ...old, ownerMerchantId: "87654321" },
  ]) {
    const uncertain = mutationStorageFixture({
      "page-assets": () => Response.json(newest),
      public: () => Response.json(conflicting),
    });
    assert.deepEqual(await loadStoredShareManifestForMutation(mutationStorageInput, uncertain), { state: "unavailable" });
  }
});

test("an unresolved manifest copy reaches the mutation deadline, not the absent branch", async () => {
  const fixture = mutationStorageFixture({ assets: () => new Promise<Response>(() => {}) });
  assert.deepEqual(await loadStoredShareManifestForMutation(mutationStorageInput, { ...fixture, timeoutMs: 10 }), {
    state: "unavailable",
  });
});

test("share updates preserve poll fields when an older client omits them", () => {
  assert.deepEqual(
    resolveBusinessCardSharePollManifestFields(
      {},
      {
        showContactPoll: true,
        contactPagePollId: "poll-feedback",
        contactPagePollBlockId: "poll-block-page-2",
      },
    ),
    {
      showContactPoll: true,
      contactPagePollId: "poll-feedback",
      contactPagePollBlockId: "poll-block-page-2",
    },
  );
});

test("share updates can explicitly disable a previously selected poll", () => {
  assert.deepEqual(
    resolveBusinessCardSharePollManifestFields(
      { showContactPoll: false },
      {
        showContactPoll: true,
        contactPagePollId: "poll-feedback",
        contactPagePollBlockId: "poll-block-page-2",
      },
    ),
    { showContactPoll: false },
  );
});

test("share updates preserve disabled contact actions when an older client omits them", () => {
  assert.deepEqual(
    resolveBusinessCardShareContactActionManifestFields(
      {},
      {
        showContactSaveButton: false,
        showContactWebsiteButton: false,
      },
    ),
    {
      showContactSaveButton: false,
      showContactWebsiteButton: false,
    },
  );
});

test("share updates can explicitly re-enable contact actions", () => {
  assert.deepEqual(
    resolveBusinessCardShareContactActionManifestFields(
      {
        showContactSaveButton: true,
        showContactWebsiteButton: "true",
      },
      {
        showContactSaveButton: false,
        showContactWebsiteButton: false,
      },
    ),
    {
      showContactSaveButton: true,
      showContactWebsiteButton: true,
    },
  );
});

test("empty contact action settings do not overwrite stored values", () => {
  assert.deepEqual(
    resolveBusinessCardShareContactActionManifestFields(
      {
        showContactSaveButton: "",
        showContactWebsiteButton: "   ",
      },
      {
        showContactSaveButton: false,
        showContactWebsiteButton: true,
      },
    ),
    {
      showContactSaveButton: false,
      showContactWebsiteButton: true,
    },
  );
});

test("share delete treats common not-found storage errors as idempotent misses", () => {
  assert.equal(isStorageObjectMissingError("The resource was not found"), true);
  assert.equal(isStorageObjectMissingError("Object does not exist"), true);
  assert.equal(isStorageObjectMissingError("storage responded with status code 404"), true);
});

test("share delete does not hide unrelated storage failures", () => {
  assert.equal(isStorageObjectMissingError("row level security policy violation"), false);
  assert.equal(isStorageObjectMissingError("bucket unavailable"), false);
});

test("share owner lookup resolves merchant ids from snapshot business cards by share key", () => {
  assert.equal(
    findShareOwnerMerchantIdInSnapshotPayload(
      {
        revision: "snapshot-test-revision",
        defaultSortRule: "created_desc",
        merchantConfigHistoryBySiteId: {},
        snapshot: [
          {
            id: "12345678",
            merchantName: "Merchant A",
            signature: "",
            domainPrefix: "merchant-a",
            domainSuffix: "merchant-a",
            name: "Merchant A",
            domain: "merchant-a",
            category: "",
            industry: "",
            location: {
              countryCode: "",
              country: "",
              provinceCode: "",
              province: "",
              city: "",
            },
            contactAddress: "",
            contactName: "",
            contactPhone: "",
            contactEmail: "",
            merchantCardImageUrl: "",
            chatAvatarImageUrl: "",
            contactVisibility: {
              phoneHidden: false,
              emailHidden: false,
              businessCardHidden: false,
            },
            permissionConfig: createDefaultMerchantPermissionConfig(),
            merchantCardImageOpacity: 1,
            businessCards: [
              {
                ...createDefaultMerchantBusinessCardDraft({}),
                id: "card-1",
                createdAt: "2026-04-05T00:00:00.000Z",
                mode: "link",
                name: "Merchant Card",
                title: "",
                targetUrl: "https://merchant-a.faolla.com",
                imageUrl: "https://faolla.com/storage/v1/object/public/page-assets/card-a.png",
                shareImageUrl: "https://faolla.com/storage/v1/object/public/page-assets/card-a.png",
                contactPageImageUrl: "",
                contactPagePublicImageUrl: "",
                shareKey: "card-owner-a",
                backgroundImageUrl: "",
                backgroundImageOpacity: 1,
                backgroundColor: "#fff",
                backgroundColorOpacity: 1,
                width: 680,
                height: 432,
                ratioMode: "85:54",
                showWebsiteUrl: true,
                showQr: true,
                websiteLabel: "",
                contacts: {
                  contactName: "Felix",
                  phone: "633130577",
                  phones: ["633130577"],
                  email: "owner@example.com",
                  address: "",
                  wechat: "",
                  whatsapp: "",
                  twitter: "",
                  weibo: "",
                  telegram: "",
                  linkedin: "",
                  discord: "",
                  facebook: "",
                  instagram: "",
                  tiktok: "",
                  douyin: "",
                  xiaohongshu: "",
                  googleReview: "",
                },
                contactFieldOrder: ["contactName", "phone", "email", "address", "wechat", "whatsapp", "twitter", "weibo", "facebook", "instagram", "tiktok", "xiaohongshu", "douyin", "telegram", "linkedin", "discord"],
                contactOnlyFields: {
                  contactName: false,
                  phone: false,
                  email: false,
                  address: false,
                  wechat: false,
                  whatsapp: false,
                  twitter: false,
                  weibo: false,
                  telegram: false,
                  linkedin: false,
                  discord: false,
                  facebook: false,
                  instagram: false,
                  tiktok: false,
                  douyin: false,
                  xiaohongshu: false,
                  googleReview: false,
                },
                customTexts: [],
                textLayout: {
                  merchantName: { x: 0, y: 0 },
                  title: { x: 0, y: 0 },
                  website: { x: 0, y: 0 },
                  contactName: { x: 0, y: 0 },
                  phone: { x: 0, y: 0 },
                  email: { x: 0, y: 0 },
                  address: { x: 0, y: 0 },
                  wechat: { x: 0, y: 0 },
                  whatsapp: { x: 0, y: 0 },
                  twitter: { x: 0, y: 0 },
                  weibo: { x: 0, y: 0 },
                  telegram: { x: 0, y: 0 },
                  linkedin: { x: 0, y: 0 },
                  discord: { x: 0, y: 0 },
                  facebook: { x: 0, y: 0 },
                  instagram: { x: 0, y: 0 },
                  tiktok: { x: 0, y: 0 },
                  douyin: { x: 0, y: 0 },
                  xiaohongshu: { x: 0, y: 0 },
                  googleReview: { x: 0, y: 0 },
                },
                qr: { x: 0, y: 0, size: 120 },
                typography: {
                  name: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  title: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  website: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  info: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                },
                fieldTypography: {
                  merchantName: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  title: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  website: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  contactName: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  phone: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  email: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  address: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  wechat: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  whatsapp: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  twitter: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  weibo: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  telegram: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  linkedin: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  discord: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  facebook: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  instagram: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  tiktok: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  douyin: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  xiaohongshu: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  googleReview: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                },
              },
            ],
            chatBusinessCard: null,
            status: "online",
            serviceExpiresAt: null,
            sortConfig: {
              recommendedCountryRank: null,
              recommendedProvinceRank: null,
              recommendedCityRank: null,
              industryCountryRank: null,
              industryProvinceRank: null,
              industryCityRank: null,
            },
            createdAt: "2026-04-05T00:00:00.000Z",
          },
        ],
      },
      {
        shareKey: "card-owner-a",
        preferredOrigin: "https://faolla.com",
      },
    ),
    "12345678",
  );
});

test("share owner lookup resolves legacy fingerprints from snapshot business cards", () => {
  const legacyPayload = normalizeMerchantBusinessCardSharePayload(
    {
      name: "Merchant Card",
      imageUrl: "https://faolla.com/storage/v1/object/public/page-assets/card-a.png",
      imageWidth: 680,
      imageHeight: 432,
      targetUrl: "https://merchant-a.faolla.com",
      contact: {
        displayName: "Felix",
        organization: "Merchant Card",
        phone: "633130577",
        phones: ["633130577"],
        contactFieldOrder: ["contactName", "phone", "email", "address", "wechat", "whatsapp", "twitter", "weibo", "facebook", "instagram", "tiktok", "xiaohongshu", "douyin", "telegram", "linkedin", "discord"],
        email: "owner@example.com",
        websiteUrl: "https://merchant-a.faolla.com",
      },
    },
    "https://faolla.com",
  );

  assert.equal(
    findShareOwnerMerchantIdInSnapshotPayload(
      {
        revision: "snapshot-test-revision",
        defaultSortRule: "created_desc",
        merchantConfigHistoryBySiteId: {},
        snapshot: [
          {
            id: "12345678",
            merchantName: "Merchant A",
            signature: "",
            domainPrefix: "merchant-a",
            domainSuffix: "merchant-a",
            name: "Merchant A",
            domain: "merchant-a",
            category: "",
            industry: "",
            location: {
              countryCode: "",
              country: "",
              provinceCode: "",
              province: "",
              city: "",
            },
            contactAddress: "",
            contactName: "",
            contactPhone: "",
            contactEmail: "",
            merchantCardImageUrl: "",
            chatAvatarImageUrl: "",
            contactVisibility: {
              phoneHidden: false,
              emailHidden: false,
              businessCardHidden: false,
            },
            permissionConfig: createDefaultMerchantPermissionConfig(),
            merchantCardImageOpacity: 1,
            businessCards: [
              {
                ...createDefaultMerchantBusinessCardDraft({}),
                id: "card-1",
                createdAt: "2026-04-05T00:00:00.000Z",
                mode: "link",
                name: "Merchant Card",
                title: "",
                targetUrl: "https://merchant-a.faolla.com",
                imageUrl: "https://faolla.com/storage/v1/object/public/page-assets/card-a.png",
                shareImageUrl: "https://faolla.com/storage/v1/object/public/page-assets/card-a.png",
                contactPageImageUrl: "",
                contactPagePublicImageUrl: "",
                shareKey: "",
                backgroundImageUrl: "",
                backgroundImageOpacity: 1,
                backgroundColor: "#fff",
                backgroundColorOpacity: 1,
                width: 680,
                height: 432,
                ratioMode: "85:54",
                showWebsiteUrl: true,
                showQr: true,
                websiteLabel: "",
                contacts: {
                  contactName: "Felix",
                  phone: "633130577",
                  phones: ["633130577"],
                  email: "owner@example.com",
                  address: "",
                  wechat: "",
                  whatsapp: "",
                  twitter: "",
                  weibo: "",
                  telegram: "",
                  linkedin: "",
                  discord: "",
                  facebook: "",
                  instagram: "",
                  tiktok: "",
                  douyin: "",
                  xiaohongshu: "",
                  googleReview: "",
                },
                contactFieldOrder: ["contactName", "phone", "email", "address", "wechat", "whatsapp", "twitter", "weibo", "facebook", "instagram", "tiktok", "xiaohongshu", "douyin", "telegram", "linkedin", "discord"],
                contactOnlyFields: {
                  contactName: false,
                  phone: false,
                  email: false,
                  address: false,
                  wechat: false,
                  whatsapp: false,
                  twitter: false,
                  weibo: false,
                  telegram: false,
                  linkedin: false,
                  discord: false,
                  facebook: false,
                  instagram: false,
                  tiktok: false,
                  douyin: false,
                  xiaohongshu: false,
                  googleReview: false,
                },
                customTexts: [],
                textLayout: {
                  merchantName: { x: 0, y: 0 },
                  title: { x: 0, y: 0 },
                  website: { x: 0, y: 0 },
                  contactName: { x: 0, y: 0 },
                  phone: { x: 0, y: 0 },
                  email: { x: 0, y: 0 },
                  address: { x: 0, y: 0 },
                  wechat: { x: 0, y: 0 },
                  whatsapp: { x: 0, y: 0 },
                  twitter: { x: 0, y: 0 },
                  weibo: { x: 0, y: 0 },
                  telegram: { x: 0, y: 0 },
                  linkedin: { x: 0, y: 0 },
                  discord: { x: 0, y: 0 },
                  facebook: { x: 0, y: 0 },
                  instagram: { x: 0, y: 0 },
                  tiktok: { x: 0, y: 0 },
                  douyin: { x: 0, y: 0 },
                  xiaohongshu: { x: 0, y: 0 },
                  googleReview: { x: 0, y: 0 },
                },
                qr: { x: 0, y: 0, size: 120 },
                typography: {
                  name: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  title: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  website: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  info: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                },
                fieldTypography: {
                  merchantName: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  title: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  website: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  contactName: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  phone: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  email: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  address: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  wechat: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  whatsapp: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  twitter: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  weibo: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  telegram: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  linkedin: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  discord: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  facebook: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  instagram: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  tiktok: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  douyin: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  xiaohongshu: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                  googleReview: { fontFamily: "", fontSize: 16, fontColor: "#000", fontWeight: "normal", fontStyle: "normal", textDecoration: "none" },
                },
              },
            ],
            chatBusinessCard: null,
            status: "online",
            serviceExpiresAt: null,
            sortConfig: {
              recommendedCountryRank: null,
              recommendedProvinceRank: null,
              recommendedCityRank: null,
              industryCountryRank: null,
              industryProvinceRank: null,
              industryCityRank: null,
            },
            createdAt: "2026-04-05T00:00:00.000Z",
          },
        ],
      },
      {
        legacyPayload,
        preferredOrigin: "https://faolla.com",
      },
    ),
    "12345678",
  );
});
