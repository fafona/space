import { normalizeMerchantBusinessCards, type MerchantBusinessCardAsset } from "@/lib/merchantBusinessCards";
import {
  MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED,
  matchesMerchantBusinessCardIntroImageEditIntent,
  resolveMerchantBusinessCardIntroImageFieldsForWrite,
  type MerchantBusinessCardIntroImageEditIntent,
} from "@/lib/merchantBusinessCardIntroImageEffect";
import { saveMerchantSnapshotHistory } from "@/lib/merchantSnapshotHistoryStore";

const PERSONAL_BUSINESS_CARD_SLUG_PREFIX = "__personal_business_cards__:";
const PERSONAL_BUSINESS_CARD_HISTORY_SLUG_PREFIX = "__personal_business_cards_history__:";
const PERSONAL_BUSINESS_CARD_HISTORY_BACKUP_SLUG_PREFIX = "__personal_business_cards_history_backup__:";

export type PersonalBusinessCardStoreClient = {
  from: (table: string) => {
    select: (columns: string) => {
      is: (column: string, value: null) => {
        eq: (column: string, value: string) => {
          limit: (count: number) => {
            maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
          };
        };
      };
      eq: (column: string, value: string) => {
        limit: (count: number) => {
          maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
        };
      };
    };
    update: (body: Record<string, unknown>) => {
      eq: (column: string, value: string | number | null) => Promise<{ error: unknown }>;
    };
    insert: (body: Record<string, unknown>) => Promise<{ error: unknown }>;
  };
};

export type StoredPersonalBusinessCards = {
  accountId: string;
  cards: MerchantBusinessCardAsset[];
  updatedAt: string | null;
};

export type PersonalBusinessCardIntroImageEditAcknowledgment = MerchantBusinessCardIntroImageEditIntent & {
  effect: MerchantBusinessCardAsset["contactIntroImageEffect"];
  durationMs: number | null;
};

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeAccountId(value: unknown) {
  const normalized = normalizeText(value);
  return /^\d{8}$/.test(normalized) ? normalized : "";
}

function toErrorMessage(input: unknown) {
  if (!input || typeof input !== "object") return "unknown_error";
  const message = (input as { message?: unknown }).message;
  return typeof message === "string" && message.trim() ? message.trim() : "unknown_error";
}

function buildPersonalBusinessCardLoadError(input: unknown) {
  return new Error(`personal_business_cards_load_failed:${toErrorMessage(input)}`);
}

