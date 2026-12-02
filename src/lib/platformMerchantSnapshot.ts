import type { Block, MerchantListPublishedSite } from "@/data/homeBlocks";
import { normalizeMerchantBusinessCards, resolveMerchantBusinessCardForChatDisplay, type MerchantBusinessCardAsset } from "@/lib/merchantBusinessCards";
import {
  matchesMerchantBusinessCardIntroImageEditIntent,
  resolveMerchantBusinessCardIntroImageFieldsForWrite,
  type MerchantBusinessCardIntroImageEditIntent,
} from "@/lib/merchantBusinessCardIntroImageEffect";
import {
  MERCHANT_INDUSTRY_OPTIONS,
  MERCHANT_SORT_RULES,
  createDefaultMerchantContactVisibility,
  createDefaultMerchantSortConfig,
  normalizeMerchantPermissionConfig,
  type MerchantConfigHistoryEntry,
  type MerchantConfigSnapshot,
  type MerchantIndustry,
  type MerchantSortConfig,
  type MerchantSortRule,
  type PlatformState,
  type Site,
  type SiteStatus,
  type SiteLocation,
} from "@/data/platformControlStore";

export const PLATFORM_MERCHANT_SNAPSHOT_SLUG = "__platform_merchant_snapshot__";
export const PLATFORM_MERCHANT_SNAPSHOT_BACKUP_SLUG = "__platform_merchant_snapshot_backup__";
export const PLATFORM_MERCHANT_SNAPSHOT_HISTORY_SLUG = "__platform_merchant_snapshot_history__";
export const PLATFORM_MERCHANT_SNAPSHOT_HISTORY_BACKUP_SLUG = "__platform_merchant_snapshot_history_backup__";
const PLATFORM_MERCHANT_SNAPSHOT_BLOCK_ID = "__platform_merchant_snapshot__";
const PLATFORM_MERCHANT_SNAPSHOT_VERSION = 1;

export type PlatformMerchantSnapshotPayload = {
  revision: string;
  snapshot: MerchantListPublishedSite[];
  defaultSortRule: MerchantSortRule;
  merchantConfigHistoryBySiteId: Record<string, MerchantConfigHistoryEntry[]>;
};

type SnapshotCardFields = Pick<MerchantListPublishedSite, "id" | "businessCards" | "chatBusinessCard">;

/** A request-scoped edit, never part of a snapshot or an exported backup. */
export type ScopedSnapshotCardIntroImageEdit = Readonly<{
  merchantId: string;
  intent: Readonly<MerchantBusinessCardIntroImageEditIntent>;
}>;

export function isSnapshotCardIntroImageEditApplicable(
  incoming: readonly SnapshotCardFields[],
  previous: readonly SnapshotCardFields[],
  edit: ScopedSnapshotCardIntroImageEdit,
): boolean {
  const { merchantId, intent } = edit;
  const incomingSites = incoming.filter((site) => site.id === merchantId);
  if (incomingSites.length !== 1) return false;
  const submitted = incomingSites[0].businessCards?.filter(({ id }) => id === intent.cardId) ?? [];
  if (submitted.length !== 1 || !matchesMerchantBusinessCardIntroImageEditIntent(intent, submitted[0])) return false;

  const previousSites = previous.filter((site) => site.id === merchantId);
  if (previousSites.length > 1) return false;
  const stored = previousSites[0]?.businessCards?.filter(({ id }) => id === intent.cardId) ?? [];
  if (stored.length > 0) {
    return stored.length === 1 && matchesMerchantBusinessCardIntroImageEditIntent(intent, stored[0]);
  }
  const previousChatCard = previousSites[0]?.chatBusinessCard;
  return previousChatCard?.id !== intent.cardId || matchesMerchantBusinessCardIntroImageEditIntent(intent, previousChatCard);
}

