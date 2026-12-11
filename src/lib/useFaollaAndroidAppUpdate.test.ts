import assert from "node:assert/strict";
import test from "node:test";
import { openFaollaAndroidUpdate } from "./useFaollaAndroidAppUpdate";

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
