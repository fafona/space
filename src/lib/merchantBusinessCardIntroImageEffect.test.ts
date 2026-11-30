import assert from "node:assert/strict";
import test from "node:test";
import {
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS,
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS,
  normalizeMerchantBusinessCardIntroImageEffect,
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
    const declaration = new RegExp(`\\.faolla-card-intro-img\\[data-intro-image-effect="${value}"\\] \\{ animation: faolla-card-intro-${value} (\\d+)ms .* both; \\}`);
    const duration = Number(declaration.exec(css)?.[1]);
    assert.ok(duration > 0 && duration < 600, `bounded ${value} entry`);
    assert.match(css, new RegExp(`@keyframes faolla-card-intro-${value} \\{ from \\{`));
  }
});
