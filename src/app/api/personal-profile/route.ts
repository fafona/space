import { NextResponse } from "next/server";
import { boundedPersonalAvatarDataUrl } from "@/lib/personalAvatarValue";
import { getMerchantBusinessCardPermissionViolation } from "@/lib/merchantPermissionGuards";
import { type MerchantAuthUserSummary } from "@/lib/merchantAuthIdentity";
import {
  matchesMerchantBusinessCardIntroImageEditIntent,
  normalizeMerchantBusinessCardIntroImageEditIntent,
} from "@/lib/merchantBusinessCardIntroImageEffect";
import { normalizeMerchantBusinessCards, type MerchantBusinessCardAsset } from "@/lib/merchantBusinessCards";
import {
  loadStoredPersonalBusinessCards,
  saveStoredPersonalBusinessCards,
  type PersonalBusinessCardIntroImageEditAcknowledgment,
  type PersonalBusinessCardStoreClient,
} from "@/lib/personalBusinessCardStore";
import { resolvePersonalAccountSessionFromRequest } from "@/lib/personalAccountSession.server";
import { getTrustedMutationRequestErrorResponse, isTrustedSameOriginMutationRequest } from "@/lib/requestMutationGuard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type PersonalProfilePatch = {
  displayName?: unknown;
  avatarUrl?: unknown;
  signature?: unknown;
  phone?: unknown;
  email?: unknown;
  contactCard?: unknown;
  birthday?: unknown;
  gender?: unknown;
  country?: unknown;
  province?: unknown;
  city?: unknown;
  address?: unknown;
};

type PersonalProfileRequestPayload = {
  profile?: PersonalProfilePatch;
  businessCards?: unknown;
  introImageEffectEdit?: unknown;
  favoriteSites?: unknown;
};

type PersonalFavoriteSite = {
  id: string;
  url: string;
  name: string;
  subtitle: string;
  addedAt: string;
};

function trimText(value: unknown, maxLength = 500) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function normalizeDate(value: unknown) {
  const normalized = trimText(value, 32);
  return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : "";
}

function normalizeGender(value: unknown) {
  const normalized = trimText(value, 32);
  return normalized === "male" || normalized === "female" || normalized === "other" ? normalized : "";
}

function normalizeStoragePublicUrl(value: unknown, maxLength = 1200) {
  const normalized = trimText(value, maxLength);
  if (!normalized) return "";
  try {
    const url = new URL(normalized);
    if (url.protocol === "http:" && url.pathname.startsWith("/storage/v1/object/public/")) {
      url.protocol = "https:";
      return url.toString();
    }
  } catch {
    return normalized;
  }
  return normalized;
}

function normalizeFavoriteSiteUrl(value: unknown) {
  const normalized = trimText(value, 1200);
  if (!normalized) return "";
  try {
    const url = new URL(normalized);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    url.searchParams.delete("appShell");
    url.searchParams.delete("uiLocale");
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

function isFaollaPortalRootFavoriteUrl(value: string) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.trim().toLowerCase();
    const pathname = url.pathname.replace(/\/+$/g, "") || "/";
    return (hostname === "faolla.com" || hostname === "www.faolla.com") && pathname === "/";
  } catch {
    return false;
  }
}

function normalizePersonalFavoriteSites(value: unknown): PersonalFavoriteSite[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const output: PersonalFavoriteSite[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const url = normalizeFavoriteSiteUrl(record.url);
    if (!url) continue;
    if (isFaollaPortalRootFavoriteUrl(url)) continue;
    const id = trimText(record.id, 240) || url;
    if (seen.has(id)) continue;
    seen.add(id);
    output.push({
      id,
      url,
      name: trimText(record.name, 120),
      subtitle: trimText(record.subtitle, 240),
      addedAt: trimText(record.addedAt, 64) || new Date().toISOString(),
    });
    if (output.length >= 200) break;
  }
  return output;
}

function noStoreJson(body: unknown, init?: ResponseInit) {
  const response = NextResponse.json(body, init);
  response.headers.set("cache-control", "no-store");
  return response;
}

async function resolvePersonalUser(request: Request) {
  return resolvePersonalAccountSessionFromRequest(request);
}

