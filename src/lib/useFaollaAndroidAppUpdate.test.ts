import assert from "node:assert/strict";
import test from "node:test";
import { openFaollaAndroidUpdate, selectFaollaAndroidUpdate } from "./useFaollaAndroidAppUpdate";

test("APK updates are available only in the direct download channel", () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const downloads: string[] = [];
  const nativeDownload = (url: string) => downloads.push(url);
  const openUpdate = (getDistribution?: () => string) => {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: { origin: "https://faolla.example", assign: nativeDownload },
        FaollaNativeUpdates: { getDistribution, downloadUpdate: nativeDownload },
      },
    });
    openFaollaAndroidUpdate("/downloads/faolla-android.apk");
  };

  try {
    openUpdate(() => "play");
    openUpdate(() => { throw new Error("Unavailable distribution"); });
    assert.deepEqual(downloads, []);

    openUpdate(() => "direct");
    openUpdate();
    assert.deepEqual(downloads, Array(2).fill("https://faolla.example/downloads/faolla-android.apk"));
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("a required native upgrade takes precedence over available web code in both channels", () => {
  const required = {
    supported: true,
    currentBuild: 52,
    currentVersion: "1.0.1",
    latestBuild: 53,
    latestVersion: "1.0.2",
    minimumNativeBuild: 53,
    nativeBuildRequired: false,
    webUpdateAvailable: true,
  };
  assert.deepEqual(selectFaollaAndroidUpdate({ ...required, channel: "play" }), { kind: "store", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...required, channel: "direct" }), { kind: "android", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...required, channel: "unavailable" }), { kind: "none", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...required, channel: "play", currentBuild: 0 }), { kind: "none", requiresNativeUpdate: true });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...required, channel: "play", currentBuild: 53 }), { kind: "web", requiresNativeUpdate: false });
  assert.deepEqual(selectFaollaAndroidUpdate({ ...required, channel: "play", minimumNativeBuild: 0, nativeBuildRequired: true }), { kind: "store", requiresNativeUpdate: true });
});
