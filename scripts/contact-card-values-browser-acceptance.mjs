import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import { chromium, devices } from "playwright";
import postcss from "postcss";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";

const origin = "https://contact-values.invalid";
const assetPath = "/contact-card-assets/value-copy.v1.js";
const root = fileURLToPath(new URL("../", import.meta.url));
const address = 'Calle de las Flores <A & B>, local “Este” — entrada accesible por la Plaza de la Constitución, detrás del Museo de la Ciudad, Sevilla 41007';
const email = "eventos-y-reservas-para-familias-y-grupos-del-centro-deportivo-361@experiencias-y-actividades-para-toda-la-familia.sede-de-demostracion.invalid";
const websiteHref = origin + "/visit";
const mapHref = origin + "/directions?point=36.123,-5.456";
const tiktokHref = "https://www.tiktok.com/@sports361";
const state = (page) => page.evaluate(() => [...window.__contactCopyWrites]);
const tiktok = '@sports & families <Sevilla> “361”… / actividades de deportes y entretenimiento durante todo el año';
const note = "Please use the accessible entrance. Open & available for families.";
const showcasePath = "/portrait-flyer.svg";
const wideShowcasePath = "/landscape-flyer.svg";
const showcaseHeight = 486;
const showcaseTitle = "Offline contact card";

