// Actual AdminClient and stores, synthetic identity/content/HTTP only.
// This checks behavior and deterministic work counts, not production latency.
import assert from "node:assert/strict";
import path from "node:path";
import { after, test } from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";

const origin = "https://admin-startup.example.invalid";
const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import AdminClient from './src/app/admin/AdminClient';
import {I18nProvider,useI18n} from './src/components/I18nProvider';
import ClientDomTranslator from './src/components/ClientDomTranslator';
import {createDefaultMerchantPermissionConfig,createDefaultMerchantSortConfig} from './src/data/platformControlStore';
const merchantName=window.__merchantNameRegression?'fafona':'Synthetic business';
window.__startupProfile={id:'99990001',name:merchantName,merchantName,
 domainPrefix:'startup-fixture',domain:'startup-fixture.example.invalid',industry:'娱乐',category:'娱乐',
 contactAddress:window.__merchantInfoFixture?'Calle de Prueba 12':'',
 location:{country:'ES',province:'Madrid',city:'Madrid'},permissionConfig:createDefaultMerchantPermissionConfig(),
 sortConfig:createDefaultMerchantSortConfig(),status:'active',serviceExpiresAt:null,createdAt:'2026-01-01T00:00:00Z'};
const platform=new URLSearchParams(location.search).get('platform')==='1';
function LocaleControls(){
 const {setLocale}=useI18n();
 return <div data-no-translate="1"><button onClick={()=>setLocale('es-ES')}>Switch Spanish</button><button onClick={()=>setLocale('zh-CN')}>Switch Chinese</button></div>;
}
createRoot(document.getElementById('root')).render(<I18nProvider initialLocale="zh-CN">
 <AdminClient editorMode={platform?'platform':'merchant'} forcedScope={platform?'platform-home':'site-99990001'} forceDesktopEditorSidebar={!window.__startupMobileWorkspace} startInLoadingState/>
 {window.__merchantNameRegression?<><LocaleControls/><ClientDomTranslator/></>:null}
</I18nProvider>);
window.__startupEntryMounted=true;
`;
const bundled = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: process.cwd() },
  bundle: true, write: false, metafile: true, splitting: true, format: "esm", platform: "browser",
  outdir: path.resolve(".admin-startup-in-memory"), entryNames: "entry", chunkNames: "chunk-[hash]",
  jsx: "automatic", tsconfig: path.resolve("tsconfig.json"), logLevel: "silent",
  define: {
    "process.env": "{}", "process.env.NODE_ENV": JSON.stringify("production"),
    "process.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(origin),
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": JSON.stringify("synthetic-anon-key"),
    "process.env.NEXT_PUBLIC_SUPABASE_DISABLE_AUTO_REFRESH": JSON.stringify("1"),
  },
  plugins: [{ name: "synthetic-next-navigation", setup(builder) {
    builder.onResolve({ filter: /^next\/navigation$/ }, args => ({ path: args.path, namespace: "synthetic-next" }));
    builder.onLoad({ filter: /.*/, namespace: "synthetic-next" }, () => ({
      contents: "export const usePathname=()=>location.pathname; export const useSearchParams=()=>new URLSearchParams(location.search);",
    }));
  } }],
});
const assets = new Map(bundled.outputFiles.map((file) => ["/" + path.basename(file.path), Buffer.from(file.contents)]));
const initialOutputs = new Set();
function collectInitialOutputs(name) {
  if (initialOutputs.has(name)) return;
  initialOutputs.add(name);
  for (const dependency of bundled.metafile.outputs[name]?.imports ?? []) {
    if (dependency.kind === "import-statement" && !dependency.external) collectInitialOutputs(dependency.path);
  }
}
collectInitialOutputs(Object.keys(bundled.metafile.outputs).find(name => name.endsWith("/entry.js")));
const initialInputs = new Set([...initialOutputs].flatMap(name => Object.entries(bundled.metafile.outputs[name]?.inputs ?? {})
  .filter(([, contribution]) => contribution.bytesInOutput > 0).map(([input]) => input)));
const editorProcessingAssets = new Set(Object.entries(bundled.metafile.outputs)
  .filter(([, output]) => ["src/lib/editorAssetProcessing.ts", "src/lib/editorThemeProcessing.ts", "src/components/admin/InlineEditorBlock.tsx"]
    .some(input => output.inputs[input]?.bytesInOutput > 0)).map(([name]) => "/" + path.basename(name)));
test("actual admin initial import graph excludes deferred QR artwork and rendering engines", () => {
  for (const renderer of ["merchantBusinessCardQrIndustry", "merchantBusinessCardQrCraftedFrames",
    "merchantBusinessCardQrExpandedFrames", "merchantBusinessCardQrStudioAssets", "merchantBusinessCardQrDecorations", "merchantBusinessCardQr"]) {
    const source = `src/lib/${renderer}.ts`;
    assert.ok(Object.hasOwn(bundled.metafile.inputs, source), `${source} must remain available to deferred editors`);
    assert.equal(initialInputs.has(source), false, `${source} must not be fetched/parsed with the admin bootstrap`);
  }
  assert.ok(initialInputs.has("src/lib/merchantBusinessCardQrSettings.ts"));
});
const block = (id) => ({ id, type: "common", props: {
  commonTextBoxes: [{ id: "text-" + id, text: "Synthetic authored copy " + ".".repeat(500), x: 0, y: 0, width: 250, height: 30 }],
  blockHeight: 80,
} });
const config = (viewport) => ({ activePlanId: "plan-1", plans: Array.from({ length: 3 }, (_, plan) => ({
  id: `plan-${plan + 1}`, name: `Plan ${plan + 1}`, activePageId: "page-1",
  blocks: Array.from({ length: 20 }, (_, index) => block(`${viewport}-${plan}-0-${index}`)),
  pages: Array.from({ length: 3 }, (_, page) => ({
    id: `page-${page + 1}`, name: `Page ${page + 1}`,
    blocks: Array.from({ length: 20 }, (_, index) => block(`${viewport}-${plan}-${page}-${index}`)),
  })),
})) });
const blocks = [{ id: "__plan_meta__", type: "common", props: {
  pagePlanConfig: config("pc"), pagePlanConfigMobile: config("mobile"),
} }, ...Array.from({ length: 20 }, (_, index) => block(`pc-0-0-${index}`))];
const originalBlocks = structuredClone(blocks);
let browser;
after(async () => { await browser?.close(); });
const gate = () => {
  let release;
  const promise = new Promise((resolve) => { release = resolve; });
  return { promise, release };
};

async function setup({ editorOnly = false, platform = false, holdSession = false, holdDraft = false, merchantNameRegression = false, merchantInfoFixture = false, mobileWorkspace = false, width = 1440 } = {}) {
  browser ??= await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: "zh-CN", viewport: { width, height: 1000 }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const state = { errors: [], unexpected: [], writes: [], requests: [], sourceWindowEditorAssets: [], session: gate(), draft: gate() };
  const hours = { value: null, writes: [], audit: [], readUnavailable: false, writeUnavailable: false };
  if (!holdSession) state.session.release();
  if (!holdDraft) state.draft.release();
  await context.addInitScript(({ verifyMerchantName, merchantInfoFixture, mobileWorkspace }) => {
    window.__startupClones = 0;
    const original = window.structuredClone;
    window.structuredClone = function (...args) { window.__startupClones += 1; return original.apply(this, args); };
    window.__merchantNameRegression = verifyMerchantName;
    window.__merchantInfoFixture = merchantInfoFixture;
    window.__startupMobileWorkspace = mobileWorkspace;
    if (verifyMerchantName) {
      localStorage.setItem("merchant-space:dom-i18n-cache:v4:zh-CN", JSON.stringify({ fafona: "已删除" }));
      localStorage.setItem("merchant-space:dom-i18n-cache:v4:es-ES", JSON.stringify({ fafona: "Eliminado" }));
    }
  }, { verifyMerchantName: merchantNameRegression, merchantInfoFixture, mobileWorkspace });
  page.on("pageerror", (error) => state.errors.push(error.message));
  context.on("page", opened => { if (opened !== page) opened.on("pageerror", error => state.errors.push(error.message)); });
  await context.route("**/*", async (route) => {
    const request = route.request(), url = new URL(request.url());
    state.requests.push(url.pathname);
    if (editorProcessingAssets.has(url.pathname) && request.frame().page() === page) state.sourceWindowEditorAssets.push(url.pathname);
    if (merchantNameRegression && url.origin === "https://translate.googleapis.com" && url.pathname === "/translate_a/single") {
      const source = url.searchParams.get("q");
      const target = url.searchParams.get("tl");
      const translated = source === "fafona" ? (target === "zh-CN" ? "已删除" : "Eliminado")
        : source === "收起编辑侧栏" && target === "es" ? "Plegar barra de edición" : source;
      return route.fulfill({ headers: { "Access-Control-Allow-Origin": origin }, json: [[[translated, source]]] });
    }
    if (url.origin !== origin) { state.unexpected.push(request.method() + " " + url.href); return route.abort(); }
    if (request.isNavigationRequest()) return route.fulfill({ contentType: "text/html", body:
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/entry.js"></script>' });
    if (assets.has(url.pathname)) return route.fulfill({ contentType: url.pathname.endsWith(".css") ? "text/css" : "text/javascript", body: assets.get(url.pathname) });
    if (request.resourceType() === "image") return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"/>' });
    if (merchantInfoFixture && url.pathname === "/api/merchant-domain-binding") {
      if (request.method() === "GET" && url.searchParams.get("merchantId") === "99990001") {
        return hours.readUnavailable ? route.fulfill({ status: 503, json: { error: "merchant_business_hours_unavailable" } })
          : route.fulfill({ json: { ok: true, merchantId: "99990001", businessHours: hours.value } });
      }
      if (request.method() === "PATCH") {
        const payload = request.postDataJSON();
        hours.writes.push(payload);
        if (hours.writeUnavailable) return route.fulfill({ status: 503, json: { error: "merchant_business_hours_unavailable" } });
        hours.value = payload.businessHours;
        return route.fulfill({ json: { ok: true, merchantId: payload.merchantId, businessHours: hours.value } });
      }
    }
    if (merchantInfoFixture && url.pathname === "/api/merchant-operation-logs" && request.method() === "POST") {
      hours.audit.push(request.postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    if (request.method() !== "GET") {
      state.writes.push(url.pathname);
      return route.fulfill({ status: 403, json: { error: "synthetic_writes_disabled" } });
    }
    if (url.pathname === "/api/auth/merchant-session") {
      await state.session.promise;
      return route.fulfill({ json: { authenticated: true, merchantId: "99990001", merchantIds: ["99990001"], user: { id: "synthetic-owner", email: "owner@example.invalid" } } });
    }
    if (url.pathname === "/api/merchant-chat-business-card") return route.fulfill({ json: { profile: await page.evaluate(() => window.__startupProfile), chatBusinessCard: null } });
    if (url.pathname === "/api/merchant-draft") {
      await state.draft.promise;
      return route.fulfill({ json: { ok: true, siteId: "99990001", blocks, updatedAt: "2026-01-01T00:00:00Z" } });
    }
    if (url.pathname === "/api/site-published") return route.fulfill({ json: url.searchParams.get("summary") === "1"
      ? { ok: true, siteId: "99990001", websiteUrl: "https://startup-fixture.example.invalid/" }
      : { siteId: "99990001", blocks, merchantName: "Synthetic business", slug: "startup-fixture" } });
    if (platform && url.pathname === "/api/platform-published") return route.fulfill({ json: { blocks: [], updatedAt: null } });
    if (platform && url.pathname === "/rest/v1/pages") return route.fulfill({ json: [] });
    if (url.pathname === "/api/app-web-version") return route.fulfill({ json: { ok: true, buildId: "synthetic-startup" } });
    if (url.pathname === "/downloads/faolla-android-version.json") return route.fulfill({ json: { enabled: false } });
    if (["/api/bookings", "/api/orders"].includes(url.pathname)) return route.fulfill({ json: { ok: true, bookings: [], orders: [] } });
    if (["/api/support-messages", "/api/merchant-peer-messages"].includes(url.pathname)) return route.fulfill({ json: { ok: true, messages: [], contacts: [], unreadCount: 0 } });
    if (mobileWorkspace && url.pathname === "/api/merchant-guest-chat") return route.fulfill({ json: { ok: true, threads: [], nextOffset: null } });
    if (["/auth/v1/settings", "/rest/v1/"].includes(url.pathname)) return route.fulfill({ json: {} });
    state.unexpected.push(request.method() + " " + url.pathname);
    return route.abort();
  });
  await page.goto(origin + "/99990001" + (platform ? "?platform=1" : editorOnly ? "?editorOnly=1" : ""), { waitUntil: "commit" });
  await page.waitForFunction(() => window.__startupEntryMounted === true);
  return { page, state, hours, async close() {
    state.session.release(); state.draft.release();
    await context.close();
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.unexpected, []);
    assert.deepEqual(state.writes, [], "startup must not submit user changes");
    assert.deepEqual(blocks, originalBlocks, "fixture draft content must remain unchanged");
  } };
}

async function openMerchantProfile(page, mobileWorkspace) {
  if (mobileWorkspace) {
    await page.locator(".support-mobile-nav-shell").getByRole("button", { name: "我的", exact: true }).click();
    await page.getByRole("button", { name: /^我的资料/ }).click();
  } else {
    await page.getByRole("button", { name: "商户信息", exact: true }).click();
  }
}

test("merchant workspace startup remains interactive without hidden template-preview work", async () => {
  const fixture = await setup();
  try {
    await fixture.page.getByRole("button", { name: "商户信息", exact: true }).waitFor();
    await fixture.page.waitForTimeout(500);
    assert.ok(await fixture.page.getByRole("button", { name: "商户信息", exact: true }).isEnabled());
    const clones = await fixture.page.evaluate(() => window.__startupClones);
    assert.ok(clones > 0 && clones < 1000, `unexpected startup deep-copy work: ${clones}`);
    assert.equal(await fixture.page.locator('[data-block-id^="pc-"]').count(), 0, "business landing must not mount the editor");
  } finally { await fixture.close(); }
});

for (const { surface, width, mobileWorkspace } of [
  { surface: "desktop workspace", width: 1440, mobileWorkspace: false },
  { surface: "mobile workspace", width: 390, mobileWorkspace: true },
]) {
  test(`${surface}: merchant profile shows and copies its read-only site ID`, async () => {
    const fixture = await setup({ width, mobileWorkspace });
    const { page } = fixture;
    try {
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
      await openMerchantProfile(page, mobileWorkspace);
      const summary = page.locator("dl").filter({ hasText: "商户 ID：" });
      const id = summary.getByText("99990001", { exact: true });
      await id.waitFor();
      assert.equal(await id.getAttribute("translate"), "no");
      assert.equal(await id.evaluate((element) => element.isContentEditable || element instanceof HTMLInputElement), false);
      assert.equal(await summary.getByText("到期时间：", { exact: true }).isVisible(), true);
      const copy = summary.getByRole("button", { name: "复制 ID", exact: true });
      await copy.click();
      const status = summary.getByRole("status");
      await status.getByText("已复制", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "99990001");

      await page.evaluate(() => {
        Object.defineProperty(navigator.clipboard, "writeText", {
          value: async () => { throw new DOMException("Clipboard rejected", "NotAllowedError"); },
        });
      });
      await copy.click();
      await status.getByText("复制失败，请手动复制", { exact: true }).waitFor();
      assert.equal(await id.textContent(), "99990001");
    } finally { await fixture.close(); }
  });
}

for (const { width, mobileWorkspace } of [{ width: 1440, mobileWorkspace: false }, { width: 390, mobileWorkspace: true }]) {
  test(`merchant profile at ${width}px checks publication, opens saved directions and saves hours independently`, async () => {
    const fixture = await setup({ width, mobileWorkspace, merchantInfoFixture: true });
    const { page, state, hours } = fixture;
    try {
      await openMerchantProfile(page, mobileWorkspace);
      const official = page.getByRole("region", { name: "官网发布状态" });
      await official.getByText("已发布", { exact: true }).waitFor();
      assert.equal(await official.getByRole("link", { name: "打开官网" }).getAttribute("href"), "https://startup-fixture.example.invalid/");
      const directions = page.getByRole("link", { name: "地图导航" });
      const savedDirections = new URL(await directions.getAttribute("href"));
      assert.equal(savedDirections.hostname, "www.google.com");
      assert.match(savedDirections.searchParams.get("destination"), /Calle de Prueba 12.*Madrid/);
      await page.getByLabel("地址", { exact: true }).fill("Unsaved address");
      assert.equal(await directions.getAttribute("href"), savedDirections.href);
      assert.equal(state.requests.includes("/api/merchant-domain-binding"), false, "hours read is lazy");
      hours.readUnavailable = true;
      await page.getByRole("button", { name: /^营业时间/ }).click();
      await page.getByText("暂时无法读取营业时间，请重试。", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "保存营业时间" }).count(), 0);
      hours.readUnavailable = false;
      await page.getByRole("button", { name: "重试读取" }).click();
      const monday = page.getByRole("group", { name: "周一", exact: true });
      const starts = monday.getByLabel("开始时间"), ends = monday.getByLabel("结束时间");
      await monday.getByRole("button", { name: "添加时段" }).click();
      await starts.nth(0).fill("10:00");
      await ends.nth(0).fill("14:00");
      await monday.getByRole("button", { name: "添加时段" }).click();
      await starts.nth(1).fill("13:00");
      await ends.nth(1).fill("20:00");
      const save = page.getByRole("button", { name: "保存营业时间", exact: true });
      await save.click();
      await page.getByText("同一天的营业时段不能重叠。", { exact: true }).waitFor();
      assert.equal(hours.writes.length, 0);
      await starts.nth(1).fill("16:00");
      await ends.nth(1).fill("00:00");
      const addDate = page.getByRole("button", { name: "添加特殊日期" });
      await addDate.click();
      await page.getByRole("group", { name: "特殊日期 1" }).getByPlaceholder("YYYY-MM-DD").fill("2026-12-25");
      await addDate.click();
      const special = page.getByRole("group", { name: "特殊日期 2" });
      await special.getByLabel("从日历选择日期").fill("2027-01-01");
      await special.getByLabel("安排").selectOption("hours");
      await special.getByLabel("开始时间").fill("11:00");
      await special.getByLabel("结束时间").fill("13:00");
      const expected = { weekly: { mon: [{ opens: "10:00", closes: "14:00" }, { opens: "16:00", closes: "24:00" }] },
        exceptions: [{ date: "2026-12-25", intervals: [] }, { date: "2027-01-01", intervals: [{ opens: "11:00", closes: "13:00" }] }] };
      const waitForAudit = () => page.waitForResponse((response) => new URL(response.url()).pathname === "/api/merchant-operation-logs" && response.request().method() === "POST");
      hours.writeUnavailable = true;
      const failedAudit = waitForAudit();
      await save.click();
      await page.getByText("未能确认营业时间已保存。填写内容已保留，请重试。", { exact: true }).waitFor();
      await failedAudit;
      assert.equal(await starts.nth(1).inputValue(), "16:00");
      hours.writeUnavailable = false;
      const successfulAudit = waitForAudit();
      await save.click();
      await page.getByText("营业时间已保存。", { exact: true }).waitFor();
      await successfulAudit;
      assert.deepEqual(hours.writes, Array.from({ length: 2 }, () => ({ merchantId: "99990001", businessHours: expected })));
      assert.deepEqual(hours.value, expected);
      assert.equal(hours.audit.length, 2);
      assert.ok(hours.audit.every((entry) => entry.action === "营业时间" && entry.endpoint === "/api/merchant-domain-binding"));
      assert.equal(await save.isDisabled(), true);

      await page.reload({ waitUntil: "commit" });
      await openMerchantProfile(page, mobileWorkspace);
      await page.getByRole("button", { name: /^营业时间/ }).click();
      await starts.nth(1).waitFor();
      assert.equal(await ends.nth(1).inputValue(), "00:00");
      assert.equal(await special.getByLabel("开始时间").inputValue(), "11:00");
      assert.equal(await page.getByRole("group", { name: "特殊日期 1" }).getByLabel("安排").inputValue(), "closed");
      await monday.getByRole("button", { name: "移除时段" }).last().click();
      await page.getByRole("button", { name: "恢复已保存内容" }).click();
      assert.equal(await ends.nth(1).inputValue(), "00:00");
      assert.equal(hours.writes.length, 2, "restoring an unsaved edit does not mutate storage");
      for (let i = 0; i < 2; i++) {
        await monday.getByRole("button", { name: "移除时段" }).first().click();
        await page.getByRole("button", { name: "移除日期" }).first().click();
      }
      const clearAudit = waitForAudit();
      await save.click();
      await page.getByText("营业时间已保存。", { exact: true }).waitFor();
      await clearAudit;
      assert.deepEqual(hours.writes.at(-1), { merchantId: "99990001", businessHours: null });
    } finally { await fixture.close(); }
  });
}

for (const { surface, width, editorOnly } of [
  { surface: "desktop workspace", width: 1440, editorOnly: false },
  { surface: "narrow editor", width: 390, editorOnly: true },
]) {
  test(`${surface}: merchant name ignores poisoned translations when the interface changes language`, async () => {
    const fixture = await setup({ merchantNameRegression: true, width, editorOnly });
    const { page } = fixture;
    try {
      const merchantName = page.locator("[data-merchant-sidebar-name]");
      await merchantName.waitFor();
      const checkOriginalName = async () => {
        assert.equal(await merchantName.textContent(), "fafona");
        assert.equal(await merchantName.getAttribute("title"), "fafona");
        assert.equal(await merchantName.getAttribute("translate"), "no");
      };
      await page.getByRole("button", { name: "收起编辑侧栏", exact: true }).waitFor();
      await checkOriginalName();
      await page.getByRole("button", { name: "Switch Spanish" }).click();
      await page.getByRole("button", { name: "Plegar barra de edición", exact: true }).waitFor();
      await checkOriginalName();
      await page.getByRole("button", { name: "Switch Chinese" }).click();
      await page.getByRole("button", { name: "收起编辑侧栏", exact: true }).waitFor();
      await checkOriginalName();
    } finally { await fixture.close(); }
  });
}

test("editor waits for identity and cloud draft, then restores separate PC/mobile pages", async () => {
  const fixture = await setup({ editorOnly: true, holdSession: true, holdDraft: true });
  const { page, state } = fixture;
  try {
    await page.waitForTimeout(300);
    assert.ok(state.requests.includes("/api/auth/merchant-session"));
    assert.equal(await page.locator("[data-editor-toolbar]").count(), 0, "unverified identity must not expose editor controls");
    state.session.release();
    await page.waitForFunction(() => document.body.innerText.includes("FAOLLA"));
    await page.waitForTimeout(300);
    assert.equal(await page.locator("[data-editor-toolbar]").count(), 0, "cloud draft must still gate the editor");
    state.draft.release();
    await page.locator('[data-block-id="pc-0-0-0"]').first().waitFor();
    await page.waitForTimeout(500);
    const clones = await page.evaluate(() => window.__startupClones);
    assert.ok(clones > 0 && clones < 1000, `unexpected editor startup deep-copy work: ${clones}`);
    await page.getByRole("button", { name: "手机", exact: true }).click();
    await page.locator('[data-block-id="mobile-0-0-0"]').first().waitFor();
    await page.locator('select:has(option[value="page-3"])').selectOption("page-3");
    await page.locator('[data-block-id="mobile-0-2-0"]').first().waitFor();
    await page.getByRole("button", { name: "PC", exact: true }).click();
    await page.locator('[data-block-id="pc-0-0-0"]').first().waitFor();
    await page.locator('select:has(option[value="page-2"])').selectOption("page-2");
    await page.locator('[data-block-id="pc-0-1-0"]').first().waitFor();
  } finally { await fixture.close(); }
});

test("opening a separate website editor does not also initialize editor engines in the old workspace", async () => {
  const fixture = await setup();
  try {
    await fixture.page.getByRole("button", { name: "网站编辑", exact: true }).waitFor();
    const popupPromise = fixture.page.waitForEvent("popup");
    await fixture.page.getByRole("button", { name: "网站编辑", exact: true }).click();
    const popup = await popupPromise;
    assert.equal(new URL(popup.url()).searchParams.get("editorOnly"), "1");
    await popup.locator('[data-block-id="pc-0-0-0"]').first().waitFor();
    await popup.getByRole("button", { name: "手机", exact: true }).click();
    await popup.locator('[data-block-id="mobile-0-0-0"]').first().waitFor();
    assert.ok(editorProcessingAssets.size > 0);
    assert.deepEqual(fixture.state.sourceWindowEditorAssets, [], "editor-only modules must execute in their destination, not both windows");
  } finally { await fixture.close(); }
});

test("platform template dialog still computes and displays built-ins when opened", async () => {
  const fixture = await setup({ platform: true });
  try {
    await fixture.page.getByRole("button", { name: "方案模板", exact: true }).click();
    await fixture.page.getByPlaceholder("搜索方案名称 / 来源网站 / 域名前缀 / 分类").waitFor();
    assert.equal(await fixture.page.locator("[data-editor-overlay] article").count(), 3);
    assert.match(await fixture.page.locator("[data-editor-overlay]").innerText(), /共 3 个方案/);
    await fixture.page.getByPlaceholder("搜索方案名称 / 来源网站 / 域名前缀 / 分类").fill("no-matching-template-83921");
    assert.equal(await fixture.page.locator("[data-editor-overlay] article").count(), 0);
    await fixture.page.getByPlaceholder("搜索方案名称 / 来源网站 / 域名前缀 / 分类").fill("");
    assert.equal(await fixture.page.locator("[data-editor-overlay] article").count(), 3);
    await fixture.page.locator("[data-editor-overlay]").getByRole("button", { name: "关闭", exact: true }).click();
    assert.equal(await fixture.page.locator("[data-editor-overlay]").count(), 0);
  } finally { await fixture.close(); }
});
