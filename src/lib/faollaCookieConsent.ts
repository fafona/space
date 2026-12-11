export const FAOLLA_COOKIE_CONSENT_VERSION = "2.0";
export const FAOLLA_COOKIE_CONSENT_STORAGE_KEY = "faolla:cookie-consent:v2";
export const FAOLLA_COOKIE_CONSENT_COOKIE_NAME = "faolla_cookie_consent";
export const FAOLLA_COOKIE_CONSENT_EVENT = "faolla:cookie-consent-change";
export const FAOLLA_COOKIE_SETTINGS_EVENT = "faolla:cookie-settings-open";
export const FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

export type FaollaCookieConsent = {
  version: string;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
  decidedAt: string;
};

const NON_ESSENTIAL_STORAGE_KEYS = [
  "merchant-space:contact-clicks:v1",
  "merchant-space:contact-clicks-daily:v1",
  "merchant-space:page-views-daily:v1",
] as const;

const NON_ESSENTIAL_SESSION_STORAGE_KEYS = [
  "faolla:performance-sample:v1:web_vital",
  "faolla:performance-sample:v1:admin_api",
] as const;

const OPTIONAL_PREFERENCE_STORAGE_KEYS = [
  "merchant-space:locale:geo:v1",
  "merchant-space:pwa-recent-routes:v1",
] as const;

const LOCALE_STORAGE_KEY = "merchant-space:locale:v1";
const LOCALE_SOURCE_STORAGE_KEY = "merchant-space:locale-source:v1";
const LOCALE_COOKIE_NAME = "merchant-space-locale-v1";
const LOCALE_SOURCE_COOKIE_NAME = "merchant-space-locale-source-v1";
const LEGACY_CONSENT_STORAGE_KEY = "faolla:cookie-consent:v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeFaollaCookieConsent(value: unknown): FaollaCookieConsent | null {
  if (!isRecord(value)) return null;
  if (value.version !== FAOLLA_COOKIE_CONSENT_VERSION) return null;
  if (value.necessary !== true) return null;
  if (
    typeof value.preferences !== "boolean" ||
    typeof value.analytics !== "boolean" ||
    value.marketing !== false
  ) return null;
  if (typeof value.decidedAt !== "string" || !Number.isFinite(Date.parse(value.decidedAt))) return null;
  return {
    version: FAOLLA_COOKIE_CONSENT_VERSION,
    necessary: true,
    preferences: value.preferences,
    analytics: value.analytics,
    marketing: value.marketing,
    decidedAt: value.decidedAt,
  };
}

export function serializeFaollaCookieConsent(consent: FaollaCookieConsent) {
  const timestamp = Math.floor(Date.parse(consent.decidedAt) / 1000);
  return [
    `v=${encodeURIComponent(consent.version)}`,
    `p=${consent.preferences ? "1" : "0"}`,
    `a=${consent.analytics ? "1" : "0"}`,
    `m=${consent.marketing ? "1" : "0"}`,
    `t=${Number.isFinite(timestamp) ? timestamp : Math.floor(Date.now() / 1000)}`,
  ].join("&");
}

export function parseFaollaCookieConsent(value: string | null | undefined): FaollaCookieConsent | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  try {
    const params = new URLSearchParams(raw);
    const preferences = params.get("p");
    const analytics = params.get("a");
    const marketing = params.get("m");
    if (
      (preferences !== "0" && preferences !== "1") ||
      (analytics !== "0" && analytics !== "1") ||
      (marketing !== "0" && marketing !== "1")
    ) return null;
    const timestamp = Number(params.get("t"));
    return normalizeFaollaCookieConsent({
      version: params.get("v"),
      necessary: true,
      preferences: preferences === "1",
      analytics: analytics === "1",
      marketing: marketing === "1",
      decidedAt: Number.isFinite(timestamp) && timestamp > 0
        ? new Date(timestamp * 1000).toISOString()
        : "",
    });
  } catch {
    return null;
  }
}

export function isFaollaCookieConsentCurrent(
  consent: FaollaCookieConsent | null | undefined,
  nowMs = Date.now(),
) {
  if (!consent) return false;
  const decidedAtMs = Date.parse(consent.decidedAt);
  if (!Number.isFinite(decidedAtMs) || !Number.isFinite(nowMs)) return false;
  const ageMs = nowMs - decidedAtMs;
  return ageMs >= 0 && ageMs <= FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS * 1000;
}

function readConsentCookie(): { present: boolean; consent: FaollaCookieConsent | null } {
  const prefix = `${FAOLLA_COOKIE_CONSENT_COOKIE_NAME}=`;
  let entries: string[];
  try {
    if (typeof document === "undefined") return { present: false, consent: null };
    entries = document.cookie.split(";").map((item) => item.trim()).filter((item) => item.startsWith(prefix));
  } catch {
    // Browsers that block cookies can still retain an explicit local choice.
    return { present: false, consent: null };
  }
  if (entries.length === 0) return { present: false, consent: null };
  if (entries.length !== 1) return { present: true, consent: null };
  try {
    return { present: true, consent: parseFaollaCookieConsent(decodeURIComponent(entries[0].slice(prefix.length))) };
  } catch {
    return { present: true, consent: null };
  }
}

export function readFaollaCookieConsent(): FaollaCookieConsent | null {
  if (typeof window === "undefined") return null;
  const cookie = readConsentCookie();
  // A malformed, expired or explicit denying cookie must not resurrect an older
  // local grant. The fallback is only for a missing/unavailable cookie.
  if (cookie.present) return isFaollaCookieConsentCurrent(cookie.consent) ? cookie.consent : null;
  try {
    const stored = window.localStorage.getItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY);
    const localConsent = normalizeFaollaCookieConsent(stored ? JSON.parse(stored) : null);
    if (isFaollaCookieConsentCurrent(localConsent)) return localConsent;
    return null;
  } catch {
    return null;
  }
}

