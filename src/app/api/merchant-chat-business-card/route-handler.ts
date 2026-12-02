import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { MerchantListPublishedSite } from "@/data/homeBlocks";
import { readMerchantRequestAccessTokens } from "@/lib/merchantAuthSession";
import { assertLegacyMerchantIdentityAllowed } from "@/lib/merchantStaffPrincipal.server";
import { getMerchantBusinessCardPermissionViolation } from "@/lib/merchantPermissionGuards";
import { normalizeMerchantBusinessCards, resolveMerchantBusinessCardForChatDisplay } from "@/lib/merchantBusinessCards";
import {
  matchesMerchantBusinessCardIntroImageEditIntent,
  normalizeMerchantBusinessCardIntroImageEditIntent,
} from "@/lib/merchantBusinessCardIntroImageEffect";
import { listMerchantPeerContactsForMerchant } from "@/lib/merchantPeerInbox";
import {
  loadStoredMerchantPeerInbox,
  type MerchantPeerInboxStoreClient,
} from "@/lib/merchantPeerInboxStore";
import {
  buildPlatformMerchantSnapshotSite,
  upsertPlatformMerchantSnapshotSite,
  type ScopedSnapshotCardIntroImageEdit,
} from "@/lib/platformMerchantSnapshot";
import {
  loadStoredPlatformMerchantSnapshot,
  savePlatformMerchantSnapshot,
  type PlatformMerchantSnapshotStoreClient,
} from "@/lib/platformMerchantSnapshotStore";
import { getTrustedMutationRequestErrorResponse, isTrustedSameOriginMutationRequest } from "@/lib/requestMutationGuard";
import { resolveMerchantSessionFromRequest } from "@/lib/serverMerchantSession";
import { buildMerchantFrontendHref } from "@/lib/siteRouting";
import { isSuperAdminRequestAuthorized } from "@/lib/superAdminRequestAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type LoosePostgrestError = { message?: string } | null;
type LoosePostgrestResponse = {
  data?: unknown;
  error: LoosePostgrestError;
};
type LooseQueryBuilder = PromiseLike<LoosePostgrestResponse> & {
  select: (columns: string) => LooseQueryBuilder;
  eq: (column: string, value: unknown) => LooseQueryBuilder;
  limit: (value: number) => LooseQueryBuilder;
  maybeSingle: () => Promise<LoosePostgrestResponse>;
};
type LooseSupabaseClient = {
  from: (table: string) => LooseQueryBuilder;
  auth: {
    getUser: (token: string) => Promise<{
      data: { user: { id?: string; email?: string | null } | null };
      error: { message?: string } | null;
    }>;
  };
};

type MerchantRow = {
  id?: string | null;
  name?: string | null;
};

function readEnv(name: string) {
  return (process.env[name] ?? "").trim();
}

export type MerchantChatBusinessCardDependencies = {
  createClient: () => LooseSupabaseClient | null;
  authorizeSuperAdmin: typeof isSuperAdminRequestAuthorized;
  resolveMerchantSession: typeof resolveMerchantSessionFromRequest;
  readAccessTokens: typeof readMerchantRequestAccessTokens;
  assertLegacyIdentityAllowed: typeof assertLegacyMerchantIdentityAllowed;
  loadPeerInbox: typeof loadStoredMerchantPeerInbox;
  loadSnapshot: typeof loadStoredPlatformMerchantSnapshot;
  saveSnapshot: typeof savePlatformMerchantSnapshot;
};

const defaultDependencies: MerchantChatBusinessCardDependencies = {
  createClient: () => {
    const supabaseUrl = readEnv("NEXT_PUBLIC_SUPABASE_URL");
    const serviceRoleKey = readEnv("SUPABASE_SERVICE_ROLE_KEY") || readEnv("NEXT_SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) return null;
    return createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }) as unknown as LooseSupabaseClient;
  },
  authorizeSuperAdmin: isSuperAdminRequestAuthorized,
  resolveMerchantSession: resolveMerchantSessionFromRequest,
  readAccessTokens: readMerchantRequestAccessTokens,
  assertLegacyIdentityAllowed: assertLegacyMerchantIdentityAllowed,
  loadPeerInbox: loadStoredMerchantPeerInbox,
  loadSnapshot: loadStoredPlatformMerchantSnapshot,
  saveSnapshot: savePlatformMerchantSnapshot,
};

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase();
}

