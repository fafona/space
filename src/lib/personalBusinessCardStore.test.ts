import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultMerchantBusinessCardDraft, type MerchantBusinessCardAsset } from "./merchantBusinessCards";
import {
  loadStoredPersonalBusinessCards,
  saveStoredPersonalBusinessCards,
  type PersonalBusinessCardStoreClient,
} from "./personalBusinessCardStore";

type QueryResult = { data: unknown; error: unknown };

function createLoadClient(input: {
  scoped: QueryResult;
  fallback?: QueryResult;
}) {
  const maybeSingle = (result: QueryResult) => async () => result;
  return {
    from: () => ({
      select: () => ({
        is: () => ({
          eq: () => ({
            limit: () => ({ maybeSingle: maybeSingle(input.scoped) }),
          }),
        }),
        eq: () => ({
          limit: () => ({ maybeSingle: maybeSingle(input.fallback ?? input.scoped) }),
        }),
      }),
    }),
  } as unknown as PersonalBusinessCardStoreClient;
}

test("personal business card storage distinguishes an empty record from a read failure", async () => {
  const empty = await loadStoredPersonalBusinessCards(
    createLoadClient({ scoped: { data: null, error: null } }),
    "10000001",
  );

  assert.deepEqual(empty, {
    accountId: "10000001",
    cards: [],
    updatedAt: null,
  });

  await assert.rejects(
    loadStoredPersonalBusinessCards(
      createLoadClient({ scoped: { data: null, error: { message: "database timeout" } } }),
      "10000001",
    ),
    /personal_business_cards_load_failed:database timeout/,
  );
});

test("personal business card storage reads and normalizes saved cards", async () => {
  const draft = createDefaultMerchantBusinessCardDraft({
    merchantName: "Personal card",
    domainPrefix: "10000001",
  });
  const stored = await loadStoredPersonalBusinessCards(
    createLoadClient({
      scoped: {
        data: {
          blocks: {
            cards: [
              {
                ...draft,
                id: "card-1",
                createdAt: "2026-07-18T00:00:00.000Z",
                imageUrl: "https://faolla.com/card.png",
                targetUrl: "https://faolla.com/u/10000001",
              },
            ],
          },
          updated_at: "2026-07-18T01:00:00.000Z",
        },
        error: null,
      },
    }),
    "10000001",
  );

  assert.equal(stored?.cards.length, 1);
  assert.equal(stored?.cards[0]?.id, "card-1");
  assert.equal(stored?.updatedAt, "2026-07-18T01:00:00.000Z");
});

test("personal business card storage supports schemas without merchant_id", async () => {
  const stored = await loadStoredPersonalBusinessCards(
    createLoadClient({
      scoped: {
        data: null,
        error: { message: "column pages.merchant_id does not exist" },
      },
      fallback: {
        data: { blocks: { cards: [] }, updated_at: null },
        error: null,
      },
    }),
    "10000001",
  );

  assert.equal(stored?.accountId, "10000001");
  assert.deepEqual(stored?.cards, []);
});

