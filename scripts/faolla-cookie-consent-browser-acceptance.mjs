import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { chromium } from "playwright";

// Actual components, traffic client, preferences and generated CSS. All network
// traffic is intercepted; no real user, database, external location service or
// production page is used. Next Link is an ordinary anchor in this fixture.
async function assets() {
  const css = (await postcss([tailwind()]).process(
    '@import "tailwindcss" source(none); @source "../src/components/FaollaCookieConsentBanner.tsx"; @source "../src/app/legal/cookies/page.tsx";',
    { from: path.resolve("scripts/cookie-fixture.css") },
  )).css;
  const script = (await build({ stdin: { contents: `
    import React from 'react';import{createRoot}from'react-dom/client';
    import{I18nProvider,useI18n}from'./src/components/I18nProvider';
    import Banner from'./src/components/FaollaCookieConsentBanner';
    import Details from'./src/app/legal/cookies/page';
    import Traffic,{usePublicTraffic}from'./src/components/PublicTrafficProvider';
    import{writeFaollaCookieConsent}from'./src/lib/faollaCookieConsent';
    import{persistRecentPwaRoute}from'./src/lib/pwaRecentRoutes';
    import{trackContactClick,readContactClickStats}from'./src/lib/analytics';
    function Controls(){const{setLocale}=useI18n();const track=usePublicTraffic();return <nav>
      <button onClick={()=>setLocale('en-GB')}>English</button>
      <button onClick={()=>setLocale('es-ES')}>Español</button>
      <button onClick={()=>setLocale('zh-CN')}>中文</button>
      <button onClick={()=>track('website','home','view')}>Synthetic click</button>
      <button onClick={()=>track('website','late','view')}>Synthetic missing click</button>
    </nav>}
    function BusinessControls(){const[name,setName]=React.useState('Employee two');const[editing,setEditing]=React.useState(false);return <section aria-label='Business controls' style={{minHeight:'100vh',display:'flex',flexDirection:'column',justifyContent:'space-between',padding:24}}>
      <h1>Employee management</h1><div><output aria-label='Employee name'>{name}</output>{editing?<form onSubmit={event=>{event.preventDefault();setName(new FormData(event.currentTarget).get('name'));setEditing(false)}}><input aria-label='New employee name' name='name' defaultValue={name}/><button type='submit'>Save employee name</button></form>:<button onClick={()=>setEditing(true)}>Edit employee two</button>}</div>
    </section>}
    window.fixture={writeFaollaCookieConsent,persistRecentPwaRoute,trackContactClick,readContactClickStats};
    createRoot(document.getElementById('root')).render(<I18nProvider initialLocale='en-GB'>
      <Banner/><Traffic siteId='99999999' pageId='home' viewport='mobile'><Controls/><Details/><BusinessControls/></Traffic>
    </I18nProvider>);`, loader: "tsx", resolveDir: process.cwd() }, bundle: true, platform: "browser", format: "iife", write: false, logLevel: "silent", define: { "process.env": "{}" },
    plugins: [{ name: "link-only", setup(b) {
      b.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture" }));
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: 'import React from "react";export default function Link(props){return React.createElement("a",props)}', resolveDir: process.cwd(), loader: "js" }));
    } }],
  })).outputFiles[0].text;
  return { css, script };
}

