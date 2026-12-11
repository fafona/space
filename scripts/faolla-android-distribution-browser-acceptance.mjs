import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";

const origin = "https://synthetic.faolla.test";
const entry = `
  import { createRoot } from 'react-dom/client';
  import { FaollaMobileSettingsContent } from './src/components/FaollaMobileSettingsPages';
  import { useFaollaAndroidAppUpdate } from './src/lib/useFaollaAndroidAppUpdate';
  function Settings() {
    const appUpdateState = useFaollaAndroidAppUpdate();
    return <FaollaMobileSettingsContent view="settings-update" notificationSummary="" notificationContent={null}
      appUpdateState={appUpdateState} onViewChange={() => {}} />;
  }
  createRoot(document.querySelector('#root')).render(<Settings />);
`;

const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: process.cwd() },
  bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic",
  plugins: [{ name: "synthetic-native-device", setup(builder) {
    builder.onResolve({ filter: /^@capacitor\/(app|core)$/ }, ({ path }) => ({ path, namespace: "synthetic" }));
    builder.onLoad({ filter: /.*/, namespace: "synthetic" }, ({ path }) => ({ contents: path.endsWith("/app")
      ? 'export const App = { getInfo: async () => ({ build: window.fixtureBuild, version: "1.0.1" }) };'
      : 'export const Capacitor = { isNativePlatform: () => true, getPlatform: () => "android" };' }));
  } }],
});

test("the update page routes required native upgrades correctly before applying newer web code", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [channel, minimumNativeBuild, build] of [["play", 53, "52"], ["direct", 53, "52"], ["play", 52, "52"], ["play", 53, ""]]) {
      const context = await browser.newContext({ serviceWorkers: "block", isMobile: true, hasTouch: true });
      try {
        const page = await context.newPage();
        await context.addInitScript(({ channel, origin, build }) => {
          if (location.origin !== origin) return;
          if (!localStorage.getItem("faolla:native-web-build:v1")) localStorage.setItem("faolla:native-web-build:v1", "previous-web-build");
          window.downloads = [];
          window.fixtureBuild = build;
          window.FaollaNativeUpdates = {
            getDistribution: () => channel,
            downloadUpdate: (url) => window.downloads.push(url),
            installDownloadedUpdate: () => window.downloads.push("installer"),
          };
        }, { channel, origin, build });
        await context.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === "play.google.com") return route.fulfill({ contentType: "text/plain", body: "Synthetic Play listing" });
          assert.equal(url.origin, origin);
          if (url.pathname === "/api/app-web-version") return route.fulfill({ json: { buildId: "next-web-build" } });
          if (url.pathname === "/downloads/faolla-android-version.json") {
            return route.fulfill({ json: { minimumNativeBuild, build: minimumNativeBuild, version: "1.0.2" } });
          }
          if (url.pathname === "/fixture.js") return route.fulfill({ contentType: "application/javascript", body: bundle.outputFiles[0].text });
          assert.equal(url.pathname, "/");
          return route.fulfill({ contentType: "text/html", body: '<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/fixture.js"></script>' });
        });
        await page.goto(origin);
        if (!build) {
          await page.getByText("暂时无法确认当前 App 版本。").waitFor();
          assert.equal(await page.evaluate(() => localStorage.getItem("faolla:native-web-build:v1")), "previous-web-build");
          continue;
        }
        if (minimumNativeBuild === 52) {
          await page.waitForURL(url => url.searchParams.has("__faollaWebBuild"));
          assert.equal(await page.evaluate(() => localStorage.getItem("faolla:native-web-build:v1")), "next-web-build");
          continue;
        }
        const update = page.getByRole("button", { name: channel === "play" ? "前往 Google Play" : "下载必要更新" });
        await update.waitFor();
        assert.equal(await page.evaluate(() => localStorage.getItem("faolla:native-web-build:v1")), "previous-web-build");
        await update.click();
        if (channel === "play") {
          await page.waitForURL("https://play.google.com/store/apps/details?id=com.faolla.app");
        } else {
          assert.deepEqual(await page.evaluate(() => window.downloads), [`${origin}/downloads/faolla-android.apk`]);
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});
