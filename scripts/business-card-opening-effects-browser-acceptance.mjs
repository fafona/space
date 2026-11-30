import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

const origin = "https://card-effects.invalid";
const modes = ["none", "fade", "rise", "zoom", "slide", "wipe"];

// The legacy share page uses this actual React renderer. No merchant
// credentials, real cards, remote requests or mutations are used.
test("opening image effects render on desktop/mobile and never trap visitors", { timeout: 60_000 }, async () => {
  const js = await build({
    stdin: {
      contents: `import React from 'react';import{createRoot}from'react-dom/client';
        import BusinessCardMediaExperience from './src/components/business-card/BusinessCardMediaExperience';
        const params = new URLSearchParams(location.search);
        createRoot(document.getElementById('root')).render(
          <><main>Merchant contact card</main><BusinessCardMediaExperience
            introImageUrl={location.origin + (params.has('fail') ? '/missing.webp' : '/image.webp')}
            introImageEffect={params.get('effect') ?? undefined}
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
            return { name: style.animationName, count: style.animationIterationCount };
          });
          const staticImage = mode === "none" || reducedMotion === "reduce";
          assert.deepEqual(css, { name: staticImage ? "none" : "faolla-card-intro-" + mode, count: "1" });
          await skip.click();
          await opening.waitFor({ state: "detached" });
          assert.equal(await page.getByText("Merchant contact card").isVisible(), true);
        }
        await mount("?effect=fade&seconds=1");
        await opening.waitFor({ state: "attached" });
        await opening.waitFor({ state: "detached", timeout: 2_500 });
        await mount("?effect=wipe&fail=1");
        await skip.waitFor({ state: "detached", timeout: 2_500 });
        assert.equal(await page.getByText("Merchant contact card").isVisible(), true);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});