/** Match only persisted card identity and media inside the same merchant. */
export function guardSnapshotCardIntroDurationsForWrite<T extends SnapshotCardFields>(
  incoming: T[],
  existing: PlatformMerchantSnapshotPayload | null | undefined,
  { preserveOnly = false, introImageEffectEdit }: {
    preserveOnly?: boolean;
    introImageEffectEdit?: ScopedSnapshotCardIntroImageEdit;
  } = {},
): T[] {
  const indexUnique = <Row extends { id: string }>(rows: readonly Row[] = []) => {
    const indexed = new Map<string, Row | null>();
    for (const row of rows) indexed.set(row.id, indexed.has(row.id) ? null : row);
    return indexed;
  };
  const previousSites = indexUnique(existing?.snapshot);
  const incomingSites = indexUnique(incoming);
  const scopedEdit = !preserveOnly && introImageEffectEdit &&
    isSnapshotCardIntroImageEditApplicable(incoming, existing?.snapshot ?? [], introImageEffectEdit)
    ? introImageEffectEdit : undefined;

  const sameCard = (left: MerchantBusinessCardAsset, right: MerchantBusinessCardAsset) =>
    left.id === right.id && left.createdAt === right.createdAt && left.shareKey === right.shareKey;

  const media = (card: MerchantBusinessCardAsset) => ({
    imageUrl: card.contactIntroImageUrl,
    videoUrl: card.contactIntroVideoUrl,
    effect: card.contactIntroImageEffect,
    durationMs: card.contactIntroImageEffectDurationMs,
  });
  return incoming.map((site) => {
    const previous = incomingSites.get(site.id) ? previousSites.get(site.id) : null;
    const previousCards = indexUnique(previous?.businessCards);
    const incomingCards = indexUnique(site.businessCards);
    const canEdit = (card: MerchantBusinessCardAsset) => scopedEdit?.merchantId === site.id &&
      matchesMerchantBusinessCardIntroImageEditIntent(scopedEdit.intent, card);
    const protect = (
      card: MerchantBusinessCardAsset, stored: MerchantBusinessCardAsset | null | undefined, explicitExpandedEdit: boolean,
    ) => {
      const { effect, durationMs } = resolveMerchantBusinessCardIntroImageFieldsForWrite(
        media(card),
        stored && sameCard(card, stored) ? media(stored) : null,
        { preserveOnly, explicitExpandedEdit },
      );
      const resolvedEffect = effect ?? "none";
      if (resolvedEffect === card.contactIntroImageEffect && durationMs === card.contactIntroImageEffectDurationMs) return card;
      const next = { ...card, contactIntroImageEffect: resolvedEffect };
      if (durationMs === undefined) delete next.contactIntroImageEffectDurationMs;
      else next.contactIntroImageEffectDurationMs = durationMs;
      return next;
    };
    const businessCards = site.businessCards?.map((card) => protect(
      card, incomingCards.get(card.id) ? previousCards.get(card.id) : null, canEdit(card),
    ));
    const chatCard = site.chatBusinessCard;
    const chatListCard = chatCard ? incomingCards.get(chatCard.id) : undefined;
    const chatStored = chatCard && (chatListCard === undefined || (chatListCard && sameCard(chatCard, chatListCard)))
      ? (previousCards.has(chatCard.id) ? previousCards.get(chatCard.id) : previous?.chatBusinessCard)
      : null;
    // The projection is not a second editable card: it can carry the same authorial
    // selection, but may not independently authorize a different intro payload.
    const canEditChat = !!chatCard && !!chatListCard && sameCard(chatCard, chatListCard) && canEdit(chatListCard) &&
      chatCard.contactIntroImageUrl === chatListCard.contactIntroImageUrl &&
      chatCard.contactIntroVideoUrl === chatListCard.contactIntroVideoUrl &&
      chatCard.contactIntroImageEffect === chatListCard.contactIntroImageEffect &&
      chatCard.contactIntroImageEffectDurationMs === chatListCard.contactIntroImageEffectDurationMs;
    return {
      ...site,
      ...(businessCards ? { businessCards } : {}),
      ...(chatCard ? {
        chatBusinessCard: protect(chatCard, chatStored, canEditChat),
      } : {}),
    };
  });
}

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeMerchantId(value: unknown) {
  const normalized = normalizeText(value);
  return /^\d{8}$/.test(normalized) ? normalized : "";
}