async function buildCardFixture(showcase) {
  const route = ts.createSourceFile("route.ts",
    readFileSync(new URL("../src/app/card/[card]/route.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest, true);
  const helpers = ["escapeHtml", "normalizeText", "serializeInlineScriptValue", "buildSummaryRowsHtml",
    "buildShareCardHtml", "buildLanguageFlagUrl", "buildLanguageSwitcherHtml", "buildInlineI18nScript"];
  const constants = ["GOOGLE_REVIEW_DISPLAY_TEXT", "GOOGLE_REVIEW_DISPLAY_TRANSLATIONS"];
  const match = (name) => {
    const node = route.statements.find((item) =>
      ts.isFunctionDeclaration(item) && item.name?.text === name ||
      ts.isVariableStatement(item) && item.declarationList.declarations.some((declaration) => declaration.name.getText(route) === name));
    assert.ok(node, name);
    return node.getText(route);
  };
  const { outputFiles } = await build({
    absWorkingDir: root,
    stdin: {
      resolveDir: root, loader: "ts",
      contents: `
        import { normalizeMerchantBusinessCardShareTargetUrl } from "./src/lib/merchantBusinessCardShare";
        import { resolveBusinessCardWebsiteNavigation } from "./src/lib/merchantBusinessCardDestination";
        import { MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_MIN_FULLY_VISIBLE_MS, merchantBusinessCardIntroImageEffectCss,
          normalizeMerchantBusinessCardIntroImageEffect, resolveMerchantBusinessCardIntroImageEffectDurationForPlayback } from "./src/lib/merchantBusinessCardIntroImageEffect";
        import { MERCHANT_BUSINESS_CARD_INTRO_IMAGE_DEFAULT_DURATION_SECONDS, MERCHANT_BUSINESS_CARD_INTRO_IMAGE_MAX_DURATION_SECONDS,
          MERCHANT_BUSINESS_CARD_INTRO_IMAGE_MIN_DURATION_SECONDS, normalizeMerchantBusinessCardContactSectionOrder } from "./src/lib/merchantBusinessCards";
        import { DEFAULT_LOCALE, I18N_COOKIE_KEY, I18N_PREFERENCE_SOURCE_COOKIE_KEY,
          I18N_PREFERENCE_SOURCE_STORAGE_KEY, I18N_STORAGE_KEY, LANGUAGE_OPTIONS } from "./src/lib/i18n";
        ${[...constants, ...helpers].map(match).join("\n")}
        export { buildShareCardHtml, buildSummaryRowsHtml };
      `,
    },
    bundle: true, platform: "node", format: "cjs", write: false, logLevel: "silent",
  });
  const mockModule = { exports: {} };
  runInNewContext(outputFiles[0].text, { module: mockModule, exports: mockModule.exports, URL, URLSearchParams });
  const { buildShareCardHtml: card, buildSummaryRowsHtml: rows } = mockModule.exports;
  const summaryHtml = rows([
    { key: "email", label: "Email", value: email, actionHtml: `<a class="inline-action" href="mailto:${email}" aria-label="Email link">↗</a>` },
    { key: "address", label: "Address", value: address, actionHtml: `<a class="inline-action" href="${mapHref}" aria-label="Map link">↗</a>` },
    { key: "phone", label: "Phone", value: "+34 600 000 000", actionHtml: '<a class="inline-action" href="tel:+34600000000" aria-label="Phone link">↗</a>' },
    { key: "tiktok", label: "TikTok", value: tiktok, actionHtml: `<a class="inline-action" href="${tiktokHref}" aria-label="TikTok link">↗</a>` },
  ], true);
  return card({
    title: showcaseTitle, description: "Synthetic fixture", merchantName: "Card fixture",
    summaryHtml, targetUrl: websiteHref, websiteUrl: websiteHref, shareUrl: origin + "/card/fixture",
    showContactSaveButton: false, showContactWebsiteButton: false,
    ...(showcase && { contentImageUrl: origin + showcasePath, contentImageHeight: showcaseHeight, contentImageLinkUrl: websiteHref, ...showcase }),
  });
}

async function buildFallbackFixture(showcase) {
  const file = new URL("../src/app/share/business-card/page.tsx", import.meta.url);
  const source = ts.createSourceFile("page.tsx", readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const helpers = ["renderCopyableContactValue", "renderContactSummary", "renderContactImage"].map((name) => {
    const node = source.statements.find((item) => ts.isFunctionDeclaration(item) && item.name?.text === name);
    assert.ok(node, name);
    return node.getText(source);
  });
  const { outputFiles } = await build({
    absWorkingDir: root,
    stdin: {
      resolveDir: root, loader: "tsx",
      contents: `
        // Resolve Next Script's local asset after parsing this server-rendered fixture.
        const Script = ({ src }) => <script src={src} defer />;
        ${helpers.join("\n")}
        export { renderContactSummary, renderContactImage };
      `,
    },
    bundle: true, platform: "node", format: "cjs", jsx: "automatic", external: ["react/jsx-runtime"], write: false, logLevel: "silent",
  });
  const mockModule = { exports: {} };
  runInNewContext(outputFiles[0].text, {
    module: mockModule, exports: mockModule.exports,
    require: (name) => { assert.equal(name, "react/jsx-runtime"); return jsxRuntime; },
  });
  const summary = renderToStaticMarkup(mockModule.exports.renderContactSummary({ contact: { note: `TikTok: ${tiktok}\n${note}` } }));
  const image = showcase ? renderToStaticMarkup(mockModule.exports.renderContactImage({
    detailImageUrl: showcase.contentImageUrl ?? origin + showcasePath,
    detailImageHeight: showcaseHeight,
    detailImageX: showcase.contentImageX,
    detailImageY: showcase.contentImageY,
    detailImageScale: showcase.contentImageScale,
  }, showcaseTitle)) : "";
  const css = (await postcss([tailwind()]).process(
    '@import "tailwindcss" source(none);\n@source "./src/app/share/business-card/page.tsx";',
    { from: fileURLToPath(new URL("../contact-value-fixture.css", import.meta.url)) },
  )).css;
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>${css}</style><main class="px-5 sm:px-6"><section class="mx-auto w-full max-w-xl p-5 sm:p-6">${image}${summary}</section></main></html>`;
}

async function setup({ mobile = false, fallback = false, viewportWidth, showcase } = {}) {
  const html = await (fallback ? buildFallbackFixture(showcase) : buildCardFixture(showcase));
  const asset = readFileSync(new URL("../public" + assetPath, import.meta.url));
  const browser = await chromium.launch({ headless: true });
  try {
    const device = mobile ? devices["Pixel 7"] : { viewport: { width: 1440, height: 900 } };
    const context = await browser.newContext({
      ...device, viewport: { ...device.viewport, width: viewportWidth ?? device.viewport.width },
      locale: "zh-CN", serviceWorkers: "block",
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await context.addInitScript(() => {
      window.__contactCopyWrites = [];
      const realWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
      Object.defineProperty(navigator.clipboard, "writeText", {
        configurable: true, value: async (value) => {
          await realWriteText(value);
          window.__contactCopyWrites.push(value);
        },
      });
    });
    const page = await context.newPage();
    const errors = [];
    let assetServed = false;
    page.on("pageerror", (error) => errors.push(error.message));
    await context.route("**/*", (request) => {
      const url = new URL(request.request().url());
      if (url.origin !== origin) return request.abort();
      if (url.pathname === (fallback ? "/share/business-card" : "/card/fixture")) return request.fulfill({ contentType: "text/html; charset=utf-8", body: html });
      if (url.pathname === showcasePath || url.pathname === wideShowcasePath) {
        const [width, height] = url.pathname === showcasePath ? [800, 1000] : [640, 360];
        return request.fulfill({
          contentType: "image/svg+xml",
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="navy"/></svg>`,
        });
      }
      if (url.pathname === assetPath) {
        assetServed = true;
        return request.fulfill({ contentType: "text/javascript; charset=utf-8", body: asset });
      }
      if (url.pathname === "/directions") return request.fulfill({ contentType: "text/plain", body: "Offline map destination" });
      if (url.pathname.startsWith("/flags/")) return request.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
      return request.abort();
    });
    await page.goto(origin + (fallback ? "/share/business-card" : "/card/fixture?uiLocale=zh-CN"));
    assert.equal(assetServed, true, "the rendered document must load the actual copy asset");
    const row = (label) => page.locator(".summary-row").filter({ has: page.getByText(label + "：", { exact: true }) });
    const value = (label) => row(label).locator("[data-contact-copy]");
    return { browser, context, page, errors, row, value };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