test("Cookie choices work on mobile/desktop with no optional collection before consent or after withdrawal", { timeout: 90000 }, async () => {
  const compiled = await assets(), browser = await chromium.launch({ headless: true });
  try {
    for (const width of [360, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, locale: "en-GB" });
      const errors = [], unexpected = [], contexts = [], collections = [], legacyEvents = [];
      let releaseLateContext;
      let markLateContextReady;
      const lateContextReady = new Promise(resolve => { markLateContextReady = resolve; });
      await context.addCookies([{ name: "faolla_cookie_consent", value: "%", domain: "cookie-settings.invalid", path: "/" }]);
      await context.route("**/*", async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === "http://127.0.0.1:54321" && url.pathname === "/rest/v1/page_events" && request.method() === "POST") {
          legacyEvents.push(request.postDataJSON());
          return route.fulfill({ status: 201, contentType: "application/json", body: "", headers: { "Access-Control-Allow-Origin": "https://cookie-settings.invalid" } });
        }
        if (url.origin === "https://cookie-settings.invalid") {
          if (request.isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: `<!doctype html><html><head><meta charset="utf-8"><style>${compiled.css}</style></head><body><div id="root"></div><script>${compiled.script}</script></body></html>` });
          if (url.pathname === "/api/traffic/context") {
            const body = request.postDataJSON(); contexts.push(body);
            if (body.resourceKey === "website:late") {
              await new Promise(resolve => { releaseLateContext = resolve; markLateContextReady(); });
              return route.fulfill({ json: { tokens: [{ key: "website:late", token: "late-synthetic" }] } });
            }
            return route.fulfill({ json: { tokens: [{ key: "website:home", token: "synthetic" }] } });
          }
          if (url.pathname === "/api/traffic/collect") { collections.push(request.postDataJSON()); return route.fulfill({ json: { ok: true } }); }
        }
        unexpected.push(url.origin + url.pathname); return route.abort();
      });
      const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message));
      await page.goto("https://cookie-settings.invalid/legal/cookies");
      const banner = page.locator("[data-faolla-cookie-banner]");
      await banner.waitFor({ state: "visible" });
      // The visitor has made no Cookie choice. Normal page controls, including
      // a bottom-of-viewport edit action, must work without dismissing a banner.
      await page.getByRole("button", { name: "Edit employee two", exact: true }).click({ timeout: 5000 });
      await page.getByRole("textbox", { name: "New employee name", exact: true }).fill("Employee two updated");
      await page.getByRole("button", { name: "Save employee name", exact: true }).click();
      assert.equal(await page.getByRole("status", { name: "Employee name", exact: true }).textContent(), "Employee two updated");
      assert.equal(await banner.count(), 1, "editing business data does not dismiss the undecided Cookie banner");
      await page.waitForTimeout(1200);
      assert.equal(contexts.length, 0); assert.equal(collections.length, 0); assert.equal(legacyEvents.length, 0);
      assert.equal(await page.evaluate(() => window.fixture.persistRecentPwaRoute("/me")), false);
      await page.evaluate(() => window.fixture.trackContactClick("phone"));
      assert.deepEqual(await page.evaluate(() => window.fixture.readContactClickStats()), {});
      await banner.getByRole("button", { name: "Reject non-essential", exact: true }).click();
      await banner.waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Edit employee two", exact: true }).click({ timeout: 5000 });
      await page.getByRole("textbox", { name: "New employee name", exact: true }).fill("Employee two after Cookie choice");
      await page.getByRole("button", { name: "Save employee name", exact: true }).click();
      assert.equal(await page.getByRole("status", { name: "Employee name", exact: true }).textContent(), "Employee two after Cookie choice");
      for (const [label, heading] of [["Español", "Cookies y almacenamiento"], ["中文", "Cookie 与存储设置"], ["English", "Cookies and storage"]]) {
        await page.getByRole("button", { name: label, exact: true }).click();
        await page.getByRole("heading", { level: 1, name: heading, exact: true }).waitFor();
      }
      await page.getByRole("button", { name: "Cookie settings", exact: true }).first().click();
      const dialog = page.getByRole("dialog"); await dialog.waitFor({ state: "visible" });
      assert.equal(await dialog.getByRole("checkbox").count(), 2);
      assert.equal(await dialog.getByRole("checkbox").first().isChecked(), false);
      assert.equal(await dialog.getByRole("checkbox").nth(1).isChecked(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.keyboard.press("Escape"); await dialog.waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Cookie settings", exact: true }).first().click();
      await dialog.getByRole("checkbox").nth(1).check();
      const collect = page.waitForResponse(response => response.url().endsWith("/api/traffic/collect"));
      await dialog.getByRole("button", { name: "Save choices", exact: true }).click();
      await collect; assert.equal(contexts.length, 1); assert.equal(collections.length, 1);
      const missing = page.waitForRequest(request => request.url().endsWith("/api/traffic/context") && request.postDataJSON()?.resourceKey === "website:late");
      await page.getByRole("button", { name: "Synthetic missing click" }).click(); await missing; await lateContextReady;
      // Withdraw and re-grant in one JS event while the old token response is
      // pending. No old interaction may be attributed to the new grant.
      await page.evaluate(() => {
        window.fixture.writeFaollaCookieConsent({ preferences: false, analytics: false });
        window.fixture.writeFaollaCookieConsent({ preferences: false, analytics: true });
      });
      assert.equal(typeof releaseLateContext, "function"); releaseLateContext();
      await page.waitForTimeout(1400);
      assert.equal(collections.flatMap(batch => batch.events).some(event => event.token === "late-synthetic"), false);
      // Let the new grant's own page view flush before testing queue withdrawal.
      await page.waitForTimeout(1200);
      const legacy = page.waitForResponse(response => response.url().endsWith("/rest/v1/page_events"));
      await page.evaluate(() => window.fixture.trackContactClick("phone")); await legacy;
      assert.deepEqual(await page.evaluate(() => window.fixture.readContactClickStats()), { phone: 1 });
      assert.equal(legacyEvents.length, 1);
      await page.getByRole("button", { name: "Synthetic click" }).click();
      const beforeWithdrawal = collections.length;
      await page.getByRole("button", { name: "Cookie settings", exact: true }).first().click();
      await dialog.getByRole("button", { name: "Reject non-essential", exact: true }).click();
      await page.waitForTimeout(1300);
      assert.equal(collections.length, beforeWithdrawal, "withdrawal discards an already queued event");
      assert.deepEqual(await page.evaluate(() => window.fixture.readContactClickStats()), {});
      await page.evaluate(() => window.fixture.trackContactClick("phone"));
      assert.equal(legacyEvents.length, 1);
      const peer = await context.newPage(); await peer.goto("https://cookie-settings.invalid/legal/cookies");
      await peer.waitForFunction(() => window.fixture);
      await peer.evaluate(() => window.fixture.writeFaollaCookieConsent({ preferences: true, analytics: false }));
      await page.getByRole("button", { name: "Cookie settings", exact: true }).first().click();
      assert.equal(await dialog.getByRole("checkbox").first().isChecked(), true);
      assert.equal(await dialog.getByRole("checkbox").nth(1).isChecked(), false);
      assert.equal(await page.evaluate(() => window.fixture.persistRecentPwaRoute("/me")), true);
      assert.deepEqual(unexpected, []); assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); }
});
