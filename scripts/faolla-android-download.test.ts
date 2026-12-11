import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { openFaollaAndroidUpdate, selectFaollaAndroidUpdate } from "../src/lib/useFaollaAndroidAppUpdate";

const manifest = JSON.parse(readFileSync(new URL("../public/downloads/faolla-android-version.json", import.meta.url), "utf8"));

// Exact signed DIRECT artifact, verified independently with Android tools:
// package com.faolla.app, versionName 1.0.1, versionCode 52, original 51 signer.
// Provenance: android-direct52-3bceea27-local-validation-v2.json,
// SHA256 69bb72d049313723161974a5bb519ca2d167c46aa1087adcf2812cee1d6caf3c.
// CI binds those reviewed facts to all APK bytes, without an Android SDK/key.
const reviewed = {
  version: "1.0.1",
  build: 52,
  sha256: "92a5c99cad0b0a563357c5311cee52328368cfcd589ab5440c7808740b238c0f",
  bytes: 5837514,
};

test("the public manifest binds the exact reviewed DIRECT 52 bytes at both unique and legacy paths", () => {
  const unique = readFileSync(new URL("../public/downloads/faolla-android-52.apk", import.meta.url));
  const legacy = readFileSync(new URL("../public/downloads/faolla-android.apk", import.meta.url));
  assert.equal(unique.length, reviewed.bytes);
  assert.equal(createHash("sha256").update(unique).digest("hex"), reviewed.sha256);
  assert.deepEqual(legacy, unique);
  assert.deepEqual(manifest, {
    platform: "android", version: reviewed.version, build: reviewed.build,
    nativeBuildRequired: false, minimumNativeBuild: 51,
    apkUrl: "/downloads/faolla-android-52.apk", releasedAt: "2026-12-11T12:57:52Z",
    sha256: reviewed.sha256, bytes: reviewed.bytes,
  });
});

test("the Home Android button points to the same version-specific resource as the manifest", () => {
  const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const href = /const ANDROID_APP_DOWNLOAD_HREF = "([^"\r\n]+)";/.exec(home)?.[1];
  assert.equal(href, manifest.apkUrl);
  assert.equal(home.match(/href=\{ANDROID_APP_DOWNLOAD_HREF\}/g)?.length, 1);
  assert.match(home, /href=\{ANDROID_APP_DOWNLOAD_HREF\}\s+download="faolla-android-52\.apk"/);
});

test("the legacy DIRECT bridge receives the unique APK URL and Play never downloads it", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const downloads: string[] = [];
  try {
    for (const getDistribution of [undefined, () => "play"]) {
      Object.defineProperty(globalThis, "window", { configurable: true, value: {
        location: { origin: "https://synthetic.faolla.test", assign: () => assert.fail("no navigation") },
        FaollaNativeUpdates: { getDistribution, downloadUpdate: (url: string) => downloads.push(url) },
      } });
      openFaollaAndroidUpdate(manifest.apkUrl);
    }
    assert.deepEqual(downloads, ["https://synthetic.faolla.test/downloads/faolla-android-52.apk"]);
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("the actual optional asset manifest does not force Play or current DIRECT users to install 52", () => {
  for (const channel of ["play", "direct", "unavailable"] as const) {
    for (const currentBuild of [51, 52]) {
      for (const webUpdateAvailable of [false, true]) {
        assert.deepEqual(selectFaollaAndroidUpdate({
          supported: true, channel, currentBuild, currentVersion: currentBuild === 51 ? "1.0" : "1.0.1",
          latestBuild: manifest.build, latestVersion: manifest.version,
          minimumNativeBuild: manifest.minimumNativeBuild, nativeBuildRequired: manifest.nativeBuildRequired,
          webUpdateAvailable,
        }), { kind: webUpdateAvailable ? "web" : "none", requiresNativeUpdate: false });
      }
    }
  }
});

test("DIRECT 50 retains its required compatible upgrade; unknown native builds cannot bypass the minimum", () => {
  const input = {
    supported: true, currentBuild: 50, currentVersion: "1.0", latestBuild: manifest.build,
    latestVersion: manifest.version, minimumNativeBuild: manifest.minimumNativeBuild,
    nativeBuildRequired: manifest.nativeBuildRequired, webUpdateAvailable: true,
  };
  assert.deepEqual(selectFaollaAndroidUpdate({ ...input, channel: "direct" }), { kind: "android", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...input, channel: "play" }), { kind: "store", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...input, channel: "unavailable" }), { kind: "none", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...input, channel: "direct", currentBuild: 0 }), { kind: "none", requiresNativeUpdate: true });
});