export function hasFaollaCookieConsent(category: "preferences" | "analytics" | "marketing") {
  // No marketing implementation is offered by this version.
  if (category === "marketing") return false;
  if (category === "analytics" && typeof navigator !== "undefined" &&
    (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl)) return false;
  return readFaollaCookieConsent()?.[category] === true;
}

export function subscribeFaollaCookieConsent(onChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  const storage = (event: StorageEvent) => {
    if (event.key === null || event.key === FAOLLA_COOKIE_CONSENT_STORAGE_KEY) onChange();
  };
  const visible = () => { if (document.visibilityState === "visible") onChange(); };
  window.addEventListener(FAOLLA_COOKIE_CONSENT_EVENT, onChange);
  window.addEventListener("storage", storage);
  window.addEventListener("focus", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", visible);
  return () => {
    window.removeEventListener(FAOLLA_COOKIE_CONSENT_EVENT, onChange);
    window.removeEventListener("storage", storage);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", visible);
  };
}

export function openFaollaCookieSettings() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(FAOLLA_COOKIE_SETTINGS_EVENT));
}

function consentCookieAttributes() {
  if (typeof window === "undefined") {
    return `; Path=/; Max-Age=${FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS}; SameSite=Lax`;
  }
  const hostname = window.location.hostname.toLowerCase();
  const sharedDomain = hostname === "faolla.com" || hostname.endsWith(".faolla.com")
    ? "; Domain=.faolla.com"
    : "";
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  return `; Path=/; Max-Age=${FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${sharedDomain}${secure}`;
}

function readBrowserCookieValue(name: string) {
  if (typeof document === "undefined") return "";
  const prefix = `${name}=`;
  try {
    const raw = document.cookie.split(";").map((item) => item.trim())
      .find((item) => item.startsWith(prefix))?.slice(prefix.length) ?? "";
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

function expirePreferenceCookie(name: string) {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  try {
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    if (typeof window === "undefined") return;
    const hostname = window.location.hostname.toLowerCase();
    if (hostname === "faolla.com" || hostname.endsWith(".faolla.com")) {
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax; Domain=.faolla.com${secure}`;
    }
  } catch { /* Cookie restrictions must not prevent other preference cleanup. */ }
}

export function clearFaollaOptionalPreferenceStorage() {
  if (typeof window === "undefined") return;
  let localeSource = "";
  try {
    localeSource = window.localStorage.getItem(LOCALE_SOURCE_STORAGE_KEY)?.trim().toLowerCase() ?? "";
  } catch {
    // A blocked storage area must not prevent the remaining cleanup.
  }
  const cookieLocaleSource = readBrowserCookieValue(LOCALE_SOURCE_COOKIE_NAME).trim().toLowerCase();
  const preserveManualLocale = localeSource === "manual" || cookieLocaleSource === "manual";

  for (const key of OPTIONAL_PREFERENCE_STORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // A blocked storage area must not prevent the preference from applying.
    }
  }
  try { window.sessionStorage.removeItem("merchant-space:pwa-recent-routes:v1"); } catch { /* Optional cache. */ }
  if (!preserveManualLocale) {
    try {
      window.localStorage.removeItem(LOCALE_STORAGE_KEY);
      window.localStorage.removeItem(LOCALE_SOURCE_STORAGE_KEY);
    } catch {
      // A blocked storage area must not prevent cookie cleanup.
    }
    expirePreferenceCookie(LOCALE_COOKIE_NAME);
    expirePreferenceCookie(LOCALE_SOURCE_COOKIE_NAME);
  }
}

export function clearFaollaNonEssentialStorage() {
  if (typeof window === "undefined") return;
  for (const key of NON_ESSENTIAL_STORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // A blocked storage area must not prevent the preference from applying.
    }
  }
  for (const key of NON_ESSENTIAL_SESSION_STORAGE_KEYS) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // A blocked storage area must not prevent the preference from applying.
    }
  }
}

export function writeFaollaCookieConsent(input: {
  preferences: boolean;
  analytics: boolean;
  marketing?: false;
}) {
  const consent: FaollaCookieConsent = {
    version: FAOLLA_COOKIE_CONSENT_VERSION,
    necessary: true,
    preferences: input.preferences === true,
    analytics: input.analytics === true,
    marketing: false,
    decidedAt: new Date().toISOString(),
  };
  if (typeof window === "undefined") return consent;
  try {
    window.localStorage.setItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(consent));
    window.localStorage.removeItem(LEGACY_CONSENT_STORAGE_KEY);
  } catch {
    // The first-party preference cookie below remains the durable fallback.
  }
  // Remove a legacy host-only copy before setting a shared-domain cookie.
  expirePreferenceCookie(FAOLLA_COOKIE_CONSENT_COOKIE_NAME);
  try {
    document.cookie = `${FAOLLA_COOKIE_CONSENT_COOKIE_NAME}=${encodeURIComponent(
      serializeFaollaCookieConsent(consent),
    )}${consentCookieAttributes()}`;
  } catch { /* localStorage remains the fallback when cookies are disabled. */ }
  if (!consent.preferences) clearFaollaOptionalPreferenceStorage();
  if (!consent.analytics) clearFaollaNonEssentialStorage();
  window.dispatchEvent(new CustomEvent(FAOLLA_COOKIE_CONSENT_EVENT, { detail: consent }));
  return consent;
}
