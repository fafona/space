import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  buildMerchantBusinessCardShareLegacyFingerprint,
  buildMerchantBusinessCardShareManifestObjectPath,
  buildMerchantBusinessCardShareManifestPublicUrls,
  buildMerchantBusinessCardShareRevocationByKeyObjectPath,
  buildMerchantBusinessCardShareRevocationByLegacyPayloadObjectPath,
  createMerchantBusinessCardShareKey,
  resolveMerchantBusinessCardShareOrigin,
  buildMerchantBusinessCardShareUrl,
  MERCHANT_BUSINESS_CARD_SHARE_RECOVERY_VERSION,
  normalizeMerchantBusinessCardSharePayload,
  normalizeMerchantBusinessCardShareContact,
  normalizeMerchantBusinessCardShareAudioUrl,
  normalizeMerchantBusinessCardShareImageUrl,
  normalizeMerchantBusinessCardShareKey,
  normalizeMerchantBusinessCardShareTargetUrl,
  normalizeMerchantBusinessCardShareVideoUrl,
  type MerchantBusinessCardShareContact,
  type MerchantBusinessCardSharePayload,
} from "@/lib/merchantBusinessCardShare";
import { type MerchantAuthUserSummary } from "@/lib/merchantAuthIdentity";
import {
  MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED,
  isMerchantBusinessCardRichIntroImageEffect,
  resolveMerchantBusinessCardIntroImageFieldsForWrite,
} from "@/lib/merchantBusinessCardIntroImageEffect";
import { readPersonalAccountServiceConfigFromMetadata } from "@/lib/personalAccountServiceConfig";
import {
  normalizeMerchantBusinessCardContactFieldOrder,
  type MerchantBusinessCardAsset,
  type MerchantBusinessCardContactDisplayKey,
  type MerchantBusinessCardContactOnlyFields,
} from "@/lib/merchantBusinessCards";
import { readMerchantAuthCookie, readMerchantRequestAccessTokens } from "@/lib/merchantAuthSession";
import { type PlatformMerchantSnapshotPayload } from "@/lib/platformMerchantSnapshot";
import { loadStoredPlatformMerchantSnapshot, type PlatformMerchantSnapshotStoreClient } from "@/lib/platformMerchantSnapshotStore";
import {
  resolvePlatformAccountIdentityForUser,
  type PlatformIdentitySupabaseClient,
} from "@/lib/platformAccountIdentity";
import { getTrustedMutationRequestErrorResponse, isTrustedSameOriginMutationRequest } from "@/lib/requestMutationGuard";
import { resolveMerchantSessionFromRequest } from "@/lib/serverMerchantSession";
import { createServerSupabaseAuthClient, createServerSupabaseServiceClient } from "@/lib/superAdminServer";
import { isSuperAdminRequestAuthorized } from "@/lib/superAdminRequestAuth";

const BUCKET_CANDIDATES = ["page-assets", "assets", "uploads", "public"] as const;
const PRIMARY_SHARE_BUCKET = BUCKET_CANDIDATES[0];
const SNAPSHOT_CONTACT_FIELD_LABELS: Record<MerchantBusinessCardContactDisplayKey, string> = {
  contactName: "联系人",
  phone: "电话",
  email: "邮箱",
  address: "地址",
  wechat: "微信",
  whatsapp: "WhatsApp",
  twitter: "Twitter",
  weibo: "微博",
  telegram: "Telegram",
  linkedin: "LinkedIn",
  discord: "Discord",
  googleReview: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  douyin: "抖音",
  xiaohongshu: "小红书",
};

type BusinessCardShareRequestBody = {
  merchantId?: unknown;
  key?: unknown;
  name?: unknown;
  imageUrl?: unknown;
  detailImageUrl?: unknown;
  detailImageHeight?: unknown;
  detailImageLinkUrl?: unknown;
  detailImageX?: unknown;
  detailImageY?: unknown;
  detailImageScale?: unknown;
  detailImageOpacity?: unknown;
  introVideoUrl?: unknown;
  introPosterUrl?: unknown;
  introVideoMuted?: unknown;
  introImageUrl?: unknown;
  introImageDurationSeconds?: unknown;
  introImageEffect?: unknown;
  introImageEffectDurationMs?: unknown;
  introImageEffectEditVersion?: unknown;
  reuseOrCreateOnly?: unknown;
  introMusicUrl?: unknown;
  backgroundMusicUrl?: unknown;
  contactPageSectionOrder?: unknown;
  showContactPoll?: unknown;
  contactPagePollId?: unknown;
  contactPagePollBlockId?: unknown;
  showContactSaveButton?: unknown;
  showContactWebsiteButton?: unknown;
  targetUrl?: unknown;
  imageWidth?: unknown;
  imageHeight?: unknown;
  contact?: unknown;
};

type BusinessCardShareDeleteRequestBody = {
  merchantId?: unknown;
  key?: unknown;
  legacyPayload?: unknown;
};

type StorageOperationError = {
  message?: string | null;
} | null;

type PublicStorageBucketClient = {
  upload: (
    objectPath: string,
    body: Blob,
    options: {
      contentType: string;
      cacheControl: string;
      upsert: boolean;
    },
  ) => Promise<{ error: StorageOperationError }>;
  remove: (paths: string[]) => Promise<{ error: StorageOperationError }>;
};

type PublicStorageClient = PlatformMerchantSnapshotStoreClient & {
  storage: {
    from: (bucket: string) => PublicStorageBucketClient;
  };
};

type StoredShareManifest = MerchantBusinessCardSharePayload & {
  ownerMerchantId?: string;
};

type StoredShareManifestRead =
  | { state: "present"; manifest: StoredShareManifest }
  | { state: "absent" }
  | { state: "unavailable" };

