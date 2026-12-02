import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import BusinessCardMediaExperience from "../components/business-card/BusinessCardMediaExperience";
import * as cards from "./merchantBusinessCards";
import * as destination from "./merchantBusinessCardDestination";
import * as effects from "./merchantBusinessCardIntroImageEffect";
import * as share from "./merchantBusinessCardShare";

// Compile only the actual markup helpers; no production services or storage are needed.
const route = ts.createSourceFile("route.ts", readFileSync(new URL("../app/card/[card]/route.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
const helpers = ["escapeHtml", "serializeInlineScriptValue", "buildShareCardHtml", "normalizeText", "forcePublicStorageImageUrl",
  "normalizeContactCardIntroImageUrl", "resolveContactCardIntroImageEffect"].map((name) => {
  const fn = route.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn, name);
  return fn.getText(route);
}).join("\n");
const { render, resolveEffect } = runInNewContext(ts.transpileModule(`${helpers}\n({ render: buildShareCardHtml, resolveEffect: resolveContactCardIntroImageEffect });`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText, {
  ...cards, ...destination, ...effects, ...share, URL, URLSearchParams,
  buildInlineI18nScript: () => "", buildLanguageSwitcherHtml: () => "",
}) as {
  render: (input: Record<string, unknown>) => string;
  resolveEffect: (input: Record<string, unknown>) => { effect: string; durationMs?: number };
};

const imageUrl = "https://example.com/intro.png";
const videoUrl = "https://example.com/intro.mp4";
const renderCard = (extra: Record<string, unknown>) => render({
  title: "Card", merchantName: "Card", description: "Card", summaryHtml: "",
  targetUrl: "https://example.com/", shareUrl: "https://example.com/card/test", introImageUrl: imageUrl, ...extra,
});

function imageRuntime(html: string, complete = false, naturalWidth = 0, allowMotion = true) {
  const script = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), ([, body]) => body)
    .find((body) => body.includes('querySelector(".intro-image")'));
  assert.ok(script);
  const imageEvents = new Map<string, () => void>();
  const attributes = new Map<string, string>();
  const decorationAttributes = new Map<string, string>();
  const events: string[] = [];
  let skip: () => void = () => { throw Error("missing skip callback"); };
  let timeout = { close: skip, ms: 0 };
  const timerDelays: number[] = [];
  let now = 0;
  const image = {
    complete, naturalWidth,
    addEventListener: (name: string, fn: () => void) => imageEvents.set(name, fn),
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  };
  const overlay = {
    classList: { add: (name: string) => events.push(name) },
    querySelector: (selector: string) => selector === ".intro-image" ? image : selector === ".faolla-card-intro-decoration"
      ? { setAttribute: (name: string, value: string) => decorationAttributes.set(name, value) }
      : { addEventListener: (_: string, fn: typeof skip) => { skip = fn; } },
  };
  const window = {
    setTimeout: (close: () => void, ms: number) => { timeout = { close, ms }; return timerDelays.push(ms); },
    clearTimeout: () => { events.push("clear-timeout"); },
    performance: { now: () => now },
    matchMedia: (query: string) => ({ matches: allowMotion && query === "(prefers-reduced-motion: no-preference)" }),
    __faollaStopIntroMusic: () => { events.push("stop-music"); },
    dispatchEvent: (event: Event) => events.push(event.type),
  };
  runInNewContext(script, { document: { querySelector: () => overlay }, window, Event });
  return { image, attributes, decorationAttributes, imageEvents, events, skip, timerDelays, get timeout() { return timeout; }, advance: (ms: number) => { now += ms; } };
}

test("public intro animates a loaded image only, including the already-cached image", () => {
  for (const { value } of effects.MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.slice(1)) {
    const html = renderCard({ introImageEffect: value, introImageDurationSeconds: 3 });
    assert.match(html, /@media \(prefers-reduced-motion: no-preference\)/);
    assert.doesNotMatch(html, /<img[^>]+data-intro-image-effect/);
    const current = imageRuntime(html);
    assert.equal(current.timeout.ms, 3000);
    assert.equal(current.attributes.size, 0);
    assert.equal(current.decorationAttributes.size, 0);
    current.image.naturalWidth = 120;
    current.imageEvents.get("load")?.();
    assert.equal(current.attributes.get("data-intro-image-effect"), value);
    assert.deepEqual(current.decorationAttributes, current.attributes);
    assert.equal(imageRuntime(html, true, 120).attributes.get("data-intro-image-effect"), value);
    assert.equal(imageRuntime(html, true).attributes.size, 0);
  }
});

test("exit paths keep their original order and never start late or failed motion", () => {
  for (const reason of ["timeout", "skip", "error"]) {
    const current = imageRuntime(renderCard({ introImageEffect: "fade" }));
    if (reason === "error") current.imageEvents.get("error")?.();
    else if (reason === "skip") current.skip();
    else current.timeout.close();
    current.image.naturalWidth = 120;
    current.imageEvents.get("load")?.();
    current.timeout.close();
    assert.deepEqual(current.events, ["clear-timeout", "stop-music", "is-hidden", "faolla:intro-complete"]);
    assert.equal(current.attributes.size, 0);
    assert.equal(current.decorationAttributes.size, 0);
  }
});

test("an explicit effect preset holds a loaded image for the effect plus 500 ms, only when needed", () => {
  const html = renderCard({ introImageEffect: "fade", introImageEffectDurationMs: 3000, introImageDurationSeconds: 1 });
  assert.doesNotMatch(html, /<img[^>]+data-intro-effect-duration-ms/);
  const current = imageRuntime(html);
  current.advance(800);
  assert.deepEqual(current.timerDelays, [1000]);
  current.image.naturalWidth = 120;
  current.imageEvents.get("load")?.();
  assert.equal(current.attributes.get("data-intro-effect-duration-ms"), "3000");
  assert.deepEqual(current.decorationAttributes, current.attributes);
  assert.deepEqual(current.timerDelays, [1000, 3500]);
  current.imageEvents.get("load")?.();
  assert.deepEqual(current.timerDelays, [1000, 3500]);
  current.skip();
  current.timeout.close();
  assert.deepEqual(current.events, ["clear-timeout", "clear-timeout", "stop-music", "is-hidden", "faolla:intro-complete"]);

  const cached = imageRuntime(html, true, 120);
  assert.deepEqual(cached.timerDelays, [1000, 3500]);
  cached.imageEvents.get("load")?.();
  assert.deepEqual(cached.timerDelays, [1000, 3500]);
  assert.deepEqual(imageRuntime(html, true, 120, false).timerDelays, [1000]);
  assert.deepEqual(imageRuntime(renderCard({ introImageEffect: "fade", introImageEffectDurationMs: 3000, introImageDurationSeconds: 9 }), true, 120).timerDelays, [9000]);
  const late = imageRuntime(html);
  late.advance(1100);
  late.image.naturalWidth = 120;
  late.imageEvents.get("load")?.();
  assert.deepEqual(late.timerDelays, [1000]);

  for (const effect of [undefined, "none", "fade"]) {
    const invalid = imageRuntime(renderCard({ introImageEffect: effect, introImageEffectDurationMs: 1999, introImageDurationSeconds: 1 }), true, 120);
    assert.equal(invalid.attributes.has("data-intro-effect-duration-ms"), false);
    assert.deepEqual(invalid.timerDelays, [1000]);
  }
});

test("a new entrance at the 5000 ms maximum can settle without delaying skip or reduced motion", () => {
  const olderEffects = new Set(["none", "fade", "rise", "zoom", "slide", "wipe"]);
  const choice = effects.MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.find(({ value }) => !olderEffects.has(value));
  assert.ok(choice);

  const html = renderCard({ introImageEffect: choice.value, introImageEffectDurationMs: 5000, introImageDurationSeconds: 1 });
  const cached = imageRuntime(html, true, 120);
  assert.equal(cached.attributes.get("data-intro-image-effect"), choice.value);
  assert.equal(cached.attributes.get("data-intro-effect-duration-ms"), "5000");
  assert.deepEqual(cached.timerDelays, [1000, 5500]);
  assert.deepEqual(imageRuntime(html, true, 120, false).timerDelays, [1000]);
  assert.deepEqual(imageRuntime(html, false, 0).timerDelays, [1000], "unloaded images must not delay the card");

  cached.skip();
  assert.deepEqual(cached.events, ["clear-timeout", "clear-timeout", "stop-music", "is-hidden", "faolla:intro-complete"]);
  cached.timeout.close();
  assert.equal(cached.events.filter((event) => event === "faolla:intro-complete").length, 1);

  const fallbackHtml = renderToStaticMarkup(createElement(BusinessCardMediaExperience, {
    introImageUrl: imageUrl, introImageEffect: choice.value, introImageEffectDurationMs: 5000,
  }));
  assert.match(fallbackHtml, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.ok(fallbackHtml.includes(`[data-intro-image-effect="${choice.value}"]`));
  assert.match(fallbackHtml, /\[data-intro-effect-duration-ms="5000"\]/);
  assert.doesNotMatch(fallbackHtml, /<img[^>]+data-intro-image-effect/);
});

test("a still intro is not covered by the card's preview or detail image", () => {
  const extra = {
    previewImageUrl: "https://example.com/preview.png",
    contentImageUrl: "https://example.com/card-body.png",
    introPosterUrl: "https://example.com/video-poster.png",
  };
  const still = renderCard({ ...extra, introImageEffect: "fade" });
  assert.match(still, /<img[^>]+faolla-card-intro-img[^>]+intro\.png/);
  assert.doesNotMatch(still, /<img class="intro-poster"/);
  const video = renderCard({ ...extra, introVideoUrl: videoUrl });
  assert.match(video, /<img class="intro-poster"[^>]+video-poster\.png/);
  assert.match(video, /<video[^>]+poster="https:\/\/example.com\/video-poster\.png"/);
});

test("legacy payloads only borrow a snapshot effect for the actual intro image", () => {
  const input = {
    imageUrl, origin: "https://example.com",
    snapshots: [
      { contactIntroImageUrl: "https://example.com/different.png", contactIntroImageEffect: "rise", contactIntroImageEffectDurationMs: 500 },
      { contactIntroImageUrl: imageUrl, contactIntroImageEffect: "wipe", contactIntroImageEffectDurationMs: 1500 },
    ],
  };
  const resolved = (overrides = {}) => {
    const { effect, durationMs } = resolveEffect({ ...input, ...overrides });
    return [effect, durationMs];
  };
  assert.deepEqual(resolved(), ["wipe", 1500]);
  assert.deepEqual(resolved({ snapshots: input.snapshots.slice(0, 1) }), ["none", undefined]);
  assert.deepEqual(resolved({ effect: "slide" }), ["slide", undefined]);
  assert.deepEqual(resolved({ effect: "slide", durationMs: 3000 }), ["slide", 3000]);
  assert.deepEqual(resolved({ effect: "slide", durationMs: 5000 }), ["slide", 5000]);
  assert.deepEqual(resolved({ effect: "none", durationMs: 3000 }), ["none", undefined]);
  assert.deepEqual(resolved({ imageUrl: "", effect: "slide", durationMs: 3000 }), ["none", undefined]);
});

test("both renderers preserve static legacy images and video precedence", () => {
  const renderReact = (props: Parameters<typeof BusinessCardMediaExperience>[0]) => renderToStaticMarkup(createElement(BusinessCardMediaExperience, props));
  for (const html of [renderCard({}), renderCard({ introImageEffect: "bogus\"><script>bad()" }), renderReact({ introImageUrl: imageUrl })]) {
    assert.match(html, /<img[^>]+faolla-card-intro-img/);
    assert.doesNotMatch(html, /data-intro-image-effect|bad\(\)/);
  }
  for (const html of [renderCard({ introVideoUrl: videoUrl, introImageEffect: "zoom" }), renderReact({ introVideoUrl: videoUrl, introImageUrl: imageUrl, introImageEffect: "zoom" })]) {
    assert.match(html, /<video\b/);
    assert.doesNotMatch(html, /faolla-card-intro-img|data-intro-image-effect/);
  }
  const html = renderReact({ introImageUrl: imageUrl, introImageEffect: "wipe" });
  assert.match(html, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.doesNotMatch(html, /<img[^>]+data-intro-image-effect/);
});