function normalizeMerchantId(value: unknown) {
  const normalized = normalizeText(value);
  return /^\d{8}$/.test(normalized) ? normalized : "";
}

function normalizeExternalUrl(value: string | null | undefined) {
  const normalized = normalizeText(value);
  if (!normalized) return "";
  if (/^https?:\/\//i.test(normalized)) return normalized;
  return `https://${normalized.replace(/^\/+/, "")}`;
}

function isLocalOrIpHost(value: string) {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    if (!hostname) return true;
    if (hostname === "localhost" || hostname === "0.0.0.0") return true;
    if (hostname === "::1" || hostname === "[::1]") return true;
    if (/^127(?:\.\d{1,3}){3}$/.test(hostname)) return true;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true;
    return false;
  } catch {
    return true;
  }
}

function buildSnapshotWebsiteHref(site: MerchantListPublishedSite | null, merchantId: string) {
  const explicitDomain = normalizeExternalUrl(site?.domain);
  if (explicitDomain && !isLocalOrIpHost(explicitDomain)) {
    return explicitDomain;
  }

  const domainPrefix = normalizeText(site?.domainPrefix || site?.domainSuffix);
  const publicBaseDomain = normalizeText(process.env.NEXT_PUBLIC_PORTAL_BASE_DOMAIN);
  const builtHref = normalizeExternalUrl(
    buildMerchantFrontendHref(merchantId, domainPrefix || merchantId, publicBaseDomain || undefined),
  );
  if (builtHref && !isLocalOrIpHost(builtHref)) {
    return builtHref;
  }

  return explicitDomain || builtHref;
}

function buildFallbackChatBusinessCard(site: MerchantListPublishedSite | null, merchantId: string) {
  if (!site) return null;

  const imageUrl = normalizeText(site.merchantCardImageUrl) || normalizeText(site.chatAvatarImageUrl);
  const targetUrl = buildSnapshotWebsiteHref(site, merchantId);
  if (!imageUrl && !targetUrl) {
    return null;
  }

  const merchantName = normalizeText(site.merchantName) || normalizeText(site.name) || merchantId;
  const phone = normalizeText(site.contactPhone);
  const email = normalizeText(site.contactEmail);
  const address = [
    normalizeText(site.contactAddress),
    normalizeText(site.location?.city),
    normalizeText(site.location?.province),
    normalizeText(site.location?.country),
  ]
    .filter(Boolean)
    .join(" / ");

  return (
    normalizeMerchantBusinessCards([
      {
        id: `snapshot-fallback-${merchantId}`,
        createdAt: normalizeText(site.createdAt) || new Date(0).toISOString(),
        mode: targetUrl ? "link" : "image",
        name: merchantName,
        title: normalizeText(site.industry),
        imageUrl: imageUrl || normalizeText(site.chatAvatarImageUrl),
        shareImageUrl: imageUrl || undefined,
        contactPagePublicImageUrl: imageUrl || undefined,
        targetUrl,
        showInChat: true,
        contacts: {
          contactName: normalizeText(site.contactName) || merchantName,
          phone,
          phones: phone ? [phone] : [],
          email,
          address,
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
        },
      },
    ])[0] ?? null
  );
}

function normalizeChatBusinessCard(value: unknown) {
  if (!value || typeof value !== "object") return null;
  return normalizeMerchantBusinessCards([value])[0] ?? null;
}

async function hasPeerMerchantAccess(
  supabase: LooseSupabaseClient,
  authorizedMerchantIds: Iterable<string>,
  merchantId: string,
  dependencies: MerchantChatBusinessCardDependencies,
) {
  const ownerMerchantIds = [...new Set(Array.from(authorizedMerchantIds).map((value) => normalizeMerchantId(value)).filter(Boolean))];
  if (ownerMerchantIds.length === 0) return false;
  const peerInbox = await dependencies.loadPeerInbox(supabase as unknown as MerchantPeerInboxStoreClient);
  return ownerMerchantIds.some((authorizedMerchantId) =>
    listMerchantPeerContactsForMerchant(peerInbox, authorizedMerchantId).some((contact) => contact.merchantId === merchantId),
  );
}