async function touchPoint(locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  assert.ok(box);
  return { x: Math.round(box.x + Math.min(box.width / 2, 20)), y: Math.round(box.y + box.height / 2), id: 1 };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const touch = (client, type, point) => client.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
const copyIs = async (page, values) => {
  await page.waitForFunction((count) => window.__contactCopyWrites.length >= count, values.length);
  assert.deepEqual(await state(page), values);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), values.at(-1));
};

const assertOnlyValueTruncates = async (label, value) => {
  assert.equal(await label.evaluate((element) => element.scrollWidth <= element.clientWidth), true, "TikTok label must fit in full");
  assert.equal(await value.evaluate((element) => element.clientWidth > 0 && element.scrollWidth > element.clientWidth && getComputedStyle(element).textOverflow === "ellipsis"), true, "only the account value should be truncated");
};

const showcaseMetrics = (page) => page.getByRole("img", { name: showcaseTitle, exact: true }).evaluate(async (image) => {
  await image.decode();
  const frame = image.parentElement;
  const frameBox = frame.getBoundingClientRect();
  const imageBox = image.getBoundingClientRect();
  return {
    innerWidth: frame.clientWidth,
    innerHeight: frame.clientHeight,
    expectedRatio: image.naturalHeight / image.naturalWidth,
    imageTop: imageBox.top,
    imageBottom: imageBox.bottom,
    innerTop: frameBox.top + frame.clientTop,
    innerBottom: frameBox.top + frame.clientTop + frame.clientHeight,
    outerHeight: frameBox.height,
    transform: getComputedStyle(image).transform,
    opacity: getComputedStyle(image).opacity,
  };
});

const assertFittedShowcase = async (page, label) => {
  const bounds = await showcaseMetrics(page);
  assert.ok(Math.abs(bounds.innerHeight - bounds.innerWidth * bounds.expectedRatio) < 2, `frame must follow the image ratio at ${label}`);
  assert.ok(Math.abs(bounds.imageTop - bounds.innerTop) < 1, `top edge must fit at ${label}`);
  assert.ok(Math.abs(bounds.imageBottom - bounds.innerBottom) < 1, `bottom edge must fit at ${label}`);
};