function normalizePublicDomainPrefix(value: unknown) {
  const normalized = normalizeText(value).toLowerCase();
  return normalized.startsWith("__") ? "" : normalized;
}

function normalizePlatformMerchantSnapshotRevision(value: unknown) {
  return normalizeText(value);
}

export function createPlatformMerchantSnapshotRevision() {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `snapshot-${Date.now()}-${randomPart}`;
}

function normalizeMerchantIndustry(value: unknown): MerchantIndustry {
  const normalized = normalizeText(value);
  return MERCHANT_INDUSTRY_OPTIONS.find((item) => item === normalized) ?? "";
}

function normalizeMerchantSortRule(value: unknown): MerchantSortRule {
  const normalized = normalizeText(value);
  return MERCHANT_SORT_RULES.find((item) => item === normalized) ?? "created_desc";
}

function normalizeNullableRank(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(1, Math.round(value));
}

function normalizeMerchantSortConfig(value: unknown): MerchantSortConfig {
  const fallback = createDefaultMerchantSortConfig();
  if (!value || typeof value !== "object") return fallback;
  const input = value as Partial<MerchantSortConfig>;
  return {
    recommendedCountryRank: normalizeNullableRank(input.recommendedCountryRank),
    recommendedProvinceRank: normalizeNullableRank(input.recommendedProvinceRank),
    recommendedCityRank: normalizeNullableRank(input.recommendedCityRank),
    industryCountryRank: normalizeNullableRank(input.industryCountryRank),
    industryProvinceRank: normalizeNullableRank(input.industryProvinceRank),
    industryCityRank: normalizeNullableRank(input.industryCityRank),
  };
}

function normalizeMerchantContactVisibility(value: unknown) {
  const fallback = createDefaultMerchantContactVisibility();
  if (!value || typeof value !== "object") return fallback;
  const input = value as Partial<typeof fallback>;
  return {
    phoneHidden: input.phoneHidden === true,
    emailHidden: input.emailHidden === true,
    businessCardHidden: input.businessCardHidden === true,
  };
}

function normalizeSiteLocation(value: unknown): SiteLocation {
  if (!value || typeof value !== "object") {
    return {
      countryCode: "",
      country: "",
      provinceCode: "",
      province: "",
      city: "",
    };
  }
  const input = value as Partial<SiteLocation>;
  return {
    countryCode: normalizeText(input.countryCode).toUpperCase(),
    country: normalizeText(input.country),
    provinceCode: normalizeText(input.provinceCode),
    province: normalizeText(input.province),
    city: normalizeText(input.city),
  };
}

function toTimestamp(value: string | null | undefined) {
  const time = new Date(String(value ?? "")).getTime();
  return Number.isFinite(time) ? time : 0;
}

