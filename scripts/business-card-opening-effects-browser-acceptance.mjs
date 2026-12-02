import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = "https://card-effects.invalid";
const modes = ["none", "fade", "rise", "zoom", "slide", "wipe"];
const legacyDurations = { none: "0s", fade: "0.48s", rise: "0.52s", zoom: "0.56s", slide: "0.51s", wipe: "0.56s" };
const decoratedChoice = "ember-lift";

// The legacy share page uses this actual React renderer. No merchant
// credentials, real cards, remote requests or mutations are used.
test("opening image effects render on desktop/mobile and never trap visitors", { timeout: 60_000 }, async () => {
  const js = await build({
    stdin: {
      contents: `import React from 'react';import{createRoot}from'react-dom/client';
        import BusinessCardMediaExperience from './src/components/business-card/BusinessCardMediaExperience';
        import { MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS, merchantBusinessCardIntroImageEffectCss,
          normalizeMerchantBusinessCardIntroImageEffectDurationMs } from './src/lib/merchantBusinessCardIntroImageEffect';
        window.__cardFixtureStyles = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.map(({value}) =>
          ({value, css: merchantBusinessCardIntroImageEffectCss(value)}));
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
      const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: width < 768, hasTouch: width < 768,
        reducedMotion, serviceWorkers: "block" });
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

        const catalog = await page.evaluate((legacy) => {
          const sheet = document.createElement("style");
          const image = document.createElement("img");
          const decoration = document.createElement("span");
          image.className = "faolla-card-intro-img";
          decoration.className = "faolla-card-intro-decoration";
          document.head.append(sheet);
          document.body.append(image, decoration);
          try {
            return window.__cardFixtureStyles.filter(({ value }) => !legacy.includes(value)).map(({ value, css }) => {
              // Evaluate each independently, as the visitor receives only its selected effect CSS.
              sheet.textContent = css;
              image.dataset.introImageEffect = value;
              decoration.dataset.introImageEffect = value;
              const media = Array.from(sheet.sheet.cssRules).find((rule) => rule.type === CSSRule.MEDIA_RULE);
              const keyframes = Array.from(media?.cssRules ?? []).filter((rule) => rule.type === CSSRule.KEYFRAMES_RULE);
              const { animationName, animationIterationCount, animationDuration } = getComputedStyle(image);
              return { value, keyframes: keyframes.map(({ name }) => name), animationName, animationIterationCount, animationDuration,
                decorativeAnimation: getComputedStyle(decoration, "::before").animationName };
            });
          } finally {
            sheet.remove();
            image.remove();
            decoration.remove();
          }
        }, modes);
        assert.ok(catalog.length >= 85, "the grouped library adds dozens of new effects");
        assert.equal(new Set(catalog.map(({ value }) => value)).size, catalog.length);
        for (const { value, keyframes, animationName, animationIterationCount, animationDuration, decorativeAnimation } of catalog) {
          const name = "faolla-card-intro-" + value;
          assert.equal(keyframes[0], name);
          assert.ok(keyframes.length <= 3 && keyframes.slice(1).every((key, index) => key === `${name}-decoration-${index + 1}`),
            "only the selected effect's image and decorative keyframes are emitted");
          assert.equal(animationName, reducedMotion === "reduce" ? "none" : name);
          assert.equal(decorativeAnimation, reducedMotion === "reduce" || keyframes.length === 1 ? "none" : keyframes[1]);
          assert.equal(animationIterationCount, "1");
          assert.equal(animationDuration, reducedMotion === "reduce" ? "0s" : "2s", value);
        }

        await mount(`?effect=${decoratedChoice}&effectMs=2500`);
        const liveDecoration = page.locator(`.faolla-card-intro-decoration[data-intro-image-effect="${decoratedChoice}"]`);
        await liveDecoration.waitFor({ state: "attached" });
        assert.equal(await liveDecoration.getAttribute("data-intro-effect-duration-ms"), "2500");
        assert.equal(await liveDecoration.evaluate(layer => getComputedStyle(layer, "::before").animationDuration),
          reducedMotion === "reduce" ? "0s" : "2.5s");
        await skip.click();
        await liveDecoration.waitFor({ state: "detached" });

        await mount("?effect=fade&seconds=1");
        await opening.waitFor({ state: "attached" });
        await opening.waitFor({ state: "detached", timeout: 2_500 });
        await mount("?effect=wipe&effectMs=5000&fail=1");
        await skip.waitFor({ state: "detached", timeout: 2_500 });
        assert.equal(await page.getByText("Merchant contact card").isVisible(), true);

        const clockStart = Date.UTC(2026, 0, 1);
        await page.clock.install({ time: clockStart });
        await page.clock.pauseAt(clockStart + 10_000);
        const expandedEffect = catalog[0].value;
        const slow = `?effect=${expandedEffect}&effectMs=5000&seconds=1`;
        const loadedEffect = page.locator(`.faolla-card-intro-img[data-intro-image-effect="${expandedEffect}"]`);
        await mount(`?effect=${expandedEffect}&seconds=1`);
        await loadedEffect.waitFor({ state: "attached" });
        assert.equal(await loadedEffect.getAttribute("data-intro-effect-duration-ms"), "2000", "new effects without a saved time use two seconds");
        assert.equal(await opening.evaluate(image => window.getComputedStyle(image).animationDuration), reducedMotion === "reduce" ? "0s" : "2s");
        await skip.dispatchEvent("click");
        await opening.waitFor({ state: "detached" });

        await mount(slow);
        await loadedEffect.waitFor({ state: "attached" });
        assert.equal(await loadedEffect.getAttribute("data-intro-effect-duration-ms"), "5000");
        assert.equal(await opening.evaluate(image => window.getComputedStyle(image).animationDuration),
          reducedMotion === "reduce" ? "0s" : "5s");
        await page.clock.runFor(1_200);
        if (reducedMotion === "reduce") {
          await opening.waitFor({ state: "detached", timeout: 1_500 });
        } else {
          assert.equal(await opening.count(), 1, "the 1s hold must not cut off the slow effect");
          await page.clock.runFor(4_250);
          assert.equal(await opening.count(), 1, "keep the image visible after the 5s animation");
          await page.clock.runFor(100);
          await opening.waitFor({ state: "detached" });
        }

        await mount("?effect=none&effectMs=5000&seconds=1");
        await opening.waitFor({ state: "attached" });
        await page.clock.runFor(1_200);
        await opening.waitFor({ state: "detached", timeout: 1_500 });

        await mount(slow);
        await loadedEffect.waitFor({ state: "attached" });
        await skip.dispatchEvent("click");
        await opening.waitFor({ state: "detached" });
        await page.clock.runFor(5_600);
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
        import {MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED,MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED,
          MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS} from './src/lib/merchantBusinessCardIntroImageEffect';
        window.__cardFixtureExpandedWrites = MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED;
        window.__cardFixtureRichWrites = MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED;
        window.__cardFixtureEffectOptions = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS;
        const profile = { merchantName:'Synthetic stadium', domainPrefix:'fixture' };
        const imageUrl = location.origin + '/image.webp';
        const targetUrl = location.origin + '/site';
        const fixtureMode = new URLSearchParams(location.search);
        const existingRich = fixtureMode.has('existingRich');
        const existingExpanded = fixtureMode.has('existingExpanded') || existingRich;
        const card = {...createDefaultMerchantBusinessCardDraft(profile),
          id:'fixture',createdAt:'2026-01-01T00:00:00.000Z',name:'Synthetic stadium',
          mode:'link',showQr:false,imageUrl,targetUrl,contactIntroImageUrl:imageUrl,
          contactIntroImageEffect:existingRich?'ember-lift':existingExpanded?'lens-focus':'fade',
          contactIntroImageEffectDurationMs:existingExpanded?5000:2500,shareKey:'fixture-abc123',showInChat:true,chatDisplayDisabled:false};
        function App() {
          const [cards, setCards] = useState([card]);
          const onCardsChange = useCallback((nextCards, meta) => {
            setCards(nextCards);
            if (meta?.type === 'update') {
              window.__cardFixtureWrites = [...(window.__cardFixtureWrites ?? []), JSON.parse(JSON.stringify(nextCards[0]))];
              window.__cardFixtureIntents = [...(window.__cardFixtureIntents ?? []), meta.introImageEffectEdit ?? null];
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
      const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: width < 768, hasTouch: width < 768,
        reducedMotion: "no-preference", serviceWorkers: "block" });
      const page = await context.newPage();
      const errors = [];
      let legacyServer = false;
      page.on("pageerror", error => errors.push(error.message));
      await context.route("**/*", route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/api/business-card-share" && request.method() === "POST") {
          const submitted = request.postDataJSON();
          return route.fulfill({ json: { ok: true, shareKey: "fixture-abc123", shareUrl: origin + "/card/fixture-abc123",
            ...(submitted.introImageEffectEditVersion === 2 && !legacyServer ? { introImageEffectEditApplied: {
              version: 2, shareKey: "fixture-abc123", effect: submitted.introImageEffect, durationMs: submitted.introImageEffectDurationMs ?? null,
            } } : {}),
          } });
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
        const effect = page.getByRole("button", { name: /选择特效/ });
        const picker = page.getByRole("region", { name: "开场图片特效" });
        const search = picker.getByRole("searchbox", { name: "搜索特效" });
        const choice = (value) => picker.locator(`[data-intro-effect-option="${value}"]`);
        const options = await page.evaluate(() => window.__cardFixtureEffectOptions);
        const label = (value) => options.find(option => option.value === value)?.label;
        const reveal = async () => { if (!await picker.isVisible()) await effect.click(); };
        const select = async (value) => {
          await reveal();
          await search.fill(value);
          await choice(value).click();
        };
        const timing = page.getByLabel(/特效时长/);
        assert.ok((await effect.textContent()).includes(label("fade")));
        if (!(await page.evaluate(() => window.__cardFixtureExpandedWrites))) {
          await reveal();
          assert.deepEqual(await picker.locator("[data-intro-effect-option]").evaluateAll(nodes => nodes.map(node => node.getAttribute("data-intro-effect-option"))), modes,
            "compatible reader keeps the existing selector on legacy choices");
          assert.equal(await timing.inputValue(), "2500");
          assert.equal(await timing.locator('option[value="5000"]').count(), 0);
          await select("slide");
          assert.equal(await timing.inputValue(), "", "old defaults stay unchanged until expansion is enabled");
          await timing.selectOption("3000");
          assert.equal(await timing.inputValue(), "3000", "the compatibility reader still allows legacy presets");
          await page.goto(origin + "/editor?existingExpanded=1");
          await page.addScriptTag({ content: js.outputFiles[0].text });
          await open.click();
          assert.ok((await effect.textContent()).includes(label("lens-focus")));
          assert.equal(await timing.inputValue(), "5000");
          assert.equal(await effect.isDisabled(), true);
          assert.equal(await timing.isDisabled(), true);
          await page.locator('img[alt="开场图片预览"][data-intro-image-effect="lens-focus"]').first().waitFor();
          assert.deepEqual(errors, []);
          continue;
        }
        await reveal();
        const pageValues = () => picker.locator("[data-intro-effect-option]").evaluateAll(nodes => nodes.map(node => node.getAttribute("data-intro-effect-option")));
        const firstPage = await pageValues();
        assert.ok(firstPage.length > 0 && firstPage.length <= 6);
        assert.equal(firstPage[0], "none");
        await picker.getByRole("button", { name: "下一页", exact: true }).click();
        const secondPage = await pageValues();
        assert.ok(secondPage.length > 0 && secondPage.every(value => !firstPage.includes(value)));
        await picker.getByRole("button", { name: "上一页", exact: true }).click();
        assert.deepEqual(await pageValues(), firstPage);
        const category = picker.getByLabel("特效分类");
        await category.selectOption("classic");
        assert.deepEqual((await pageValues()).filter(value => value !== "none"), modes.slice(1));
        await category.selectOption("");
        await search.fill("no-such-effect");
        assert.deepEqual(await pageValues(), []);
        const richWrites = await page.evaluate(() => window.__cardFixtureRichWrites);
        if (!richWrites) {
          await search.fill(decoratedChoice);
          assert.deepEqual(await pageValues(), [], "reader-first mode does not offer unready rich effects");
        }
        const expandedEffect = richWrites ? decoratedChoice : "lens-focus";
        await search.fill(expandedEffect);
        assert.deepEqual(await pageValues(), [expandedEffect]);
        await picker.getByRole("button", { name: `预览：${label(expandedEffect)}`, exact: true }).click();
        await picker.locator(`.faolla-card-intro-img[data-intro-image-effect="${expandedEffect}"]`).waitFor();
        assert.ok((await effect.textContent()).includes(label("fade")), "playing a sample must not edit the draft");
        const activePreview = (name) => page.locator(`img[alt="开场图片预览"][data-intro-image-effect="${name}"]`).first();
        await activePreview("fade").waitFor();
        assert.equal(await activePreview("fade").getAttribute("data-intro-effect-duration-ms"), "2500");
        assert.equal(await activePreview("fade").evaluate(image => window.getComputedStyle(image).animationDuration), "2.5s");
        assert.equal(await timing.inputValue(), "2500");

        await select("slide");
        await activePreview("slide").waitFor();
        assert.equal(await activePreview("slide").getAttribute("data-intro-effect-duration-ms"), "2000");
        assert.equal(await activePreview("slide").evaluate(image => window.getComputedStyle(image).animationDuration), "2s");
        assert.equal(await timing.inputValue(), "2000", "a different effect starts at the new default");
        assert.equal(await timing.locator('option[value=""]').evaluate(option => option.disabled), true);

        await select("fade");
        await activePreview("fade").waitFor();
        assert.equal(await activePreview("fade").getAttribute("data-intro-effect-duration-ms"), "2500",
          "returning to the already-saved effect without saving the change retains the original duration");
        assert.equal(await timing.inputValue(), "2500");

        await select(expandedEffect);
        await activePreview(expandedEffect).waitFor();
        assert.equal(await timing.inputValue(), "2000");
        assert.equal(await timing.locator('option[value="2000"]').textContent(), "默认（2 秒）");
        await timing.selectOption("5000");
        await activePreview(expandedEffect).waitFor();
        assert.equal(await activePreview(expandedEffect).getAttribute("data-intro-effect-duration-ms"), "5000");
        assert.equal(await activePreview(expandedEffect).evaluate(image => window.getComputedStyle(image).animationDuration), "5s");
        const save = page.getByRole("button", { name: "保存", exact: true });
        legacyServer = true;
        await Promise.all([
          page.waitForResponse(response => response.url() === origin + "/api/business-card-share" && response.request().method() === "POST"),
          save.click(),
        ]);
        await save.waitFor();
        await page.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(button => button.textContent.trim() === '保存' && !button.disabled));
        assert.equal(await page.evaluate(() => (window.__cardFixtureWrites ?? []).length), 0,
          "a rollback server's generic OK must not mark the new effect as saved");
        assert.equal(await timing.inputValue(), "5000", "the unsaved edit remains available to retry");
        legacyServer = false;
        const [shareSave] = await Promise.all([
          page.waitForRequest(request => request.url() === origin + "/api/business-card-share" && request.method() === "POST"),
          save.click(),
        ]);
        assert.equal(shareSave.postDataJSON().introImageEffect, expandedEffect);
        assert.equal(shareSave.postDataJSON().introImageEffectDurationMs, 5000, "the short link sync includes the explicit preset");
        assert.equal(shareSave.postDataJSON().introImageEffectEditVersion, 2);
        await page.waitForFunction(expected => {
          const card = window.__cardFixtureWrites?.at(-1);
          return card?.contactIntroImageEffect === expected && card.contactIntroImageEffectDurationMs === 5000;
        }, expandedEffect);
        const savedIntent = { version: 2, cardId: "fixture", createdAt: "2026-01-01T00:00:00.000Z", shareKey: "fixture-abc123" };
        assert.deepEqual(await page.evaluate(() => window.__cardFixtureIntents.at(-1)), savedIntent);
        await close.click();
        await open.click();
        assert.ok((await effect.textContent()).includes(label(expandedEffect)));
        assert.equal(await timing.inputValue(), "5000", "the explicit maximum survives reopening");

        const [unchangedShare] = await Promise.all([
          page.waitForRequest(request => request.url() === origin + "/api/business-card-share" && request.method() === "POST"),
          save.click(),
        ]);
        assert.equal(Object.hasOwn(unchangedShare.postDataJSON(), "introImageEffectEditVersion"), false,
          "saving without changing the existing effect must not authorize its replacement");
        await page.waitForFunction(() => window.__cardFixtureIntents?.length === 2);
        assert.equal(await page.evaluate(() => window.__cardFixtureIntents.at(-1)), null);
        await close.click();
        await open.click();
        await select("none");
        assert.equal(await timing.count(), 0);
        const [shareClear] = await Promise.all([
          page.waitForRequest(request => request.url() === origin + "/api/business-card-share" && request.method() === "POST"),
          save.click(),
        ]);
        assert.equal(shareClear.postDataJSON().introImageEffect, "none");
        assert.equal(shareClear.postDataJSON().introImageEffectEditVersion, 2);
        assert.equal(Object.hasOwn(shareClear.postDataJSON(), "introImageEffectDurationMs"), false);
        await page.waitForFunction(() => {
          const card = window.__cardFixtureWrites?.at(-1);
          return card?.contactIntroImageEffect === "none" && !Object.hasOwn(card, "contactIntroImageEffectDurationMs");
        });
        assert.deepEqual(await page.evaluate(() => window.__cardFixtureIntents.at(-1)), savedIntent);
        // A reader-first build can still display a stored rich effect on
        // rollback, but must not silently change its effect or duration.
        await page.goto(origin + "/editor?existingRich=1");
        await page.addScriptTag({ content: js.outputFiles[0].text });
        await open.click();
        await activePreview(decoratedChoice).waitFor();
        assert.ok((await effect.textContent()).includes(label(decoratedChoice)));
        assert.equal(await timing.inputValue(), "5000");
        assert.equal(await effect.isDisabled(), !richWrites);
        assert.equal(await timing.isDisabled(), !richWrites);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});
