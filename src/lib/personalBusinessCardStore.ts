import { normalizeMerchantBusinessCards, type MerchantBusinessCardAsset } from "@/lib/merchantBusinessCards";
import { resolveMerchantBusinessCardIntroImageFieldsForWrite } from "@/lib/merchantBusinessCardIntroImageEffect";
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
): MerchantBusinessCardAsset[] {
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
  return cards.map((card) => {
    const stored = storedById.get(card.id);
    // Both sides must identify the same single card within the verified
    // account. Never inherit when an id is ambiguous or a link is replaced.
    const previous = stored && incomingCountById.get(card.id) === 1 &&
      stored.createdAt === card.createdAt && stored.shareKey === card.shareKey
      ? toIntro(stored)
      : null;
    const { effect, durationMs } = resolveMerchantBusinessCardIntroImageFieldsForWrite(toIntro(card), previous);
    const resolvedEffect = effect ?? "none";
    if (resolvedEffect === card.contactIntroImageEffect && durationMs === card.contactIntroImageEffectDurationMs) return card;
    const resolved = { ...card, contactIntroImageEffect: resolvedEffect };
    if (durationMs === undefined) delete resolved.contactIntroImageEffectDurationMs;
    else resolved.contactIntroImageEffectDurationMs = durationMs;
    return resolved;
  });
}

export async function loadStoredPersonalBusinessCards(
  supabase: PersonalBusinessCardStoreClient,
  accountId: string,
): Promise<StoredPersonalBusinessCards | null> {
  const normalizedAccountId = normalizeAccountId(accountId);
  if (!normalizedAccountId) return null;
  const slug = buildPersonalBusinessCardSlug(normalizedAccountId);

  const initialQuery = await supabase
    .from("pages")
    .select("blocks,updated_at")
    .is("merchant_id", null)
    .eq("slug", slug)
    .limit(1)
    .maybeSingle();

  let data = initialQuery.data as { blocks?: unknown; updated_at?: unknown } | null;
  let error = initialQuery.error;

  if (error) {
    const message = toErrorMessage(error);
    if (isMissingMerchantIdColumn(message)) {
      const bySlug = await supabase.from("pages").select("blocks,updated_at").eq("slug", slug).limit(1).maybeSingle();
      data = bySlug.data as { blocks?: unknown; updated_at?: unknown } | null;
      error = bySlug.error;
    } else if (isMissingSlugColumn(message)) {
      throw buildPersonalBusinessCardLoadError(error);
    } else {
      throw buildPersonalBusinessCardLoadError(error);
    }
  }

  if (error) throw buildPersonalBusinessCardLoadError(error);
  const cards = readCardsFromBlocks(data?.blocks);
  return {
    accountId: normalizedAccountId,
    cards,
    updatedAt: typeof data?.updated_at === "string" ? data.updated_at.trim() : null,
  };
}

export async function saveStoredPersonalBusinessCards(
  supabase: PersonalBusinessCardStoreClient,
  input: {
    accountId: string;
    cards: MerchantBusinessCardAsset[];
    updatedAt?: string | null;
  },
): Promise<{ error: string | null; cards?: MerchantBusinessCardAsset[] }> {
  const normalizedAccountId = normalizeAccountId(input.accountId);
  if (!normalizedAccountId) return { error: "invalid_account_id" };
  const slug = buildPersonalBusinessCardSlug(normalizedAccountId);
  const incomingCards = normalizeMerchantBusinessCards(input.cards);
  const updatedAt = normalizeText(input.updatedAt) || new Date().toISOString();
  const beforeCards = (await loadStoredPersonalBusinessCards(supabase, normalizedAccountId))?.cards ?? null;
  const normalizedCards = resolvePersonalBusinessCardIntroFieldsForWrite(incomingCards, beforeCards);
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

  const existing = await queryExisting();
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
  if (!first.error) return { error: null, cards: normalizedCards };
  if (!isMissingUpdatedAtColumn(first.error)) return { error: first.error };
  const fallback = await updatePayload({ blocks });
  return fallback.error ? { error: fallback.error } : { error: null, cards: normalizedCards };
}
