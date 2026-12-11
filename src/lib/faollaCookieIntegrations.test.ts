import assert from "node:assert/strict";
import test from "node:test";
import { detectGeoLocale, detectPreferredLocale, writeStoredLocale } from "@/lib/i18n";
import { trafficClientAllowed, enqueueTraffic } from "@/lib/accountTrafficClient";
import { FAOLLA_COOKIE_CONSENT_STORAGE_KEY, FAOLLA_COOKIE_CONSENT_EVENT } from "@/lib/faollaCookieConsent";

function browser() {
  const originals = new Map(["window", "document", "navigator", "fetch", "location"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const storage = new Map<string, string>();
  const events = new EventTarget();
  const doc = Object.assign(new EventTarget(), { cookie: "", visibilityState: "visible", referrer: "" });
  const loc = { origin: "https://faolla.example", search: "", hostname: "faolla.example", protocol: "https:" };
  const win = Object.assign(events, { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) }, location: loc, setTimeout, clearTimeout, top: null as unknown });
  win.top = win;
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: win }, document: { configurable: true, value: doc },
    navigator: { configurable: true, value: { languages: ["xx"], language: "xx", doNotTrack: "0" } },
    location: { configurable: true, value: loc },
  });
  const choice = (preferences: boolean, analytics: boolean) => {
    storage.set(FAOLLA_COOKIE_CONSENT_STORAGE_KEY, JSON.stringify({ version: "2.0", necessary: true, preferences, analytics, marketing: false, decidedAt: new Date().toISOString() }));
    events.dispatchEvent(new Event(FAOLLA_COOKIE_CONSENT_EVENT));
  };
  return { storage, choice, restore() { for (const [key, value] of originals) { if (value) Object.defineProperty(globalThis, key, value); else Reflect.deleteProperty(globalThis, key); } } };
}

test("automatic locale requests and persistence require preferences; manual choice remains available", async () => {
  const h = browser(); let requests = 0;
  try {
    globalThis.fetch = async () => { requests++; return Response.json({ success: true, country_code: "ES" }); };
    writeStoredLocale("es-ES", { source: "auto" });
    assert.equal(h.storage.size, 0);
    assert.equal(await detectGeoLocale(), null); assert.equal(requests, 0);
    writeStoredLocale("en-GB", { source: "manual" });
    assert.equal(detectPreferredLocale(), "en-GB");
    h.choice(true, false);
    assert.equal(await detectGeoLocale(), "es-ES"); assert.equal(requests, 1);
    assert.equal(detectPreferredLocale(), "en-GB");
  } finally { h.restore(); }
});

test("revocation while a region request is pending prevents its cache write", async () => {
  const h = browser(); let finish: (value: Response) => void = () => {};
  try {
    h.choice(true, false);
    globalThis.fetch = () => new Promise(resolve => { finish = resolve; });
    const pending = detectGeoLocale(); h.choice(false, false);
    finish(Response.json({ success: true, country_code: "ES" }));
    assert.equal(await pending, null);
    assert.equal(h.storage.has("merchant-space:locale:geo:v1"), false);
  } finally { h.restore(); }
});

test("traffic default denial, privacy signals and queued-event withdrawal are enforced", async () => {
  const h = browser(); const requests: string[] = [];
  try {
    globalThis.fetch = async (input) => { requests.push(String(input)); return Response.json({ ok: true }); };
    assert.equal(trafficClientAllowed(), false);
    enqueueTraffic("synthetic", "view");
    h.choice(false, true); assert.equal(trafficClientAllowed(), true);
    Object.assign(navigator, { globalPrivacyControl: true }); assert.equal(trafficClientAllowed(), false);
    Object.assign(navigator, { globalPrivacyControl: false, doNotTrack: "1" }); assert.equal(trafficClientAllowed(), false);
    Object.assign(navigator, { doNotTrack: "0" });
    enqueueTraffic("synthetic", "view"); h.choice(false, false); h.choice(false, true);
    await new Promise(resolve => setTimeout(resolve, 1250));
    assert.deepEqual(requests, []);
    enqueueTraffic("synthetic", "view");
    window.dispatchEvent(new Event("pagehide"));
    assert.deepEqual(requests, ["/api/traffic/collect"]);
  } finally { h.restore(); }
});