type ShareActorContext =
  | {
      kind: "merchant";
      merchantId: string;
    }
  | {
      kind: "personal";
      merchantId: string;
      allowLinkMode: boolean;
    }
  | {
      kind: "super-admin";
      merchantId: string;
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

export function resolveBusinessCardSharePollManifestFields(
  body:
    | Pick<BusinessCardShareRequestBody, "showContactPoll" | "contactPagePollId" | "contactPagePollBlockId">
    | null
    | undefined,
  existing:
    | Pick<MerchantBusinessCardSharePayload, "showContactPoll" | "contactPagePollId" | "contactPagePollBlockId">
    | null
    | undefined,
) {
  const hasExplicitPollSetting = body?.showContactPoll !== undefined && body.showContactPoll !== null;
  if (!hasExplicitPollSetting) {
    if (existing?.showContactPoll === false) return { showContactPoll: false } as const;
    if (existing?.showContactPoll && existing.contactPagePollId) {
      return {
        showContactPoll: true,
        contactPagePollId: normalizeText(existing.contactPagePollId).slice(0, 96),
        ...(normalizeText(existing.contactPagePollBlockId)
          ? { contactPagePollBlockId: normalizeText(existing.contactPagePollBlockId).slice(0, 160) }
          : {}),
      } as const;
    }
    return {};
  }

  if (!normalizeOptionalBoolean(body?.showContactPoll, false)) {
    return { showContactPoll: false } as const;
  }
  const contactPagePollId = (
    normalizeText(body?.contactPagePollId) ||
    (existing?.showContactPoll ? normalizeText(existing.contactPagePollId) : "")
  ).slice(0, 96);
  if (!contactPagePollId) return { showContactPoll: false } as const;
  const contactPagePollBlockId = (
    normalizeText(body?.contactPagePollBlockId) ||
    (existing?.showContactPoll ? normalizeText(existing.contactPagePollBlockId) : "")
  ).slice(0, 160);
  return {
    showContactPoll: true,
    contactPagePollId,
    ...(contactPagePollBlockId ? { contactPagePollBlockId } : {}),
  } as const;
}

export function resolveBusinessCardShareContactActionManifestFields(
  body:
    | Pick<BusinessCardShareRequestBody, "showContactSaveButton" | "showContactWebsiteButton">
    | null
    | undefined,
  existing:
    | Pick<MerchantBusinessCardSharePayload, "showContactSaveButton" | "showContactWebsiteButton">
    | null
    | undefined,
) {
  const resolveSetting = (value: unknown, existingValue: boolean | undefined) => {
    const hasExplicitSetting =
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || normalizeText(value) !== "");
    return hasExplicitSetting ? normalizeOptionalBoolean(value, true) : existingValue;
  };
  const showContactSaveButton = resolveSetting(
    body?.showContactSaveButton,
    existing?.showContactSaveButton,
  );
  const showContactWebsiteButton = resolveSetting(
    body?.showContactWebsiteButton,
    existing?.showContactWebsiteButton,
  );
  return {
    ...(showContactSaveButton !== undefined ? { showContactSaveButton } : {}),
    ...(showContactWebsiteButton !== undefined ? { showContactWebsiteButton } : {}),
  };
}

export function resolveBusinessCardShareIntroImageManifestFields(
  payload: MerchantBusinessCardSharePayload | null,
  previousOwnedManifest?: MerchantBusinessCardSharePayload | null,
  { explicitExpandedEdit = false }: { explicitExpandedEdit?: boolean } = {},
): Pick<MerchantBusinessCardSharePayload, "introImageUrl" | "introImageDurationSeconds" | "introImageEffect" | "introImageEffectDurationMs"> {
  if (!payload?.introImageUrl) return {};
  const toIntro = (value: MerchantBusinessCardSharePayload) => ({
    imageUrl: value.introImageUrl,
    videoUrl: value.introVideoUrl,
    effect: value.introImageEffect,
    durationMs: value.introImageEffectDurationMs,
  });
  const { effect, durationMs } = resolveMerchantBusinessCardIntroImageFieldsForWrite(
    toIntro(payload),
    previousOwnedManifest ? toIntro(previousOwnedManifest) : null,
    { explicitExpandedEdit },
  );
  return {
    introImageUrl: payload.introImageUrl,
    introImageDurationSeconds: payload.introImageDurationSeconds,
    ...(effect === undefined ? {} : { introImageEffect: effect }),
    ...(durationMs === undefined ? {} : { introImageEffectDurationMs: durationMs }),
  };
}

export function resolveBusinessCardShareIntroImageEditAcknowledgment(
  shareKey: string,
  requested: Pick<MerchantBusinessCardSharePayload, "introImageEffect" | "introImageEffectDurationMs">,
  written: StoredShareManifest,
  readBack: StoredShareManifestRead,
  preferredOrigin: string,
) {
  const expected = normalizeStoredShareManifest(written, preferredOrigin);
  if (!expected?.ownerMerchantId || !expected.updatedAt || readBack.state !== "present" ||
      JSON.stringify(readBack.manifest) !== JSON.stringify(expected)) return undefined;
  const effect = expected.introImageEffect ?? "none";
  const durationMs = expected.introImageEffectDurationMs ?? null;
  if (effect !== (requested.introImageEffect ?? "none") || durationMs !== (requested.introImageEffectDurationMs ?? null)) return undefined;
  return { version: 2 as const, shareKey, effect, durationMs };
}

function normalizeMerchantId(value: unknown) {
  const normalized = normalizeText(value);
  return /^\d{8}$/.test(normalized) ? normalized : "";
}

function normalizeImageDimension(value: unknown) {
  const normalized = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
  return normalized >= 120 && normalized <= 4096 ? normalized : 0;
}

function normalizePhoneList(value: unknown) {
  return Array.isArray(value)
    ? value
        .map((item) => normalizeText(item))
        .filter(Boolean)
        .slice(0, 2)
    : [];
}

function createShareKey(body?: BusinessCardShareRequestBody | null) {
  const contact =
    body?.contact && typeof body.contact === "object" ? (body.contact as Record<string, unknown>) : undefined;
  return createMerchantBusinessCardShareKey({
    contactName: normalizeText(contact?.displayName ?? contact?.contactName),
    name: normalizeText(body?.name),
    targetUrl: normalizeText(body?.targetUrl),
  });
}

function createJsonBlob(value: unknown) {
  return new Blob([JSON.stringify(value)], { type: "application/json; charset=utf-8" });
}

