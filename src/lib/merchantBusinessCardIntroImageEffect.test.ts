import assert from "node:assert/strict";
import test from "node:test";
import {
  MERCHANT_BUSINESS_CARD_INTRO_EFFECT_WRITES_ENABLED,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_MIN_FULLY_VISIBLE_MS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS,
  isMerchantBusinessCardRichIntroImageEffect,
  matchesMerchantBusinessCardIntroImageEditReceipt,
  merchantBusinessCardIntroImageEffectCss,
  normalizeMerchantBusinessCardIntroImageEffect,
  normalizeMerchantBusinessCardIntroImageEffectDurationMs,
  resolveMerchantBusinessCardIntroImageEffectDurationForWrite,
} from "./merchantBusinessCardIntroImageEffect";

test("versioned effect saves require exact identity and saved values, not a generic success", () => {
  const identity = { shareKey: "demo-123", cardId: "card-1", createdAt: "2026-01-01T00:00:00.000Z" };
  const receipt = { ...identity, version: 2, effect: "lens-focus", durationMs: 5000 };
  assert.equal(matchesMerchantBusinessCardIntroImageEditReceipt(receipt, identity, "lens-focus", 5000), true);
  assert.equal(matchesMerchantBusinessCardIntroImageEditReceipt(receipt, { shareKey: identity.shareKey }, "lens-focus", 5000), true);
  for (const invalid of [{ ok: true }, { ...receipt, version: "2" }, { ...receipt, durationMs: 3000 },
    { ...receipt, cardId: "card-2" }, { ...receipt, shareKey: "other" }, { ...receipt, effect: "fade" }]) {
    assert.equal(matchesMerchantBusinessCardIntroImageEditReceipt(invalid, identity, "lens-focus", 5000), false);
  }
  assert.equal(matchesMerchantBusinessCardIntroImageEditReceipt({ ...receipt, effect: "none", durationMs: null }, identity, "none", undefined), true);
});

test("the paged catalog retains fifty prior animated choices and adds at least forty different ones", () => {
  const values = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.map(({ value }) => value);
  assert.equal(values[0], "none");
  assert.ok(values.length >= 91);
  assert.equal(new Set(values).size, values.length);
  assert.ok(values.slice(0, 51).every(value => !isMerchantBusinessCardRichIntroImageEffect(value)));
  assert.ok(values.slice(51).every(isMerchantBusinessCardRichIntroImageEffect));
  const groups = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS;
  assert.ok(groups.length > 1);
  assert.equal(new Set(groups.map(({ id }) => id)).size, groups.length);
  for (const { id, label, options } of groups) {
    assert.ok(label.trim(), id);
    assert.ok(options.length, id);
  }
  const groupedOptions = groups.flatMap(({ options }) => [...options]);
  assert.deepEqual(groupedOptions, MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.slice(1));
  assert.equal(new Set(groupedOptions.map(({ label }) => label)).size, values.length - 1);
  for (const value of ["fade", "rise", "zoom", "slide", "wipe"]) assert.ok(values.some((entry) => entry === value), value);
  for (const value of values) assert.equal(normalizeMerchantBusinessCardIntroImageEffect(value), value);
  for (const value of [undefined, null, "", "fade ", "FADE", true, 10, ["fade"], "fade\"><script>"]) {
    assert.equal(normalizeMerchantBusinessCardIntroImageEffect(value), "none");
  }
});