test("public contact card: fitted portrait image has no vertical gaps on narrow screens", { timeout: 30_000 }, async () => {
  const { browser, page, errors } = await setup({ mobile: true, viewportWidth: 390, showcase: { contentImageOpacity: 0.8 } });
  try {
    for (const width of [390, 320, 430, 520]) {
      await page.setViewportSize({ width, height: 800 });
      await assertFittedShowcase(page, `${width}px`);
    }
    assert.equal(await page.getByRole("link", { name: showcaseTitle, exact: true }).getAttribute("href"), websiteHref);
    assert.equal((await showcaseMetrics(page)).opacity, "0.8");
    await page.setViewportSize({ width: 521, height: 800 });
    assert.equal((await showcaseMetrics(page)).outerHeight, showcaseHeight);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("wide contact image on a narrow phone can render below the old minimum height", { timeout: 30_000 }, async () => {
  const { browser, page } = await setup({ mobile: true, viewportWidth: 320, showcase: { contentImageUrl: origin + wideShowcasePath } });
  try {
    await assertFittedShowcase(page, "320px, 16:9");
    assert.ok((await showcaseMetrics(page)).outerHeight < 180);
  } finally { await browser.close(); }
});

test("public contact card: position and zoom each preserve configured mobile framing", { timeout: 30_000 }, async () => {
  for (const showcase of [{ contentImageX: 24 }, { contentImageY: -10 }, { contentImageScale: 1.25 }]) {
    const { browser, page } = await setup({ mobile: true, viewportWidth: 390, showcase });
    try {
      const bounds = await showcaseMetrics(page);
      assert.equal(bounds.outerHeight, showcaseHeight);
      assert.notEqual(bounds.transform, "none");
    } finally { await browser.close(); }
  }
});

test("legacy shared contact card: neutral image fits on mobile and retains its desktop height", { timeout: 30_000 }, async () => {
  const { browser, page, errors } = await setup({ mobile: true, fallback: true, viewportWidth: 390, showcase: {} });
  try {
    await assertFittedShowcase(page, "390px legacy share");
    await page.setViewportSize({ width: 520, height: 800 });
    await assertFittedShowcase(page, "520px legacy share");
    await page.setViewportSize({ width: 1440, height: 900 });
    assert.equal((await showcaseMetrics(page)).outerHeight, showcaseHeight);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("narrow public contact card: TikTok label stays whole next to a copyable, truncated handle", { timeout: 30_000 }, async () => {
  const { browser, context, page, row, value, errors } = await setup({ mobile: true, viewportWidth: 320 });
  try {
    const tiktokRow = row("TikTok");
    const handle = value("TikTok");
    await assertOnlyValueTruncates(tiktokRow.locator(".summary-label"), handle);
    assert.equal(await tiktokRow.getByRole("link", { name: "TikTok link" }).getAttribute("href"), tiktokHref);
    const client = await context.newCDPSession(page);
    await touch(client, "touchStart", await touchPoint(handle));
    await sleep(650);
    await touch(client, "touchEnd");
    await copyIs(page, [tiktok]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("public mobile contact card: only a steady hold copies complete values", { timeout: 45_000 }, async () => {
  const fixture = await setup({ mobile: true });
  const { browser, context, page, row, value, errors } = fixture;
  try {
    const emailValue = value("Email");
    const addressValue = value("Address");
    await emailValue.waitFor();
    assert.equal(await emailValue.getAttribute("data-contact-copy"), email);
    assert.equal(await addressValue.getAttribute("data-contact-copy"), address);
    assert.equal(await addressValue.textContent(), address);
    for (const locator of [emailValue, addressValue]) {
      assert.equal(await locator.evaluate((element) => element.scrollWidth > element.clientWidth), true, "fixture should actually be truncated");
    }

    await emailValue.tap();
    await emailValue.evaluate((element) => element.dispatchEvent(new PointerEvent("click", {
      bubbles: true, cancelable: true, pointerType: "touch", detail: 0,
    })));
    await addressValue.tap();
    await page.waitForFunction((text) => document.getElementById("wechat-open-toast")?.textContent === text, address);
    assert.deepEqual(await state(page), [], "taps should not write to the clipboard");

    const client = await context.newCDPSession(page);
    const point = await touchPoint(emailValue);
    await touch(client, "touchStart", point);
    await touch(client, "touchMove", { ...point, y: point.y + 32 });
    await sleep(650);
    await touch(client, "touchEnd");
    assert.deepEqual(await state(page), [], "swiping should not copy");
    await touch(client, "touchStart", await touchPoint(emailValue));
    await touch(client, "touchCancel");
    await sleep(650);
    assert.deepEqual(await state(page), [], "a cancelled touch should not copy");

    await touch(client, "touchStart", await touchPoint(emailValue));
    await sleep(650);
    assert.equal(await emailValue.evaluate((element) => element.dispatchEvent(new PointerEvent("contextmenu", {
      bubbles: true, cancelable: true, pointerType: "touch",
    }))), false, "the native touch context menu should be cancelled");
    await touch(client, "touchEnd");
    await copyIs(page, [email]);
    await touch(client, "touchStart", await touchPoint(addressValue));
    await sleep(650);
    await touch(client, "touchEnd");
    await copyIs(page, [email, address]);

    // Some in-app browsers report a touch-generated click with a zero detail
    // count. It must not be interpreted as a keyboard click after a hold.
    const suppressClick = await emailValue.evaluate(async (element) => {
      const event = { bubbles: true, cancelable: true, pointerType: "touch", pointerId: 7, isPrimary: true };
      element.dispatchEvent(new PointerEvent("pointerdown", event));
      await new Promise((resolve) => setTimeout(resolve, 600));
      element.dispatchEvent(new PointerEvent("pointerup", event));
      return !element.dispatchEvent(new PointerEvent("click", { ...event, detail: 0 }));
    });
    assert.equal(suppressClick, true, "the zero-detail follow-up click must be cancelled");
    await copyIs(page, [email, address, email]);

    const map = row("Address").getByRole("link");
    assert.equal(await map.getAttribute("href"), mapHref);
    assert.equal(await row("Email").getByRole("link").getAttribute("href"), "mailto:" + email);
    assert.equal(await row("Phone").getByRole("link").getAttribute("href"), "tel:+34600000000");
    await map.tap();
    await page.waitForURL(mapHref);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("public desktop contact card: mouse and keyboard copy, while contact actions keep their link", { timeout: 30_000 }, async () => {
  const { browser, page, row, value, errors } = await setup();
  try {
    assert.equal(await value("Email").evaluate((element) => element.dispatchEvent(new PointerEvent("contextmenu", {
      bubbles: true, cancelable: true, pointerType: "mouse",
    }))), true, "desktop right-click should remain native");
    await value("Email").click();
    await copyIs(page, [email]);
    await value("Email").focus();
    await page.keyboard.press("Enter");
    await copyIs(page, [email, email]);
    await value("Email").focus();
    await page.keyboard.press("Space");
    await copyIs(page, [email, email, email]);
    const map = row("Address").getByRole("link");
    assert.equal(await map.getAttribute("href"), mapHref);
    await map.click();
    await page.waitForURL(mapHref);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("fallback share card: narrow social handles copy whole, while a normal note stays plain text", { timeout: 30_000 }, async () => {
  const { browser, context, page, errors } = await setup({ mobile: true, fallback: true, viewportWidth: 320 });
  try {
    const handle = page.getByRole("button", { name: tiktok, exact: true });
    const plainNote = page.getByText(note, { exact: true });
    assert.equal(await handle.getAttribute("data-contact-copy"), tiktok);
    await assertOnlyValueTruncates(page.getByText("TikTok:", { exact: true }), handle);
    assert.equal(await plainNote.isVisible(), true);
    assert.equal(await plainNote.evaluate((element) => !!element.closest("[data-contact-copy]")), false);
    const client = await context.newCDPSession(page);
    await touch(client, "touchStart", await touchPoint(plainNote));
    await sleep(650);
    await touch(client, "touchEnd");
    assert.deepEqual(await state(page), [], "a free-text note must not share the copy gesture");
    await touch(client, "touchStart", await touchPoint(handle));
    await sleep(650);
    await touch(client, "touchEnd");
    await copyIs(page, [tiktok]);

    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        configurable: true, value: async () => { throw new DOMException("Clipboard denied", "NotAllowedError"); },
      });
      document.execCommand = () => false;
    });
    await touch(client, "touchStart", await touchPoint(handle));
    await sleep(650);
    const manual = page.waitForEvent("dialog").then(async (dialog) => {
      assert.equal(dialog.type(), "prompt");
      assert.equal(dialog.defaultValue(), tiktok, "manual fallback should also expose the entire original value");
      await dialog.dismiss();
    });
    await Promise.all([touch(client, "touchEnd"), manual]);
    assert.deepEqual(await state(page), [tiktok], "the denied gesture must not record a successful write");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