function countShareContactFields(contact?: MerchantBusinessCardShareContact | null) {
  if (!contact) return 0;
  let count = 0;
  [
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
  ].forEach((key) => {
    if (normalizeText((contact as Record<string, unknown>)[key])) {
      count += 1;
    }
  });
  count += normalizePhoneList(contact.phones).length;
  count += Array.isArray(contact.contactFieldOrder) ? contact.contactFieldOrder.filter(Boolean).length : 0;
  count += contact.contactOnlyFields ? Object.values(contact.contactOnlyFields).filter(Boolean).length : 0;
  count += contact.contactDisplayFields
    ? Object.values(contact.contactDisplayFields).filter(
        (field) => field?.businessCard === false || field?.contactCard === false,
      ).length
    : 0;
  count += Array.isArray(contact.customLinks)
    ? contact.customLinks
        .flatMap((item) => [item.label, item.displayText, item.url, item.iconPreset, item.iconUrl])
        .map((value) => normalizeText(value))
        .filter(Boolean).length
    : 0;
  return count;
}

function normalizeStoredShareManifest(value: unknown, preferredOrigin: string) {
  if (!value || typeof value !== "object") return null;
  const payload = normalizeMerchantBusinessCardSharePayload(value as Record<string, unknown>, preferredOrigin);
  if (!payload) return null;
  return {
    ...payload,
    ...(normalizeMerchantId((value as { ownerMerchantId?: unknown }).ownerMerchantId)
      ? { ownerMerchantId: normalizeMerchantId((value as { ownerMerchantId?: unknown }).ownerMerchantId) }
      : {}),
  } satisfies StoredShareManifest;
}

async function loadStoredShareManifest(shareKey: string, preferredOrigin: string) {
  const normalizedShareKey = normalizeMerchantBusinessCardShareKey(shareKey);
  if (!normalizedShareKey) return null;

  const candidates = (
    await Promise.all(
      buildMerchantBusinessCardShareManifestPublicUrls(normalizedShareKey, preferredOrigin).map(async (url) => {
        try {
          const response = await fetch(url, {
            cache: "no-store",
            next: { revalidate: 0 },
          });
          if (!response.ok) return null;
          return normalizeStoredShareManifest(await response.json().catch(() => null), preferredOrigin);
        } catch {
          return null;
        }
      }),
    )
  ).filter((payload): payload is StoredShareManifest => !!payload);

  if (candidates.length === 0) return null;

  const [latest] = [...candidates].sort((left, right) => {
    const ownerDiff = Number(Boolean(right.ownerMerchantId)) - Number(Boolean(left.ownerMerchantId));
    if (ownerDiff !== 0) return ownerDiff;
    const updatedAtDiff = Date.parse(right.updatedAt ?? "") - Date.parse(left.updatedAt ?? "");
    if (Number.isFinite(updatedAtDiff) && updatedAtDiff !== 0) return updatedAtDiff;
    return countShareContactFields(right.contact) - countShareContactFields(left.contact);
  });
  return latest ?? candidates[0] ?? null;
}

function isAuthoritativeManifestMiss(status: number, body: Record<string, unknown>) {
  if (status !== 404 && status !== 400) return false;
  const code = body.code ?? body.error;
  if (status === 404 && (code === "NoSuchKey" || code === "NoSuchBucket")) return true;
  return (body.statusCode === "404" || body.statusCode === 404) &&
    (body.message === "Object not found" || body.message === "Bucket not found");
}

async function readBoundedManifestJson(response: Response): Promise<Record<string, unknown>> {
  if (!response.body) throw new Error("manifest_read_unavailable");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const limit = 128 * 1024;
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw new Error("manifest_read_unavailable");
      text += decoder.decode(value, { stream: true });
    }
    const body: unknown = JSON.parse(text + decoder.decode());
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("manifest_read_unavailable");
    return body as Record<string, unknown>;
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