function normalizeUnitInterval(value: unknown, fallback = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function normalizeSiteStatus(value: unknown): SiteStatus {
  const normalized = normalizeText(value);
  if (normalized === "maintenance" || normalized === "offline") return normalized;
  return "online";
}

function normalizeServiceExpiresAt(value: unknown) {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  const timestamp = new Date(normalized).getTime();
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function normalizeMerchantConfigSnapshot(value: unknown): MerchantConfigSnapshot {
  const input = value && typeof value === "object" ? (value as Partial<MerchantConfigSnapshot>) : {};
  return {
    serviceExpiresAt: normalizeServiceExpiresAt(input.serviceExpiresAt),
    permissionConfig: normalizeMerchantPermissionConfig(input.permissionConfig),
    merchantCardImageUrl: normalizeText(input.merchantCardImageUrl),
    merchantCardImageOpacity: normalizeUnitInterval(input.merchantCardImageOpacity, 1),
    chatAvatarImageUrl: normalizeText((input as { chatAvatarImageUrl?: unknown }).chatAvatarImageUrl),
    contactVisibility: normalizeMerchantContactVisibility((input as { contactVisibility?: unknown }).contactVisibility),
    sortConfig: normalizeMerchantSortConfig(input.sortConfig),
  };
}

function normalizeMerchantConfigHistoryChanges(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => normalizeText(item)).filter(Boolean);
}

function merchantConfigHistoryTimestamp(value: string) {
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function mergeMerchantConfigHistoryEntries(
  ...groups: Array<MerchantConfigHistoryEntry[] | undefined>
): MerchantConfigHistoryEntry[] {
  const rows = new Map<string, MerchantConfigHistoryEntry>();
  groups.forEach((group) => {
    if (!Array.isArray(group)) return;
    group.forEach((entry) => {
      if (!entry?.id) return;
      const existing = rows.get(entry.id);
      if (!existing || merchantConfigHistoryTimestamp(entry.at) >= merchantConfigHistoryTimestamp(existing.at)) {
        rows.set(entry.id, entry);
      }
    });
  });
  return [...rows.values()].sort((left, right) => merchantConfigHistoryTimestamp(right.at) - merchantConfigHistoryTimestamp(left.at));
}

function normalizeMerchantConfigHistory(value: unknown): MerchantConfigHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const rows: MerchantConfigHistoryEntry[] = [];
  value.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const input = item as Partial<MerchantConfigHistoryEntry>;
    const id = normalizeText(input.id);
    const at = normalizeText(input.at);
    if (!id || !at) return;
    rows.push({
      id,
      at,
      operator: normalizeText(input.operator) || "未知操作人",
      summary: normalizeText(input.summary) || "配置更新",
      changes: normalizeMerchantConfigHistoryChanges((input as { changes?: unknown }).changes),
      before: normalizeMerchantConfigSnapshot(input.before),
      after: normalizeMerchantConfigSnapshot(input.after),
    });
  });
  return mergeMerchantConfigHistoryEntries(rows);
}

export function normalizePlatformMerchantConfigHistoryBySiteId(
  value: unknown,
): Record<string, MerchantConfigHistoryEntry[]> {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const rows: Record<string, MerchantConfigHistoryEntry[]> = {};
  Object.entries(source).forEach(([siteId, history]) => {
    const normalizedSiteId = normalizeMerchantId(siteId);
    if (!normalizedSiteId) return;
    const normalizedHistory = normalizeMerchantConfigHistory(history);
    if (normalizedHistory.length > 0) {
      rows[normalizedSiteId] = normalizedHistory;
    }
  });
  return rows;
}

export function mergePlatformMerchantConfigHistoryBySiteId(
  preferred: Record<string, MerchantConfigHistoryEntry[]> | null | undefined,
  fallback: Record<string, MerchantConfigHistoryEntry[]> | null | undefined,
): Record<string, MerchantConfigHistoryEntry[]> {
  const next: Record<string, MerchantConfigHistoryEntry[]> = {};
  const keys = new Set([
    ...Object.keys(fallback ?? {}),
    ...Object.keys(preferred ?? {}),
  ]);
  keys.forEach((siteId) => {
    const merged = mergeMerchantConfigHistoryEntries(preferred?.[siteId], fallback?.[siteId]);
    if (merged.length > 0) {
      next[siteId] = merged;
    }
  });
  return next;
}

function compactSnapshotBusinessCard(
  card: MerchantBusinessCardAsset | null | undefined,
): MerchantBusinessCardAsset | null {
  if (!card) return null;
  const shareImageUrl = normalizeText(card.shareImageUrl);
  const contactPagePublicImageUrl = normalizeText(card.contactPagePublicImageUrl);
  const publicImageUrl = shareImageUrl || contactPagePublicImageUrl;
  if (!publicImageUrl) return card;
  return {
    ...card,
    imageUrl: publicImageUrl,
    ...(shareImageUrl ? { shareImageUrl } : {}),
    contactPageImageUrl: "",
    ...(contactPagePublicImageUrl ? { contactPagePublicImageUrl } : {}),
    // The editor consumes this snapshot too. The flattened front image cannot
    // replace its editable background source. Retain the source and transforms.
    backgroundImageUrl: card.backgroundImageUrl,
    backgroundImageSourceKnown: card.backgroundImageSourceKnown,
    backgroundImageSnapshotOnly: card.backgroundImageSnapshotOnly,
  };
}