async function getAuthorizedMerchantIds(
  supabase: LooseSupabaseClient,
  userId: string,
  email: string,
) {
  const lookups: LooseQueryBuilder[] = [];

  if (userId) {
    ["user_id", "auth_user_id", "owner_user_id", "owner_id", "auth_id", "created_by", "created_by_user_id"].forEach(
      (column) => {
        lookups.push(supabase.from("merchants").select("id").eq(column, userId).limit(20));
      },
    );
  }

  if (email) {
    ["email", "owner_email", "contact_email", "user_email"].forEach((column) => {
      lookups.push(supabase.from("merchants").select("id").eq(column, email).limit(20));
    });
  }

  const settled = await Promise.allSettled(lookups);
  const merchantIds: string[] = [];
  settled.forEach((result) => {
    if (result.status !== "fulfilled" || result.value.error) return;
    ((result.value.data ?? []) as MerchantRow[]).forEach((row) => {
      const merchantId = normalizeMerchantId(row.id);
      if (!merchantId || merchantIds.includes(merchantId)) return;
      merchantIds.push(merchantId);
    });
  });
  return merchantIds;
}

async function isAuthorizedForMerchant(
  request: Request,
  supabase: LooseSupabaseClient,
  merchantId: string,
  access: "read" | "write",
  dependencies: MerchantChatBusinessCardDependencies,
  superAdminAuthorized?: boolean,
) {
  if (superAdminAuthorized ?? await dependencies.authorizeSuperAdmin(request)) {
    return true;
  }

  const authorizedMerchantIdSet = new Set<string>();

  const resolvedSession = await dependencies.resolveMerchantSession(request);
  if (resolvedSession?.merchantId) {
    authorizedMerchantIdSet.add(resolvedSession.merchantId);
    if (resolvedSession.merchantId === merchantId) {
      return true;
    }
  }

  const accessTokens = dependencies.readAccessTokens(request);
  for (const accessToken of accessTokens) {
    const authResult = await supabase.auth.getUser(accessToken);
    if (authResult.error || !authResult.data.user) continue;
    const legacyIdentityAllowed = await dependencies.assertLegacyIdentityAllowed(
      supabase,
      authResult.data.user,
    ).then(
      () => true,
      () => false,
    );
    if (!legacyIdentityAllowed) continue;

    const authorizedMerchantIds = await getAuthorizedMerchantIds(
      supabase,
      String(authResult.data.user.id ?? "").trim(),
      normalizeEmail(authResult.data.user.email),
    );
    authorizedMerchantIds.forEach((authorizedMerchantId) => {
      authorizedMerchantIdSet.add(authorizedMerchantId);
    });
    if (authorizedMerchantIds.includes(merchantId)) {
      return true;
    }
  }

  // A contact relationship permits reading a shared card, never editing its owner.
  // Keep the existing owner/staff-identity checks above for both operations.
  if (access === "write" || authorizedMerchantIdSet.size === 0) {
    return false;
  }

  return hasPeerMerchantAccess(supabase, authorizedMerchantIdSet, merchantId, dependencies);
}

async function resolveMerchantName(supabase: LooseSupabaseClient, merchantId: string) {
  const { data, error } = await supabase
    .from("merchants")
    .select("id,name")
    .eq("id", merchantId)
    .limit(1)
    .maybeSingle();
  if (error) return merchantId;
  return normalizeText((data as MerchantRow | null)?.name) || merchantId;
}