export async function loadStoredShareManifestForMutation(
  input: { supabaseUrl: string; serviceRoleKey: string; shareKey: string; preferredOrigin: string },
  { fetchImpl = fetch, timeoutMs = 3500 }: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<StoredShareManifestRead> {
  const objectPath = buildMerchantBusinessCardShareManifestObjectPath(input.shareKey);
  if (!objectPath || !input.serviceRoleKey) return { state: "unavailable" };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const base = new URL(input.supabaseUrl);
    if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
      return { state: "unavailable" };
    }
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("manifest_read_unavailable"));
      }, timeoutMs);
    });
    const reads = BUCKET_CANDIDATES.map(async (bucket): Promise<StoredShareManifest | null> => {
      // Use the same configured Storage authority as the writer. Authenticated
      // object GETs must not inherit the public image CDN's long retention.
      const url = new URL(base);
      url.pathname = `${base.pathname.replace(/\/+$/, "")}/storage/v1/object/${bucket}/${objectPath}`;
      url.searchParams.set("_ts", String(Date.now()));
      const response = await fetchImpl(url, {
        method: "GET",
        headers: {
          apikey: input.serviceRoleKey,
          authorization: `Bearer ${input.serviceRoleKey}`,
          "cache-control": "no-store, no-cache",
        },
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      });
      if (response.status !== 200 && response.status !== 400 && response.status !== 404) {
        void response.body?.cancel().catch(() => undefined);
        throw new Error("manifest_read_unavailable");
      }
      const body = await readBoundedManifestJson(response);
      if (!response.ok) {
        if (isAuthoritativeManifestMiss(response.status, body)) return null;
        throw new Error("manifest_read_unavailable");
      }
      const manifest = normalizeStoredShareManifest(body, input.preferredOrigin);
      if (!manifest || (Object.hasOwn(body, "ownerMerchantId") && !manifest.ownerMerchantId) ||
        (Object.hasOwn(body, "introImageEffectDurationMs") && manifest.introImageEffectDurationMs === undefined)) {
        throw new Error("manifest_read_unavailable");
      }
      return manifest;
    });
    const copies = await Promise.race([Promise.all(reads), deadline]);
    const existing = copies.filter((copy): copy is StoredShareManifest => copy !== null);
    if (existing.length === 0) return { state: "absent" };
    const owners = new Set(existing.flatMap((copy) => copy.ownerMerchantId ? [copy.ownerMerchantId] : []));
    if (owners.size > 1) return { state: "unavailable" };
    const versionTime = (copy: StoredShareManifest) => Date.parse(copy.updatedAt ?? "");
    const dated = existing.filter((copy) => Number.isFinite(versionTime(copy)));
    const newest = dated.reduce<StoredShareManifest | undefined>((latest, copy) =>
      !latest || versionTime(copy) > versionTime(latest) ? copy : latest, undefined) ?? existing[0]!;
    const sameVersion = JSON.stringify(newest);
    if (existing.some((copy) =>
      // An undated or equally recent copy cannot safely be treated as stale.
      (!Number.isFinite(versionTime(copy)) || versionTime(copy) === versionTime(newest)) &&
      JSON.stringify(copy) !== sameVersion)) {
      return { state: "unavailable" };
    }
    if (owners.size > 0 && !newest.ownerMerchantId) return { state: "unavailable" };
    return { state: "present", manifest: newest };
  } catch {
    return { state: "unavailable" };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export function isStorageObjectMissingError(message: string) {
  return /not found|does not exist|no such object|status code 404|resource was not found/i.test(
    normalizeText(message),
  );
}

async function uploadPublicJsonObject(
  supabase: PublicStorageClient,
  objectPath: string,
  payload: unknown,
) {
  const blob = createJsonBlob(payload);
  const failedBuckets: Array<{ bucket: string; message: string }> = [];

  for (const bucket of BUCKET_CANDIDATES) {
    const uploaded = await supabase.storage.from(bucket).upload(objectPath, blob, {
      contentType: "application/json; charset=utf-8",
      cacheControl: "31536000",
      upsert: true,
    });
    if (!uploaded.error) {
      return {
        ok: true as const,
        bucket,
      };
    }

    failedBuckets.push({
      bucket,
      message: normalizeText(uploaded.error.message) || "share_revocation_upload_failed",
    });
  }

  return {
    ok: false as const,
    failedBuckets,
  };
}

async function removePublicObject(
  supabase: PublicStorageClient,
  objectPath: string,
) {
  const deletedBuckets: string[] = [];
  const missingBuckets: string[] = [];
  const failedBuckets: Array<{ bucket: string; message: string }> = [];

  for (const bucket of BUCKET_CANDIDATES) {
    const removed = await supabase.storage.from(bucket).remove([objectPath]);
    if (!removed.error) {
      deletedBuckets.push(bucket);
      continue;
    }

    const message = normalizeText(removed.error.message);
    if (isStorageObjectMissingError(message)) {
      missingBuckets.push(bucket);
      continue;
    }

    failedBuckets.push({
      bucket,
      message: message || "share_manifest_delete_failed",
    });
  }

  return {
    deletedBuckets,
    missingBuckets,
    failedBuckets,
  };
}

function normalizeSnapshotCardContactOnlyFields(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<MerchantBusinessCardContactOnlyFields>;
  const enabledEntries = Object.entries(source).filter(([, enabled]) => enabled === true);
  if (enabledEntries.length === 0) return undefined;
  return Object.fromEntries(enabledEntries) as Partial<MerchantBusinessCardContactOnlyFields>;
}

function buildSnapshotCardSharePayload(card: MerchantBusinessCardAsset, preferredOrigin: string) {
  const orderedKeys = normalizeMerchantBusinessCardContactFieldOrder(card.contactFieldOrder);
  const phones = normalizePhoneList(card.contacts?.phones ?? []);
  const extraPhoneLines = phones
    .slice(1)
    .map((value, index) => `${index === 0 ? "工作" : `工作${index + 1}`}: ${value}`);
  const socialLines = orderedKeys
    .filter((key) => key !== "contactName" && key !== "phone" && key !== "email" && key !== "address")
    .map((key) => {
      const normalizedValue = normalizeText(card.contacts?.[key]);
      return normalizedValue ? `${SNAPSHOT_CONTACT_FIELD_LABELS[key]}: ${normalizedValue}` : "";
    })
    .filter(Boolean);
  const primaryPhone = phones[0] || normalizeText(card.contacts?.phone);

  return normalizeMerchantBusinessCardSharePayload(
    {
      name: normalizeText(card.name),
      imageUrl: normalizeText(card.shareImageUrl) || normalizeText(card.imageUrl),
      detailImageUrl: normalizeText(card.contactPagePublicImageUrl) || normalizeText(card.contactPageImageUrl),
      detailImageHeight:
        typeof card.contactPageImageHeight === "number" ? Math.round(card.contactPageImageHeight) : undefined,
      detailImageLinkUrl: normalizeText(card.contactPageImageLinkUrl),
      detailImageX: typeof card.contactPageImageX === "number" ? Math.round(card.contactPageImageX) : undefined,
      detailImageY: typeof card.contactPageImageY === "number" ? Math.round(card.contactPageImageY) : undefined,
      detailImageScale:
        typeof card.contactPageImageScale === "number" ? Math.round(card.contactPageImageScale * 100) / 100 : undefined,
      detailImageOpacity:
        typeof card.contactPageImageOpacity === "number"
          ? Math.round(Math.max(0, Math.min(1, card.contactPageImageOpacity)) * 100) / 100
          : undefined,
      introVideoUrl: normalizeText(card.contactIntroVideoUrl),
      introPosterUrl: normalizeText(card.contactIntroVideoPosterUrl),
      introVideoMuted: card.contactIntroVideoMuted,
      introImageUrl: normalizeText(card.contactIntroImageUrl),
      introImageDurationSeconds: card.contactIntroImageDurationSeconds,
      introImageEffect: card.contactIntroImageEffect,
      introImageEffectDurationMs: card.contactIntroImageEffectDurationMs,
      introMusicUrl: normalizeText(card.contactIntroMusicUrl),
      backgroundMusicUrl: normalizeText(card.contactBackgroundMusicUrl),
      contactPageSectionOrder: card.contactPageSectionOrder,
      showContactPoll: card.showContactPoll,
      contactPagePollId: card.contactPagePollId,
      contactPagePollBlockId: card.contactPagePollBlockId,
      showContactSaveButton: card.showContactSaveButton,
      showContactWebsiteButton: card.showContactWebsiteButton,
      targetUrl: normalizeText(card.targetUrl),
      imageWidth: typeof card.width === "number" ? Math.round(card.width) : undefined,
      imageHeight: typeof card.height === "number" ? Math.round(card.height) : undefined,
      contact: {
        displayName: normalizeText(card.contacts?.contactName) || normalizeText(card.name),
        organization: normalizeText(card.name),
        title: normalizeText(card.title),
        phone: primaryPhone,
        phones,
        email: normalizeText(card.contacts?.email),
        address: normalizeText(card.contacts?.address),
        invoiceName: normalizeText(card.invoice?.name),
        invoiceTaxNumber: normalizeText(card.invoice?.taxNumber),
        invoiceAddress: normalizeText(card.invoice?.address),
        wechat: normalizeText(card.contacts?.wechat),
        whatsapp: normalizeText(card.contacts?.whatsapp),
        twitter: normalizeText(card.contacts?.twitter),
        weibo: normalizeText(card.contacts?.weibo),
        telegram: normalizeText(card.contacts?.telegram),
        linkedin: normalizeText(card.contacts?.linkedin),
        discord: normalizeText(card.contacts?.discord),
        facebook: normalizeText(card.contacts?.facebook),
        instagram: normalizeText(card.contacts?.instagram),
        tiktok: normalizeText(card.contacts?.tiktok),
        douyin: normalizeText(card.contacts?.douyin),
        xiaohongshu: normalizeText(card.contacts?.xiaohongshu),
        googleReview: normalizeText(card.contacts?.googleReview),
        contactFieldOrder: orderedKeys,
        customLinks: card.customContactLinks,
        ...(normalizeSnapshotCardContactOnlyFields(card.contactOnlyFields)
          ? { contactOnlyFields: normalizeSnapshotCardContactOnlyFields(card.contactOnlyFields) }
          : {}),
        contactDisplayFields: card.contactDisplayFields,
        websiteUrl: normalizeText(card.targetUrl),
        note: [...extraPhoneLines, ...socialLines].join("\n"),
      },
    },
    preferredOrigin,
  );
}

export function findShareOwnerMerchantIdInSnapshotPayload(
  snapshotPayload: PlatformMerchantSnapshotPayload | null,
  input: {
    shareKey?: string;
    legacyPayload?: MerchantBusinessCardSharePayload | null;
    preferredOrigin: string;
  },
) {
  const normalizedShareKey = normalizeMerchantBusinessCardShareKey(input.shareKey);
  const legacyFingerprint = input.legacyPayload
    ? buildMerchantBusinessCardShareLegacyFingerprint(input.legacyPayload, input.preferredOrigin)
    : "";
  if (!normalizedShareKey && !legacyFingerprint) return "";

  if (!snapshotPayload) return "";

  for (const site of snapshotPayload.snapshot) {
    const merchantId = normalizeMerchantId(site.id);
    if (!merchantId) continue;
    const cards = Array.isArray(site.businessCards) ? site.businessCards : [];
    if (
      normalizedShareKey &&
      cards.some((card) => normalizeMerchantBusinessCardShareKey(card.shareKey) === normalizedShareKey)
    ) {
      return merchantId;
    }
    if (!legacyFingerprint) continue;
    const matchedLegacyCard = cards.some((card) => {
      const payload = buildSnapshotCardSharePayload(card, input.preferredOrigin);
      if (!payload) return false;
      return buildMerchantBusinessCardShareLegacyFingerprint(payload, input.preferredOrigin) === legacyFingerprint;
    });
    if (matchedLegacyCard) {
      return merchantId;
    }
  }

  return "";
}

async function findSnapshotShareOwnerMerchantId(
  supabase: PublicStorageClient,
  input: {
    shareKey?: string;
    legacyPayload?: MerchantBusinessCardSharePayload | null;
    preferredOrigin: string;
  },
) {
  const snapshotPayload = await loadStoredPlatformMerchantSnapshot(supabase as unknown as PlatformMerchantSnapshotStoreClient);
  return findShareOwnerMerchantIdInSnapshotPayload(snapshotPayload, input);
}

async function resolveShareActorContext(request: Request, hintedMerchantId: string) {
  if (await isSuperAdminRequestAuthorized(request)) {
    return {
      kind: "super-admin",
      merchantId: hintedMerchantId,
    } satisfies ShareActorContext;
  }

  const session = await resolveMerchantSessionFromRequest(request, {
    hintedMerchantId,
  }).catch(() => null);
  if (session?.merchantId) {
    return {
      kind: "merchant",
      merchantId: session.merchantId,
    } satisfies ShareActorContext;
  }

  const authSupabase = createServerSupabaseAuthClient();
  const adminSupabase = createServerSupabaseServiceClient() as unknown as PlatformIdentitySupabaseClient | null;
  if (!authSupabase || !adminSupabase) return null;

  const accessTokens = readMerchantRequestAccessTokens(request);
  const fallbackAccessToken = readMerchantAuthCookie(request);
  const candidates = [...accessTokens, fallbackAccessToken].map((value) => normalizeText(value)).filter(Boolean);
  let user: MerchantAuthUserSummary | null = null;
  for (const accessToken of candidates) {
    const { data, error } = await authSupabase.auth.getUser(accessToken).catch(() => ({ data: null, error: true }));
    if (!error && data?.user) {
      user = data.user as MerchantAuthUserSummary;
      break;
    }
  }
  if (!user?.id) return null;

  const identity = await resolvePlatformAccountIdentityForUser(adminSupabase, user);
  if (identity.accountType !== "personal" || !identity.accountId) return null;

  return {
    kind: "personal",
    merchantId: identity.accountId,
    allowLinkMode: readPersonalAccountServiceConfigFromMetadata(user).allowBusinessCardLinkMode,
  } satisfies ShareActorContext;
}

function canActorManageShare(actor: ShareActorContext, ownerMerchantId: string) {
  if (actor.kind === "super-admin") return true;
  return actor.merchantId === ownerMerchantId;
}

export function canWriteBusinessCardShareExpandedIntroImageEdit(
  version: unknown,
  actor: ShareActorContext,
  existingOwnerMerchantId: string,
  hasExistingManifest: boolean,
) {
  if (version !== 2) return false;
  if (existingOwnerMerchantId) return canActorManageShare(actor, existingOwnerMerchantId);
  return !hasExistingManifest && normalizeMerchantId(actor.merchantId) !== "";
}

function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json(
    {
      ok: false,
      error,
      ...(extra ?? {}),
    },
    { status },
  );
}