function buildProfileMetadataPatch(user: MerchantAuthUserSummary, patch: PersonalProfilePatch) {
  const userMetadata = user.user_metadata && typeof user.user_metadata === "object" ? { ...user.user_metadata } : {};
  const personalProfile =
    userMetadata.personal_profile && typeof userMetadata.personal_profile === "object"
      ? { ...(userMetadata.personal_profile as Record<string, unknown>) }
      : {};
  const nextSignature = trimText(patch.signature, 160);
  const nextProfile = {
    ...personalProfile,
    displayName: trimText(patch.displayName, 80),
    avatarUrl: boundedPersonalAvatarDataUrl(typeof patch.avatarUrl === "string" ? patch.avatarUrl.trim() : "") || normalizeStoragePublicUrl(patch.avatarUrl, 1200),
    signature: nextSignature,
    bio: nextSignature,
    phone: trimText(patch.phone, 64),
    email: trimText(patch.email, 160),
    contactCard: trimText(patch.contactCard, 1200),
    birthday: normalizeDate(patch.birthday),
    gender: normalizeGender(patch.gender),
    country: trimText(patch.country, 80),
    province: trimText(patch.province, 80),
    city: trimText(patch.city, 80),
    address: trimText(patch.address, 240),
  };

  userMetadata.personal_profile = nextProfile;
  userMetadata.display_name = nextProfile.displayName;
  userMetadata.displayName = nextProfile.displayName;
  userMetadata.avatar_url = nextProfile.avatarUrl;
  userMetadata.avatarUrl = nextProfile.avatarUrl;
  userMetadata.signature = nextProfile.signature;
  userMetadata.bio = nextProfile.signature;
  userMetadata.phone = nextProfile.phone;
  userMetadata.contact_phone = nextProfile.phone;
  userMetadata.contactPhone = nextProfile.phone;
  userMetadata.email = nextProfile.email;
  userMetadata.contact_email = nextProfile.email;
  userMetadata.contactEmail = nextProfile.email;
  userMetadata.contact_card = nextProfile.contactCard;
  userMetadata.contactCard = nextProfile.contactCard;
  userMetadata.birthday = nextProfile.birthday;
  userMetadata.gender = nextProfile.gender;
  userMetadata.country = nextProfile.country;
  userMetadata.province = nextProfile.province;
  userMetadata.city = nextProfile.city;
  userMetadata.address = nextProfile.address;

  return { userMetadata, personalProfile: nextProfile };
}

function readPersonalProfileMetadata(user: MerchantAuthUserSummary) {
  const userMetadata = user.user_metadata && typeof user.user_metadata === "object" ? user.user_metadata : {};
  return userMetadata.personal_profile && typeof userMetadata.personal_profile === "object"
    ? (userMetadata.personal_profile as Record<string, unknown>)
    : {};
}

export async function GET(request: Request) {
  const session = await resolvePersonalUser(request);
  if (!session) return noStoreJson({ ok: false, error: "unauthorized" }, { status: 401 });
  const cardsPayload = await loadStoredPersonalBusinessCards(
    session.adminSupabase as unknown as PersonalBusinessCardStoreClient,
    session.accountId,
  );
  const profile = readPersonalProfileMetadata(session.user);
  return noStoreJson({
    ok: true,
    accountId: session.accountId,
    user: session.user,
    profile,
    personalServiceConfig: session.serviceConfig,
    personalServicePaused: session.servicePaused,
    businessCards: cardsPayload?.cards ?? [],
    favoriteSites: normalizePersonalFavoriteSites(profile.favoriteSites),
  });
}

