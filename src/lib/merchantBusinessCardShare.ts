import { normalizePublicAssetUrl } from "@/lib/publicAssetUrl";
import { readBusinessCardStorageObject } from "./merchantBusinessCardStorage";
import {
  normalizeMerchantBusinessCardIntroImageEffect,
  normalizeMerchantBusinessCardIntroImageEffectDurationMs,
  type MerchantBusinessCardIntroImageEffect,
} from "./merchantBusinessCardIntroImageEffect";
import {
  MERCHANT_BUSINESS_CARD_CONTACT_ONLY_FIELD_KEYS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_DEFAULT_DURATION_SECONDS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_MAX_DURATION_SECONDS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_MIN_DURATION_SECONDS,
  MERCHANT_BUSINESS_CARD_PHONE_LIMIT,
  normalizeMerchantBusinessCardContactSectionOrder,
  normalizeMerchantBusinessCardContactFieldOrder,
  type MerchantBusinessCardContactSectionKey,
  type MerchantBusinessCardCustomContactLink,
  type MerchantBusinessCardContactDisplayFields,
  type MerchantBusinessCardContactOnlyFieldKey,
  type MerchantBusinessCardContactOnlyFields,
  type MerchantBusinessCardContactDisplayKey,
} from "./merchantBusinessCards";

export const MERCHANT_BUSINESS_CARD_SHARE_PATH = "/share/business-card";
export const MERCHANT_BUSINESS_CARD_SHARE_KEY_PARAM = "card";
export const MERCHANT_BUSINESS_CARD_SHARE_FOLDER = "merchant-shares";
export const MERCHANT_BUSINESS_CARD_SHARE_CARD_PATH = "/card";
export const MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_FOLDER = "merchant-share-revocations";
// A manifest reconstructed without an editor save must rank below dated saves.
export const MERCHANT_BUSINESS_CARD_SHARE_RECOVERY_VERSION = "1970-01-01T00:00:00.000Z";

const PUBLIC_STORAGE_BUCKET_CANDIDATES = ["page-assets", "assets", "uploads", "public"] as const;
const MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_KEY_FOLDER = `${MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_FOLDER}/key`;
const MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_LEGACY_FOLDER = `${MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_FOLDER}/legacy`;
const MERCHANT_BUSINESS_CARD_SHARE_KEY_SLUG_MAX_LENGTH = 18;
const MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_LENGTH = 6;
const MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const BUSINESS_CARD_SHARE_MANIFEST_FAST_WAIT_MS = 900;

type SearchParamValue = string | string[] | undefined;
type SearchParamsLike = URLSearchParams | Record<string, SearchParamValue>;

export type MerchantBusinessCardSharePayload = {
  name: string;
  imageUrl?: string;
  detailImageUrl?: string;
  detailImageHeight?: number;
  detailImageLinkUrl?: string;
  detailImageX?: number;
  detailImageY?: number;
  detailImageScale?: number;
  detailImageOpacity?: number;
  introVideoUrl?: string;
  introPosterUrl?: string;
  introVideoMuted?: boolean;
  introImageUrl?: string;
  introImageDurationSeconds?: number;
  introImageEffect?: MerchantBusinessCardIntroImageEffect;
  introImageEffectDurationMs?: number;
  introMusicUrl?: string;
  backgroundMusicUrl?: string;
  contactPageSectionOrder?: MerchantBusinessCardContactSectionKey[];
  showContactPoll?: boolean;
  contactPagePollId?: string;
  contactPagePollBlockId?: string;
  showContactSaveButton?: boolean;
  showContactWebsiteButton?: boolean;
  updatedAt?: string;
  targetUrl: string;
  ownerMerchantId?: string;
  imageWidth?: number;
  imageHeight?: number;
  contact?: MerchantBusinessCardShareContact;
};

export type MerchantBusinessCardShareContact = {
  displayName?: string;
  organization?: string;
  title?: string;
  phone?: string;
  phones?: string[];
  contactFieldOrder?: MerchantBusinessCardContactDisplayKey[];
  contactOnlyFields?: Partial<MerchantBusinessCardContactOnlyFields>;
  contactDisplayFields?: Partial<MerchantBusinessCardContactDisplayFields>;
  customLinks?: MerchantBusinessCardCustomContactLink[];
  email?: string;
  address?: string;
  invoiceName?: string;
  invoiceTaxNumber?: string;
  invoiceAddress?: string;
  wechat?: string;
  whatsapp?: string;
  twitter?: string;
  weibo?: string;
  telegram?: string;
  linkedin?: string;
  discord?: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  douyin?: string;
  xiaohongshu?: string;
  googleReview?: string;
  websiteUrl?: string;
  note?: string;
};

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeOptionalBoolean(value: unknown, fallback: boolean) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["0", "false", "no", "off"].includes(normalized)) return false;
    if (["1", "true", "yes", "on"].includes(normalized)) return true;
  }
  return fallback;
}

function normalizeMerchantBusinessCardShareKeySlug(value: unknown) {
  const normalized = normalizeText(value);
  if (!normalized) return "";
  return normalized
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]+/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MERCHANT_BUSINESS_CARD_SHARE_KEY_SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
}

function buildMerchantBusinessCardShareKeyTargetSlugCandidate(targetUrl: unknown) {
  const normalized = normalizeMerchantBusinessCardShareTargetUrl(normalizeText(targetUrl));
  if (!normalized) return "";
  try {
    const hostname = new URL(normalized).hostname.replace(/^www\./i, "");
    const labels = hostname.split(".").filter(Boolean);
    if (labels.length >= 3) return labels[0] ?? "";
    return labels[0] ?? "";
  } catch {
    return "";
  }
}

function normalizeMerchantBusinessCardShareKeyCode(value: unknown, length = MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_LENGTH) {
  const normalized = normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, Math.max(4, Math.min(12, Math.round(length) || MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_LENGTH)));
  return normalized;
}

export function createMerchantBusinessCardShareKeyCode(length = MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_LENGTH) {
  const targetLength = Math.max(4, Math.min(12, Math.round(length) || MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_LENGTH));
  const alphabet = MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_ALPHABET;
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const randomBytes = new Uint8Array(targetLength);
    crypto.getRandomValues(randomBytes);
    return Array.from(randomBytes, (value) => alphabet[value % alphabet.length]).join("");
  }
  let result = "";
  for (let index = 0; index < targetLength; index += 1) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)] ?? "x";
  }
  return result;
}

export function createMerchantBusinessCardShareKey(input: {
  contactName?: string | null;
  name?: string | null;
  targetUrl?: string | null;
  code?: string | null;
}) {
  const slug =
    normalizeMerchantBusinessCardShareKeySlug(input.contactName) ||
    normalizeMerchantBusinessCardShareKeySlug(input.name) ||
    normalizeMerchantBusinessCardShareKeySlug(buildMerchantBusinessCardShareKeyTargetSlugCandidate(input.targetUrl)) ||
    "card";
  const code =
    normalizeMerchantBusinessCardShareKeyCode(input.code, MERCHANT_BUSINESS_CARD_SHARE_KEY_CODE_LENGTH) ||
    createMerchantBusinessCardShareKeyCode();
  const candidate = `${slug}-${code}`;
  return normalizeMerchantBusinessCardShareKey(candidate) || `card-${code}`;
}

function clampImageDimension(value: unknown) {
  const normalized = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
  return normalized >= 120 && normalized <= 4096 ? normalized : 0;
}

function clampSignedImageOffset(value: unknown) {
  const normalized = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(-5000, Math.min(5000, normalized));
}

function clampImageScale(value: unknown) {
  const normalized = typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : 1;
  return Math.max(0.25, Math.min(3, normalized));
}

function clampImageOpacity(value: unknown) {
  const normalized = typeof value === "number" && Number.isFinite(value) ? value : 1;
  return Math.max(0, Math.min(1, Math.round(normalized * 100) / 100));
}

function clampContactText(value: unknown, maxLength: number) {
  return normalizeText(value).slice(0, maxLength);
}

function normalizeUpdatedAt(value: unknown) {
  const normalized = normalizeText(typeof value === "string" ? value : "");
  if (!normalized) return "";
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : "";
}

function normalizeOwnerMerchantId(value: unknown) {
  const normalized = normalizeText(value);
  return /^\d{8}$/.test(normalized) ? normalized : "";
}

function normalizeContactPhoneList(value: unknown) {
  return Array.isArray(value)
    ? value.map((item) => clampContactText(item, 80)).filter(Boolean).slice(0, MERCHANT_BUSINESS_CARD_PHONE_LIMIT)
    : [];
}

