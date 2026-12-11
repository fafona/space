import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  FAOLLA_COOKIE_CONSENT_VERSION,
  FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS,
  FAOLLA_COOKIE_CONSENT_STORAGE_KEY,
  clearFaollaOptionalPreferenceStorage,
  isFaollaCookieConsentCurrent,
  normalizeFaollaCookieConsent,
  parseFaollaCookieConsent,
  readFaollaCookieConsent,
  serializeFaollaCookieConsent,
  hasFaollaCookieConsent,
  writeFaollaCookieConsent,
} from "@/lib/faollaCookieConsent";

class MemoryStorage implements Storage {
  #store = new Map<string, string>();
  get length() { return this.#store.size; }
  clear() { this.#store.clear(); }
  getItem(key: string) { return this.#store.get(key) ?? null; }
  key(index: number) { return Array.from(this.#store.keys())[index] ?? null; }
  removeItem(key: string) { this.#store.delete(key); }
  setItem(key: string, value: string) { this.#store.set(key, value); }
}

function installPreferenceCleanupHarness(cookie = "") {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const localStorage = new MemoryStorage();
  const sessionStorage = new MemoryStorage();
  const cookieWrites: string[] = [];
  let cookieHeader = cookie;
  const documentMock = {} as Document;
  Object.defineProperty(documentMock, "cookie", {
    configurable: true,
    get: () => cookieHeader,
    set: (value: string) => {
      cookieWrites.push(value);
      cookieHeader = value;
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { localStorage, sessionStorage, location: { protocol: "https:", hostname: "www.faolla.com" } },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: documentMock,
  });
  return {
    localStorage,
    cookieWrites,
    restore() {
      if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    },
  };
}

test("cookie consent round trips category choices and version", () => {
  const consent = normalizeFaollaCookieConsent({
    version: FAOLLA_COOKIE_CONSENT_VERSION,
    necessary: true,
    preferences: true,
    analytics: true,
    marketing: false,
    decidedAt: "2026-09-02T10:20:30.000Z",
  });
  assert.ok(consent);
  const parsed = parseFaollaCookieConsent(serializeFaollaCookieConsent(consent));
  assert.deepEqual(parsed, consent);
});

test("cookie consent rejects stale, incomplete, and preselected-looking values", () => {
  assert.equal(normalizeFaollaCookieConsent(null), null);
  assert.equal(normalizeFaollaCookieConsent({ version: "1.0", necessary: true, preferences: true, analytics: true, marketing: true, decidedAt: new Date().toISOString() }), null);
  assert.equal(normalizeFaollaCookieConsent({ version: FAOLLA_COOKIE_CONSENT_VERSION, necessary: true, preferences: false, analytics: 1, marketing: false, decidedAt: new Date().toISOString() }), null);
  assert.equal(parseFaollaCookieConsent("v=2.0&a=1&m=1&t=1788344430"), null);
  assert.equal(parseFaollaCookieConsent("v=2.0&p=1&a=1&m=1&t=bad"), null);
  assert.equal(parseFaollaCookieConsent("v=1.0&p=1&a=1&m=1&t=1788344430"), null);
});

test("cookie consent keeps functionality independent and necessary always enabled", () => {
  const parsed = parseFaollaCookieConsent("v=2.0&p=1&a=0&m=0&t=1788344430");
  assert.ok(parsed);
  assert.equal(parsed.necessary, true);
  assert.equal(parsed.preferences, true);
  assert.equal(parsed.analytics, false);
  assert.equal(parsed.marketing, false);
});

test("the localStorage fallback expires after the same 180 days as the cookie", () => {
  const now = Date.parse("2026-09-02T12:00:00.000Z");
  const current = normalizeFaollaCookieConsent({
    version: FAOLLA_COOKIE_CONSENT_VERSION,
    necessary: true,
    preferences: false,
    analytics: false,
    marketing: false,
    decidedAt: new Date(now - FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS * 1000).toISOString(),
  });
  assert.ok(current);
  assert.equal(isFaollaCookieConsentCurrent(current, now), true);
  assert.equal(isFaollaCookieConsentCurrent(current, now + 1), false);
  assert.equal(isFaollaCookieConsentCurrent(current, now - FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS * 1000 - 1), false);
});

test("reading an expired localStorage fallback asks again without mutating storage during render", () => {
  const harness = installPreferenceCleanupHarness();
  try {
    harness.localStorage.setItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY, JSON.stringify({
      version: FAOLLA_COOKIE_CONSENT_VERSION,
      necessary: true,
      preferences: true,
      analytics: true,
      marketing: false,
      decidedAt: new Date(Date.now() - (FAOLLA_COOKIE_CONSENT_MAX_AGE_SECONDS * 1000) - 1).toISOString(),
    }));
    assert.equal(readFaollaCookieConsent(), null);
    assert.notEqual(harness.localStorage.getItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY), null);
  } finally {
    harness.restore();
  }
});

test("withdrawing functionality clears automatic locale and recent-page storage", () => {
  const harness = installPreferenceCleanupHarness("merchant-space-locale-source-v1=auto");
  try {
    harness.localStorage.setItem("merchant-space:locale:v1", "es-ES");
    harness.localStorage.setItem("merchant-space:locale-source:v1", "auto");
    harness.localStorage.setItem("merchant-space:locale:geo:v1", "es-ES");
    harness.localStorage.setItem("merchant-space:pwa-recent-routes:v1", "[]");
    clearFaollaOptionalPreferenceStorage();
    assert.equal(harness.localStorage.getItem("merchant-space:locale:v1"), null);
    assert.equal(harness.localStorage.getItem("merchant-space:locale-source:v1"), null);
    assert.equal(harness.localStorage.getItem("merchant-space:locale:geo:v1"), null);
    assert.equal(harness.localStorage.getItem("merchant-space:pwa-recent-routes:v1"), null);
    assert.ok(harness.cookieWrites.some((value) => value.startsWith("merchant-space-locale-v1=;")));
    assert.ok(harness.cookieWrites.some((value) => value.startsWith("merchant-space-locale-source-v1=;")));
  } finally {
    harness.restore();
  }
});

test("withdrawing functionality preserves a language the user selected manually", () => {
  const harness = installPreferenceCleanupHarness();
  try {
    harness.localStorage.setItem("merchant-space:locale:v1", "en-GB");
    harness.localStorage.setItem("merchant-space:locale-source:v1", "manual");
    clearFaollaOptionalPreferenceStorage();
    assert.equal(harness.localStorage.getItem("merchant-space:locale:v1"), "en-GB");
    assert.equal(harness.localStorage.getItem("merchant-space:locale-source:v1"), "manual");
    assert.equal(harness.cookieWrites.length, 0);
  } finally {
    harness.restore();
  }
});

const grant = () => ({ version: FAOLLA_COOKIE_CONSENT_VERSION, necessary: true as const,
  preferences: true, analytics: true, marketing: false, decidedAt: new Date().toISOString() });

test("malformed or duplicate cookies deny safely and do not resurrect a local grant", () => {
  const valid = `faolla_cookie_consent=${encodeURIComponent(serializeFaollaCookieConsent(grant()))}`;
  for (const cookie of ["faolla_cookie_consent=%", "faolla_cookie_consent=%E0%A4%A", `${valid}; ${valid}`,
    "faolla_cookie_consent=v%3Dold", `faolla_cookie_consent=${encodeURIComponent(serializeFaollaCookieConsent({ ...grant(), decidedAt: "2000-01-01" }))}`]) {
    const harness = installPreferenceCleanupHarness(cookie);
    try {
      harness.localStorage.setItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(grant()));
      assert.equal(readFaollaCookieConsent(), null);
      assert.equal(hasFaollaCookieConsent("analytics"), false);
    } finally { harness.restore(); }
  }
});

test("denying cookie wins over a prior grant, missing cookie can use local choice", () => {
  const denial = { ...grant(), preferences: false, analytics: false };
  const harness = installPreferenceCleanupHarness(`faolla_cookie_consent=${encodeURIComponent(serializeFaollaCookieConsent(denial))}`);
  try {
    harness.localStorage.setItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(grant()));
    assert.equal(hasFaollaCookieConsent("analytics"), false);
  } finally { harness.restore(); }
  const fallback = installPreferenceCleanupHarness();
  try {
    fallback.localStorage.setItem(FAOLLA_COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(grant()));
    assert.equal(hasFaollaCookieConsent("analytics"), true);
  } finally { fallback.restore(); }
});

test("blocked cookies and local storage never throw or authorize optional uses", () => {
  const harness = installPreferenceCleanupHarness();
  try {
    Object.defineProperty(document, "cookie", { configurable: true, get() { throw new Error("blocked"); }, set() { throw new Error("blocked"); } });
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
    Object.defineProperty(window, "sessionStorage", { configurable: true, get() { throw new Error("blocked"); } });
    Object.assign(window, { dispatchEvent: () => true });
    assert.equal(readFaollaCookieConsent(), null);
    assert.doesNotThrow(() => writeFaollaCookieConsent({ preferences: false, analytics: false }));
    assert.equal(hasFaollaCookieConsent("analytics"), false);
    assert.equal(hasFaollaCookieConsent("marketing"), false);
  } finally { harness.restore(); }
});

test("native launch executes the same consent boundary before reading optional recent routes", () => {
  const raw = readFileSync("src/app/layout.tsx", "utf8").match(/const FAOLLA_NATIVE_FAST_LAUNCH_SCRIPT = (`[\s\S]*?`);/)?.[1];
  assert.ok(raw);
  const script = runInNewContext(raw);
  const valid = `faolla_cookie_consent=${encodeURIComponent(serializeFaollaCookieConsent(grant()))}`;
  for (const [cookie, allowed] of [["", false], ["faolla_cookie_consent=%", false], [valid, true]] as const) {
    const storage = new MemoryStorage(), destinations: string[] = [];
    storage.setItem("merchant-space:pwa-recent-routes:v1", JSON.stringify([{ path: "/me", updatedAt: Date.now() }]));
    runInNewContext(script, { URL, URLSearchParams, document: { cookie }, window: {
      localStorage: storage, sessionStorage: storage,
      location: { pathname: "/launch", search: "?appShell=faolla", origin: "https://faolla.example", replace: (value: string) => destinations.push(value) },
    } });
    assert.deepEqual(destinations, allowed ? ["/me?appShell=faolla"] : []);
  }
});