test("enabled personal card writes save explicit presets and carry old-client omissions only for the same card and intro", async () => {
  const accountId = "10000001";
  const primarySlug = `__personal_business_cards__:${accountId}`;
  const historySlug = `__personal_business_cards_history__:${accountId}`;
  const historyBackupSlug = `__personal_business_cards_history_backup__:${accountId}`;
  const otherSlug = "__personal_business_cards__:10000002";
  const createCard = (id: string, patch: Partial<MerchantBusinessCardAsset> = {}): MerchantBusinessCardAsset => ({
    ...createDefaultMerchantBusinessCardDraft({ merchantName: "Personal card" }),
    id,
    createdAt: "2026-07-18T00:00:00.000Z",
    imageUrl: "https://faolla.com/card.png",
    targetUrl: "https://faolla.com/u/10000001",
    shareKey: `test-${id}`,
    contactIntroImageUrl: "https://faolla.com/intro.webp",
    contactIntroImageEffect: "zoom",
    ...patch,
  });
  const retained = [
    "same", "choose", "default", "other-effect", "other-image", "other-image-new-duration",
    "replacement", "new-link", "video", "static", "ambiguous",
  ];
  const primaryCards = retained.map((id) => createCard(id, { contactIntroImageEffectDurationMs: 2000 }));
  primaryCards.push(createCard("ambiguous", { contactIntroImageEffectDurationMs: 2500 }));
  for (const id of ["expanded-hidden", "expanded-downgrade", "expanded-recreated", "expanded-relinked", "expanded-replaced-image"]) {
    primaryCards.push(createCard(id, { contactIntroImageEffect: "lens-focus", contactIntroImageEffectDurationMs: 5000 }));
  }
  primaryCards.push(createCard("legacy-long", { contactIntroImageEffectDurationMs: 5000 }));
  const rows: Array<Record<string, unknown>> = [
    { id: "local", slug: primarySlug, merchant_id: null, blocks: { cards: primaryCards } },
    { id: "other", slug: otherSlug, merchant_id: null, blocks: {
      cards: [createCard("other-account", { contactIntroImageEffect: "lens-focus", contactIntroImageEffectDurationMs: 5000 })],
    } },
  ];
  let ignorePrimaryUpdate = false;
  const query = () => {
    const filters = new Map<string, unknown>();
    const builder = {
      eq(field: string, value: unknown) {
        filters.set(field, value);
        return builder;
      },
      is(field: string, value: null) {
        return builder.eq(field, value);
      },
      limit(count: number) {
        const matches = rows.filter((row) => [...filters].every(([field, value]) => row[field] === value)).slice(0, count);
        return Object.assign(Promise.resolve({ data: matches, error: null }), {
          maybeSingle: async () => matches.length > 1
            ? { data: null, error: { message: "expected at most one row" } }
            : { data: matches[0] ?? null, error: null },
        });
      },
    };
    return builder;
  };
  const client: PersonalBusinessCardStoreClient = {
    from: (table) => {
      assert.equal(table, "pages");
      return {
        select: query,
        update: (body) => ({
          async eq(field, id) {
            const row = rows.find((item) => item[field] === id);
            assert.ok([primarySlug, historySlug, historyBackupSlug].includes(String(row?.slug)));
            if (!ignorePrimaryUpdate || row?.slug !== primarySlug) Object.assign(row!, structuredClone(body));
            return { error: null };
          },
        }),
        async insert(body) {
          assert.ok(body.slug === historySlug || body.slug === historyBackupSlug);
          rows.push(structuredClone(body));
          return { error: null };
        },
      };
    },
  };
  const requested = (id: string, patch: Partial<MerchantBusinessCardAsset> = {}) =>
    createCard(id, { contactIntroImageEffectDurationMs: 1500, ...patch });
  const result = await saveStoredPersonalBusinessCards(client, {
    accountId,
    cards: [
      createCard("same", { name: "Unrelated edit" }),
      requested("choose"),
      requested("default", { contactIntroImageEffectDurationMs: 1000 }),
      requested("new"),
      createCard("other-account"),
      createCard("other-effect", { contactIntroImageEffect: "fade" }),
      createCard("other-image", { contactIntroImageUrl: "https://faolla.com/intro-new.webp" }),
      requested("other-image-new-duration", { contactIntroImageUrl: "https://faolla.com/intro-new.webp" }),
      createCard("replacement", { createdAt: "2026-07-19T00:00:00.000Z" }),
      createCard("new-link", { shareKey: "replacement-link" }),
      requested("video", { contactIntroVideoUrl: "https://faolla.com/intro.mp4" }),
      requested("static", { contactIntroImageEffect: "none" }),
      createCard("ambiguous"),
      requested("invalid", { contactIntroImageEffectDurationMs: 1999 }),
      createCard("expanded-hidden", { contactIntroImageEffect: "none" }),
      requested("expanded-downgrade", { contactIntroImageEffect: "fade", contactIntroImageEffectDurationMs: 3000 }),
      requested("legacy-long", { contactIntroImageEffectDurationMs: 3000 }),
      createCard("expanded-recreated", { contactIntroImageEffect: "none", createdAt: "2026-07-19T00:00:00.000Z" }),
      createCard("expanded-relinked", { contactIntroImageEffect: "none", shareKey: "replacement-link" }),
      createCard("expanded-replaced-image", { contactIntroImageEffect: "none", contactIntroImageUrl: "https://faolla.com/intro-new.webp" }),
      requested("novel-expanded", { contactIntroImageEffect: "lens-focus", contactIntroImageEffectDurationMs: 5000 }),
      requested("novel-long", { contactIntroImageEffectDurationMs: 5000 }),
    ],
  });
  assert.equal(result.error, null);
  assert.equal(result.cards?.[0]?.name, "Unrelated edit");
  assert.deepEqual(
    result.cards?.filter((card) => Object.hasOwn(card, "contactIntroImageEffectDurationMs"))
      .map((card) => [card.id, card.contactIntroImageEffectDurationMs]),
    [["same", 2000], ["choose", 1500], ["default", 1000], ["new", 1500], ["other-image-new-duration", 1500],
      ["expanded-hidden", 5000], ["expanded-downgrade", 5000], ["legacy-long", 5000]],
  );
  assert.deepEqual(result.cards?.slice(-8).map((card) => [card.id, card.contactIntroImageEffect]), [
    ["expanded-hidden", "lens-focus"], ["expanded-downgrade", "lens-focus"], ["legacy-long", "zoom"],
    ["expanded-recreated", "none"], ["expanded-relinked", "none"], ["expanded-replaced-image", "none"],
    ["novel-expanded", "none"], ["novel-long", "zoom"],
  ]);
  assert.equal(result.cards?.find((card) => card.id === "other-account")?.contactIntroImageEffect, "zoom");
  const bySlug = (slug: string) => rows.find((row) => row.slug === slug)?.blocks;
  assert.deepEqual(bySlug(primarySlug), { type: "personal_business_cards", version: 1, cards: result.cards });
  for (const slug of [historySlug, historyBackupSlug]) {
    const blocks = bySlug(slug) as { entries: Array<{ after: unknown }> };
    assert.deepEqual(blocks.entries[0]?.after, result.cards);
  }
  assert.deepEqual(bySlug(otherSlug), {
    cards: [createCard("other-account", { contactIntroImageEffect: "lens-focus", contactIntroImageEffectDurationMs: 5000 })],
  });

  const saved = result.cards ?? [];
  const getCard = (cards: MerchantBusinessCardAsset[] | undefined, id: string) => cards?.find((card) => card.id === id);
  const marker = (card: MerchantBusinessCardAsset) => ({
    version: 2 as const,
    cardId: card.id,
    createdAt: card.createdAt,
    shareKey: card.shareKey ?? "",
  });
  const selected = getCard(saved, "expanded-hidden");
  assert.ok(selected);
  const disabled = await saveStoredPersonalBusinessCards(client, {
    accountId,
    cards: saved.map((card) => card.id === selected.id
      ? { ...card, contactIntroImageEffect: "none" }
      : card.id === "choose" ? { ...card, contactIntroImageEffect: "light-sweep", contactIntroImageEffectDurationMs: 5000 } : card),
    introImageEffectEdit: marker(selected),
  });
  assert.equal(disabled.error, null);
  assert.equal(getCard(disabled.cards, selected.id)?.contactIntroImageEffect, "none");
  assert.equal(getCard(disabled.cards, selected.id)?.contactIntroImageEffectDurationMs, undefined);
  assert.deepEqual(disabled.introImageEffectEditApplied, { ...marker(selected), effect: "none", durationMs: null });
  assert.equal(getCard(disabled.cards, "choose")?.contactIntroImageEffect, "zoom");
  assert.equal(getCard(disabled.cards, "choose")?.contactIntroImageEffectDurationMs, 1500);

  const unlinked = createCard("new-unlinked", { shareKey: undefined, contactIntroImageEffect: "light-sweep", contactIntroImageEffectDurationMs: 5000 });
  const created = await saveStoredPersonalBusinessCards(client, {
    accountId,
    cards: [...(disabled.cards ?? []), unlinked],
    introImageEffectEdit: marker(unlinked),
  });
  assert.equal(created.error, null);
  assert.equal(getCard(created.cards, unlinked.id)?.contactIntroImageEffect, "light-sweep");
  assert.equal(getCard(created.cards, unlinked.id)?.contactIntroImageEffectDurationMs, 5000);
  assert.deepEqual(created.introImageEffectEditApplied, { ...marker(unlinked), effect: "light-sweep", durationMs: 5000 });
  assert.deepEqual(bySlug(primarySlug), { type: "personal_business_cards", version: 1, cards: created.cards });
  assert.doesNotMatch(JSON.stringify(rows), /introImageEffectEdit/);

  ignorePrimaryUpdate = true;
  const unconfirmed = await saveStoredPersonalBusinessCards(client, {
    accountId,
    cards: (created.cards ?? []).map((card) => card.id === unlinked.id ? { ...card, contactIntroImageEffect: "none" } : card),
    introImageEffectEdit: marker(unlinked),
  });
  assert.equal(unconfirmed.error, "personal_business_cards_intro_edit_unconfirmed");
  assert.equal(unconfirmed.introImageEffectEditApplied, undefined);
  ignorePrimaryUpdate = false;

  const replaced = { ...selected, createdAt: "2026-07-20T00:00:00.000Z", contactIntroImageEffect: "light-sweep" as const, contactIntroImageEffectDurationMs: 5000 };
  const beforeWrongIdentity = structuredClone(rows);
  const wrongIdentity = await saveStoredPersonalBusinessCards(client, {
    accountId,
    cards: (created.cards ?? []).map((card) => card.id === selected.id ? replaced : card),
    introImageEffectEdit: marker(replaced),
  });
  assert.equal(wrongIdentity.code, "conflict");
  assert.equal(wrongIdentity.introImageEffectEditApplied, undefined);
  assert.deepEqual(rows, beforeWrongIdentity);

  const duplicated = await saveStoredPersonalBusinessCards(client, {
    accountId,
    cards: [...(created.cards ?? []).filter((card) => card.id !== unlinked.id), unlinked, unlinked],
    introImageEffectEdit: marker(unlinked),
  });
  assert.equal(duplicated.code, "conflict");
  assert.equal(duplicated.introImageEffectEditApplied, undefined);
  assert.deepEqual(rows, beforeWrongIdentity);

  rows.push({ id: "ambiguous-account", slug: primarySlug, merchant_id: null, blocks: { cards: [] } });
  const before = structuredClone(rows);
  await assert.rejects(saveStoredPersonalBusinessCards(client, {
    accountId, cards: [unlinked], introImageEffectEdit: marker(unlinked),
  }), /personal_business_cards_load_failed:expected at most one row/);
  assert.deepEqual(rows, before);
});