function normalizeContactOnlyFields(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<Record<MerchantBusinessCardContactOnlyFieldKey, unknown>>;
  const normalized = Object.fromEntries(
    MERCHANT_BUSINESS_CARD_CONTACT_ONLY_FIELD_KEYS
      .filter((key) => source[key] === true)
      .map((key) => [key, true]),
  ) as Partial<MerchantBusinessCardContactOnlyFields>;
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

function normalizeContactDisplayFields(value: unknown, legacyContactOnlyFields?: Partial<MerchantBusinessCardContactOnlyFields>) {
  const source = value && typeof value === "object"
    ? (value as Partial<Record<MerchantBusinessCardContactOnlyFieldKey, Partial<{ businessCard: unknown; contactCard: unknown }>>>)
    : {};
  const normalized = Object.fromEntries(
    MERCHANT_BUSINESS_CARD_CONTACT_ONLY_FIELD_KEYS.map((key) => {
      const field = source[key] && typeof source[key] === "object" ? source[key] : null;
      const hasBusinessCard = typeof field?.businessCard === "boolean";
      const hasContactCard = typeof field?.contactCard === "boolean";
      if (hasBusinessCard || hasContactCard) {
        return [
          key,
          {
            businessCard: hasBusinessCard ? field.businessCard === true : true,
            contactCard: hasContactCard ? field.contactCard === true : true,
          },
        ];
      }
      return [
        key,
        legacyContactOnlyFields?.[key] === true
          ? { businessCard: false, contactCard: true }
          : { businessCard: true, contactCard: true },
      ];
    }),
  ) as Partial<MerchantBusinessCardContactDisplayFields>;
  const hasCustomVisibility = Object.values(normalized).some(
    (field) => field?.businessCard !== true || field?.contactCard !== true,
  );
  return hasCustomVisibility ? normalized : undefined;
}

function encodeContactDisplayFields(value?: Partial<MerchantBusinessCardContactDisplayFields>) {
  if (!value) return "";
  return MERCHANT_BUSINESS_CARD_CONTACT_ONLY_FIELD_KEYS
    .map((key) => {
      const field = value[key];
      if (!field || (field.businessCard !== false && field.contactCard !== false)) return "";
      return `${key}:${field.businessCard === false ? "0" : "1"}${field.contactCard === false ? "0" : "1"}`;
    })
    .filter(Boolean)
    .join(",");
}

function parseContactDisplayFieldsParam(value?: string | null) {
  const normalized = normalizeText(value);
  if (!normalized) return undefined;
  const entries = normalized
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [rawKey, rawTargets] = item.split(":");
      const key = normalizeText(rawKey) as MerchantBusinessCardContactOnlyFieldKey;
      if (!(MERCHANT_BUSINESS_CARD_CONTACT_ONLY_FIELD_KEYS as readonly string[]).includes(key)) return null;
      const targets = normalizeText(rawTargets);
      if (!/^[01]{2}$/.test(targets)) return null;
      return [
        key,
        {
          businessCard: targets[0] !== "0",
          contactCard: targets[1] !== "0",
        },
      ] as const;
    })
    .filter((item): item is readonly [MerchantBusinessCardContactOnlyFieldKey, { businessCard: boolean; contactCard: boolean }] => !!item);
  return entries.length > 0 ? (Object.fromEntries(entries) as Partial<MerchantBusinessCardContactDisplayFields>) : undefined;
}

function normalizeCustomContactLinks(value: unknown): MerchantBusinessCardCustomContactLink[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const source = item as Partial<MerchantBusinessCardCustomContactLink>;
      return {
        id: clampContactText(source.id, 80) || `custom-contact-${index + 1}`,
        label: clampContactText(source.label, 80) || `自定义${index + 1}`,
        displayText: clampContactText(source.displayText, 160),
        url: clampContactText(source.url, 500),
        iconPreset: clampContactText(source.iconPreset, 32) || "link",
        iconUrl: normalizeMerchantBusinessCardShareImageUrl(source.iconUrl, undefined),
        bgColor: clampContactText(source.bgColor, 32) || "#0f172a",
      } satisfies MerchantBusinessCardCustomContactLink;
    })
    .filter((item): item is MerchantBusinessCardCustomContactLink => Boolean(item && (item.url || item.displayText)))
    .slice(0, 12);
}

function isLocalHost(hostname: string) {
  const normalized = normalizeText(hostname).toLowerCase();
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "[::1]" || normalized.endsWith(".localhost");
}

function isIpv4Host(hostname: string) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(normalizeText(hostname));
}

function normalizeOrigin(value: string | null | undefined) {
  const trimmed = normalizeText(value);
  if (!trimmed) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/\/+$/g, "")}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.protocol === "http:" && !isLocalHost(parsed.hostname)) {
      parsed.protocol = "https:";
    }
    parsed.pathname = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString().replace(/\/+$/g, "");
  } catch {
    return "";
  }
}

function rewriteStorageUrlToOrigin(value: string, preferredOrigin: string) {
  const normalizedOrigin = normalizeOrigin(preferredOrigin);
  if (!normalizedOrigin) return "";
  const trimmed = normalizeText(value);
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (!parsed.pathname.startsWith("/storage/v1/object/public/")) return "";
    return new URL(parsed.pathname, `${normalizedOrigin}/`).toString();
  } catch {
    if (!trimmed.startsWith("/storage/v1/object/public/")) return "";
    return new URL(trimmed, `${normalizedOrigin}/`).toString();
  }
}