test("each animated choice is one-shot, scoped and off under reduced motion", () => {
  const css = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS.trim();
  assert.match(css, /^@media \(prefers-reduced-motion: no-preference\) \{/);
  assert.doesNotMatch(css, /infinite|none"\]|\.intro-overlay|visibility:\s*hidden/);
  const legacyDurations: Readonly<Record<string, number>> = { fade: 480, rise: 520, zoom: 560, slide: 510, wipe: 560 };
  const allKeyframes = [...css.matchAll(/@keyframes\s+faolla-card-intro-([a-z0-9-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)];
  const keyframes = allKeyframes.filter(([, name]) => !/-decoration-[12]$/.test(name));
  const animatedOptions = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.slice(1);
  assert.equal(keyframes.length, animatedOptions.length, "each valid animated effect has its own image keyframes");
  assert.equal(new Set(keyframes.map(([, , body]) => body.replace(/\s+/g, ""))).size, animatedOptions.length,
    "different names must not point to identical motion");
  for (const { value } of MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.slice(1)) {
    assert.match(value, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    const declaration = new RegExp(`\\.faolla-card-intro-img\\[data-intro-image-effect="${value}"\\]\\s*\\{[^{}]*animation:\\s*faolla-card-intro-${value}\\s+var\\(--faolla-card-intro-duration,\\s*(\\d+)ms\\)[^{}]*\\bboth\\b[^{}]*\\}`);
    const duration = Number(declaration.exec(css)?.[1]);
    assert.ok(duration > 0 && duration <= 5000, `bounded ${value} entry`);
    if (legacyDurations[value]) assert.equal(duration, legacyDurations[value], `old ${value} cards retain their original speed`);
    assert.ok(keyframes.some(([, name]) => name === value), value);
  }
});

test("rich effects ship only their own code-owned overlays and finish with the card image unobscured", () => {
  let decorated = 0;
  for (const { value } of MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.filter(({ value }) => isMerchantBusinessCardRichIntroImageEffect(value))) {
    const css = merchantBusinessCardIntroImageEffectCss(value);
    assert.doesNotMatch(css, /@import|\burl\(/i, "effects have no separate downloads");
    const animations = [...css.matchAll(/@keyframes\s+faolla-card-intro-([a-z0-9-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)];
    assert.equal(animations[0]?.[1], value);
    assert.ok(animations.length <= 3, "at most two decorative planes per effect");
    if (animations.length > 1) decorated += 1;
    for (const [, name, frames] of animations.slice(1)) {
      assert.match(name, new RegExp(`^${value}-decoration-[12]$`));
      assert.match(frames, /(?:100%|to)\s*\{[^{}]*\bopacity:\s*0(?:[;\s}]|\.0\b)/);
      assert.match(css, /pointer-events:\s*none/);
    }
  }
  assert.ok(decorated >= 35, "new effects should substantially change the visible scene");
});

test("duration accepts only discrete safe presets; missing or invalid values keep the original speed", () => {
  const presets = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS;
  assert.deepEqual(presets, [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000]);
  assert.equal(MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS, 2000);
  assert.equal(MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_MIN_FULLY_VISIBLE_MS, 500);
  for (const ms of presets) {
    assert.equal(normalizeMerchantBusinessCardIntroImageEffectDurationMs(ms), ms);
    assert.equal(normalizeMerchantBusinessCardIntroImageEffectDurationMs(String(ms)), ms);
    assert.ok(MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS.includes(
      `[data-intro-effect-duration-ms="${ms}"] { --faolla-card-intro-duration: ${ms}ms; }`,
    ));
  }
  for (const value of [
    undefined, null, "", [], true, false, " 500", "500 ", "0500", "+500", "5e2", "500ms", "500.0",
    [500], { ms: 500 }, "500;--test:0", Infinity, NaN, 0, -500, 499, 501, 2999, 3001, 4999, 5001, 5500,
  ]) {
    assert.equal(normalizeMerchantBusinessCardIntroImageEffectDurationMs(value), undefined);
  }
});

test("the enabled editor can explicitly select a preset but legacy omissions retain the same trusted intro", () => {
  assert.equal(MERCHANT_BUSINESS_CARD_INTRO_EFFECT_WRITES_ENABLED, true);
  const imageUrl = "https://example.test/intro.webp";
  const previous = { imageUrl, effect: "fade", durationMs: 2500 };
  const next = { imageUrl, effect: "fade" };
  const resolve = resolveMerchantBusinessCardIntroImageEffectDurationForWrite;
  assert.equal(resolve(next, previous), 2500);
  assert.equal(resolve({ ...next, durationMs: 500 }, previous), 500);
  assert.equal(resolve({ ...next, durationMs: 1000 }, previous), 1000, "old saved one-second presets remain valid");
  assert.equal(resolve({ ...next, durationMs: 2000 }, previous), 2000, "the new default is an explicit preset");
  assert.equal(resolve({ ...next, durationMs: 5000 }, previous), 5000);
  assert.equal(resolve(next, { ...previous, durationMs: 5000 }), 5000);
  assert.equal(resolve({ ...next, durationMs: "invalid" }, previous), 2500);
  assert.equal(resolve({ ...next, durationMs: 1500 }), 1500);
  assert.equal(resolve({ ...next, durationMs: 1500 }, { ...previous, durationMs: undefined }), 1500);
  assert.equal(resolve({ ...next, durationMs: 750 }), undefined);
  assert.equal(resolve(next), undefined, "a legacy card without a saved value keeps its original speed");

  for (const change of [
    { imageUrl: "" }, { imageUrl: new URL(imageUrl) },
    { videoUrl: "https://example.test/intro.mp4" }, { videoUrl: {} }, { effect: "none" },
    { effect: undefined }, { effect: "fade " },
  ]) {
    assert.equal(resolve({ ...next, durationMs: 1500, ...change }, previous), undefined);
  }
  for (const change of [{ effect: "rise" }, { imageUrl: "https://example.test/other.webp" }]) {
    assert.equal(resolve({ ...next, ...change }, previous), undefined, "do not inherit for a different intro");
    assert.equal(resolve({ ...next, ...change, durationMs: 1500 }, previous), 1500);
  }
  for (const change of [
    { durationMs: 501 }, { imageUrl: "" }, { videoUrl: "https://example.test/intro.mp4" }, { effect: "none" },
  ]) {
    assert.equal(resolve(next, { ...previous, ...change }), undefined);
  }
});
