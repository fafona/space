import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = "https://card-effects.invalid";
const modes = ["none", "fade", "rise", "zoom", "slide", "wipe"];
const legacyDurations = { none: "0s", fade: "0.48s", rise: "0.52s", zoom: "0.56s", slide: "0.51s", wipe: "0.56s" };

// The legacy share page uses this actual React renderer. No merchant
// credentials, real cards, remote requests or mutations are used.
test("opening image effects render on desktop/mobile and never trap visitors", { timeout: 60_000 }, async () => {
  const js = await build({
    stdin: {
      contents: `import React from 'react';import{createRoot}from'react-dom/client';
        import BusinessCardMediaExperience from './src/components/business-card/BusinessCardMediaExperience';
        import { normalizeMerchantBusinessCardIntroImageEffectDurationMs } from './src/lib/merchantBusinessCardIntroImageEffect';
        const params = new URLSearchParams(location.search);
        createRoot(document.getElementById('root')).render(
          <><main>Merchant contact card</main><BusinessCardMediaExperience
            introImageUrl={location.origin + (params.has('fail') ? '/missing.webp' : '/image.webp')}
            introImageEffect={params.get('effect') ?? undefined}
            introImageEffectDurationMs={normalizeMerchantBusinessCardIntroImageEffectDurationMs(params.get('effectMs'))}
            introImageDurationSeconds={Number(params.get('seconds') ?? 12)}/></>);`,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    bundle: true, platform: "browser", format: "iife", write: false, logLevel: "silent",
    define: { "process.env": "{}" },
  });
  const art = await sharp({ create: { width: 120, height: 200, channels: 3, background: "#144291" } }).webp().toBuffer();
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1280, 390]) for (const reducedMotion of ["no-preference", "reduce"]) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/image.webp") return route.fulfill({ contentType: "image/webp", body: art });
        if (url.pathname === "/card") return route.fulfill({ contentType: "text/html", body:
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
        return route.abort();
      });
      try {
        const mount = async (query = "") => {
          await page.goto(origin + "/card" + query);
          await page.addScriptTag({ content: js.outputFiles[0].text });
          await page.getByText("Merchant contact card").waitFor();
        };
        const opening = page.locator(".faolla-card-intro-img");
        const skip = page.getByRole("button", { name: "跳过" });
        for (const mode of modes) {
          await mount("?effect=" + mode);
          await page.waitForFunction(expected => {
            const image = document.querySelector(".faolla-card-intro-img");
            return image?.complete && image.naturalWidth > 0 &&
              (image.getAttribute("data-intro-image-effect") ?? "none") === expected;
          }, mode);
          const css = await opening.evaluate(image => {
            const style = window.getComputedStyle(image);
            return { name: style.animationName, count: style.animationIterationCount, duration: style.animationDuration };
          });
          const staticImage = mode === "none" || reducedMotion === "reduce";
          assert.deepEqual(css, {
            name: staticImage ? "none" : "faolla-card-intro-" + mode,
            count: "1",
            duration: staticImage ? "0s" : legacyDurations[mode],
          });
          await skip.click();
          await opening.waitFor({ state: "detached" });
          assert.equal(await page.getByText("Merchant contact card").isVisible(), true);
        }
        await mount("?effect=fade&seconds=1");
        await opening.waitFor({ state: "attached" });
        await opening.waitFor({ state: "detached", timeout: 2_500 });
        await mount("?effect=wipe&effectMs=3000&fail=1");
        await skip.waitFor({ state: "detached", timeout: 2_500 });
        assert.equal(await page.getByText("Merchant contact card").isVisible(), true);

        const clockStart = Date.UTC(2026, 0, 1);
        await page.clock.install({ time: clockStart });
        await page.clock.pauseAt(clockStart + 10_000);
        const slow = "?effect=fade&effectMs=3000&seconds=1";
        const loadedFade = page.locator('.faolla-card-intro-img[data-intro-image-effect="fade"]');
        await mount(slow);
        await loadedFade.waitFor({ state: "attached" });
        assert.equal(await opening.evaluate(image => window.getComputedStyle(image).animationDuration),
          reducedMotion === "reduce" ? "0s" : "3s");
        await page.clock.runFor(1_200);
        if (reducedMotion === "reduce") {
          await opening.waitFor({ state: "detached", timeout: 1_500 });
        } else {
          assert.equal(await opening.count(), 1, "the 1s hold must not cut off the slow effect");
          await page.clock.runFor(2_250);
          assert.equal(await opening.count(), 1, "keep the image visible after the 3s animation");
          await page.clock.runFor(100);
          await opening.waitFor({ state: "detached" });
        }

        await mount("?effect=none&effectMs=3000&seconds=1");
        await opening.waitFor({ state: "attached" });
        await page.clock.runFor(1_200);
        await opening.waitFor({ state: "detached", timeout: 1_500 });

        await mount(slow);
        await loadedFade.waitFor({ state: "attached" });
        await skip.dispatchEvent("click");
        await opening.waitFor({ state: "detached" });
        await page.clock.runFor(3_600);
        assert.equal(await opening.count(), 0, "a skipped effect must not be re-opened by its deadline");
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});