function isMissingSlugColumn(message: string) {
  return (
    /column\s+pages\.slug\s+does\s+not\s+exist/i.test(message) ||
    /could not find the ['"]slug['"] column of ['"]pages['"] in the schema cache/i.test(message)
  );
}

function isMissingMerchantIdColumn(message: string) {
  return (
    /column\s+pages\.merchant_id\s+does\s+not\s+exist/i.test(message) ||
    /could not find the ['"]merchant_id['"] column of ['"]pages['"] in the schema cache/i.test(message)
  );
}

function isMissingUpdatedAtColumn(message: string) {
  return (
    /column\s+pages\.updated_at\s+does\s+not\s+exist/i.test(message) ||
    /could not find the ['"]updated_at['"] column of ['"]pages['"] in the schema cache/i.test(message)
  );
}

function buildPersonalBusinessCardSlug(accountId: string) {
  return `${PERSONAL_BUSINESS_CARD_SLUG_PREFIX}${accountId}`;
}

function buildPersonalBusinessCardHistorySlug(accountId: string) {
  return `${PERSONAL_BUSINESS_CARD_HISTORY_SLUG_PREFIX}${accountId}`;
}

function buildPersonalBusinessCardHistoryBackupSlug(accountId: string) {
  return `${PERSONAL_BUSINESS_CARD_HISTORY_BACKUP_SLUG_PREFIX}${accountId}`;
}

function readCardsFromBlocks(value: unknown) {
  if (Array.isArray(value)) return normalizeMerchantBusinessCards(value);
  if (!value || typeof value !== "object") return [];
  const record = value as { cards?: unknown };
  return normalizeMerchantBusinessCards(record.cards);
}

function resolvePersonalBusinessCardIntroFieldsForWrite(
  cards: MerchantBusinessCardAsset[],
  storedCards: MerchantBusinessCardAsset[] | null,
  introImageEffectEdit: MerchantBusinessCardIntroImageEditIntent | null | undefined,
) {
  const storedById = new Map<string, MerchantBusinessCardAsset | null>();
  const incomingCountById = new Map<string, number>();
  for (const card of storedCards ?? []) {
    storedById.set(card.id, storedById.has(card.id) ? null : card);
  }
  for (const card of cards) {
    incomingCountById.set(card.id, (incomingCountById.get(card.id) ?? 0) + 1);
  }
  const toIntro = (card: MerchantBusinessCardAsset) => ({
    imageUrl: card.contactIntroImageUrl,
    videoUrl: card.contactIntroVideoUrl,
    effect: card.contactIntroImageEffect,
    durationMs: card.contactIntroImageEffectDurationMs,
  });
  let applied: PersonalBusinessCardIntroImageEditAcknowledgment | undefined;
  const resolvedCards = cards.map((card) => {
    const stored = storedById.get(card.id);
    const uniqueIncomingCard = incomingCountById.get(card.id) === 1;
    // Both sides must identify the same single card within the verified
    // account. Never inherit when an id is ambiguous or a link is replaced.
    const previous = stored && uniqueIncomingCard &&
      stored.createdAt === card.createdAt && stored.shareKey === card.shareKey
      ? toIntro(stored)
      : null;
    // The verified account may create a new card; an ambiguous or changed
    // stored identity must not grant the new edit semantics to its replacement.
    const explicitExpandedEdit = uniqueIncomingCard && (!storedById.has(card.id) || previous !== null) &&
      Boolean(introImageEffectEdit && matchesMerchantBusinessCardIntroImageEditIntent(introImageEffectEdit, card));
    const { effect, durationMs } = resolveMerchantBusinessCardIntroImageFieldsForWrite(toIntro(card), previous, { explicitExpandedEdit });
    const resolvedEffect = effect ?? "none";
    if (introImageEffectEdit && explicitExpandedEdit && MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED &&
        resolvedEffect === card.contactIntroImageEffect && durationMs === card.contactIntroImageEffectDurationMs) {
      applied = { ...introImageEffectEdit, effect: resolvedEffect, durationMs: durationMs ?? null };
    }
    if (resolvedEffect === card.contactIntroImageEffect && durationMs === card.contactIntroImageEffectDurationMs) return card;
    const resolved = { ...card, contactIntroImageEffect: resolvedEffect };
    if (durationMs === undefined) delete resolved.contactIntroImageEffectDurationMs;
    else resolved.contactIntroImageEffectDurationMs = durationMs;
    return resolved;
  });
  return { resolvedCards, applied: applied as PersonalBusinessCardIntroImageEditAcknowledgment | undefined };
}

async function readStoredPersonalBusinessCards(
  supabase: PersonalBusinessCardStoreClient,
  accountId: string,
  requireUnique: boolean,
): Promise<{ stored: StoredPersonalBusinessCards; rowId: string | number | null; supportsMerchantId: boolean } | null> {
  const normalizedAccountId = normalizeAccountId(accountId);
  if (!normalizedAccountId) return null;
  const slug = buildPersonalBusinessCardSlug(normalizedAccountId);
  const columns = requireUnique ? "id,blocks,updated_at" : "blocks,updated_at";
  const limit = requireUnique ? 2 : 1;

  const initialQuery = await supabase
    .from("pages")
    .select(columns)
    .is("merchant_id", null)
    .eq("slug", slug)
    .limit(limit)
    .maybeSingle();

  let data = initialQuery.data as { id?: unknown; blocks?: unknown; updated_at?: unknown } | null;
  let error = initialQuery.error;
  let supportsMerchantId = true;

  if (error) {
    const message = toErrorMessage(error);
    if (isMissingMerchantIdColumn(message)) {
      const bySlug = await supabase.from("pages").select(columns).eq("slug", slug).limit(limit).maybeSingle();
      data = bySlug.data as typeof data;
      error = bySlug.error;
      supportsMerchantId = false;
    } else if (isMissingSlugColumn(message)) {
      throw buildPersonalBusinessCardLoadError(error);
    } else {
      throw buildPersonalBusinessCardLoadError(error);
    }
  }

  if (error) throw buildPersonalBusinessCardLoadError(error);
  const rowId = data?.id;
  const validRowId = (typeof rowId === "string" && rowId.trim() !== "") || (typeof rowId === "number" && Number.isSafeInteger(rowId));
  if (requireUnique && data && !validRowId) {
    throw new Error("personal_business_cards_load_failed:invalid_row_identity");
  }
  const cards = readCardsFromBlocks(data?.blocks);
  return {
    stored: {
      accountId: normalizedAccountId,
      cards,
      updatedAt: typeof data?.updated_at === "string" ? data.updated_at.trim() : null,
    },
    rowId: validRowId ? rowId as string | number : null,
    supportsMerchantId,
  };
}

export async function loadStoredPersonalBusinessCards(
  supabase: PersonalBusinessCardStoreClient,
  accountId: string,
): Promise<StoredPersonalBusinessCards | null> {
  return (await readStoredPersonalBusinessCards(supabase, accountId, false))?.stored ?? null;
}

export async function saveStoredPersonalBusinessCards(
  supabase: PersonalBusinessCardStoreClient,
  input: {
    accountId: string;
    cards: MerchantBusinessCardAsset[];
    updatedAt?: string | null;
    introImageEffectEdit?: MerchantBusinessCardIntroImageEditIntent | null;
  },
): Promise<{ error: string | null; code?: "conflict"; cards?: MerchantBusinessCardAsset[]; introImageEffectEditApplied?: PersonalBusinessCardIntroImageEditAcknowledgment }> {
  const normalizedAccountId = normalizeAccountId(input.accountId);
  if (!normalizedAccountId) return { error: "invalid_account_id" };
  const slug = buildPersonalBusinessCardSlug(normalizedAccountId);
  const incomingCards = normalizeMerchantBusinessCards(input.cards);
  const updatedAt = normalizeText(input.updatedAt) || new Date().toISOString();
  // For a versioned edit, prove a unique account row before history writes and
  // bind the later update to that very row rather than looking up a second id.
  const marked = Boolean(input.introImageEffectEdit);
  const previous = await readStoredPersonalBusinessCards(supabase, normalizedAccountId, marked);
  const beforeCards = previous?.stored.cards ?? null;
  const { resolvedCards: normalizedCards, applied } = resolvePersonalBusinessCardIntroFieldsForWrite(incomingCards, beforeCards, input.introImageEffectEdit);
  if (marked && !applied) return { error: "personal_business_cards_intro_edit_conflict", code: "conflict" };
  const blocks = {
    type: "personal_business_cards",
    version: 1,
    cards: normalizedCards,
  };
  const basePayload = {
    blocks,
    updated_at: updatedAt,
  };
  const history = await saveMerchantSnapshotHistory(supabase, {
    siteId: normalizedAccountId,
    slug: buildPersonalBusinessCardHistorySlug(normalizedAccountId),
    backupSlug: buildPersonalBusinessCardHistoryBackupSlug(normalizedAccountId),
    source: "personal-business-cards",
    before: beforeCards,
    after: normalizedCards,
    at: updatedAt,
    maxEntries: 20,
    merchantId: null,
  });
  if (history.error) return { error: `personal_business_cards_history_save_failed:${history.error}` };

  const queryExisting = async () => {
    const scoped = await supabase
      .from("pages")
      .select("id")
      .is("merchant_id", null)
      .eq("slug", slug)
      .limit(1)
      .maybeSingle();
    if (!scoped.error) {
      return {
        record: (scoped.data ?? null) as { id?: string | number | null } | null,
        supportsSlug: true,
        supportsMerchantId: true,
      };
    }

    const scopedMessage = toErrorMessage(scoped.error);
    if (isMissingMerchantIdColumn(scopedMessage)) {
      const bySlug = await supabase.from("pages").select("id").eq("slug", slug).limit(1).maybeSingle();
      if (!bySlug.error) {
        return {
          record: (bySlug.data ?? null) as { id?: string | number | null } | null,
          supportsSlug: true,
          supportsMerchantId: false,
        };
      }
      return { error: toErrorMessage(bySlug.error) };
    }

    if (isMissingSlugColumn(scopedMessage)) {
      return { error: "pages_slug_column_missing" };
    }

    return { error: scopedMessage };
  };

  const existing = marked && previous ? {
    record: previous.rowId === null ? null : { id: previous.rowId },
    supportsSlug: true,
    supportsMerchantId: previous.supportsMerchantId,
  } : await queryExisting();
  if ("error" in existing && existing.error) {
    return { error: existing.error };
  }

  const updatePayload = async (body: Record<string, unknown>) => {
    const recordId = existing.record?.id;
    if (recordId !== undefined && recordId !== null) {
      const updated = await supabase.from("pages").update(body).eq("id", recordId);
      return updated.error ? { error: toErrorMessage(updated.error) } : { error: null };
    }

    if (existing.supportsSlug) {
      const inserted = await supabase.from("pages").insert({
        ...body,
        slug,
        ...(existing.supportsMerchantId ? { merchant_id: null } : {}),
      });
      return inserted.error ? { error: toErrorMessage(inserted.error) } : { error: null };
    }

    return { error: "pages_slug_column_missing" };
  };

  const first = await updatePayload(basePayload);
  if (first.error) {
    if (!isMissingUpdatedAtColumn(first.error)) return { error: first.error };
    const fallback = await updatePayload({ blocks });
    if (fallback.error) return { error: fallback.error };
  }
  if (!applied) return { error: null, cards: normalizedCards };

  const confirmed = await readStoredPersonalBusinessCards(supabase, normalizedAccountId, true);
  const matched = confirmed?.stored.cards.filter((card) => card.id === applied.cardId) ?? [];
  if (!confirmed || confirmed.rowId === null || (previous?.rowId != null && previous.rowId !== confirmed.rowId) ||
      matched.length !== 1 || !matchesMerchantBusinessCardIntroImageEditIntent(applied, matched[0]) ||
      matched[0].contactIntroImageEffect !== applied.effect || (matched[0].contactIntroImageEffectDurationMs ?? null) !== applied.durationMs) {
    return { error: "personal_business_cards_intro_edit_unconfirmed" };
  }
  return { error: null, cards: confirmed.stored.cards, introImageEffectEditApplied: applied };
}