export async function handleMerchantChatBusinessCardGet(
  request: Request,
  dependencies: MerchantChatBusinessCardDependencies = defaultDependencies,
) {
  const supabase = dependencies.createClient();
  if (!supabase) {
    return NextResponse.json({ error: "merchant_chat_business_card_env_missing" }, { status: 503 });
  }

  const merchantId = normalizeMerchantId(new URL(request.url).searchParams.get("merchantId"));
  if (!merchantId) {
    return NextResponse.json({ error: "invalid_merchant_id" }, { status: 400 });
  }

  try {
    const authorized = await isAuthorizedForMerchant(request, supabase, merchantId, "read", dependencies);
    if (!authorized) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const snapshotPayload = await dependencies.loadSnapshot(
      supabase as unknown as PlatformMerchantSnapshotStoreClient,
    );
    const snapshotSite = snapshotPayload?.snapshot.find((site) => site.id === merchantId) ?? null;
    const fallbackChatBusinessCard = buildFallbackChatBusinessCard(snapshotSite, merchantId);
    const resolvedChatBusinessCard =
      resolveMerchantBusinessCardForChatDisplay(snapshotSite?.businessCards ?? []) ??
      snapshotSite?.chatBusinessCard ??
      fallbackChatBusinessCard ??
      null;
    return NextResponse.json({
      ok: true,
      merchantId,
      profile: snapshotSite
        ? {
            ...snapshotSite,
            chatBusinessCard: resolvedChatBusinessCard,
          }
        : null,
      chatBusinessCard: resolvedChatBusinessCard,
      hasChatBusinessCard: !!resolvedChatBusinessCard,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "merchant_chat_business_card_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      },
      { status: 500 },
    );
  }
}

export async function handleMerchantChatBusinessCardPost(
  request: Request,
  dependencies: MerchantChatBusinessCardDependencies = defaultDependencies,
) {
  if (!isTrustedSameOriginMutationRequest(request)) {
    return getTrustedMutationRequestErrorResponse();
  }
  const supabase = dependencies.createClient();
  if (!supabase) {
    return NextResponse.json({ error: "merchant_chat_business_card_env_missing" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        merchantId?: unknown;
        businessCards?: unknown;
        chatBusinessCard?: unknown;
        introImageEffectEdit?: unknown;
      }
    | null;
  const merchantId = normalizeMerchantId(body?.merchantId);
  if (!merchantId) {
    return NextResponse.json({ error: "invalid_merchant_id" }, { status: 400 });
  }

  try {
    const isSuperAdminActor = await dependencies.authorizeSuperAdmin(request);
    const authorized = await isAuthorizedForMerchant(request, supabase, merchantId, "write", dependencies, isSuperAdminActor);
    if (!authorized) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    let introImageEffectEdit: ScopedSnapshotCardIntroImageEdit | undefined;
    const hasSubmittedCards = Object.prototype.hasOwnProperty.call(body ?? {}, "businessCards");
    const submittedCards = hasSubmittedCards ? normalizeMerchantBusinessCards(body?.businessCards) : undefined;
    if (!isSuperAdminActor && Object.prototype.hasOwnProperty.call(body ?? {}, "introImageEffectEdit")) {
      const intent = normalizeMerchantBusinessCardIntroImageEditIntent(body?.introImageEffectEdit);
      // Check the raw input too: normalization can synthesize missing IDs/timestamps
      // or discard an invalid duplicate card. Such a request must not gain edit scope.
      const rawMatches = intent && Array.isArray(body?.businessCards)
        ? body.businessCards.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" &&
          !Array.isArray(item) && normalizeText((item as { id?: unknown }).id) === intent.cardId)
        : [];
      const matches = submittedCards?.filter(({ id }) => id === intent?.cardId) ?? [];
      if (!intent || rawMatches.length !== 1 || rawMatches[0].id !== intent.cardId ||
          rawMatches[0].createdAt !== intent.createdAt || (rawMatches[0].shareKey === undefined ? "" : rawMatches[0].shareKey) !== intent.shareKey ||
          matches.length !== 1 || !matchesMerchantBusinessCardIntroImageEditIntent(intent, matches[0])) {
        return NextResponse.json({ error: "merchant_chat_business_card_intro_edit_invalid" }, { status: 400 });
      }
      introImageEffectEdit = { merchantId, intent };
    }

    const snapshotStore = supabase as unknown as PlatformMerchantSnapshotStoreClient;
    const existingPayload = await dependencies.loadSnapshot(snapshotStore, introImageEffectEdit ? { bypassCache: true } : undefined);
    const existingSite = existingPayload?.snapshot.find((site) => site.id === merchantId) ?? null;
    const merchantName = existingSite?.merchantName || (await resolveMerchantName(supabase, merchantId));
    const normalizedBusinessCards = submittedCards ?? normalizeMerchantBusinessCards(existingSite?.businessCards);
    if (!isSuperAdminActor) {
      const permissionViolation = getMerchantBusinessCardPermissionViolation(
        existingSite?.permissionConfig,
        normalizedBusinessCards,
      );
      if (permissionViolation) {
        return NextResponse.json(
          { error: permissionViolation.code, message: permissionViolation.message },
          { status: 403 },
        );
      }
    }
    const snapshotSite = buildPlatformMerchantSnapshotSite({
      id: merchantId,
      merchantName,
      signature: existingSite?.signature ?? "",
      domainPrefix: existingSite?.domainPrefix ?? existingSite?.domainSuffix ?? "",
      domainSuffix: existingSite?.domainSuffix ?? existingSite?.domainPrefix ?? "",
      name: existingSite?.name ?? merchantName,
      domain: existingSite?.domain ?? existingSite?.domainPrefix ?? merchantId,
      category: existingSite?.category ?? "",
      industry: existingSite?.industry ?? "",
      location: existingSite?.location ?? undefined,
      contactAddress: existingSite?.contactAddress ?? "",
      contactName: existingSite?.contactName ?? "",
      contactPhone: existingSite?.contactPhone ?? "",
      contactEmail: existingSite?.contactEmail ?? "",
      merchantCardImageUrl: existingSite?.merchantCardImageUrl ?? "",
      chatAvatarImageUrl: existingSite?.chatAvatarImageUrl ?? "",
      contactVisibility: existingSite?.contactVisibility,
      permissionConfig: existingSite?.permissionConfig ?? undefined,
      businessCards: normalizedBusinessCards,
      merchantCardImageOpacity: existingSite?.merchantCardImageOpacity ?? 1,
      status: existingSite?.status ?? "online",
      serviceExpiresAt: existingSite?.serviceExpiresAt ?? null,
      sortConfig: existingSite?.sortConfig ?? undefined,
      createdAt: existingSite?.createdAt ?? new Date().toISOString(),
      chatBusinessCard:
        resolveMerchantBusinessCardForChatDisplay(normalizedBusinessCards) ??
        normalizeChatBusinessCard(body?.chatBusinessCard) ??
        existingSite?.chatBusinessCard ??
        null,
    });
    if (!snapshotSite) {
      return NextResponse.json({ error: "merchant_chat_business_card_invalid" }, { status: 400 });
    }

    const saveResult = await dependencies.saveSnapshot(snapshotStore, {
      revision: existingPayload?.revision ?? "",
      snapshot: upsertPlatformMerchantSnapshotSite(existingPayload?.snapshot ?? [], snapshotSite),
      defaultSortRule: existingPayload?.defaultSortRule ?? "created_desc",
      merchantConfigHistoryBySiteId: existingPayload?.merchantConfigHistoryBySiteId ?? {},
    }, {
      expectedRevision: existingPayload?.revision ?? "",
      ...(introImageEffectEdit ? { introImageEffectEdit } : {}),
    });
    if (saveResult.code === "conflict") {
      return NextResponse.json(
        { error: "merchant_chat_business_card_conflict", message: "merchant_chat_business_card_conflict" },
        { status: 409 },
      );
    }
    if (saveResult.error) {
      return NextResponse.json(
        { error: "merchant_chat_business_card_save_failed", message: saveResult.error },
        { status: 500 },
      );
    }

    const savedResponse = {
      ok: true,
      merchantId,
      hasChatBusinessCard: !!snapshotSite.chatBusinessCard,
    };
    if (!introImageEffectEdit) return NextResponse.json(savedResponse);

    const { intent } = introImageEffectEdit;
    const submitted = snapshotSite.businessCards?.find((card) => matchesMerchantBusinessCardIntroImageEditIntent(intent, card));
    const savedSites = saveResult.payload?.snapshot.filter((site) => site.id === merchantId) ?? [];
    const savedMatches = savedSites.length === 1
      ? savedSites[0].businessCards?.filter(({ id }) => id === intent.cardId) ?? [] : [];
    const persisted = savedMatches[0];
    if (!submitted || savedMatches.length !== 1 || !matchesMerchantBusinessCardIntroImageEditIntent(intent, persisted) ||
        persisted.contactIntroImageUrl !== submitted.contactIntroImageUrl ||
        persisted.contactIntroVideoUrl !== submitted.contactIntroVideoUrl ||
        persisted.contactIntroImageEffect !== submitted.contactIntroImageEffect ||
        persisted.contactIntroImageEffectDurationMs !== submitted.contactIntroImageEffectDurationMs) {
      return NextResponse.json({ error: "merchant_chat_business_card_intro_edit_unconfirmed" }, { status: 503 });
    }
    return NextResponse.json({
      ...savedResponse,
      introImageEffectEditApplied: {
        version: 2,
        cardId: persisted.id,
        createdAt: persisted.createdAt,
        shareKey: persisted.shareKey ?? "",
        effect: persisted.contactIntroImageEffect,
        durationMs: persisted.contactIntroImageEffectDurationMs ?? null,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "merchant_chat_business_card_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return handleMerchantChatBusinessCardGet(request);
}

export async function POST(request: Request) {
  return handleMerchantChatBusinessCardPost(request);
}
