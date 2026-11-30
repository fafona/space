import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";

const origin = "https://publication-fixture.example.invalid";
const siteA = "99990001";
const siteB = "99990002";
const officialA = "https://published-a.example.invalid/";
const officialB = "https://published-b.example.invalid/";

const bundle = await build({
  stdin: {
    contents: `import React, { useState } from 'react';
      import { createRoot } from 'react-dom/client';
      import MerchantWebsitePublication from './src/components/admin/MerchantWebsitePublication';
      function Fixture(){
        const [siteId,setSiteId]=useState('${siteA}');
        const [refresh,setRefresh]=useState('');
        return <><button onClick={()=>setSiteId('${siteB}')}>切换商户</button>
          <button onClick={()=>setRefresh('new binding')}>提交域名</button>
          <MerchantWebsitePublication siteId={siteId} refreshKey={refresh}/></>;
      }
      createRoot(document.getElementById('root')).render(<Fixture/>);`,
    loader: "tsx", resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: "browser", jsx: "automatic", logLevel: "silent",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/fixture.js"></script>';

test("publication actions require confirmed status and follow the active merchant on desktop and mobile", { timeout: 25_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });
      try {
        const page = await context.newPage();
        const queries = [];
        const unexpected = [];
        const requirements = new Map([
          [siteA, { status: 404, json: { error: "site_published_not_found" } }],
          [siteB, { status: 200, json: { ok: true, siteId: siteB, websiteUrl: officialB } }],
        ]);
        let releaseStale;
        await context.route("**/*", async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          if (url.origin === origin && url.pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
          if (url.origin === origin && url.pathname === "/fixture.js") return route.fulfill({ contentType: "text/javascript", body: Buffer.from(bundle.outputFiles[0].contents) });
          if (url.origin === origin && url.pathname === "/api/site-published" && url.searchParams.get("summary") === "1" && request.method() === "GET") {
            const siteId = url.searchParams.get("siteId");
            queries.push(siteId);
            const result = requirements.get(siteId);
            if (result.wait) await result.wait;
            return route.fulfill({ status: result.status, json: result.json }).catch(() => undefined);
          }
          unexpected.push(request.method() + " " + request.url());
          return route.abort();
        });

        await page.goto(origin);
        const panel = page.getByRole("region", { name: "官网发布状态" });
        const text = (value) => panel.getByText(value, { exact: true });
        const link = panel.getByRole("link", { name: "打开官网" });
        const copy = panel.getByRole("button", { name: "复制网址" });
        const refresh = panel.getByRole("button", { name: "重新核实" });
        await text("未发布").waitFor();
        assert.equal(await link.count(), 0);
        assert.equal(await copy.count(), 0);

        // A proxy 404 or network failure is not authoritative unpublished status.
        requirements.set(siteA, { status: 404, json: { error: "proxy_failure" } });
        await refresh.click();
        await text("暂无法核实").waitFor();
        assert.equal(await link.count(), 0);

        requirements.set(siteA, { status: 200, json: { ok: true, siteId: siteB, websiteUrl: officialB } });
        await refresh.click();
        await text("暂无法核实").waitFor();
        assert.equal(await copy.count(), 0);

        requirements.set(siteA, { status: 200, json: { ok: true, siteId: siteA, websiteUrl: officialA } });
        await refresh.click();
        await text("已发布").waitFor();
        assert.equal(await link.getAttribute("href"), officialA);
        assert.equal(await text(officialA).getAttribute("translate"), "no");
        await copy.click();
        await text("网址已复制").waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), officialA);

        const wait = new Promise((resolve) => { releaseStale = resolve; });
        requirements.set(siteA, { status: 200, json: { ok: true, siteId: siteA, websiteUrl: officialA }, wait });
        const requestA = page.waitForRequest((request) => new URL(request.url()).searchParams.get("siteId") === siteA);
        await page.getByRole("button", { name: "提交域名" }).click();
        await requestA;
        await text("正在核实").waitFor();
        assert.equal(await link.count(), 0, "an earlier confirmed URL must not survive a binding recheck");
        await page.getByRole("button", { name: "切换商户" }).click();
        await text(officialB).waitFor();
        releaseStale();
        assert.equal(await link.getAttribute("href"), officialB);
        assert.equal(await text(officialA).count(), 0);
        assert.deepEqual(queries, [siteA, siteA, siteA, siteA, siteA, siteB]);
        assert.deepEqual(unexpected, []);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
});