export function normalizeMerchantBusinessCardShareTargetUrl(value: string | null | undefined) {
  const trimmed = normalizeText(value);
  if (!trimmed || trimmed.length > 2048 || trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return "";
  const candidates = [
    trimmed,
    trimmed.startsWith("//") ? `https:${trimmed}` : "",
    /^[a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+(?::\d{1,5})?(?:[/?#].*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : "",
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      return parsed.toString();
    } catch {
      // Try the next candidate.
    }
  }
  return "";
}

function isPublicOrigin(origin: string) {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    return !isLocalHost(parsed.hostname) && !isIpv4Host(parsed.hostname);
  } catch {
    return false;
  }
}

function deriveShareOriginFromTargetUrl(targetUrl: string | null | undefined) {
  const normalizedTargetUrl = normalizeMerchantBusinessCardShareTargetUrl(targetUrl);
  if (!normalizedTargetUrl) return "";
  try {
    const parsed = new URL(normalizedTargetUrl);
    const hostname = normalizeText(parsed.hostname).toLowerCase();
    if (!hostname || isLocalHost(hostname) || isIpv4Host(hostname)) return "";
    const labels = hostname.split(".").filter(Boolean);
    if (labels.length < 2) return "";
    const rootHostname = labels.length > 2 ? labels.slice(1).join(".") : labels.join(".");
    const port = parsed.port ? `:${parsed.port}` : "";
    return normalizeOrigin(`https://${rootHostname}${port}`);
  } catch {
    return "";
  }
}

function readSearchParam(searchParams: SearchParamsLike, key: string) {
  if (searchParams instanceof URLSearchParams) {
    return normalizeText(searchParams.get(key));
  }
  const value = searchParams[key];
  if (Array.isArray(value)) return normalizeText(value[0]);
  return normalizeText(value);
}

function readNumberSearchParam(searchParams: SearchParamsLike, key: string) {
  const value = readSearchParam(searchParams, key);
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function readOptionalSearchParam(searchParams: SearchParamsLike, key: string): string | undefined {
  if (searchParams instanceof URLSearchParams) return searchParams.get(key) ?? undefined;
  const value = searchParams[key];
  return Array.isArray(value) ? value[0] : value;
}

function parseCustomContactLinksParam(value: string | null | undefined) {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  try {
    return normalizeCustomContactLinks(JSON.parse(normalized));
  } catch {
    return [];
  }
}

function buildTargetHostLabel(targetUrl: string) {
  const normalized = normalizeMerchantBusinessCardShareTargetUrl(targetUrl);
  if (!normalized) return "";
  try {
    return new URL(normalized).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function resolveMerchantBusinessCardShareOrigin(preferredOrigin?: string | null, targetUrl?: string | null) {
  const fromPreferred = normalizeOrigin(preferredOrigin);
  if (fromPreferred && isPublicOrigin(fromPreferred)) return fromPreferred;
  const fromTarget = deriveShareOriginFromTargetUrl(targetUrl);
  if (fromTarget) return fromTarget;
  const fromEnv = normalizeOrigin(process.env.NEXT_PUBLIC_PORTAL_BASE_DOMAIN);
  if (fromEnv && isPublicOrigin(fromEnv)) return fromEnv;
  if (typeof window !== "undefined" && window.location?.origin) {
    const fromWindow = normalizeOrigin(window.location.origin);
    if (fromWindow && isPublicOrigin(fromWindow)) return fromWindow;
  }
  if (fromPreferred) return fromPreferred;
  if (typeof window !== "undefined" && window.location?.origin) {
    return normalizeOrigin(window.location.origin);
  }
  return "";
}

export function normalizeMerchantBusinessCardShareImageUrl(value: string | null | undefined, preferredOrigin?: string | null) {
  const forcedPublicUrl = rewriteStorageUrlToOrigin(normalizeText(value), preferredOrigin ?? "");
  const rewritten = forcedPublicUrl || normalizePublicAssetUrl(normalizeText(value), preferredOrigin ?? undefined);
  return normalizeMerchantBusinessCardShareTargetUrl(rewritten);
}

export function normalizeMerchantBusinessCardShareVideoUrl(value: string | null | undefined, preferredOrigin?: string | null) {
  const forcedPublicUrl = rewriteStorageUrlToOrigin(normalizeText(value), preferredOrigin ?? "");
  const rewritten = forcedPublicUrl || normalizePublicAssetUrl(normalizeText(value), preferredOrigin ?? undefined);
  return normalizeMerchantBusinessCardShareTargetUrl(rewritten);
}

export function normalizeMerchantBusinessCardShareAudioUrl(value: string | null | undefined, preferredOrigin?: string | null) {
  const forcedPublicUrl = rewriteStorageUrlToOrigin(normalizeText(value), preferredOrigin ?? "");
  const rewritten = forcedPublicUrl || normalizePublicAssetUrl(normalizeText(value), preferredOrigin ?? undefined);
  return normalizeMerchantBusinessCardShareTargetUrl(rewritten);
}

export function normalizeMerchantBusinessCardShareKey(value: string | null | undefined) {
  const normalized = normalizeText(value).toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{5,63}$/i.test(normalized)) return "";
  return normalized;
}

export function readMerchantBusinessCardShareKey(searchParams: SearchParamsLike) {
  return normalizeMerchantBusinessCardShareKey(
    readSearchParam(searchParams, MERCHANT_BUSINESS_CARD_SHARE_KEY_PARAM),
  );
}

function normalizeSharePayload(
  input: {
    name?: string | null;
    imageUrl?: string | null;
    detailImageUrl?: string | null;
    detailImageHeight?: number | null;
    detailImageLinkUrl?: string | null;
    detailImageX?: number | null;
    detailImageY?: number | null;
    detailImageScale?: number | null;
    detailImageOpacity?: number | null;
    introVideoUrl?: string | null;
    introPosterUrl?: string | null;
    introVideoMuted?: boolean | string | null;
    introImageUrl?: string | null;
    introImageDurationSeconds?: number | string | null;
    introImageEffect?: unknown;
    introImageEffectDurationMs?: unknown;
    introMusicUrl?: string | null;
    backgroundMusicUrl?: string | null;
    contactPageSectionOrder?: MerchantBusinessCardContactSectionKey[] | string[] | null;
    showContactPoll?: boolean | string | null;
    contactPagePollId?: string | null;
    contactPagePollBlockId?: string | null;
    showContactSaveButton?: boolean | string | null;
    showContactWebsiteButton?: boolean | string | null;
    updatedAt?: string | null;
    targetUrl?: string | null;
    ownerMerchantId?: string | null;
    imageWidth?: number | null;
    imageHeight?: number | null;
    contact?: MerchantBusinessCardShareContact | null;
  },
  preferredOrigin?: string | null,
): MerchantBusinessCardSharePayload | null {
  const targetUrl = normalizeMerchantBusinessCardShareTargetUrl(input.targetUrl);
  const imageUrl = normalizeMerchantBusinessCardShareImageUrl(input.imageUrl, preferredOrigin);
  const detailImageUrl = normalizeMerchantBusinessCardShareImageUrl(input.detailImageUrl, preferredOrigin);
  const detailImageLinkUrl = normalizeMerchantBusinessCardShareTargetUrl(input.detailImageLinkUrl);
  const introVideoUrl = normalizeMerchantBusinessCardShareVideoUrl(input.introVideoUrl, preferredOrigin);
  const introImageUrl = introVideoUrl
    ? ""
    : normalizeMerchantBusinessCardShareImageUrl(input.introImageUrl, preferredOrigin);
  const introImageEffect = introImageUrl && input.introImageEffect !== undefined
    ? normalizeMerchantBusinessCardIntroImageEffect(input.introImageEffect)
    : undefined;
  const introImageEffectDurationMs = introImageEffect && introImageEffect !== "none"
    ? normalizeMerchantBusinessCardIntroImageEffectDurationMs(input.introImageEffectDurationMs)
    : undefined;
  const introPosterUrl =
    introVideoUrl && input.introPosterUrl
      ? normalizeMerchantBusinessCardShareImageUrl(input.introPosterUrl, preferredOrigin)
      : "";
  const introVideoMuted = introVideoUrl ? normalizeOptionalBoolean(input.introVideoMuted, true) : undefined;
  const rawIntroImageDurationSeconds = Number(input.introImageDurationSeconds);
  const introImageDurationSeconds = introImageUrl
    ? Math.max(
        MERCHANT_BUSINESS_CARD_INTRO_IMAGE_MIN_DURATION_SECONDS,
        Math.min(
          MERCHANT_BUSINESS_CARD_INTRO_IMAGE_MAX_DURATION_SECONDS,
          Number.isFinite(rawIntroImageDurationSeconds)
            ? Math.round(rawIntroImageDurationSeconds)
            : MERCHANT_BUSINESS_CARD_INTRO_IMAGE_DEFAULT_DURATION_SECONDS,
        ),
      )
    : undefined;
  const introMusicUrl = normalizeMerchantBusinessCardShareAudioUrl(input.introMusicUrl, preferredOrigin);
  const backgroundMusicUrl = normalizeMerchantBusinessCardShareAudioUrl(input.backgroundMusicUrl, preferredOrigin);
  const contactPageSectionOrder = normalizeMerchantBusinessCardContactSectionOrder(input.contactPageSectionOrder);
  const defaultContactPageSectionOrder = normalizeMerchantBusinessCardContactSectionOrder(undefined);
  const hasCustomContactPageSectionOrder =
    Array.isArray(input.contactPageSectionOrder) &&
    contactPageSectionOrder.join("|") !== defaultContactPageSectionOrder.join("|");
  const showContactPoll = normalizeOptionalBoolean(input.showContactPoll, false) === true;
  const hasContactPollSetting =
    input.showContactPoll !== undefined &&
    input.showContactPoll !== null &&
    (typeof input.showContactPoll !== "string" || normalizeText(input.showContactPoll) !== "");
  const contactPagePollId = normalizeText(input.contactPagePollId).slice(0, 96);
  const contactPagePollBlockId = normalizeText(input.contactPagePollBlockId).slice(0, 160);
  const hasContactPoll = showContactPoll && Boolean(contactPagePollId);
  const showContactSaveButton = normalizeOptionalBoolean(input.showContactSaveButton, true);
  const showContactWebsiteButton = normalizeOptionalBoolean(input.showContactWebsiteButton, true);
  const hasContactSaveButtonSetting =
    input.showContactSaveButton !== undefined &&
    input.showContactSaveButton !== null &&
    (typeof input.showContactSaveButton !== "string" || normalizeText(input.showContactSaveButton) !== "");
  const hasContactWebsiteButtonSetting =
    input.showContactWebsiteButton !== undefined &&
    input.showContactWebsiteButton !== null &&
    (typeof input.showContactWebsiteButton !== "string" || normalizeText(input.showContactWebsiteButton) !== "");
  const detailImageHeight = clampImageDimension(input.detailImageHeight);
  const detailImageX = clampSignedImageOffset(input.detailImageX);
  const detailImageY = clampSignedImageOffset(input.detailImageY);
  const detailImageScale = clampImageScale(input.detailImageScale);
  const detailImageOpacity = clampImageOpacity(input.detailImageOpacity);
  if (!targetUrl) return null;
  const updatedAt = normalizeUpdatedAt(input.updatedAt);
  const imageWidth = clampImageDimension(input.imageWidth);
  const imageHeight = clampImageDimension(input.imageHeight);
  return {
    name: normalizeText(input.name).slice(0, 80),
    ...(imageUrl ? { imageUrl } : {}),
    ...(detailImageUrl ? { detailImageUrl } : {}),
    ...(detailImageUrl && detailImageHeight ? { detailImageHeight } : {}),
    ...(detailImageUrl && detailImageLinkUrl ? { detailImageLinkUrl } : {}),
    ...(detailImageUrl && detailImageX ? { detailImageX } : {}),
    ...(detailImageUrl && detailImageY ? { detailImageY } : {}),
    ...(detailImageUrl && detailImageScale !== 1 ? { detailImageScale } : {}),
    ...(detailImageUrl && detailImageOpacity !== 1 ? { detailImageOpacity } : {}),
    ...(introVideoUrl ? { introVideoUrl, ...(introPosterUrl ? { introPosterUrl } : {}), introVideoMuted } : {}),
    ...(introImageUrl ? { introImageUrl, introImageDurationSeconds } : {}),
    ...(introImageEffect === undefined ? {} : { introImageEffect }),
    ...(introImageEffectDurationMs === undefined ? {} : { introImageEffectDurationMs }),
    ...(introMusicUrl && (introVideoUrl || introImageUrl) ? { introMusicUrl } : {}),
    ...(backgroundMusicUrl ? { backgroundMusicUrl } : {}),
    ...(hasCustomContactPageSectionOrder ? { contactPageSectionOrder } : {}),
    ...(hasContactPoll
      ? {
          showContactPoll: true,
          contactPagePollId,
          ...(contactPagePollBlockId ? { contactPagePollBlockId } : {}),
        }
      : hasContactPollSetting
        ? { showContactPoll: false }
        : {}),
    ...(hasContactSaveButtonSetting ? { showContactSaveButton } : {}),
    ...(hasContactWebsiteButtonSetting ? { showContactWebsiteButton } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    targetUrl,
    ...(normalizeOwnerMerchantId(input.ownerMerchantId) ? { ownerMerchantId: normalizeOwnerMerchantId(input.ownerMerchantId) } : {}),
    ...(imageUrl && imageWidth ? { imageWidth } : {}),
    ...(imageUrl && imageHeight ? { imageHeight } : {}),
    ...(normalizeMerchantBusinessCardShareContact(input.contact, targetUrl)
      ? { contact: normalizeMerchantBusinessCardShareContact(input.contact, targetUrl) }
      : {}),
  };
}

export function normalizeMerchantBusinessCardSharePayload(
  input: {
    name?: string | null;
    imageUrl?: string | null;
    detailImageUrl?: string | null;
    detailImageHeight?: number | null;
    detailImageLinkUrl?: string | null;
    detailImageX?: number | null;
    detailImageY?: number | null;
    detailImageScale?: number | null;
    detailImageOpacity?: number | null;
    introVideoUrl?: string | null;
    introPosterUrl?: string | null;
    introVideoMuted?: boolean | string | null;
    introImageUrl?: string | null;
    introImageDurationSeconds?: number | string | null;
    introImageEffect?: unknown;
    introImageEffectDurationMs?: unknown;
    introMusicUrl?: string | null;
    backgroundMusicUrl?: string | null;
    contactPageSectionOrder?: MerchantBusinessCardContactSectionKey[] | string[] | null;
    showContactPoll?: boolean | string | null;
    contactPagePollId?: string | null;
    contactPagePollBlockId?: string | null;
    showContactSaveButton?: boolean | string | null;
    showContactWebsiteButton?: boolean | string | null;
    targetUrl?: string | null;
    ownerMerchantId?: string | null;
    imageWidth?: number | null;
    imageHeight?: number | null;
    contact?: MerchantBusinessCardShareContact | null;
  },
  preferredOrigin?: string | null,
) {
  return normalizeSharePayload(input, preferredOrigin);
}

export function mergeMerchantBusinessCardSharePollFallback(
  preferred: MerchantBusinessCardSharePayload | null | undefined,
  fallback: MerchantBusinessCardSharePayload | null | undefined,
  preferredOrigin?: string | null,
) {
  const preferredPayload = preferred ? normalizeSharePayload(preferred, preferredOrigin) : null;
  const fallbackPayload = fallback ? normalizeSharePayload(fallback, preferredOrigin) : null;
  if (!preferredPayload) return fallbackPayload;
  let mergedPayload = preferredPayload;
  if (preferredPayload.showContactPoll === undefined && fallbackPayload?.showContactPoll !== undefined) {
    if (!fallbackPayload.showContactPoll || !fallbackPayload.contactPagePollId) {
      mergedPayload = {
        ...mergedPayload,
        showContactPoll: false,
      };
    } else {
      mergedPayload = {
        ...mergedPayload,
        showContactPoll: true,
        contactPagePollId: fallbackPayload.contactPagePollId,
        ...(fallbackPayload.contactPagePollBlockId
          ? { contactPagePollBlockId: fallbackPayload.contactPagePollBlockId }
          : {}),
        ...(preferredPayload.contactPageSectionOrder
          ? {}
          : fallbackPayload.contactPageSectionOrder
            ? { contactPageSectionOrder: fallbackPayload.contactPageSectionOrder }
            : {}),
      };
    }
  }

  if (
    mergedPayload.showContactSaveButton === undefined &&
    fallbackPayload?.showContactSaveButton !== undefined
  ) {
    mergedPayload = {
      ...mergedPayload,
      showContactSaveButton: fallbackPayload.showContactSaveButton,
    };
  }
  if (
    mergedPayload.showContactWebsiteButton === undefined &&
    fallbackPayload?.showContactWebsiteButton !== undefined
  ) {
    mergedPayload = {
      ...mergedPayload,
      showContactWebsiteButton: fallbackPayload.showContactWebsiteButton,
    };
  }

  return {
    ...mergedPayload,
  } satisfies MerchantBusinessCardSharePayload;
}

export function normalizeMerchantBusinessCardShareContact(
  input: MerchantBusinessCardShareContact | null | undefined,
  targetUrl?: string | null,
) {
  if (!input || typeof input !== "object") {
    return undefined;
  }
  const source = input;
  const websiteUrl =
    normalizeMerchantBusinessCardShareTargetUrl(source.websiteUrl) ||
    normalizeMerchantBusinessCardShareTargetUrl(targetUrl);
  const hasExplicitContactFieldOrder = Array.isArray(source.contactFieldOrder) && source.contactFieldOrder.length > 0;
  const contactFieldOrder = hasExplicitContactFieldOrder
    ? normalizeMerchantBusinessCardContactFieldOrder(source.contactFieldOrder)
    : undefined;
  const contactOnlyFields = normalizeContactOnlyFields(source.contactOnlyFields);
  const contactDisplayFields = normalizeContactDisplayFields(source.contactDisplayFields, contactOnlyFields);
  const customLinks = normalizeCustomContactLinks(source.customLinks);
  const contact = {
    ...(clampContactText(source.displayName, 120)
      ? { displayName: clampContactText(source.displayName, 120) }
      : {}),
    ...(clampContactText(source.organization, 120)
      ? { organization: clampContactText(source.organization, 120) }
      : {}),
    ...(clampContactText(source.title, 120)
      ? { title: clampContactText(source.title, 120) }
      : {}),
    ...(clampContactText(source.phone, 80)
      ? { phone: clampContactText(source.phone, 80) }
      : {}),
    ...(normalizeContactPhoneList(source.phones).length > 0
      ? { phones: normalizeContactPhoneList(source.phones) }
      : {}),
    ...(clampContactText(source.email, 160)
      ? { email: clampContactText(source.email, 160) }
      : {}),
    ...(clampContactText(source.address, 240)
      ? { address: clampContactText(source.address, 240) }
      : {}),
    ...(clampContactText(source.invoiceName, 160)
      ? { invoiceName: clampContactText(source.invoiceName, 160) }
      : {}),
    ...(clampContactText(source.invoiceTaxNumber, 120)
      ? { invoiceTaxNumber: clampContactText(source.invoiceTaxNumber, 120) }
      : {}),
    ...(clampContactText(source.invoiceAddress, 240)
      ? { invoiceAddress: clampContactText(source.invoiceAddress, 240) }
      : {}),
    ...(clampContactText(source.wechat, 120)
      ? { wechat: clampContactText(source.wechat, 120) }
      : {}),
    ...(clampContactText(source.whatsapp, 120)
      ? { whatsapp: clampContactText(source.whatsapp, 120) }
      : {}),
    ...(clampContactText(source.twitter, 120)
      ? { twitter: clampContactText(source.twitter, 120) }
      : {}),
    ...(clampContactText(source.weibo, 120)
      ? { weibo: clampContactText(source.weibo, 120) }
      : {}),
    ...(clampContactText(source.telegram, 120)
      ? { telegram: clampContactText(source.telegram, 120) }
      : {}),
    ...(clampContactText(source.linkedin, 120)
      ? { linkedin: clampContactText(source.linkedin, 120) }
      : {}),
    ...(clampContactText(source.discord, 120)
      ? { discord: clampContactText(source.discord, 120) }
      : {}),
    ...(clampContactText(source.facebook, 120)
      ? { facebook: clampContactText(source.facebook, 120) }
      : {}),
    ...(clampContactText(source.instagram, 120)
      ? { instagram: clampContactText(source.instagram, 120) }
      : {}),
    ...(clampContactText(source.tiktok, 120)
      ? { tiktok: clampContactText(source.tiktok, 120) }
      : {}),
    ...(clampContactText(source.douyin, 120)
      ? { douyin: clampContactText(source.douyin, 120) }
      : {}),
    ...(clampContactText(source.xiaohongshu, 120)
      ? { xiaohongshu: clampContactText(source.xiaohongshu, 120) }
      : {}),
    ...(clampContactText(source.googleReview, 500)
      ? { googleReview: clampContactText(source.googleReview, 500) }
      : {}),
    ...(websiteUrl ? { websiteUrl } : {}),
    ...(contactOnlyFields ? { contactOnlyFields } : {}),
    ...(contactDisplayFields ? { contactDisplayFields } : {}),
    ...(customLinks.length > 0 ? { customLinks } : {}),
    ...(clampContactText(source.note, 600)
      ? { note: clampContactText(source.note, 600) }
      : {}),
  } satisfies MerchantBusinessCardShareContact;
  if (!Object.values(contact).some(Boolean)) {
    return undefined;
  }
  return contactFieldOrder ? { ...contact, contactFieldOrder } : contact;
}

export function buildMerchantBusinessCardShareManifestObjectPath(key: string) {
  const normalizedKey = normalizeMerchantBusinessCardShareKey(key);
  if (!normalizedKey) return "";
  return `${MERCHANT_BUSINESS_CARD_SHARE_FOLDER}/${normalizedKey}.json`;
}

function buildPublicStorageObjectUrls(objectPath: string, preferredOrigin?: string | null) {
  const origin = resolveMerchantBusinessCardShareOrigin(preferredOrigin);
  const normalizedPath = normalizeText(objectPath).replace(/^\/+/g, "");
  if (!origin || !normalizedPath) return [];
  return PUBLIC_STORAGE_BUCKET_CANDIDATES.map((bucket) =>
    new URL(`/storage/v1/object/public/${bucket}/${normalizedPath}`, `${origin}/`).toString(),
  );
}

export function buildMerchantBusinessCardShareManifestPublicUrls(key: string, preferredOrigin?: string | null) {
  const objectPath = buildMerchantBusinessCardShareManifestObjectPath(key);
  return buildPublicStorageObjectUrls(objectPath, preferredOrigin);
}

function buildFnv1a32(value: string, seed = 0x811c9dc5) {
  let hash = seed >>> 0;
  for (const char of value) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function buildStableHexHash(value: string) {
  const forward = buildFnv1a32(value, 0x811c9dc5);
  const backward = buildFnv1a32(Array.from(value).reverse().join(""), 0x9e3779b1);
  return `${forward.toString(16).padStart(8, "0")}${backward.toString(16).padStart(8, "0")}`;
}

export function buildMerchantBusinessCardShareLegacyFingerprint(
  input:
    | {
        name?: string | null;
        imageUrl?: string | null;
        detailImageUrl?: string | null;
        detailImageHeight?: number | null;
        detailImageLinkUrl?: string | null;
        detailImageX?: number | null;
        detailImageY?: number | null;
        detailImageScale?: number | null;
        detailImageOpacity?: number | null;
        introVideoUrl?: string | null;
        introPosterUrl?: string | null;
        introVideoMuted?: boolean | string | null;
        introImageUrl?: string | null;
        introImageDurationSeconds?: number | string | null;
        introImageEffect?: unknown;
        introImageEffectDurationMs?: unknown;
        introMusicUrl?: string | null;
        backgroundMusicUrl?: string | null;
        contactPageSectionOrder?: MerchantBusinessCardContactSectionKey[] | string[] | null;
        showContactPoll?: boolean | string | null;
        contactPagePollId?: string | null;
        contactPagePollBlockId?: string | null;
        showContactSaveButton?: boolean | string | null;
        showContactWebsiteButton?: boolean | string | null;
        targetUrl?: string | null;
        ownerMerchantId?: string | null;
        imageWidth?: number | null;
        imageHeight?: number | null;
        contact?: MerchantBusinessCardShareContact | null;
      }
    | MerchantBusinessCardSharePayload
    | null
    | undefined,
  preferredOrigin?: string | null,
) {
  const payload = normalizeSharePayload(input ?? {}, preferredOrigin);
  if (!payload) return "";
  const contact = payload.contact ?? {};
  // Keep existing revocations valid when only the intro image motion changes.
  const fingerprintSource = [
    payload.name,
    payload.imageUrl ?? "",
    payload.detailImageUrl ?? "",
    String(payload.detailImageHeight ?? 0),
    payload.detailImageLinkUrl ?? "",
    String(payload.detailImageX ?? 0),
    String(payload.detailImageY ?? 0),
    String(payload.detailImageScale ?? 1),
    String(payload.detailImageOpacity ?? 1),
    payload.targetUrl,
    String(payload.imageWidth ?? 0),
    String(payload.imageHeight ?? 0),
    (payload.contactPageSectionOrder ?? []).join("|"),
    payload.showContactPoll ? "poll:1" : "",
    payload.contactPagePollId ?? "",
    payload.contactPagePollBlockId ?? "",
    payload.ownerMerchantId ?? "",
    payload.showContactSaveButton === false ? "save:0" : "",
    payload.showContactWebsiteButton === false ? "website:0" : "",
    contact.displayName ?? "",
    contact.organization ?? "",
    contact.title ?? "",
    contact.phone ?? "",
    (contact.phones ?? []).join("|"),
    (contact.contactFieldOrder ?? []).join("|"),
    (contact.contactOnlyFields
      ? Object.entries(contact.contactOnlyFields)
          .filter(([, enabled]) => enabled)
          .map(([key]) => key)
          .join("|")
      : ""),
    encodeContactDisplayFields(contact.contactDisplayFields),
    contact.email ?? "",
    contact.address ?? "",
    contact.invoiceName ?? "",
    contact.invoiceTaxNumber ?? "",
    contact.invoiceAddress ?? "",
    contact.wechat ?? "",
    contact.whatsapp ?? "",
    contact.twitter ?? "",
    contact.weibo ?? "",
    contact.telegram ?? "",
    contact.linkedin ?? "",
    contact.discord ?? "",
    contact.facebook ?? "",
    contact.instagram ?? "",
    contact.tiktok ?? "",
    contact.douyin ?? "",
    contact.xiaohongshu ?? "",
    contact.googleReview ?? "",
    contact.websiteUrl ?? "",
    (contact.customLinks ?? [])
      .map((item) => [item.id, item.label, item.displayText, item.url, item.iconPreset, item.iconUrl, item.bgColor].join("~"))
      .join("|"),
    contact.note ?? "",
    ...(payload.introVideoUrl ? [`introVideo:${payload.introVideoUrl}`] : []),
    ...(payload.introVideoUrl && payload.introPosterUrl ? [`introPoster:${payload.introPosterUrl}`] : []),
    ...(payload.introVideoUrl && payload.introVideoMuted === false ? ["introMuted:false"] : []),
    ...(payload.introImageUrl ? [`introImage:${payload.introImageUrl}`] : []),
    ...(payload.introImageUrl
      ? [`introImageDuration:${payload.introImageDurationSeconds ?? MERCHANT_BUSINESS_CARD_INTRO_IMAGE_DEFAULT_DURATION_SECONDS}`]
      : []),
    // Presentation-only effects and their timing must not change the legacy revocation identity.
    ...(payload.introMusicUrl ? [`introMusic:${payload.introMusicUrl}`] : []),
    ...(payload.backgroundMusicUrl ? [`backgroundMusic:${payload.backgroundMusicUrl}`] : []),
  ].join("\u001f");
  return `legacy-${buildStableHexHash(fingerprintSource)}`;
}

export function buildMerchantBusinessCardShareRevocationByKeyObjectPath(key: string) {
  const normalizedKey = normalizeMerchantBusinessCardShareKey(key);
  if (!normalizedKey) return "";
  return `${MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_KEY_FOLDER}/${normalizedKey}.json`;
}

export function buildMerchantBusinessCardShareRevocationByLegacyPayloadObjectPath(
  input:
    | {
        name?: string | null;
        imageUrl?: string | null;
        detailImageUrl?: string | null;
        detailImageHeight?: number | null;
        detailImageLinkUrl?: string | null;
        detailImageX?: number | null;
        detailImageY?: number | null;
        detailImageScale?: number | null;
        detailImageOpacity?: number | null;
        introVideoUrl?: string | null;
        introPosterUrl?: string | null;
        introVideoMuted?: boolean | string | null;
        introImageUrl?: string | null;
        introImageDurationSeconds?: number | string | null;
        introImageEffect?: unknown;
        introImageEffectDurationMs?: unknown;
        introMusicUrl?: string | null;
        backgroundMusicUrl?: string | null;
        contactPageSectionOrder?: MerchantBusinessCardContactSectionKey[] | string[] | null;
        showContactPoll?: boolean | string | null;
        contactPagePollId?: string | null;
        contactPagePollBlockId?: string | null;
        showContactSaveButton?: boolean | string | null;
        showContactWebsiteButton?: boolean | string | null;
        targetUrl?: string | null;
        ownerMerchantId?: string | null;
        imageWidth?: number | null;
        imageHeight?: number | null;
        contact?: MerchantBusinessCardShareContact | null;
      }
    | MerchantBusinessCardSharePayload
    | null
    | undefined,
  preferredOrigin?: string | null,
) {
  const fingerprint = buildMerchantBusinessCardShareLegacyFingerprint(input, preferredOrigin);
  if (!fingerprint) return "";
  return `${MERCHANT_BUSINESS_CARD_SHARE_REVOCATION_LEGACY_FOLDER}/${fingerprint}.json`;
}

export async function isMerchantBusinessCardShareRevoked(input: {
  shareKey?: string | null;
  payload?: MerchantBusinessCardSharePayload | null;
  preferredOrigin?: string | null;
}) {
  const objectPaths = [
    buildMerchantBusinessCardShareRevocationByKeyObjectPath(normalizeText(input.shareKey)),
    buildMerchantBusinessCardShareRevocationByLegacyPayloadObjectPath(input.payload ?? null, input.preferredOrigin),
  ].filter(Boolean);

  const checks = Array.from(new Set(objectPaths)).flatMap((objectPath) =>
    buildPublicStorageObjectUrls(objectPath, input.preferredOrigin).map(async (url) => {
      try {
        const response = await readBusinessCardStorageObject(url, true);
        return response.exists;
      } catch {
        return false;
      }
    }),
  );

  if (checks.length === 0) return false;
  return (await Promise.all(checks)).some(Boolean);
}

export function buildMerchantBusinessCardShareUrl(input: {
  origin?: string | null;
  shareKey?: string | null;
  name?: string | null;
  imageUrl?: string | null;
  detailImageUrl?: string | null;
  detailImageHeight?: number | null;
  detailImageLinkUrl?: string | null;
  detailImageX?: number | null;
  detailImageY?: number | null;
  detailImageScale?: number | null;
  detailImageOpacity?: number | null;
  introVideoUrl?: string | null;
  introPosterUrl?: string | null;
  introVideoMuted?: boolean | string | null;
  introImageUrl?: string | null;
  introImageDurationSeconds?: number | string | null;
  introImageEffect?: unknown;
  introImageEffectDurationMs?: unknown;
  introMusicUrl?: string | null;
  backgroundMusicUrl?: string | null;
  contactPageSectionOrder?: MerchantBusinessCardContactSectionKey[] | string[] | null;
  showContactPoll?: boolean | string | null;
  contactPagePollId?: string | null;
  contactPagePollBlockId?: string | null;
  showContactSaveButton?: boolean | string | null;
  showContactWebsiteButton?: boolean | string | null;
  ownerMerchantId?: string | null;
  targetUrl: string;
  contact?: MerchantBusinessCardShareContact | null;
}) {
  const origin = resolveMerchantBusinessCardShareOrigin(input.origin, input.targetUrl);
  if (!origin) return "";

  const shareUrl = new URL(MERCHANT_BUSINESS_CARD_SHARE_PATH, `${origin}/`);
  const shareKey = normalizeMerchantBusinessCardShareKey(input.shareKey);
  if (shareKey) {
    shareUrl.pathname = `${MERCHANT_BUSINESS_CARD_SHARE_CARD_PATH}/${shareKey}`;
    shareUrl.search = "";
    return shareUrl.toString();
  }

  const payload = normalizeSharePayload(
    {
      name: input.name,
      imageUrl: input.imageUrl,
      detailImageUrl: input.detailImageUrl,
      detailImageHeight: input.detailImageHeight,
      detailImageLinkUrl: input.detailImageLinkUrl,
      detailImageX: input.detailImageX,
      detailImageY: input.detailImageY,
      detailImageScale: input.detailImageScale,
      detailImageOpacity: input.detailImageOpacity,
      introVideoUrl: input.introVideoUrl,
      introPosterUrl: input.introPosterUrl,
      introVideoMuted: input.introVideoMuted,
      introImageUrl: input.introImageUrl,
      introImageDurationSeconds: input.introImageDurationSeconds,
      introImageEffect: input.introImageEffect,
      introImageEffectDurationMs: input.introImageEffectDurationMs,
      introMusicUrl: input.introMusicUrl,
      backgroundMusicUrl: input.backgroundMusicUrl,
      contactPageSectionOrder: input.contactPageSectionOrder,
      showContactPoll: input.showContactPoll,
      contactPagePollId: input.contactPagePollId,
      contactPagePollBlockId: input.contactPagePollBlockId,
      showContactSaveButton: input.showContactSaveButton,
      showContactWebsiteButton: input.showContactWebsiteButton,
      targetUrl: input.targetUrl,
      ownerMerchantId: input.ownerMerchantId,
      contact: input.contact,
    },
    origin,
  );
  if (!payload) return "";

  if (payload.imageUrl) {
    shareUrl.searchParams.set("image", payload.imageUrl);
  }
  if (payload.detailImageUrl) {
    shareUrl.searchParams.set("detailImage", payload.detailImageUrl);
  }
  if (payload.detailImageHeight) {
    shareUrl.searchParams.set("detailImageHeight", String(payload.detailImageHeight));
  }
  if (payload.detailImageLinkUrl) {
    shareUrl.searchParams.set("detailImageLink", payload.detailImageLinkUrl);
  }
  if (payload.detailImageX) {
    shareUrl.searchParams.set("detailImageX", String(payload.detailImageX));
  }
  if (payload.detailImageY) {
    shareUrl.searchParams.set("detailImageY", String(payload.detailImageY));
  }
  if (payload.detailImageScale && payload.detailImageScale !== 1) {
    shareUrl.searchParams.set("detailImageScale", String(payload.detailImageScale));
  }
  if (payload.detailImageOpacity !== undefined && payload.detailImageOpacity !== 1) {
    shareUrl.searchParams.set("detailImageOpacity", String(payload.detailImageOpacity));
  }
  if (payload.introVideoUrl) {
    shareUrl.searchParams.set("introVideo", payload.introVideoUrl);
    if (payload.introPosterUrl) {
      shareUrl.searchParams.set("introPoster", payload.introPosterUrl);
    }
    if (payload.introVideoMuted === false) {
      shareUrl.searchParams.set("introMuted", "0");
    }
  }
  if (payload.introImageUrl) {
    shareUrl.searchParams.set("introImage", payload.introImageUrl);
    shareUrl.searchParams.set(
      "introImageDuration",
      String(payload.introImageDurationSeconds ?? MERCHANT_BUSINESS_CARD_INTRO_IMAGE_DEFAULT_DURATION_SECONDS),
    );
    if (payload.introImageEffect !== undefined) {
      shareUrl.searchParams.set("introImageEffect", payload.introImageEffect);
    }
    if (payload.introImageEffectDurationMs !== undefined) {
      shareUrl.searchParams.set("introImageEffectDurationMs", String(payload.introImageEffectDurationMs));
    }
  }
  if (payload.introMusicUrl) {
    shareUrl.searchParams.set("introMusic", payload.introMusicUrl);
  }
  if (payload.backgroundMusicUrl) {
    shareUrl.searchParams.set("backgroundMusic", payload.backgroundMusicUrl);
  }
  if (payload.contactPageSectionOrder?.length) {
    shareUrl.searchParams.set("contactSections", payload.contactPageSectionOrder.join(","));
  }
  if (payload.showContactPoll && payload.contactPagePollId) {
    shareUrl.searchParams.set("showPoll", "1");
    shareUrl.searchParams.set("poll", payload.contactPagePollId);
    if (payload.contactPagePollBlockId) {
      shareUrl.searchParams.set("pollBlock", payload.contactPagePollBlockId);
    }
    if (payload.ownerMerchantId) {
      shareUrl.searchParams.set("owner", payload.ownerMerchantId);
    }
  }
  if (payload.showContactSaveButton === false) {
    shareUrl.searchParams.set("showContactSave", "0");
  }
  if (payload.showContactWebsiteButton === false) {
    shareUrl.searchParams.set("showContactWebsite", "0");
  }
  shareUrl.searchParams.set("target", payload.targetUrl);
  if (payload.name) {
    shareUrl.searchParams.set("name", payload.name);
  }
  if (payload.contact?.displayName) {
    shareUrl.searchParams.set("contactName", payload.contact.displayName);
  }
  if (payload.contact?.organization) {
    shareUrl.searchParams.set("organization", payload.contact.organization);
  }
  if (payload.contact?.title) {
    shareUrl.searchParams.set("title", payload.contact.title);
  }
  if (payload.contact?.phone) {
    shareUrl.searchParams.set("phone", payload.contact.phone);
  }
  if (payload.contact?.phones?.length) {
    shareUrl.searchParams.set("phones", payload.contact.phones.join(","));
  }
  if (payload.contact?.contactFieldOrder?.length) {
    shareUrl.searchParams.set("contactOrder", payload.contact.contactFieldOrder.join(","));
  }
  if (payload.contact?.customLinks?.length) {
    shareUrl.searchParams.set("customLinks", JSON.stringify(payload.contact.customLinks));
  }
  const contactOnlyKeys = Object.entries(payload.contact?.contactOnlyFields ?? {})
    .filter(([, enabled]) => enabled)
    .map(([key]) => key);
  if (contactOnlyKeys.length > 0) {
    shareUrl.searchParams.set("contactOnly", contactOnlyKeys.join(","));
  }
  const contactDisplayParam = encodeContactDisplayFields(payload.contact?.contactDisplayFields);
  if (contactDisplayParam) {
    shareUrl.searchParams.set("contactDisplay", contactDisplayParam);
  }
  if (payload.contact?.email) {
    shareUrl.searchParams.set("email", payload.contact.email);
  }
  if (payload.contact?.address) {
    shareUrl.searchParams.set("address", payload.contact.address);
  }
  if (payload.contact?.invoiceName) {
    shareUrl.searchParams.set("invoiceName", payload.contact.invoiceName);
  }
  if (payload.contact?.invoiceTaxNumber) {
    shareUrl.searchParams.set("invoiceTaxNumber", payload.contact.invoiceTaxNumber);
  }
  if (payload.contact?.invoiceAddress) {
    shareUrl.searchParams.set("invoiceAddress", payload.contact.invoiceAddress);
  }
  if (payload.contact?.wechat) {
    shareUrl.searchParams.set("wechat", payload.contact.wechat);
  }
  if (payload.contact?.whatsapp) {
    shareUrl.searchParams.set("whatsapp", payload.contact.whatsapp);
  }
  if (payload.contact?.twitter) {
    shareUrl.searchParams.set("twitter", payload.contact.twitter);
  }
  if (payload.contact?.weibo) {
    shareUrl.searchParams.set("weibo", payload.contact.weibo);
  }
  if (payload.contact?.telegram) {
    shareUrl.searchParams.set("telegram", payload.contact.telegram);
  }
  if (payload.contact?.linkedin) {
    shareUrl.searchParams.set("linkedin", payload.contact.linkedin);
  }
  if (payload.contact?.discord) {
    shareUrl.searchParams.set("discord", payload.contact.discord);
  }
  if (payload.contact?.facebook) {
    shareUrl.searchParams.set("facebook", payload.contact.facebook);
  }
  if (payload.contact?.instagram) {
    shareUrl.searchParams.set("instagram", payload.contact.instagram);
  }
  if (payload.contact?.tiktok) {
    shareUrl.searchParams.set("tiktok", payload.contact.tiktok);
  }
  if (payload.contact?.douyin) {
    shareUrl.searchParams.set("douyin", payload.contact.douyin);
  }
  if (payload.contact?.xiaohongshu) {
    shareUrl.searchParams.set("xiaohongshu", payload.contact.xiaohongshu);
  }
  if (payload.contact?.googleReview) {
    shareUrl.searchParams.set("googleReview", payload.contact.googleReview);
  }
  if (payload.contact?.websiteUrl) {
    shareUrl.searchParams.set("website", payload.contact.websiteUrl);
  }
  if (payload.contact?.note) {
    shareUrl.searchParams.set("note", payload.contact.note);
  }
  return shareUrl.toString();
}

export function parseMerchantBusinessCardShareParams(
  searchParams: SearchParamsLike,
  preferredOrigin?: string | null,
): MerchantBusinessCardSharePayload | null {
  return normalizeSharePayload(
    {
      name: readSearchParam(searchParams, "name"),
      imageUrl: readSearchParam(searchParams, "image"),
      detailImageUrl: readSearchParam(searchParams, "detailImage"),
      detailImageHeight: readNumberSearchParam(searchParams, "detailImageHeight"),
      detailImageLinkUrl: readSearchParam(searchParams, "detailImageLink"),
      detailImageX: readNumberSearchParam(searchParams, "detailImageX"),
      detailImageY: readNumberSearchParam(searchParams, "detailImageY"),
      detailImageScale: readNumberSearchParam(searchParams, "detailImageScale"),
      detailImageOpacity: readNumberSearchParam(searchParams, "detailImageOpacity"),
      introVideoUrl: readSearchParam(searchParams, "introVideo"),
      introPosterUrl: readSearchParam(searchParams, "introPoster"),
      introVideoMuted: readSearchParam(searchParams, "introMuted"),
      introImageUrl: readSearchParam(searchParams, "introImage"),
      introImageDurationSeconds: readNumberSearchParam(searchParams, "introImageDuration"),
      introImageEffect: readOptionalSearchParam(searchParams, "introImageEffect"),
      introImageEffectDurationMs: readOptionalSearchParam(searchParams, "introImageEffectDurationMs"),
      introMusicUrl: readSearchParam(searchParams, "introMusic"),
      backgroundMusicUrl: readSearchParam(searchParams, "backgroundMusic"),
      contactPageSectionOrder: readSearchParam(searchParams, "contactSections")
        ?.split(",")
        .map((item) => item.trim())
        .filter(Boolean) as MerchantBusinessCardContactSectionKey[] | undefined,
      showContactPoll: readSearchParam(searchParams, "showPoll"),
      contactPagePollId: readSearchParam(searchParams, "poll"),
      contactPagePollBlockId: readSearchParam(searchParams, "pollBlock"),
      showContactSaveButton: readSearchParam(searchParams, "showContactSave"),
      showContactWebsiteButton: readSearchParam(searchParams, "showContactWebsite"),
      updatedAt: readSearchParam(searchParams, "updatedAt"),
      targetUrl: readSearchParam(searchParams, "target"),
      ownerMerchantId: readSearchParam(searchParams, "owner"),
      imageWidth: readNumberSearchParam(searchParams, "imageWidth"),
      imageHeight: readNumberSearchParam(searchParams, "imageHeight"),
      contact: {
        displayName: readSearchParam(searchParams, "contactName"),
        organization: readSearchParam(searchParams, "organization"),
        title: readSearchParam(searchParams, "title"),
        phone: readSearchParam(searchParams, "phone"),
        phones: readSearchParam(searchParams, "phones")
          ?.split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        contactFieldOrder: readSearchParam(searchParams, "contactOrder")
          ?.split(",")
          .map((item) => item.trim())
          .filter(Boolean) as MerchantBusinessCardContactDisplayKey[] | undefined,
        customLinks: parseCustomContactLinksParam(readSearchParam(searchParams, "customLinks")),
        contactOnlyFields: Object.fromEntries(
          (readSearchParam(searchParams, "contactOnly")
            ?.split(",")
            .map((item) => item.trim())
            .filter(Boolean)
            .filter(
              (item): item is MerchantBusinessCardContactOnlyFieldKey =>
                (MERCHANT_BUSINESS_CARD_CONTACT_ONLY_FIELD_KEYS as readonly string[]).includes(item),
            ) ?? []
          ).map((key) => [key, true]),
        ) as Partial<MerchantBusinessCardContactOnlyFields>,
        contactDisplayFields: parseContactDisplayFieldsParam(readSearchParam(searchParams, "contactDisplay")),
        email: readSearchParam(searchParams, "email"),
        address: readSearchParam(searchParams, "address"),
        invoiceName: readSearchParam(searchParams, "invoiceName"),
        invoiceTaxNumber: readSearchParam(searchParams, "invoiceTaxNumber"),
        invoiceAddress: readSearchParam(searchParams, "invoiceAddress"),
        wechat: readSearchParam(searchParams, "wechat"),
        whatsapp: readSearchParam(searchParams, "whatsapp"),
        twitter: readSearchParam(searchParams, "twitter"),
        weibo: readSearchParam(searchParams, "weibo"),
        telegram: readSearchParam(searchParams, "telegram"),
        linkedin: readSearchParam(searchParams, "linkedin"),
        discord: readSearchParam(searchParams, "discord"),
        facebook: readSearchParam(searchParams, "facebook"),
        instagram: readSearchParam(searchParams, "instagram"),
        tiktok: readSearchParam(searchParams, "tiktok"),
        douyin: readSearchParam(searchParams, "douyin"),
        xiaohongshu: readSearchParam(searchParams, "xiaohongshu"),
        googleReview: readSearchParam(searchParams, "googleReview") || readSearchParam(searchParams, "google"),
        websiteUrl: readSearchParam(searchParams, "website"),
        note: readSearchParam(searchParams, "note"),
      },
    },
    preferredOrigin,
  );
}

function escapeVCardValue(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function parseStructuredAddress(address: string) {
  const normalized = normalizeText(address);
  if (!normalized) {
    return {
      street: "",
      city: "",
      region: "",
      postalCode: "",
      country: "",
    };
  }

  const segments = normalized
    .split(/\s*\/\s*|\r?\n+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return {
      street: "",
      city: "",
      region: "",
      postalCode: "",
      country: "",
    };
  }

  let postalCode = "";
  const cleanedSegments = segments.map((segment) => {
    const match = segment.match(/\b\d{4,10}\b/);
    if (!postalCode && match?.[0]) {
      postalCode = match[0];
      return segment.replace(match[0], "").replace(/\s{2,}/g, " ").replace(/[,\-\/]\s*$/, "").trim();
    }
    return segment;
  });

  const street = cleanedSegments[0] || "";
  const tailSegments = cleanedSegments.slice(1).filter(Boolean);
  const country = tailSegments.length >= 3 ? tailSegments.at(-1) || "" : "";
  const middleSegments = country ? tailSegments.slice(0, -1) : tailSegments;
  const city = middleSegments[0] || "";
  const region = middleSegments[1] || "";

  return {
    street,
    city,
    region,
    postalCode,
    country,
  };
}

function buildStableContactCode(payload: MerchantBusinessCardSharePayload) {
  const contact = normalizeMerchantBusinessCardShareContact(payload.contact, payload.targetUrl);
  const seed = [
    contact?.displayName || "",
    contact?.organization || "",
    contact?.phone || "",
    contact?.email || "",
    payload.targetUrl || "",
  ].join("|");
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 131 + char.charCodeAt(0)) % 100000;
  }
  const value = ((hash % 99999) + 1).toString().padStart(5, "0");
  return value;
}

export function buildMerchantBusinessCardContactDownloadPath(key: string) {
  const normalizedKey = normalizeMerchantBusinessCardShareKey(key);
  if (!normalizedKey) return "";
  return `${MERCHANT_BUSINESS_CARD_SHARE_CARD_PATH}/${normalizedKey}/contact`;
}

export function buildMerchantBusinessCardContactDownloadUrl(input: {
  origin?: string | null;
  shareKey?: string | null;
  targetUrl?: string | null;
}) {
  const shareKey = normalizeMerchantBusinessCardShareKey(input.shareKey);
  if (!shareKey) return "";
  const origin = resolveMerchantBusinessCardShareOrigin(input.origin, input.targetUrl);
  if (!origin) return "";
  return new URL(buildMerchantBusinessCardContactDownloadPath(shareKey), `${origin}/`).toString();
}

export function buildMerchantBusinessCardLegacyContactDownloadUrl(input: {
  origin?: string | null;
  name?: string | null;
  imageUrl?: string | null;
  detailImageUrl?: string | null;
  detailImageHeight?: number | null;
  detailImageLinkUrl?: string | null;
  detailImageX?: number | null;
  detailImageY?: number | null;
  detailImageScale?: number | null;
  detailImageOpacity?: number | null;
  targetUrl: string;
  contact?: MerchantBusinessCardShareContact | null;
}) {
  const origin = resolveMerchantBusinessCardShareOrigin(input.origin, input.targetUrl);
  if (!origin) return "";
  const url = new URL(`${MERCHANT_BUSINESS_CARD_SHARE_PATH}/contact`, `${origin}/`);
  const payload = normalizeSharePayload(
    {
      name: input.name,
      imageUrl: input.imageUrl,
      detailImageUrl: input.detailImageUrl,
      detailImageHeight: input.detailImageHeight,
      detailImageLinkUrl: input.detailImageLinkUrl,
      detailImageX: input.detailImageX,
      detailImageY: input.detailImageY,
      detailImageScale: input.detailImageScale,
      detailImageOpacity: input.detailImageOpacity,
      targetUrl: input.targetUrl,
      contact: input.contact,
    },
    origin,
  );
  if (!payload) return "";
  if (payload.imageUrl) {
    url.searchParams.set("image", payload.imageUrl);
  }
  if (payload.detailImageUrl) {
    url.searchParams.set("detailImage", payload.detailImageUrl);
  }
  if (payload.detailImageHeight) {
    url.searchParams.set("detailImageHeight", String(payload.detailImageHeight));
  }
  if (payload.detailImageLinkUrl) {
    url.searchParams.set("detailImageLink", payload.detailImageLinkUrl);
  }
  if (payload.detailImageX) {
    url.searchParams.set("detailImageX", String(payload.detailImageX));
  }
  if (payload.detailImageY) {
    url.searchParams.set("detailImageY", String(payload.detailImageY));
  }
  if (payload.detailImageScale && payload.detailImageScale !== 1) {
    url.searchParams.set("detailImageScale", String(payload.detailImageScale));
  }
  if (payload.detailImageOpacity !== undefined && payload.detailImageOpacity !== 1) {
    url.searchParams.set("detailImageOpacity", String(payload.detailImageOpacity));
  }
  url.searchParams.set("target", payload.targetUrl);
  if (payload.name) url.searchParams.set("name", payload.name);
  if (payload.contact?.displayName) url.searchParams.set("contactName", payload.contact.displayName);
  if (payload.contact?.organization) url.searchParams.set("organization", payload.contact.organization);
  if (payload.contact?.title) url.searchParams.set("title", payload.contact.title);
  if (payload.contact?.phone) url.searchParams.set("phone", payload.contact.phone);
  if (payload.contact?.phones?.length) url.searchParams.set("phones", payload.contact.phones.join(","));
  if (payload.contact?.contactFieldOrder?.length) {
    url.searchParams.set("contactOrder", payload.contact.contactFieldOrder.join(","));
  }
  const contactOnlyKeys = Object.entries(payload.contact?.contactOnlyFields ?? {})
    .filter(([, enabled]) => enabled)
    .map(([key]) => key);
  if (contactOnlyKeys.length > 0) {
    url.searchParams.set("contactOnly", contactOnlyKeys.join(","));
  }
  const contactDisplayParam = encodeContactDisplayFields(payload.contact?.contactDisplayFields);
  if (contactDisplayParam) {
    url.searchParams.set("contactDisplay", contactDisplayParam);
  }
  if (payload.contact?.email) url.searchParams.set("email", payload.contact.email);
  if (payload.contact?.address) url.searchParams.set("address", payload.contact.address);
  if (payload.contact?.invoiceName) url.searchParams.set("invoiceName", payload.contact.invoiceName);
  if (payload.contact?.invoiceTaxNumber) url.searchParams.set("invoiceTaxNumber", payload.contact.invoiceTaxNumber);
  if (payload.contact?.invoiceAddress) url.searchParams.set("invoiceAddress", payload.contact.invoiceAddress);
  if (payload.contact?.wechat) url.searchParams.set("wechat", payload.contact.wechat);
  if (payload.contact?.whatsapp) url.searchParams.set("whatsapp", payload.contact.whatsapp);
  if (payload.contact?.twitter) url.searchParams.set("twitter", payload.contact.twitter);
  if (payload.contact?.weibo) url.searchParams.set("weibo", payload.contact.weibo);
  if (payload.contact?.telegram) url.searchParams.set("telegram", payload.contact.telegram);
  if (payload.contact?.linkedin) url.searchParams.set("linkedin", payload.contact.linkedin);
  if (payload.contact?.discord) url.searchParams.set("discord", payload.contact.discord);
  if (payload.contact?.facebook) url.searchParams.set("facebook", payload.contact.facebook);
  if (payload.contact?.instagram) url.searchParams.set("instagram", payload.contact.instagram);
  if (payload.contact?.tiktok) url.searchParams.set("tiktok", payload.contact.tiktok);
  if (payload.contact?.douyin) url.searchParams.set("douyin", payload.contact.douyin);
  if (payload.contact?.xiaohongshu) url.searchParams.set("xiaohongshu", payload.contact.xiaohongshu);
  if (payload.contact?.googleReview) url.searchParams.set("googleReview", payload.contact.googleReview);
  if (payload.contact?.websiteUrl) url.searchParams.set("website", payload.contact.websiteUrl);
  if (payload.contact?.note) url.searchParams.set("note", payload.contact.note);
  return url.toString();
}

export function buildMerchantBusinessCardVCard(payload: MerchantBusinessCardSharePayload) {
  const contact = normalizeMerchantBusinessCardShareContact(payload.contact, payload.targetUrl);
  const displayName = contact?.displayName || normalizeText(payload.name) || "Business Card";
  const organization = contact?.organization || normalizeText(payload.name);
  const structuredAddress = parseStructuredAddress(contact?.address || "");
  const noteLines = [
    contact?.note || "",
    contact?.invoiceName ? `开票名称: ${contact.invoiceName}` : "",
    contact?.invoiceTaxNumber ? `税号: ${contact.invoiceTaxNumber}` : "",
    contact?.invoiceAddress ? `开票地址: ${contact.invoiceAddress}` : "",
  ]
    .flatMap((value) => String(value || "").split("\n"))
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line, index, lines) => lines.indexOf(line) === index);
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${escapeVCardValue(displayName)}`,
    `N:;${escapeVCardValue(displayName)};;;`,
  ];

  if (organization) {
    lines.push(`ORG:${escapeVCardValue(organization)}`);
  }
  if (contact?.title) {
    lines.push(`TITLE:${escapeVCardValue(contact.title)}`);
  }
  if (contact?.phone) {
    lines.push(`TEL;TYPE=CELL:${escapeVCardValue(contact.phone)}`);
  }
  if (contact?.phones?.length) {
    contact.phones
      .filter((value) => value && value !== contact.phone)
      .forEach((value) => {
        lines.push(`TEL;TYPE=WORK:${escapeVCardValue(value)}`);
      });
  }
  if (contact?.email) {
    lines.push(`EMAIL;TYPE=INTERNET:${escapeVCardValue(contact.email)}`);
  }
  if (contact?.address) {
    lines.push(
      `ADR;TYPE=WORK:;;${escapeVCardValue(structuredAddress.street)};${escapeVCardValue(structuredAddress.city)};${escapeVCardValue(structuredAddress.region)};${escapeVCardValue(structuredAddress.postalCode)};${escapeVCardValue(structuredAddress.country)}`,
    );
  }
  if (contact?.websiteUrl) {
    lines.push(`URL:${escapeVCardValue(contact.websiteUrl)}`);
  }
  if (noteLines.length > 0) {
    lines.push(`NOTE:${escapeVCardValue(noteLines.join("\n"))}`);
  }

  lines.push("END:VCARD");
  return lines.join("\r\n");
}

export function buildMerchantBusinessCardVCardFileName(payload: MerchantBusinessCardSharePayload) {
  const contact = normalizeMerchantBusinessCardShareContact(payload.contact, payload.targetUrl);
  const baseName = contact?.displayName || contact?.organization || normalizeText(payload.name) || "business-card";
  const sanitized = baseName
    .replace(/[\\/:*?"<>|]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
  return `${sanitized || "business-card"}-card${buildStableContactCode(payload)}.vcf`;
}

function countShareContactFields(contact?: MerchantBusinessCardShareContact | null) {
  if (!contact) return 0;
  let count = 0;
  const scalarKeys: Array<keyof MerchantBusinessCardShareContact> = [
    "displayName",
    "organization",
    "title",
    "phone",
    "email",
    "address",
    "invoiceName",
    "invoiceTaxNumber",
    "invoiceAddress",
    "wechat",
    "whatsapp",
    "twitter",
    "weibo",
    "telegram",
    "linkedin",
    "discord",
    "facebook",
    "instagram",
    "tiktok",
    "douyin",
    "xiaohongshu",
    "googleReview",
    "websiteUrl",
    "note",
  ];
  for (const key of scalarKeys) {
    if (normalizeText(contact[key] as string | undefined)) {
      count += 1;
    }
  }
  if (Array.isArray(contact.phones)) {
    count += contact.phones.map((value) => normalizeText(value)).filter(Boolean).length;
  }
  if (Array.isArray(contact.contactFieldOrder)) {
    count += contact.contactFieldOrder.filter(Boolean).length;
  }
  if (contact.contactOnlyFields) {
    count += Object.values(contact.contactOnlyFields).filter(Boolean).length;
  }
  if (contact.contactDisplayFields) {
    count += Object.values(contact.contactDisplayFields).filter(
      (field) => field?.businessCard === false || field?.contactCard === false,
    ).length;
  }
  if (Array.isArray(contact.customLinks)) {
    count += contact.customLinks
      .flatMap((item) => [item.label, item.displayText, item.url, item.iconPreset, item.iconUrl])
      .map((value) => normalizeText(value))
      .filter(Boolean).length;
  }
  return count;
}

function choosePreferredSharePayload(candidates: MerchantBusinessCardSharePayload[]) {
  const [latest] = [...candidates].sort((left, right) => {
    const leftTs = Date.parse(left.updatedAt ?? "") || 0;
    const rightTs = Date.parse(right.updatedAt ?? "") || 0;
    if (rightTs !== leftTs) {
      return rightTs - leftTs;
    }
    const contactScoreDiff = countShareContactFields(right.contact) - countShareContactFields(left.contact);
    if (contactScoreDiff !== 0) {
      return contactScoreDiff;
    }
    return 0;
  });
  return latest ?? candidates[0] ?? null;
}

async function collectFastSharePayloads(
  tasks: Array<Promise<MerchantBusinessCardSharePayload | null>>,
  timeoutMs: number,
) {
  const payloads: MerchantBusinessCardSharePayload[] = [];
  const collectors = tasks.map((task) =>
    task
      .then((payload) => {
        if (payload) payloads.push(payload);
      })
      .catch(() => {}),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(collectors),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, Math.max(0, timeoutMs)); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  return payloads;
}

export async function loadMerchantBusinessCardSharePayloadByKey(
  key: string | null | undefined,
  preferredOrigin?: string | null,
) {
  const normalizedKey = normalizeMerchantBusinessCardShareKey(key);
  if (!normalizedKey) return null;

  const payloadTasks = buildMerchantBusinessCardShareManifestPublicUrls(normalizedKey, preferredOrigin).map(async (url) => {
    try {
      const response = await readBusinessCardStorageObject(url);
      if (!response.exists) return null;
      const json = response.payload as MerchantBusinessCardSharePayload | null;
      return normalizeSharePayload(json ?? {}, preferredOrigin);
    } catch {
      return null;
    }
  });

  const fastCandidates = await collectFastSharePayloads(payloadTasks, BUSINESS_CARD_SHARE_MANIFEST_FAST_WAIT_MS);
  const fastPayload = choosePreferredSharePayload(fastCandidates);
  if (fastPayload) return fastPayload;

  const candidates = (await Promise.all(payloadTasks)).filter(
    (payload): payload is MerchantBusinessCardSharePayload => !!payload,
  );
  if (candidates.length === 0) return null;
  return choosePreferredSharePayload(candidates);
}

export async function resolveMerchantBusinessCardSharePayload(
  searchParams: SearchParamsLike,
  preferredOrigin?: string | null,
) {
  const shareKey = readMerchantBusinessCardShareKey(searchParams);
  if (shareKey) {
    if (
      await isMerchantBusinessCardShareRevoked({
        shareKey,
        preferredOrigin,
      })
    ) {
      return null;
    }
    return loadMerchantBusinessCardSharePayloadByKey(shareKey, preferredOrigin);
  }
  const payload = parseMerchantBusinessCardShareParams(searchParams, preferredOrigin);
  if (!payload) return null;
  if (
    await isMerchantBusinessCardShareRevoked({
      payload,
      preferredOrigin,
    })
  ) {
    return null;
  }
  return payload;
}

export function buildMerchantBusinessCardShareTitle(name: string) {
  const normalized = normalizeText(name);
  return normalized || "FAOLLA CARD";
}

export function buildMerchantBusinessCardShareDescription(name: string, targetUrl: string) {
  const normalizedName = normalizeText(name);
  const hostLabel = buildTargetHostLabel(targetUrl);
  if (normalizedName) return `${normalizedName} | FAOLLA CARD`;
  if (hostLabel) return `${hostLabel} | FAOLLA CARD`;
  return "FAOLLA CARD";
}