export async function POST(request: Request) {
  if (!isTrustedSameOriginMutationRequest(request)) {
    return getTrustedMutationRequestErrorResponse();
  }

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const serviceRoleKey =
    (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim() ||
    (process.env.NEXT_SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonError(503, "share_service_unavailable");
  }

  let body: BusinessCardShareRequestBody | null = null;
  try {
    body = (await request.json()) as BusinessCardShareRequestBody;
  } catch {
    return jsonError(400, "invalid_json");
  }

  const hintedMerchantId = normalizeMerchantId(body?.merchantId);
  const actor = await resolveShareActorContext(request, hintedMerchantId);
  if (!actor) {
    return jsonError(401, "unauthorized");
  }
  if (actor.kind === "personal" && !actor.allowLinkMode) {
    return jsonError(403, "share_link_mode_not_allowed");
  }
  const reuseOrCreateOnly = body?.reuseOrCreateOnly === true;
  if ((body?.reuseOrCreateOnly !== undefined && !reuseOrCreateOnly) ||
      (reuseOrCreateOnly && body?.introImageEffectEditVersion !== undefined)) {
    return jsonError(400, "invalid_share_write_intent");
  }

  const shareKey = normalizeMerchantBusinessCardShareKey(normalizeText(body?.key)) || createShareKey(body);
  const name = normalizeText(body?.name).slice(0, 80);
  const targetUrl = normalizeMerchantBusinessCardShareTargetUrl(normalizeText(body?.targetUrl));
  const shareOrigin = resolveMerchantBusinessCardShareOrigin(request.url, targetUrl);
  const imageUrl = normalizeMerchantBusinessCardShareImageUrl(normalizeText(body?.imageUrl), shareOrigin || request.url);
  const detailImageUrl = normalizeMerchantBusinessCardShareImageUrl(
    normalizeText(body?.detailImageUrl),
    shareOrigin || request.url,
  );
  const introVideoUrl = normalizeMerchantBusinessCardShareVideoUrl(
    normalizeText(body?.introVideoUrl),
    shareOrigin || request.url,
  );
  const introPosterUrl =
    introVideoUrl && body?.introPosterUrl
      ? normalizeMerchantBusinessCardShareImageUrl(normalizeText(body.introPosterUrl), shareOrigin || request.url)
      : "";
  const introVideoMuted = introVideoUrl ? normalizeOptionalBoolean(body?.introVideoMuted, true) : undefined;
  const introImageUrl = introVideoUrl
    ? ""
    : normalizeMerchantBusinessCardShareImageUrl(
        normalizeText(body?.introImageUrl),
        shareOrigin || request.url,
      );
  const introMusicUrl = normalizeMerchantBusinessCardShareAudioUrl(
    normalizeText(body?.introMusicUrl),
    shareOrigin || request.url,
  );
  const backgroundMusicUrl = normalizeMerchantBusinessCardShareAudioUrl(
    normalizeText(body?.backgroundMusicUrl),
    shareOrigin || request.url,
  );
  const detailImageHeight = normalizeImageDimension(body?.detailImageHeight);
  const imageWidth = normalizeImageDimension(body?.imageWidth);
  const imageHeight = normalizeImageDimension(body?.imageHeight);
  const contact = normalizeMerchantBusinessCardShareContact(
    body?.contact && typeof body.contact === "object" ? (body.contact as Record<string, unknown>) : undefined,
    targetUrl,
  );
  const normalizedPayload = normalizeMerchantBusinessCardSharePayload(
    {
      name,
      imageUrl,
      detailImageUrl,
      detailImageHeight,
      detailImageLinkUrl:
        typeof body?.detailImageLinkUrl === "string" ? normalizeText(body.detailImageLinkUrl) : undefined,
      detailImageX: typeof body?.detailImageX === "number" ? body.detailImageX : undefined,
      detailImageY: typeof body?.detailImageY === "number" ? body.detailImageY : undefined,
      detailImageScale: typeof body?.detailImageScale === "number" ? body.detailImageScale : undefined,
      detailImageOpacity: typeof body?.detailImageOpacity === "number" ? body.detailImageOpacity : undefined,
      introVideoUrl,
      introPosterUrl,
      introVideoMuted,
      introImageUrl,
      introImageDurationSeconds:
        typeof body?.introImageDurationSeconds === "number" || typeof body?.introImageDurationSeconds === "string"
          ? body.introImageDurationSeconds
          : undefined,
      introImageEffect: body?.introImageEffect,
      introImageEffectDurationMs: body?.introImageEffectDurationMs,
      introMusicUrl,
      backgroundMusicUrl,
      contactPageSectionOrder: Array.isArray(body?.contactPageSectionOrder)
        ? (body.contactPageSectionOrder as string[])
        : undefined,
      showContactPoll: body?.showContactPoll as boolean | string | undefined,
      contactPagePollId: typeof body?.contactPagePollId === "string" ? body.contactPagePollId : undefined,
      contactPagePollBlockId:
        typeof body?.contactPagePollBlockId === "string" ? body.contactPagePollBlockId : undefined,
      showContactSaveButton: body?.showContactSaveButton as boolean | string | undefined,
      showContactWebsiteButton: body?.showContactWebsiteButton as boolean | string | undefined,
      targetUrl,
      imageWidth,
      imageHeight,
      contact,
    },
    shareOrigin || request.url,
  );
  if (!shareKey || !imageUrl || !targetUrl || !shareOrigin) {
    return jsonError(400, "invalid_payload");
  }

  const objectPath = buildMerchantBusinessCardShareManifestObjectPath(shareKey);
  if (!objectPath) {
    return jsonError(400, "invalid_payload");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }) as unknown as PublicStorageClient;
  const storedManifest = await loadStoredShareManifestForMutation({
    supabaseUrl,
    serviceRoleKey,
    shareKey,
    preferredOrigin: request.url,
  });
  if (storedManifest.state === "unavailable") {
    return jsonError(503, "share_manifest_read_unavailable");
  }
  const existingManifest = storedManifest.state === "present" ? storedManifest.manifest : null;
  const existingOwnerMerchantId =
    existingManifest?.ownerMerchantId ||
    (await findSnapshotShareOwnerMerchantId(supabase, {
      shareKey,
      preferredOrigin: request.url,
    }));

  if ((existingManifest || reuseOrCreateOnly) && existingOwnerMerchantId &&
      !canActorManageShare(actor, existingOwnerMerchantId)) {
    return jsonError(403, "share_forbidden", { shareKey });
  }
  if (existingManifest && !existingOwnerMerchantId && (actor.kind !== "super-admin" || reuseOrCreateOnly)) {
    return jsonError(403, "share_owner_not_found", { shareKey });
  }
  if (reuseOrCreateOnly && existingManifest) {
    // Sharing a card in a conversation is not an edit. Return the existing
    // owner's canonical link without republishing the caller's card snapshot.
    return NextResponse.json({
      ok: true,
      shareKey,
      shareUrl: buildMerchantBusinessCardShareUrl({
        origin: request.url, shareKey, targetUrl: existingManifest.targetUrl,
      }),
    });
  }

  // The client marker only selects new edit semantics after the owner check.
  // It is not share data, and does not authorize an update to another card.
  const explicitExpandedEdit = canWriteBusinessCardShareExpandedIntroImageEdit(
    body?.introImageEffectEditVersion, actor, existingOwnerMerchantId, existingManifest !== null,
  );
  if (body?.introImageEffectEditVersion === 2 && !explicitExpandedEdit) {
    return jsonError(403, "share_intro_edit_forbidden");
  }
  if (explicitExpandedEdit && !MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED && (
    isMerchantBusinessCardRichIntroImageEffect(normalizedPayload?.introImageEffect) ||
    isMerchantBusinessCardRichIntroImageEffect(existingManifest?.introImageEffect)
  )) {
    return jsonError(409, "share_rich_intro_edit_unavailable");
  }
  if (explicitExpandedEdit && (!normalizedPayload || body?.introImageEffect !== (normalizedPayload.introImageEffect ?? "none") ||
      (body?.introImageEffectDurationMs ?? null) !== (normalizedPayload.introImageEffectDurationMs ?? null))) {
    return jsonError(400, "share_intro_edit_invalid");
  }

  const payload = {
    name,
    imageUrl,
    ...(detailImageUrl ? { detailImageUrl } : {}),
    ...(detailImageUrl && detailImageHeight ? { detailImageHeight } : {}),
    ...(detailImageUrl && normalizedPayload?.detailImageLinkUrl
      ? { detailImageLinkUrl: normalizedPayload.detailImageLinkUrl }
      : {}),
    ...(detailImageUrl && normalizedPayload?.detailImageX ? { detailImageX: normalizedPayload.detailImageX } : {}),
    ...(detailImageUrl && normalizedPayload?.detailImageY ? { detailImageY: normalizedPayload.detailImageY } : {}),
    ...(detailImageUrl && normalizedPayload?.detailImageScale !== undefined && normalizedPayload.detailImageScale !== 1
      ? { detailImageScale: normalizedPayload.detailImageScale }
      : {}),
    ...(detailImageUrl && normalizedPayload?.detailImageOpacity !== undefined && normalizedPayload.detailImageOpacity !== 1
      ? { detailImageOpacity: normalizedPayload.detailImageOpacity }
      : {}),
    ...(introVideoUrl ? { introVideoUrl, ...(introPosterUrl ? { introPosterUrl } : {}), introVideoMuted } : {}),
    // The existing manifest was read by this exact key, and its resolved
    // owner was authorized above. Do not retain effect or duration for an ownerless card.
    ...resolveBusinessCardShareIntroImageManifestFields(
      normalizedPayload,
      existingOwnerMerchantId ? existingManifest : null,
      { explicitExpandedEdit },
    ),
    ...(normalizedPayload?.introMusicUrl ? { introMusicUrl: normalizedPayload.introMusicUrl } : {}),
    ...(normalizedPayload?.backgroundMusicUrl
      ? { backgroundMusicUrl: normalizedPayload.backgroundMusicUrl }
      : {}),
    ...(normalizedPayload?.contactPageSectionOrder
      ? { contactPageSectionOrder: normalizedPayload.contactPageSectionOrder }
      : {}),
    ...resolveBusinessCardSharePollManifestFields(body, existingManifest),
    ...resolveBusinessCardShareContactActionManifestFields(body, existingManifest),
    updatedAt: reuseOrCreateOnly ? MERCHANT_BUSINESS_CARD_SHARE_RECOVERY_VERSION : new Date().toISOString(),
    targetUrl,
    ...(imageWidth ? { imageWidth } : {}),
    ...(imageHeight ? { imageHeight } : {}),
    ...(contact ? { contact } : {}),
    ...((existingOwnerMerchantId || actor.merchantId)
      ? { ownerMerchantId: existingOwnerMerchantId || actor.merchantId }
      : {}),
  } satisfies StoredShareManifest;

  const blob = createJsonBlob(payload);
  const revocationKeyObjectPath = buildMerchantBusinessCardShareRevocationByKeyObjectPath(shareKey);
  if (!reuseOrCreateOnly && revocationKeyObjectPath) {
    await supabase.storage.from(PRIMARY_SHARE_BUCKET).remove([revocationKeyObjectPath]).catch(() => null);
  }

  const uploadManifestToBucket = async (bucket: (typeof BUCKET_CANDIDATES)[number]) => {
    const uploaded = await supabase.storage.from(bucket).upload(objectPath, blob, {
      contentType: "application/json; charset=utf-8",
      cacheControl: "31536000",
      upsert: !reuseOrCreateOnly,
    });
    if (uploaded.error) {
      throw {
        bucket,
        message: normalizeText(uploaded.error.message) || "share_manifest_upload_failed",
      };
    }
    return { bucket };
  };

  // A chat may create a missing manifest in the canonical bucket, but a
  // concurrent save or revocation must not turn it into an update or a
  // competing record in another bucket. The editor retains its normal policy.
  const uploadBuckets = reuseOrCreateOnly ? [PRIMARY_SHARE_BUCKET] : BUCKET_CANDIDATES;
  const uploadPromises = uploadBuckets.map((bucket) => uploadManifestToBucket(bucket));
  let firstUploadedBucket = "";
  let failedBuckets: Array<{ bucket: string; message: string }> = [];
  try {
    firstUploadedBucket = (await Promise.any(uploadPromises)).bucket;
  } catch {
    const uploadResults = await Promise.allSettled(uploadPromises);
    failedBuckets = uploadResults.flatMap((result) => {
      if (result.status !== "rejected") return [];
      const reason = result.reason as { bucket?: unknown; message?: unknown };
      return [
        {
          bucket: normalizeText(reason?.bucket),
          message: normalizeText(reason?.message) || "share_manifest_upload_failed",
        },
      ];
    });
  }
  const succeededBuckets = firstUploadedBucket ? [firstUploadedBucket] : [];

  const shareUrl = buildMerchantBusinessCardShareUrl({
    origin: shareOrigin,
    shareKey,
    imageUrl,
    targetUrl,
    name,
  });

  if (succeededBuckets.length > 0 && shareUrl) {
    const introImageEffectEditApplied = explicitExpandedEdit && normalizedPayload
      ? resolveBusinessCardShareIntroImageEditAcknowledgment(
        shareKey, normalizedPayload, payload, await loadStoredShareManifestForMutation({
          supabaseUrl, serviceRoleKey, shareKey, preferredOrigin: request.url,
        }), request.url,
      )
      : undefined;
    if (explicitExpandedEdit && !introImageEffectEditApplied) {
      return jsonError(503, "share_intro_edit_unconfirmed");
    }
    return NextResponse.json({
      ok: true,
      shareKey,
      shareUrl,
      buckets: succeededBuckets,
      objectPath,
      ...(introImageEffectEditApplied ? { introImageEffectEditApplied } : {}),
    });
  }

  return jsonError(409, "share_manifest_upload_failed", { failedBuckets });
}

