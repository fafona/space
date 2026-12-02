import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import {
  canWriteBusinessCardShareExpandedIntroImageEdit,
  resolveBusinessCardShareContactActionManifestFields,
  resolveBusinessCardShareIntroImageEditAcknowledgment,
  resolveBusinessCardShareIntroImageManifestFields,
  resolveBusinessCardSharePollManifestFields,
} from "@/app/api/business-card-share/route-handler";
import * as share from "@/lib/merchantBusinessCardShare";
import { normalizeMerchantBusinessCardSharePayload } from "@/lib/merchantBusinessCardShare";
import {
  MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED,
  isMerchantBusinessCardRichIntroImageEffect,
} from "@/lib/merchantBusinessCardIntroImageEffect";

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
  richWrites?: boolean;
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
    loadStoredShareManifestForMutation: () => {
      const readBack = manifest && normalizeMerchantBusinessCardSharePayload(manifest, conversationShareOrigin);
      return readBack ? { state: "present", manifest: readBack } : { state: "absent" };
    },
    findSnapshotShareOwnerMerchantId: () => options.snapshotOwner ?? "",
    canWriteBusinessCardShareExpandedIntroImageEdit,
    MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED: options.richWrites ?? false,
    isMerchantBusinessCardRichIntroImageEffect,
    resolveBusinessCardShareIntroImageEditAcknowledgment,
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

test("an authorized editor gets a persisted rich-effect receipt and older writes cannot replace it", async () => {
  const fixture = conversationShareFixture({ richWrites: MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED });
  const edited = await fixture.post({
    reuseOrCreateOnly: undefined, introImageEffectEditVersion: 2,
    introImageEffect: "ember-lift", introImageEffectDurationMs: 5000,
  });
  assert.equal(edited.status, 200);
  assert.deepEqual((await edited.json()).introImageEffectEditApplied, {
    version: 2, shareKey: conversationShareKey, effect: "ember-lift", durationMs: 5000,
  });
  assert.equal(fixture.read()?.introImageEffect, "ember-lift");
  assert.equal(fixture.read()?.introImageEffectDurationMs, 5000);
  assert.ok(fixture.writes.some(({ bucket, upsert }) => bucket === "page-assets" && upsert));

  const oldClient = await fixture.post({ reuseOrCreateOnly: undefined, introImageEffect: "none" });
  assert.equal(oldClient.status, 200);
  assert.equal((await oldClient.json()).introImageEffectEditApplied, undefined);
  assert.equal(fixture.read()?.introImageEffect, "ember-lift");
  assert.equal(fixture.read()?.introImageEffectDurationMs, 5000);
});