function compactSnapshotBusinessCards(cards: MerchantBusinessCardAsset[]) {
  return cards
    .map((card) => compactSnapshotBusinessCard(card))
    .filter((card): card is MerchantBusinessCardAsset => !!card);
}

function normalizeSnapshotChatBusinessCard(value: unknown): MerchantBusinessCardAsset | null {
  if (!value || typeof value !== "object") return null;
  return compactSnapshotBusinessCard(normalizeMerchantBusinessCards([value])[0] ?? null);
}

function normalizeSnapshotSite(input: unknown): MerchantListPublishedSite | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Partial<MerchantListPublishedSite>;
  const id = normalizeMerchantId(value.id);
  if (!id) return null;
  const merchantName = normalizeText(value.merchantName);
  const signature = normalizeText(value.signature);
  const name = normalizeText(value.name) || merchantName || id;
  const domainPrefix = normalizePublicDomainPrefix(value.domainPrefix);
  const domainSuffix = normalizePublicDomainPrefix(value.domainSuffix);
  const domain = normalizePublicDomainPrefix(value.domain) || domainPrefix || domainSuffix || id;
  const businessCards = compactSnapshotBusinessCards(normalizeMerchantBusinessCards(value.businessCards));
  return {
    id,
    merchantName,
    signature,
    domainPrefix,
    domainSuffix,
    name,
    domain,
    category: normalizeText(value.category),
    industry: normalizeMerchantIndustry(value.industry),
    location: normalizeSiteLocation(value.location),
    contactAddress: normalizeText(value.contactAddress),
    contactName: normalizeText(value.contactName),
    contactPhone: normalizeText(value.contactPhone),
    contactEmail: normalizeText(value.contactEmail),
    merchantCardImageUrl: normalizeText(value.merchantCardImageUrl),
    chatAvatarImageUrl: normalizeText(value.chatAvatarImageUrl),
    contactVisibility: normalizeMerchantContactVisibility(value.contactVisibility),
    permissionConfig: normalizeMerchantPermissionConfig((value as { permissionConfig?: unknown }).permissionConfig),
    merchantCardImageOpacity: normalizeUnitInterval(value.merchantCardImageOpacity, 1),
    businessCards,
    chatBusinessCard:
      compactSnapshotBusinessCard(resolveMerchantBusinessCardForChatDisplay(businessCards)) ??
      normalizeSnapshotChatBusinessCard(value.chatBusinessCard),
    status: normalizeSiteStatus(value.status),
    serviceExpiresAt: normalizeServiceExpiresAt(value.serviceExpiresAt),
    sortConfig: normalizeMerchantSortConfig(value.sortConfig),
    createdAt: normalizeText(value.createdAt),
  };
}

function sortSnapshotSites(sites: MerchantListPublishedSite[]) {
  return [...sites].sort((left, right) => {
    const delta = toTimestamp(right.createdAt) - toTimestamp(left.createdAt);
    if (delta !== 0) return delta;
    return left.id.localeCompare(right.id, "zh-CN");
  });
}

export function normalizePlatformMerchantSnapshotPayload(input: unknown): PlatformMerchantSnapshotPayload {
  const value = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const rawSnapshot = Array.isArray(value.snapshot)
    ? value.snapshot
    : Array.isArray(value.sites)
      ? value.sites
      : Array.isArray(value.publishedMerchantSnapshot)
        ? value.publishedMerchantSnapshot
      : [];
  const snapshot = sortSnapshotSites(rawSnapshot.map((item) => normalizeSnapshotSite(item)).filter((item): item is MerchantListPublishedSite => !!item));
  return {
    revision: normalizePlatformMerchantSnapshotRevision(
      value.revision ?? value.platformMerchantSnapshotRevision,
    ),
    snapshot,
    defaultSortRule: normalizeMerchantSortRule(
      value.defaultSortRule ?? value.publishedMerchantDefaultSortRule,
    ),
    merchantConfigHistoryBySiteId: normalizePlatformMerchantConfigHistoryBySiteId(
      value.merchantConfigHistoryBySiteId ?? value.publishedMerchantConfigHistoryBySiteId,
    ),
  };
}