export async function DELETE(request: Request) {
  if (!isTrustedSameOriginMutationRequest(request)) {
    return getTrustedMutationRequestErrorResponse();
  }

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const serviceRoleKey =
    (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim() ||
    (process.env.NEXT_SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonError(503, "share_service_unavailable");
  }

  let body: BusinessCardShareDeleteRequestBody | null = null;
  try {
    body = (await request.json()) as BusinessCardShareDeleteRequestBody;
  } catch {
    return jsonError(400, "invalid_json");
  }

  const hintedMerchantId = normalizeMerchantId(body?.merchantId);
  const actor = await resolveShareActorContext(request, hintedMerchantId);
  if (!actor) {
    return jsonError(401, "unauthorized");
  }

  const shareKey = normalizeMerchantBusinessCardShareKey(normalizeText(body?.key));
  const legacyPayload = normalizeMerchantBusinessCardSharePayload(
    body?.legacyPayload && typeof body.legacyPayload === "object"
      ? (body.legacyPayload as Record<string, unknown>)
      : {},
    request.url,
  );
  const objectPath = buildMerchantBusinessCardShareManifestObjectPath(shareKey);
  const keyRevocationObjectPath = buildMerchantBusinessCardShareRevocationByKeyObjectPath(shareKey);
  const legacyRevocationObjectPath = buildMerchantBusinessCardShareRevocationByLegacyPayloadObjectPath(
    legacyPayload,
    request.url,
  );
  if (!objectPath && !legacyRevocationObjectPath) {
    return jsonError(400, "invalid_payload");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }) as unknown as PublicStorageClient;
  const existingManifest = shareKey ? await loadStoredShareManifest(shareKey, request.url) : null;
  const resolvedOwnerMerchantId =
    existingManifest?.ownerMerchantId ||
    (await findSnapshotShareOwnerMerchantId(supabase, {
      shareKey,
      legacyPayload,
      preferredOrigin: request.url,
    }));

  if (resolvedOwnerMerchantId && !canActorManageShare(actor, resolvedOwnerMerchantId)) {
    return jsonError(403, "share_forbidden", { shareKey });
  }
  if (!resolvedOwnerMerchantId && actor.kind !== "super-admin") {
    return jsonError(403, "share_owner_not_found", { shareKey });
  }

  const keyRevocation =
    keyRevocationObjectPath
      ? await uploadPublicJsonObject(supabase, keyRevocationObjectPath, {
          revokedAt: new Date().toISOString(),
          type: "share_key",
          shareKey,
          ...(resolvedOwnerMerchantId ? { ownerMerchantId: resolvedOwnerMerchantId } : {}),
        })
      : null;
  if (keyRevocation && !keyRevocation.ok) {
    return jsonError(409, "share_revocation_upload_failed", {
      shareKey,
      failedBuckets: keyRevocation.failedBuckets,
    });
  }

  const legacyRevocation =
    legacyRevocationObjectPath
      ? await uploadPublicJsonObject(supabase, legacyRevocationObjectPath, {
          revokedAt: new Date().toISOString(),
          type: "legacy_payload",
          ...(resolvedOwnerMerchantId ? { ownerMerchantId: resolvedOwnerMerchantId } : {}),
        })
      : null;
  if (legacyRevocation && !legacyRevocation.ok) {
    return jsonError(409, "share_revocation_upload_failed", {
      shareKey,
      failedBuckets: legacyRevocation.failedBuckets,
    });
  }

  const manifestRemoval = objectPath ? await removePublicObject(supabase, objectPath) : null;
  if (manifestRemoval && manifestRemoval.failedBuckets.length > 0) {
    return jsonError(409, "share_manifest_delete_failed", {
      shareKey,
      failedBuckets: manifestRemoval.failedBuckets,
    });
  }

  return NextResponse.json({
    ok: true,
    shareKey,
    deletedBuckets: manifestRemoval?.deletedBuckets ?? [],
    missingBuckets: manifestRemoval?.missingBuckets ?? [],
    revocationBuckets: [
      ...(keyRevocation?.ok ? [keyRevocation.bucket] : []),
      ...(legacyRevocation?.ok ? [legacyRevocation.bucket] : []),
    ],
  });
}