test("the editor chooses and saves distinct effect timing presets on desktop and mobile", { timeout: 60_000 }, async () => {
  const js = await build({
    stdin: {
      contents: `import React,{useCallback,useState} from 'react';import{createRoot}from'react-dom/client';
        import MerchantBusinessCardManager from './src/components/admin/MerchantBusinessCardManager';
        import {createDefaultMerchantBusinessCardDraft} from './src/lib/merchantBusinessCards';
        const profile = { merchantName:'Synthetic stadium', domainPrefix:'fixture' };
        const imageUrl = location.origin + '/image.webp';
        const targetUrl = location.origin + '/site';
        const card = {...createDefaultMerchantBusinessCardDraft(profile),
          id:'fixture',createdAt:'2026-01-01T00:00:00.000Z',name:'Synthetic stadium',
          mode:'link',showQr:false,imageUrl,targetUrl,contactIntroImageUrl:imageUrl,contactIntroImageEffect:'fade',
          contactIntroImageEffectDurationMs:2500,shareKey:'fixture-abc123',showInChat:true,chatDisplayDisabled:false};
        function App() {
          const [cards, setCards] = useState([card]);
          const onCardsChange = useCallback((nextCards, meta) => {
            setCards(nextCards);
            if (meta?.type === 'update') {
              window.__cardFixtureWrites = [...(window.__cardFixtureWrites ?? []), JSON.parse(JSON.stringify(nextCards[0]))];
            }
          }, []);
          return <MerchantBusinessCardManager profile={profile} siteBaseDomain="card-effects.invalid" folderViewMode="page"
            targetUrlOverride={targetUrl} cards={cards} onCardsChange={onCardsChange}/>;
        }
        createRoot(document.getElementById('root')).render(<App/>);`,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    bundle: true, platform: "browser", format: "iife", write: false, logLevel: "silent",
    define: { "process.env": "{}" },
  });
  const art = await sharp({ create: { width: 120, height: 200, channels: 3, background: "#144291" } }).webp().toBuffer();
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1280, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: "no-preference" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await context.route("**/*", route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/api/business-card-share" && request.method() === "POST") {
          return route.fulfill({ json: { ok: true, shareKey: "fixture-abc123", shareUrl: origin + "/card/fixture-abc123" } });
        }
        if (request.method() !== "GET") return route.abort();
        if (url.pathname === "/image.webp") return route.fulfill({ contentType: "image/webp", body: art });
        if (url.pathname === "/editor") return route.fulfill({ contentType: "text/html", body:
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
        return route.abort();
      });
      try {
        await page.goto(origin + "/editor");
        await page.addScriptTag({ content: js.outputFiles[0].text });
        const open = page.getByRole("button", { name: "修改", exact: true });
        const close = page.getByRole("button", { name: "关闭", exact: true });
        await open.click();
        const effect = page.getByLabel("开场图片特效");
        const timing = page.getByLabel(/特效时长/);
        assert.equal(await effect.inputValue(), "fade");
        const activePreview = (name) => page.locator(`img[alt="开场图片预览"][data-intro-image-effect="${name}"]`).first();
        await activePreview("fade").waitFor();
        assert.equal(await activePreview("fade").getAttribute("data-intro-effect-duration-ms"), "2500");
        assert.equal(await activePreview("fade").evaluate(image => window.getComputedStyle(image).animationDuration), "2.5s");
        assert.equal(await timing.inputValue(), "2500");

        await effect.selectOption("slide");
        await activePreview("slide").waitFor();
        assert.equal(await activePreview("slide").getAttribute("data-intro-effect-duration-ms"), null);
        assert.equal(await activePreview("slide").evaluate(image => window.getComputedStyle(image).animationDuration), "0.51s");
        assert.equal(await timing.inputValue(), "", "a different effect keeps its original speed before a preset is chosen");
        assert.equal(await timing.locator('option[value=""]').evaluate(option => option.disabled), true);

        await effect.selectOption("fade");
        await activePreview("fade").waitFor();
        assert.equal(await activePreview("fade").getAttribute("data-intro-effect-duration-ms"), "2500",
          "returning to the already-saved effect without saving the change retains the original duration");
        await timing.selectOption("3000");
        await activePreview("fade").waitFor();
        assert.equal(await activePreview("fade").getAttribute("data-intro-effect-duration-ms"), "3000");
        assert.equal(await activePreview("fade").evaluate(image => window.getComputedStyle(image).animationDuration), "3s");

        assert.equal(await timing.locator('option[value="1000"]').textContent(), "默认速度（1 秒）");
        await timing.selectOption("1000");
        await activePreview("fade").waitFor();
        assert.equal(await activePreview("fade").evaluate(image => window.getComputedStyle(image).animationDuration), "1s");
        const save = page.getByRole("button", { name: "保存", exact: true });
        const [shareSave] = await Promise.all([
          page.waitForRequest(request => request.url() === origin + "/api/business-card-share" && request.method() === "POST"),
          save.click(),
        ]);
        assert.equal(shareSave.postDataJSON().introImageEffectDurationMs, 1000, "the short link sync includes the explicit preset");
        await page.waitForFunction(() => window.__cardFixtureWrites?.at(-1)?.contactIntroImageEffectDurationMs === 1000);
        await close.click();
        await open.click();
        assert.equal(await timing.inputValue(), "1000", "the explicit numeric default survives reopening");
        await effect.selectOption("none");
        assert.equal(await timing.count(), 0);
        const [shareClear] = await Promise.all([
          page.waitForRequest(request => request.url() === origin + "/api/business-card-share" && request.method() === "POST"),
          save.click(),
        ]);
        assert.equal(shareClear.postDataJSON().introImageEffect, "none");
        assert.equal(Object.hasOwn(shareClear.postDataJSON(), "introImageEffectDurationMs"), false);
        await page.waitForFunction(() => {
          const card = window.__cardFixtureWrites?.at(-1);
          return card?.contactIntroImageEffect === "none" && !Object.hasOwn(card, "contactIntroImageEffectDurationMs");
        });
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});