export function buildPlatformMerchantSnapshotPayloadFromSites(
  sites: Site[],
  defaultSortRule: MerchantSortRule = "created_desc",
  revision = "",
): PlatformMerchantSnapshotPayload {
  const snapshotItems: MerchantListPublishedSite[] = [];
  const merchantConfigHistoryBySiteId: Record<string, MerchantConfigHistoryEntry[]> = {};
  sites.forEach((site) => {
    const id = normalizeMerchantId(site.id);
    if (!id) return;
    const merchantName = normalizeText(site.merchantName);
    const domainPrefix = normalizePublicDomainPrefix(site.domainPrefix ?? site.domainSuffix);
    const domainSuffix = normalizePublicDomainPrefix(site.domainSuffix ?? site.domainPrefix);
    const domain = normalizePublicDomainPrefix(site.domain) || domainPrefix || domainSuffix || id;
    snapshotItems.push({
      id,
      merchantName,
      signature: normalizeText(site.signature),
      domainPrefix,
      domainSuffix,
      name: normalizeText(site.name) || merchantName || id,
      domain,
      category: normalizeText(site.category),
      industry: normalizeMerchantIndustry(site.industry),
      location: normalizeSiteLocation(site.location),
      contactAddress: normalizeText(site.contactAddress),
      contactName: normalizeText(site.contactName),
      contactPhone: normalizeText(site.contactPhone),
      contactEmail: normalizeText(site.contactEmail),
      merchantCardImageUrl: normalizeText(site.merchantCardImageUrl),
      chatAvatarImageUrl: normalizeText(site.chatAvatarImageUrl),
      contactVisibility: normalizeMerchantContactVisibility(site.contactVisibility),
      permissionConfig: normalizeMerchantPermissionConfig(site.permissionConfig),
      merchantCardImageOpacity: normalizeUnitInterval(site.merchantCardImageOpacity, 1),
      businessCards: compactSnapshotBusinessCards(normalizeMerchantBusinessCards(site.businessCards)),
      chatBusinessCard: compactSnapshotBusinessCard(resolveMerchantBusinessCardForChatDisplay(site.businessCards ?? [])),
      status: normalizeSiteStatus(site.status),
      serviceExpiresAt: normalizeServiceExpiresAt(site.serviceExpiresAt),
      sortConfig: normalizeMerchantSortConfig(site.sortConfig),
      createdAt: normalizeText(site.createdAt),
    } satisfies MerchantListPublishedSite);
    const normalizedHistory = normalizeMerchantConfigHistory(site.configHistory);
    if (normalizedHistory.length > 0) {
      merchantConfigHistoryBySiteId[id] = normalizedHistory;
    }
  });
  const snapshot = sortSnapshotSites(snapshotItems);

  return {
    revision: normalizePlatformMerchantSnapshotRevision(revision),
    snapshot,
    defaultSortRule: normalizeMerchantSortRule(defaultSortRule),
    merchantConfigHistoryBySiteId,
  };
}

export function buildPlatformMerchantSnapshotPayloadFromState(
  state: Pick<PlatformState, "sites" | "homeLayout">,
  revision = "",
): PlatformMerchantSnapshotPayload {
  return buildPlatformMerchantSnapshotPayloadFromSites(
    state.sites,
    state.homeLayout?.merchantDefaultSortRule ?? "created_desc",
    revision,
  );
}

