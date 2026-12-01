import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultMerchantPermissionConfig,
  createDefaultMerchantSortConfig,
} from "@/data/platformControlStore";
import {
  PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG,
  PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG,
  PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG,
  PLATFORM_MERCHANT_SNAPSHOT_SLUG,
  buildPlatformMerchantSnapshotBlocks,
  guardSnapshotCardIntroDurationsForWrite,
  readPlatformMerchantSnapshotFromBlocks,
  type PlatformMerchantSnapshotPayload,
} from "./platformMerchantSnapshot";
import {
  loadAuthoritativeStoredPlatformMerchantSnapshot,
  loadStoredPlatformMerchantSnapshot,
  savePlatformMerchantSnapshot,
  type PlatformMerchantSnapshotStoreClient,
} from "./platformMerchantSnapshotStore";
import { createDefaultMerchantBusinessCardDraft, type MerchantBusinessCardAsset } from "./merchantBusinessCards";

type PageRow = {
  id: number;
  slug: string;
  merchant_id: string | null;
  updated_at?: string;
  blocks?: unknown;
};

function createPayload(
  revision: string,
  historyCount = 0,
): PlatformMerchantSnapshotPayload {
  return {
    revision,
    snapshot: [
      {
        id: "10000000",
        merchantName: "fafona",
        domainPrefix: "fafona",
        domainSuffix: "fafona",
        name: "fafona",
        domain: "fafona",
        category: "娱乐",
        industry: "娱乐",
        location: {
          countryCode: "ES",
          country: "Spain",
          provinceCode: "AN",
          province: "Sevilla",
          city: "Sevilla",
        },
        sortConfig: createDefaultMerchantSortConfig(),
        createdAt: "2026-04-01T00:00:00.000Z",
      },
    ],
    defaultSortRule: "created_desc",
    merchantConfigHistoryBySiteId:
      historyCount > 0
        ? {
            "10000000": Array.from({ length: historyCount }, (_, index) => ({
              id: `cfg-${index + 1}`,
              at: `2026-04-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
              operator: "super-admin",
              summary: `配置更新 ${index + 1}`,
              changes: [`变更 ${index + 1}`],
              before: {
                serviceExpiresAt: null,
                permissionConfig: {
                  ...createDefaultMerchantPermissionConfig(),
                  planLimit: 1,
                  pageLimit: 10,
                  businessCardLimit: 1,
                  allowBusinessCardLinkMode: false,
                  allowBookingEmailPrefill: false,
                  allowBookingAutoEmail: false,
                  businessCardBackgroundImageLimitKb: 200,
                  businessCardContactImageLimitKb: 200,
                  businessCardExportImageLimitKb: 400,
                  commonBlockImageLimitKb: 300,
                  galleryBlockImageLimitKb: 300,
                  allowInsertBackground: false,
                  allowThemeEffects: false,
                  allowButtonBlock: false,
                  allowGalleryBlock: false,
                  allowMusicBlock: false,
                  allowProductBlock: false,
                  allowBookingBlock: false,
                  publishSizeLimitMb: 1,
                },
                merchantCardImageUrl: "",
                merchantCardImageOpacity: 1,
                chatAvatarImageUrl: "",
                contactVisibility: {
                  phoneHidden: false,
                  emailHidden: false,
                  businessCardHidden: false,
                },
                sortConfig: {
                  recommendedCountryRank: null,
                  recommendedProvinceRank: null,
                  recommendedCityRank: null,
                  industryCountryRank: null,
                  industryProvinceRank: null,
                  industryCityRank: null,
                },
              },
              after: {
                serviceExpiresAt: "2027-07-07T00:00:00.000Z",
                permissionConfig: {
                  ...createDefaultMerchantPermissionConfig(),
                  planLimit: 1,
                  pageLimit: 10,
                  businessCardLimit: 1,
                  allowBusinessCardLinkMode: false,
                  allowBookingEmailPrefill: false,
                  allowBookingAutoEmail: false,
                  businessCardBackgroundImageLimitKb: 200,
                  businessCardContactImageLimitKb: 200,
                  businessCardExportImageLimitKb: 400,
                  commonBlockImageLimitKb: 300,
                  galleryBlockImageLimitKb: 300,
                  allowInsertBackground: false,
                  allowThemeEffects: false,
                  allowButtonBlock: false,
                  allowGalleryBlock: false,
                  allowMusicBlock: false,
                  allowProductBlock: false,
                  allowBookingBlock: false,
                  publishSizeLimitMb: 1,
                },
                merchantCardImageUrl: "",
                merchantCardImageOpacity: 1,
                chatAvatarImageUrl: "",
                contactVisibility: {
                  phoneHidden: false,
                  emailHidden: false,
                  businessCardHidden: false,
                },
                sortConfig: {
                  recommendedCountryRank: null,
                  recommendedProvinceRank: null,
                  recommendedCityRank: null,
                  industryCountryRank: null,
                  industryProvinceRank: null,
                  industryCityRank: null,
                },
              },
            })),
          }
        : {},
  };
}

function createStoredRow(id: number, slug: string, payload: PlatformMerchantSnapshotPayload): PageRow {
  return {
    id,
    slug,
    merchant_id: null,
    updated_at: "2026-04-15T00:00:00.000Z",
    blocks: buildPlatformMerchantSnapshotBlocks(payload),
  };
}

function createLegacyInternalStoredRow(
  id: number,
  slug: string,
  payload: PlatformMerchantSnapshotPayload,
): PageRow {
  return {
    ...createStoredRow(id, slug, payload),
    merchant_id: "legacy-internal-owner",
  };
}

function createPayloadWithSite(revision: string, siteId: string, merchantName: string): PlatformMerchantSnapshotPayload {
  const base = createPayload(revision, 0);
  const site = base.snapshot[0];
  assert.ok(site);
  return {
    ...base,
    snapshot: [
      {
        ...site,
        id: siteId,
        merchantName,
        name: merchantName,
        domainPrefix: merchantName.toLowerCase(),
        domainSuffix: merchantName.toLowerCase(),
        domain: merchantName.toLowerCase(),
      },
    ],
    merchantConfigHistoryBySiteId: {},
  };
}

function createMockSnapshotStore(
  initialRows: PageRow[],
  options: {
    beforeUpdate?: (row: PageRow | null) => void | Promise<void>;
    onUpdate?: (row: PageRow | null) => void;
    skipUpdate?: (row: PageRow | null) => boolean;
    selectErrorBySlug?: Record<string, string>;
  } = {},
) {
  let rows = initialRows.map((row) => ({ ...row }));
  let nextId = rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;

  class QueryBuilder {
    private readonly filters: Array<(row: PageRow) => boolean> = [];
    private readonly filterValues = new Map<string, unknown>();
    private action: "select" | "update" | null = null;
    private payload: Record<string, unknown> | null = null;

    select() {
      this.action = "select";
      return this;
    }

    update(payload: Record<string, unknown>) {
      this.action = "update";
      this.payload = payload;
      return this;
    }

    insert(payload: Record<string, unknown>) {
      if (rows.some((row) => row.slug === String(payload.slug ?? ""))) {
        return Promise.resolve({
          data: null,
          error: {
            message: 'duplicate key value violates unique constraint "pages_merchant_slug_unique_idx"',
          },
        });
      }
      rows.push({
        id: nextId,
        slug: String(payload.slug ?? ""),
        merchant_id: (typeof payload.merchant_id === "string" ? payload.merchant_id : null),
        updated_at: typeof payload.updated_at === "string" ? payload.updated_at : undefined,
        blocks: payload.blocks,
      });
      nextId += 1;
      return Promise.resolve({ data: null, error: null });
    }

    is(column: string, value: unknown) {
      this.filters.push((row) => (row as Record<string, unknown>)[column] === value);
      this.filterValues.set(column, value);
      return this;
    }

    eq(column: string, value: unknown) {
      this.filters.push((row) => (row as Record<string, unknown>)[column] === value);
      this.filterValues.set(column, value);
      return this;
    }

    limit() {
      return this;
    }

    maybeSingle() {
      const slug = String(this.filterValues.get("slug") ?? "");
      const selectError = options.selectErrorBySlug?.[slug];
      if (selectError) {
        return Promise.resolve({
          data: null,
          error: { message: selectError },
        });
      }
      const matched = rows.find((row) => this.filters.every((filter) => filter(row))) ?? null;
      return Promise.resolve({ data: matched, error: null });
    }

    then<TResult1 = { data?: unknown; error: null }, TResult2 = never>(
      onfulfilled?: ((value: { data?: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      if (this.action !== "update" || !this.payload) {
        return Promise.resolve({ data: null, error: null }).then(onfulfilled, onrejected);
      }
      const matchedRow = rows.find((row) => this.filters.every((filter) => filter(row))) ?? null;
      options.onUpdate?.(matchedRow);
      return Promise.resolve(options.beforeUpdate?.(matchedRow))
        .then(() => {
          if (!options.skipUpdate?.(matchedRow)) rows = rows.map((row) =>
            this.filters.every((filter) => filter(row))
              ? {
                  ...row,
                  ...this.payload,
                }
              : row,
          );
          return { data: null, error: null } as const;
        })
        .then(onfulfilled, onrejected);
    }
  }

  const client: PlatformMerchantSnapshotStoreClient & { read: (slug: string) => PlatformMerchantSnapshotPayload | null } = {
    from: () => new QueryBuilder() as never,
    read: (slug: string) => {
      const row = rows.find((item) => item.slug === slug) ?? null;
      return row ? readPlatformMerchantSnapshotFromBlocks(row.blocks) : null;
    },
  };

  return client;
}

async function assertSnapshotDurationSaves() {
  const previous = createPayload("revision-main");
  const introCard = {
    ...createDefaultMerchantBusinessCardDraft({}),
    id: "stored-card", createdAt: "2026-04-01T00:00:00.000Z",
    imageUrl: "https://example.com/card.webp", targetUrl: "",
    contactIntroImageUrl: "https://example.com/intro.webp",
    contactIntroImageEffect: "fade" as const, contactIntroImageEffectDurationMs: 1500,
  };
  previous.snapshot[0].businessCards = [introCard];
  const client = createMockSnapshotStore([createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, previous)]);
  const { contactIntroImageEffectDurationMs: originalDuration, ...withoutDuration } = introCard;
  const otherCard = { ...withoutDuration, id: "new-card" };
  const incoming = createPayload("revision-main");
  incoming.snapshot[0].businessCards = [withoutDuration, otherCard];
  incoming.snapshot.push({ ...incoming.snapshot[0], id: "10000001", businessCards: [withoutDuration] });

  const first = await savePlatformMerchantSnapshot(client, incoming, { expectedRevision: previous.revision });
  assert.equal(first.error, null);
  for (const slug of [PLATFORM_MERCHANT_SNAPSHOT_SLUG, PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG,
    PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG]) {
    const stored = client.read(slug);
    const ownSite = stored?.snapshot.find((site) => site.id === "10000000");
    const otherSite = stored?.snapshot.find((site) => site.id === "10000001");
    assert.equal(ownSite?.businessCards?.find((card) => card.id === introCard.id)?.contactIntroImageEffectDurationMs, originalDuration);
    assert.equal(ownSite?.businessCards?.find((card) => card.id === otherCard.id)?.contactIntroImageEffectDurationMs, undefined);
    assert.equal(otherSite?.businessCards?.[0]?.contactIntroImageEffectDurationMs, undefined);
    assert.equal(otherSite?.chatBusinessCard?.contactIntroImageEffectDurationMs, undefined);
  }
  incoming.snapshot[0].businessCards = [
    { ...withoutDuration, contactIntroImageUrl: "https://example.com/replacement.webp" },
    { ...otherCard, contactIntroImageEffectDurationMs: 3000 },
  ];
  const next = await savePlatformMerchantSnapshot(client, incoming, { expectedRevision: first.payload?.revision });
  assert.equal(next.error, null);
  assert.deepEqual(next.payload?.snapshot.find((site) => site.id === "10000000")?.businessCards?.map(
    (card) => card.contactIntroImageEffectDurationMs,
  ), [undefined, 3000]);
}

test("snapshot saves and backup shadows retain expanded intros only for a trusted card and image", async () => {
  const previous = createPayload("expanded-before");
  const createCard = (id: string, patch: Partial<MerchantBusinessCardAsset> = {}): MerchantBusinessCardAsset => ({
    ...createDefaultMerchantBusinessCardDraft({}),
    id, createdAt: "2026-04-01T00:00:00.000Z", shareKey: `share-${id}`,
    imageUrl: "https://example.com/card.webp", targetUrl: "",
    contactIntroImageUrl: "https://example.com/intro.webp",
    contactIntroImageEffect: "lens-focus", contactIntroImageEffectDurationMs: 5000,
    ...patch,
  });
  const chatCard = createCard("expanded-hidden", { showInChat: true });
  previous.snapshot[0].businessCards = [chatCard, createCard("expanded-downgrade"),
    createCard("legacy-long", { contactIntroImageEffect: "fade" }), createCard("recreated"), createCard("new-link"),
    createCard("new-image")];
  previous.snapshot[0].chatBusinessCard = chatCard;
  const incoming = createPayload(previous.revision);
  const staleChatCard = { ...chatCard, contactIntroImageEffect: "none" as const, contactIntroImageEffectDurationMs: undefined };
  incoming.snapshot[0].businessCards = [
    staleChatCard,
    createCard("expanded-downgrade", { contactIntroImageEffect: "fade", contactIntroImageEffectDurationMs: 3000 }),
    createCard("legacy-long", { contactIntroImageEffect: "fade", contactIntroImageEffectDurationMs: 3000 }),
    createCard("recreated", { createdAt: "2026-04-02T00:00:00.000Z" }),
    createCard("new-link", { shareKey: "replacement-link" }),
    createCard("new-image", { contactIntroImageUrl: "https://example.com/new-intro.webp" }),
    createCard("novel-expanded"),
    createCard("novel-long", { contactIntroImageEffect: "fade" }),
  ];
  incoming.snapshot[0].chatBusinessCard = staleChatCard;
  incoming.snapshot.push({ ...incoming.snapshot[0], id: "10000001", businessCards: [staleChatCard] });

  const expected = [["expanded-hidden", "lens-focus", 5000], ["expanded-downgrade", "lens-focus", 5000],
    ["legacy-long", "fade", 5000], ["recreated", "none", undefined], ["new-link", "none", undefined],
    ["new-image", "none", undefined], ["novel-expanded", "none", undefined], ["novel-long", "fade", undefined]];
  const check = (sites: PlatformMerchantSnapshotPayload["snapshot"] | undefined) => {
    const ownSite = sites?.find((site) => site.id === "10000000");
    const otherSite = sites?.find((site) => site.id === "10000001");
    assert.deepEqual(ownSite?.businessCards?.map((card) => [card.id, card.contactIntroImageEffect, card.contactIntroImageEffectDurationMs]), expected);
    assert.equal(ownSite?.chatBusinessCard?.contactIntroImageEffect, "lens-focus");
    assert.equal(ownSite?.chatBusinessCard?.contactIntroImageEffectDurationMs, 5000);
    assert.equal(otherSite?.businessCards?.[0]?.contactIntroImageEffect, "none");
    assert.equal(otherSite?.chatBusinessCard?.contactIntroImageEffectDurationMs, undefined);
  };
  check(guardSnapshotCardIntroDurationsForWrite(incoming.snapshot, previous, { preserveOnly: true }));

  const client = createMockSnapshotStore([createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, previous)]);
  const saved = await savePlatformMerchantSnapshot(client, incoming, { expectedRevision: previous.revision });
  assert.equal(saved.error, null);
  for (const slug of [PLATFORM_MERCHANT_SNAPSHOT_SLUG, PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG,
    PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG]) {
    check(client.read(slug)?.snapshot);
  }

  const duplicateIncoming = { ...incoming.snapshot[0], businessCards: [staleChatCard, staleChatCard] };
  const duplicatePrevious = { ...previous, snapshot: [{ ...previous.snapshot[0], businessCards: [chatCard, chatCard] }] };
  for (const [site, prior] of [[duplicateIncoming, previous], [incoming.snapshot[0], duplicatePrevious]] as const) {
    const [guarded] = guardSnapshotCardIntroDurationsForWrite([site], prior);
    assert.equal(guarded.businessCards?.[0]?.contactIntroImageEffect, "none");
    assert.equal(guarded.chatBusinessCard?.contactIntroImageEffectDurationMs, undefined);
  }
});

test("loadStoredPlatformMerchantSnapshot merges history from dedicated history snapshot rows", async () => {
  const client = createMockSnapshotStore([
    createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-main", 0)),
    createStoredRow(2, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, createPayload("revision-history", 2)),
  ]);

  const payload = await loadStoredPlatformMerchantSnapshot(client, { bypassCache: true });

  assert.ok(payload);
  assert.equal(payload?.revision, "revision-main");
  assert.equal(payload?.merchantConfigHistoryBySiteId["10000000"]?.length, 2);
});

test("savePlatformMerchantSnapshot preserves existing history when incoming payload history is empty", async () => {
  const client = createMockSnapshotStore([
    createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-main", 0)),
    createStoredRow(2, PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG, createPayload("revision-backup", 0)),
    createStoredRow(3, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, createPayload("revision-history", 1)),
    createStoredRow(4, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG, createPayload("revision-history-backup", 1)),
  ]);

  const result = await savePlatformMerchantSnapshot(client, createPayload("revision-main", 0), {
    expectedRevision: "revision-main",
  });

  assert.equal(result.error, null);
  assert.equal(client.read(PLATFORM_MERCHANT_SNAPSHOT_SLUG)?.merchantConfigHistoryBySiteId["10000000"]?.length ?? 0, 0);
  assert.equal(client.read(PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG)?.merchantConfigHistoryBySiteId["10000000"]?.length, 1);
  assert.equal(
    client.read(PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG)?.merchantConfigHistoryBySiteId["10000000"]?.length,
    1,
  );
  const merged = await loadStoredPlatformMerchantSnapshot(client, { bypassCache: true });
  assert.equal(merged?.merchantConfigHistoryBySiteId["10000000"]?.length, 1);
});

test("savePlatformMerchantSnapshot starts primary and history writes in parallel", async () => {
  let releasePrimary: (() => void) | undefined;
  let releaseHistory: (() => void) | undefined;
  const primaryReleased = new Promise<void>((resolve) => {
    releasePrimary = resolve;
  });
  const historyReleased = new Promise<void>((resolve) => {
    releaseHistory = resolve;
  });
  let markBothStarted: (() => void) | undefined;
  const bothStarted = new Promise<void>((resolve) => {
    markBothStarted = resolve;
  });
  const startedIds = new Set<number>();
  const client = createMockSnapshotStore(
    [
      createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-main", 0)),
      createStoredRow(2, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, createPayload("revision-history", 0)),
    ],
    {
      beforeUpdate: (row) => {
        if (row?.id !== 1 && row?.id !== 2) return;
        startedIds.add(row.id);
        if (startedIds.size === 2) {
          markBothStarted?.();
        }
        return row.id === 1 ? primaryReleased : historyReleased;
      },
    },
  );

  const savePromise = savePlatformMerchantSnapshot(client, createPayload("revision-main", 0), {
    expectedRevision: "revision-main",
  });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      bothStarted,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("main snapshot writes did not start in parallel")), 500);
      }),
    ]);
    assert.deepEqual([...startedIds].sort(), [1, 2]);
  } finally {
    if (timeout) clearTimeout(timeout);
    releasePrimary?.();
    releaseHistory?.();
  }

  const result = await savePromise;
  assert.equal(result.error, null);
});

test("savePlatformMerchantSnapshot never writes when a required snapshot read fails", async () => {
  let updateCalls = 0;
  const client = createMockSnapshotStore(
    [
      createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-main", 0)),
      createStoredRow(2, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, createPayload("revision-history", 1)),
    ],
    {
      selectErrorBySlug: {
        [PLATFORM_MERCHANT_SNAPSHOT_SLUG]: "TypeError: fetch failed",
      },
      onUpdate: () => {
        updateCalls += 1;
      },
    },
  );

  const result = await savePlatformMerchantSnapshot(client, createPayload("revision-main", 1), {
    expectedRevision: "revision-main",
  });

  assert.equal(
    result.error,
    "platform_merchant_snapshot_primary_load_failed:TypeError: fetch failed",
  );
  assert.equal(updateCalls, 0);
  assert.equal(client.read(PLATFORM_MERCHANT_SNAPSHOT_SLUG)?.revision, "revision-main");
  assert.equal(client.read(PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG)?.revision, "revision-history");
});

test("savePlatformMerchantSnapshot rejects stale revisions without writing", async () => {
  const client = createMockSnapshotStore([
    createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-current", 0)),
  ]);

  const result = await savePlatformMerchantSnapshot(client, createPayload("revision-stale", 0), {
    expectedRevision: "revision-stale",
  });

  assert.equal(result.code, "conflict");
  assert.equal(result.error, "platform_merchant_snapshot_conflict");
  assert.equal(client.read(PLATFORM_MERCHANT_SNAPSHOT_SLUG)?.revision, "revision-current");
});

test("savePlatformMerchantSnapshot keeps existing merchants missing from incoming payload", async () => {
  const client = createMockSnapshotStore([
    createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayloadWithSite("revision-main", "10000000", "Alpha")),
  ]);

  const result = await savePlatformMerchantSnapshot(
    client,
    createPayloadWithSite("revision-main", "20000000", "Beta"),
    { expectedRevision: "revision-main" },
  );

  assert.equal(result.error, null);
  const saved = client.read(PLATFORM_MERCHANT_SNAPSHOT_SLUG);
  assert.ok(saved);
  assert.deepEqual(
    saved.snapshot.map((site) => site.id).sort(),
    ["10000000", "20000000"],
  );
});

test("savePlatformMerchantSnapshot updates legacy internal rows whose merchant id is not null", async () => {
  const client = createMockSnapshotStore([
    createLegacyInternalStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-main", 0)),
  ]);

  const result = await savePlatformMerchantSnapshot(client, createPayload("revision-main", 1), {
    expectedRevision: "revision-main",
  });

  assert.equal(result.error, null);
  const saved = await loadStoredPlatformMerchantSnapshot(client, { bypassCache: true });
  assert.ok(saved);
  assert.notEqual(saved.revision, "revision-main");
  assert.equal(saved.merchantConfigHistoryBySiteId["10000000"]?.length, 1);
});

test("loadStoredPlatformMerchantSnapshot can return lightweight current snapshot without history", async () => {
  const client = createMockSnapshotStore([
    createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, createPayload("revision-main", 3)),
    createStoredRow(2, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, createPayload("revision-history", 5)),
  ]);

  const lightweight = await loadStoredPlatformMerchantSnapshot(client, {
    bypassCache: true,
    includeHistory: false,
  });
  const full = await loadStoredPlatformMerchantSnapshot(client, { bypassCache: true });

  assert.ok(lightweight);
  assert.equal(lightweight.revision, "revision-main");
  assert.equal(lightweight.merchantConfigHistoryBySiteId["10000000"]?.length ?? 0, 0);
  assert.equal(full?.merchantConfigHistoryBySiteId["10000000"]?.length, 5);
});

test("authoritative snapshot loading never falls back to a stale backup", async () => {
  const missingPrimaryClient = createMockSnapshotStore([
    createStoredRow(
      2,
      PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG,
      createPayload("revision-backup", 0),
    ),
  ]);
  const missingPrimary = await loadAuthoritativeStoredPlatformMerchantSnapshot(
    missingPrimaryClient,
  );
  assert.equal(missingPrimary.payload, null);
  assert.equal(missingPrimary.error, "platform_merchant_snapshot_missing");

  const primaryClient = createMockSnapshotStore([
    createStoredRow(
      1,
      PLATFORM_MERCHANT_SNAPSHOT_SLUG,
      createPayload("revision-primary", 0),
    ),
  ]);
  const primary = await loadAuthoritativeStoredPlatformMerchantSnapshot(
    primaryClient,
  );
  assert.equal(primary.error, null);
  assert.equal(primary.payload?.revision, "revision-primary");
});

test("snapshot saves preserve exact existing timing on omission and accept explicit valid durations", assertSnapshotDurationSaves);

test("legacy snapshot path restricts advanced writes to the exact edit and never exports the scope", async () => {
  const previous = createPayload("before-merchant-edit");
  const original = { ...createDefaultMerchantBusinessCardDraft({}), id: "authorized-card", shareKey: "active-link",
    createdAt: "2026-04-01T00:00:00.000Z", imageUrl: "https://example.com/card.webp", targetUrl: "",
    contactIntroImageUrl: "https://example.com/intro.webp", contactIntroImageEffect: "fade" as const,
    showInChat: true, contactIntroImageEffectDurationMs: 2000 };
  previous.snapshot[0].businessCards = [original];
  const mock = createMockSnapshotStore([createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, previous)]);
  const incoming = createPayload(previous.revision);
  const edited = { ...original, contactIntroImageEffect: "lens-focus" as const, contactIntroImageEffectDurationMs: 5000 };
  const other = { ...edited, id: "other-card", shareKey: "other-link", showInChat: false };
  incoming.snapshot[0].businessCards = [edited, other];
  const introImageEffectEdit = { merchantId: "10000000", intent: {
    version: 2 as const, cardId: edited.id, createdAt: edited.createdAt, shareKey: edited.shareKey,
  } };
  const shadow = guardSnapshotCardIntroDurationsForWrite(incoming.snapshot, previous, { preserveOnly: true, introImageEffectEdit });
  assert.equal(shadow[0].businessCards?.[0]?.contactIntroImageEffect, "fade");
  assert.equal(shadow[0].businessCards?.[0]?.contactIntroImageEffectDurationMs, 2000);
  assert.equal(shadow[0].businessCards?.[1]?.contactIntroImageEffect, "none");

  const recreated = createPayload(previous.revision);
  recreated.snapshot[0].businessCards = [{ ...edited, createdAt: "2026-04-02T00:00:00.000Z" }];
  for (const [payload, options] of [
    [incoming, { introImageEffectEdit }],
    [incoming, { expectedRevision: previous.revision, introImageEffectEdit, requireAllWrites: true }],
    [recreated,
      { expectedRevision: previous.revision, introImageEffectEdit: { ...introImageEffectEdit,
        intent: { ...introImageEffectEdit.intent, createdAt: "2026-04-02T00:00:00.000Z" } } }],
  ] as const) {
    const invalid = await savePlatformMerchantSnapshot(mock, payload, options);
    assert.equal(invalid.code, "conflict");
    assert.equal(mock.read(PLATFORM_MERCHANT_SNAPSHOT_SLUG)?.revision, previous.revision);
  }

  const failedPrimary = createMockSnapshotStore([createStoredRow(1, PLATFORM_MERCHANT_SNAPSHOT_SLUG, previous)], {
    skipUpdate: (row) => row?.slug === PLATFORM_MERCHANT_SNAPSHOT_SLUG,
  });
  assert.deepEqual(await savePlatformMerchantSnapshot(failedPrimary, incoming, { expectedRevision: previous.revision, introImageEffectEdit }),
    { error: "platform_merchant_snapshot_intro_edit_unconfirmed" });
  assert.equal(failedPrimary.read(PLATFORM_MERCHANT_SNAPSHOT_SLUG)?.revision, previous.revision);

  const saved = await savePlatformMerchantSnapshot(mock, incoming, { expectedRevision: previous.revision, introImageEffectEdit });
  assert.equal(saved.error, null);
  for (const slug of [PLATFORM_MERCHANT_SNAPSHOT_SLUG, PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG,
    PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG, PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG]) {
    const stored = mock.read(slug);
    assert.deepEqual(stored?.snapshot[0].businessCards?.map((card) => [card.contactIntroImageEffect, card.contactIntroImageEffectDurationMs]),
      [["lens-focus", 5000], ["none", undefined]]);
    assert.equal(stored?.snapshot[0].chatBusinessCard?.contactIntroImageEffectDurationMs, 5000);
    assert.doesNotMatch(JSON.stringify(stored), /introImageEffectEdit|explicitExpandedEdit/);
  }
});