export async function POST(request: Request) {
  if (!isTrustedSameOriginMutationRequest(request)) {
    return getTrustedMutationRequestErrorResponse();
  }

  const session = await resolvePersonalUser(request);
  if (!session) return noStoreJson({ ok: false, error: "unauthorized" }, { status: 401 });

  const payload = (await request.json().catch(() => null)) as PersonalProfileRequestPayload | null;
  const patch = payload?.profile && typeof payload.profile === "object" ? payload.profile : null;
  const normalizedBusinessCards = payload && "businessCards" in payload
    ? normalizeMerchantBusinessCards(payload.businessCards)
    : null;
  const introImageEffectEdit = normalizeMerchantBusinessCardIntroImageEditIntent(payload?.introImageEffectEdit);
  if (introImageEffectEdit) {
    // Normalization can discard a duplicate row or supply a missing identity.
    // Neither outcome can turn a list replacement into a scoped edit.
    const rawMatches = Array.isArray(payload?.businessCards) ? payload.businessCards.filter((item): item is Record<string, unknown> =>
      !!item && typeof item === "object" && !Array.isArray(item) && typeof item.id === "string" && item.id.trim() === introImageEffectEdit.cardId,
    ) : [];
    const normalizedMatches = normalizedBusinessCards?.filter(({ id }) => id === introImageEffectEdit.cardId) ?? [];
    if (rawMatches.length !== 1 || rawMatches[0].id !== introImageEffectEdit.cardId ||
        rawMatches[0].createdAt !== introImageEffectEdit.createdAt || (rawMatches[0].shareKey === undefined ? "" : rawMatches[0].shareKey) !== introImageEffectEdit.shareKey ||
        normalizedMatches.length !== 1 || !matchesMerchantBusinessCardIntroImageEditIntent(introImageEffectEdit, normalizedMatches[0])) {
      return noStoreJson({ ok: false, error: "personal_business_cards_intro_edit_invalid" }, { status: 400 });
    }
  }
  const normalizedFavoriteSites = payload && "favoriteSites" in payload
    ? normalizePersonalFavoriteSites(payload.favoriteSites)
    : null;
  if (!patch && !normalizedBusinessCards && !normalizedFavoriteSites) {
    return noStoreJson({ ok: false, error: "invalid_profile_payload" }, { status: 400 });
  }

  let nextUser = session.user;
  let personalProfile =
    session.user.user_metadata?.personal_profile && typeof session.user.user_metadata.personal_profile === "object"
      ? (session.user.user_metadata.personal_profile as Record<string, unknown>)
      : {};

  if (patch || normalizedFavoriteSites) {
    let userMetadata: Record<string, unknown>;
    let nextProfile: Record<string, unknown>;
    if (patch) {
      const built = buildProfileMetadataPatch(session.user, patch);
      userMetadata = built.userMetadata;
      nextProfile = built.personalProfile;
    } else {
      userMetadata = session.user.user_metadata && typeof session.user.user_metadata === "object"
        ? { ...session.user.user_metadata }
        : {};
      nextProfile = { ...personalProfile };
    }
    if (normalizedFavoriteSites) {
      nextProfile = {
        ...nextProfile,
        favoriteSites: normalizedFavoriteSites,
      };
      userMetadata.personal_profile = nextProfile;
    }
    const userId = trimText(session.user.id, 128);
    if (!userId) return noStoreJson({ ok: false, error: "unauthorized" }, { status: 401 });

    const { data, error } = await session.adminSupabase.auth.admin.updateUserById(userId, {
      user_metadata: userMetadata,
    });
    if (error) {
      return noStoreJson({ ok: false, error: "personal_profile_save_failed", message: error.message }, { status: 500 });
    }
    nextUser = (data?.user as typeof session.user | null) ?? {
      ...session.user,
      user_metadata: userMetadata,
    };
    personalProfile = nextProfile;
  }

  let savedBusinessCards: MerchantBusinessCardAsset[] = [];
  let introImageEffectEditApplied: PersonalBusinessCardIntroImageEditAcknowledgment | undefined;
  if (normalizedBusinessCards) {
    const violation = getMerchantBusinessCardPermissionViolation(session.permissionConfig, normalizedBusinessCards);
    if (violation) {
      return noStoreJson(
        { ok: false, error: violation.code, message: violation.message, personalServiceConfig: session.serviceConfig },
        { status: 400 },
      );
    }
    const savedCardsResult = await saveStoredPersonalBusinessCards(
      session.adminSupabase as unknown as PersonalBusinessCardStoreClient,
      {
        accountId: session.accountId,
        cards: normalizedBusinessCards,
        introImageEffectEdit,
      },
    );
    if (savedCardsResult.error) {
      return noStoreJson(
        { ok: false, error: "personal_business_cards_save_failed", message: savedCardsResult.error },
        { status: savedCardsResult.code === "conflict" ? 409 : 500 },
      );
    }
    savedBusinessCards = savedCardsResult.cards ?? normalizedBusinessCards;
    if (introImageEffectEdit) {
      introImageEffectEditApplied = savedCardsResult.introImageEffectEditApplied;
      const appliedCard = savedBusinessCards.find((card) => card.id === introImageEffectEdit.cardId);
      if (!appliedCard || !introImageEffectEditApplied || !matchesMerchantBusinessCardIntroImageEditIntent(introImageEffectEditApplied, appliedCard) ||
          !matchesMerchantBusinessCardIntroImageEditIntent(introImageEffectEdit, appliedCard) ||
          introImageEffectEditApplied.effect !== appliedCard.contactIntroImageEffect ||
          introImageEffectEditApplied.durationMs !== (appliedCard.contactIntroImageEffectDurationMs ?? null)) {
        return noStoreJson({ ok: false, error: "personal_business_cards_intro_edit_unconfirmed" }, { status: 503 });
      }
    }
  } else {
    const cardsPayload = await loadStoredPersonalBusinessCards(
      session.adminSupabase as unknown as PersonalBusinessCardStoreClient,
      session.accountId,
    );
    savedBusinessCards = cardsPayload?.cards ?? [];
  }

  return noStoreJson({
    ok: true,
    accountId: session.accountId,
    profile: personalProfile,
    user: nextUser,
    personalServiceConfig: session.serviceConfig,
    personalServicePaused: session.servicePaused,
    businessCards: savedBusinessCards,
    ...(introImageEffectEditApplied ? { introImageEffectEditApplied } : {}),
    favoriteSites: normalizePersonalFavoriteSites(personalProfile.favoriteSites),
  });
}