export function buildPlatformMerchantSnapshotBlocks(
  payload: PlatformMerchantSnapshotPayload,
  options: { includeHistory?: boolean } = {},
): Block[] {
  const includeHistory = options.includeHistory !== false;
  return [
    {
      id: PLATFORM_MERCHANT_SNAPSHOT_BLOCK_ID,
      type: "common",
      props: {
        platformMerchantSnapshotVersion: PLATFORM_MERCHANT_SNAPSHOT_VERSION,
        platformMerchantSnapshotRevision: payload.revision,
        publishedMerchantSnapshot: payload.snapshot,
        publishedMerchantDefaultSortRule: payload.defaultSortRule,
        publishedMerchantConfigHistoryBySiteId: includeHistory ? payload.merchantConfigHistoryBySiteId : {},
      } as never,
    },
  ];
}

export function buildPlatformMerchantSnapshotSite(
  input: Partial<Site> & {
    id: string;
    merchantName?: string | null;
    signature?: string | null;
    domainPrefix?: string | null;
    domainSuffix?: string | null;
    domain?: string | null;
    category?: string | null;
    industry?: MerchantIndustry | null;
    location?: Partial<SiteLocation> | null;
    contactAddress?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    merchantCardImageUrl?: string | null;
    chatAvatarImageUrl?: string | null;
    contactVisibility?: Site["contactVisibility"] | null;
    permissionConfig?: Site["permissionConfig"] | null;
    businessCards?: MerchantBusinessCardAsset[] | null;
    merchantCardImageOpacity?: number | null;
    chatBusinessCard?: MerchantBusinessCardAsset | null;
    status?: SiteStatus | null;
    serviceExpiresAt?: string | null;
    createdAt?: string | null;
    sortConfig?: Partial<MerchantSortConfig> | null;
    name?: string | null;
  },
): MerchantListPublishedSite | null {
  return normalizeSnapshotSite({
    id: input.id,
    merchantName: input.merchantName,
    signature: input.signature,
    domainPrefix: input.domainPrefix,
    domainSuffix: input.domainSuffix,
    name: input.name,
    domain: input.domain,
    category: input.category,
    industry: input.industry,
    location: input.location,
    contactAddress: input.contactAddress,
    contactName: input.contactName,
    contactPhone: input.contactPhone,
    contactEmail: input.contactEmail,
    merchantCardImageUrl: input.merchantCardImageUrl,
    chatAvatarImageUrl: input.chatAvatarImageUrl,
    contactVisibility: input.contactVisibility,
    permissionConfig: input.permissionConfig,
    businessCards: input.businessCards,
    merchantCardImageOpacity: input.merchantCardImageOpacity,
    chatBusinessCard: input.chatBusinessCard,
    status: input.status,
    serviceExpiresAt: input.serviceExpiresAt,
    sortConfig: input.sortConfig,
    createdAt: input.createdAt,
  });
}

export function upsertPlatformMerchantSnapshotSite(
  sites: MerchantListPublishedSite[],
  nextSite: MerchantListPublishedSite,
): MerchantListPublishedSite[] {
  return sortSnapshotSites(
    [...sites.filter((site) => site.id !== nextSite.id), nextSite]
      .map((site) => normalizeSnapshotSite(site))
      .filter((site): site is MerchantListPublishedSite => !!site),
  );
}

export function readPlatformMerchantSnapshotFromBlocks(
  blocks: unknown,
): PlatformMerchantSnapshotPayload | null {
  if (!Array.isArray(blocks)) return null;
  const target = blocks.find((item) => {
    if (!item || typeof item !== "object") return false;
    const block = item as { id?: unknown; props?: unknown };
    const blockId = normalizeText(block.id);
    if (blockId === PLATFORM_MERCHANT_SNAPSHOT_BLOCK_ID) return true;
    if (!block.props || typeof block.props !== "object") return false;
    return (block.props as { platformMerchantSnapshotVersion?: unknown }).platformMerchantSnapshotVersion === PLATFORM_MERCHANT_SNAPSHOT_VERSION;
  }) as { props?: unknown } | undefined;

  if (!target?.props || typeof target.props !== "object") return null;
  const payload = normalizePlatformMerchantSnapshotPayload(target.props);
  return payload.snapshot.length > 0 ? payload : null;
}
