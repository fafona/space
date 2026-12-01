import assert from "node:assert/strict";
import test from "node:test";
import {
  MERCHANT_BUSINESS_CARD_INTRO_EFFECT_WRITES_ENABLED,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_MIN_FULLY_VISIBLE_MS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS,
  normalizeMerchantBusinessCardIntroImageEffect,
  normalizeMerchantBusinessCardIntroImageEffectDurationMs,
  resolveMerchantBusinessCardIntroImageEffectDurationForWrite,
} from "./merchantBusinessCardIntroImageEffect";

test("opening images accept only the curated choices and keep legacy values static", () => {
  const values = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.map(({ value }) => value);
  assert.deepEqual(values, ["none", "fade", "rise", "zoom", "slide", "wipe"]);
  for (const value of values) assert.equal(normalizeMerchantBusinessCardIntroImageEffect(value), value);
  for (const value of [undefined, null, "", "fade ", "FADE", true, 10, ["fade"], "fade\"><script>"]) {
    assert.equal(normalizeMerchantBusinessCardIntroImageEffect(value), "none");
  }
});

test("each animated choice is one-shot, scoped and off under reduced motion", () => {
  const css = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS.trim();
  assert.match(css, /^@media \(prefers-reduced-motion: no-preference\) \{/);
  assert.doesNotMatch(css, /infinite|none"\]|\.intro-overlay|visibility:\s*hidden/);
  for (const { value } of MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.slice(1)) {
    const declaration = new RegExp(`\\.faolla-card-intro-img\\[data-intro-image-effect="${value}"\\] \\{ animation: faolla-card-intro-${value} var\\(--faolla-card-intro-duration, (\\d+)ms\\) .* both; \\}`);
    const duration = Number(declaration.exec(css)?.[1]);
    assert.ok(duration > 0 && duration < 600, `bounded ${value} entry`);
    assert.match(css, new RegExp(`@keyframes faolla-card-intro-${value} \\{ from \\{`));
  }
});

test("duration accepts only discrete safe presets; missing or invalid values keep the original speed", () => {
  const presets = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS;
  assert.deepEqual(presets, [500, 1000, 1500, 2000, 2500, 3000]);
  assert.equal(MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS, 1000);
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
    [500], { ms: 500 }, "500;--test:0", Infinity, NaN, 0, -500, 499, 501, 2999, 3001,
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
  assert.equal(resolve({ ...next, durationMs: 1000 }, previous), 1000, "the default is an explicit preset");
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
