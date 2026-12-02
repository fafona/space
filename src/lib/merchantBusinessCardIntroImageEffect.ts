import {
  MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS,
  MERCHANT_BUSINESS_CARD_INTRO_ANIMATIONS,
  MERCHANT_BUSINESS_CARD_INTRO_RICH_ANIMATION_GROUPS,
  type MerchantBusinessCardIntroImageAnimatedEffect,
} from "./merchantBusinessCardIntroImageAnimationCatalog";

export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS = MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS.map(
  ({ id, label, effects }) => ({ id, label, options: effects.map(({ id: value, label }) => ({ value, label })) }),
);

export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS = [
  { value: "none", label: "直接显示" },
  ...MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS.flatMap(({ options }) => options),
] as const;

export type MerchantBusinessCardIntroImageEffect =
  (typeof MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS)[number]["value"];

export function normalizeMerchantBusinessCardIntroImageEffect(value: unknown): MerchantBusinessCardIntroImageEffect {
  return MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.find((option) => option.value === value)?.value ?? "none";
}

export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS = [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000] as const;
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS = 2000;
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_MIN_FULLY_VISIBLE_MS = 500;
// Enabled only after the compatible reader is live and becomes the rollback.
export const MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED: boolean = true;
// First release the richer reader with this switch off, then enable writes
// once that compatible reader is also the rollback version.
export const MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED: boolean = false;
const RICH_EFFECT_IDS = new Set<string>(MERCHANT_BUSINESS_CARD_INTRO_RICH_ANIMATION_GROUPS.flatMap(
  ({ effects }) => effects.map(({ id }) => id),
));

export function isMerchantBusinessCardRichIntroImageEffect(effect: unknown): boolean {
  return typeof effect === "string" && RICH_EFFECT_IDS.has(effect);
}
const LEGACY_DURATION_MS: Partial<Record<MerchantBusinessCardIntroImageAnimatedEffect, number>> = {
  fade: 480, rise: 520, zoom: 560, slide: 510, wipe: 560,
};
export const MERCHANT_BUSINESS_CARD_INTRO_LEGACY_MAX_DURATION_MS = 3000;
// This writer requires the previously published compatibility reader as rollback.
export const MERCHANT_BUSINESS_CARD_INTRO_EFFECT_WRITES_ENABLED = true;

export function normalizeMerchantBusinessCardIntroImageEffectDurationMs(value: unknown): number | undefined {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && /^[1-9][0-9]{2,3}$/.test(value) ? Number(value) : undefined;
  return MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS.find((duration) => duration === parsed);
}

/** Old cards without a stored duration keep their original motion speed. */
export function resolveMerchantBusinessCardIntroImageEffectDurationForPlayback(
  effect: MerchantBusinessCardIntroImageEffect,
  durationMs: unknown,
): number | undefined {
  if (effect === "none") return undefined;
  return normalizeMerchantBusinessCardIntroImageEffectDurationMs(durationMs) ??
    (LEGACY_DURATION_MS[effect] === undefined ? MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS : undefined);
}

type IntroImageEffectWrite = {
  imageUrl?: unknown;
  videoUrl?: unknown;
  effect?: unknown;
  durationMs?: unknown;
};

export type MerchantBusinessCardIntroImageEditIntent = {
  version: 2;
  cardId: string;
  createdAt: string;
  shareKey: string;
};

export function normalizeMerchantBusinessCardIntroImageEditIntent(input: unknown): MerchantBusinessCardIntroImageEditIntent | null {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 4) return null;
  const { version, cardId, createdAt, shareKey } = input as Record<string, unknown>;
  const exact = (value: unknown, min: number, max: number): value is string =>
    typeof value === "string" && value.length >= min && value.length <= max && value === value.trim();
  if (version !== 2 || !exact(cardId, 1, 120) || !exact(createdAt, 1, 100) || !exact(shareKey, 0, 120)) return null;
  return { version, cardId, createdAt, shareKey };
}

export function matchesMerchantBusinessCardIntroImageEditIntent(
  intent: MerchantBusinessCardIntroImageEditIntent | null | undefined,
  card: { id: string; createdAt: string; shareKey?: string | null },
) {
  return Boolean(intent && intent.cardId === card.id && intent.createdAt === card.createdAt && intent.shareKey === (card.shareKey ?? ""));
}

/** A legacy server's generic success is not confirmation of a versioned edit. */
export function matchesMerchantBusinessCardIntroImageEditReceipt(
  receipt: unknown,
  target: { shareKey: string; cardId?: string; createdAt?: string },
  effect: unknown,
  durationMs: unknown,
) {
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) return false;
  const saved = receipt as Record<string, unknown>;
  return saved.version === 2 && saved.shareKey === target.shareKey &&
    (target.cardId === undefined || saved.cardId === target.cardId) &&
    (target.createdAt === undefined || saved.createdAt === target.createdAt) &&
    saved.effect === normalizeMerchantBusinessCardIntroImageEffect(effect) &&
    saved.durationMs === (normalizeMerchantBusinessCardIntroImageEffectDurationMs(durationMs) ?? null);
}

/** Limit markers to a changed expanded setting on this explicit editor save. */
export function merchantBusinessCardNeedsIntroImageEditIntent(next: IntroImageEffectWrite, previous?: IntroImageEffectWrite | null) {
  const expanded = (value: IntroImageEffectWrite | null | undefined) => value && (
    isMerchantBusinessCardExpandedIntroImageEffect(normalizeMerchantBusinessCardIntroImageEffect(value.effect)) ||
    (normalizeMerchantBusinessCardIntroImageEffectDurationMs(value.durationMs) ?? 0) > MERCHANT_BUSINESS_CARD_INTRO_LEGACY_MAX_DURATION_MS
  );
  return Boolean(MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED && (expanded(next) || expanded(previous)) &&
    (next.effect !== previous?.effect || next.durationMs !== previous?.durationMs ||
      introMediaUrl(next.imageUrl) !== introMediaUrl(previous?.imageUrl) || introMediaUrl(next.videoUrl) !== introMediaUrl(previous?.videoUrl)));
}

function introMediaUrl(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function hasIntroVideo(value: unknown) {
  return value !== undefined && value !== null && (typeof value !== "string" || value.trim() !== "");
}

export function isMerchantBusinessCardExpandedIntroImageEffect(effect: MerchantBusinessCardIntroImageEffect | undefined) {
  return effect !== undefined && effect !== "none" && LEGACY_DURATION_MS[effect] === undefined;
}

/** Use only at an already-authorized save boundary with an identified stored card. */
export function resolveMerchantBusinessCardIntroImageFieldsForWrite(
  next: IntroImageEffectWrite,
  previous?: IntroImageEffectWrite | null,
  { preserveOnly = false, explicitExpandedEdit = false }: { preserveOnly?: boolean; explicitExpandedEdit?: boolean } = {},
): { effect: MerchantBusinessCardIntroImageEffect | undefined; durationMs: number | undefined } {
  const image = introMediaUrl(next.imageUrl);
  const effect = next.effect === undefined ? undefined : normalizeMerchantBusinessCardIntroImageEffect(next.effect);
  if (!image || hasIntroVideo(next.videoUrl)) return { effect: effect === undefined ? undefined : "none", durationMs: undefined };
  const trusted = previous && !hasIntroVideo(previous.videoUrl) && introMediaUrl(previous.imageUrl) === image ? previous : null;
  const priorEffect = trusted?.effect === undefined ? undefined : normalizeMerchantBusinessCardIntroImageEffect(trusted.effect);
  const priorDuration = priorEffect && priorEffect !== "none" ? normalizeMerchantBusinessCardIntroImageEffectDurationMs(trusted?.durationMs) : undefined;
  const canEditStoredPair = MERCHANT_BUSINESS_CARD_INTRO_RICH_WRITES_ENABLED ||
    (!isMerchantBusinessCardRichIntroImageEffect(effect) && !isMerchantBusinessCardRichIntroImageEffect(priorEffect));
  const allowExpandedEdit = MERCHANT_BUSINESS_CARD_INTRO_EXPANDED_WRITES_ENABLED && explicitExpandedEdit && !preserveOnly && canEditStoredPair;
  // An old browser may turn an unfamiliar ID into `none` or omit a long preset.
  // Keep the entire trusted pair on the same image, including while rolled back.
  if (!allowExpandedEdit && (isMerchantBusinessCardExpandedIntroImageEffect(priorEffect) ||
      (priorDuration ?? 0) > MERCHANT_BUSINESS_CARD_INTRO_LEGACY_MAX_DURATION_MS)) {
    return { effect: priorEffect, durationMs: priorDuration };
  }
  if (!allowExpandedEdit && isMerchantBusinessCardExpandedIntroImageEffect(effect)) {
    return { effect: priorEffect ?? "none", durationMs: priorDuration };
  }
  const requested = normalizeMerchantBusinessCardIntroImageEffectDurationMs(next.durationMs);
  const durationMs = preserveOnly || (!allowExpandedEdit && (requested ?? 0) > MERCHANT_BUSINESS_CARD_INTRO_LEGACY_MAX_DURATION_MS)
    ? undefined : requested;
  return {
    effect,
    durationMs: resolveMerchantBusinessCardIntroImageEffectDurationForWrite({ ...next, effect, durationMs }, trusted),
  };
}

/**
 * Supply previous only from an already-authorized record for the same card.
 * Callers normalize asset URLs at their boundary before comparing them here.
 */
export function resolveMerchantBusinessCardIntroImageEffectDurationForWrite(
  next: IntroImageEffectWrite,
  previous?: IntroImageEffectWrite | null,
): number | undefined {
  const imageUrl = introMediaUrl(next.imageUrl);
  const effect = normalizeMerchantBusinessCardIntroImageEffect(next.effect);
  if (!imageUrl || hasIntroVideo(next.videoUrl) || effect === "none") return undefined;
  if (MERCHANT_BUSINESS_CARD_INTRO_EFFECT_WRITES_ENABLED) {
    const requested = normalizeMerchantBusinessCardIntroImageEffectDurationMs(next.durationMs);
    if (requested !== undefined) return requested;
  }
  // Missing values are valid legacy edits, not a request to reset the setting.
  if (!previous || hasIntroVideo(previous.videoUrl) || introMediaUrl(previous.imageUrl) !== imageUrl ||
      normalizeMerchantBusinessCardIntroImageEffect(previous.effect) !== effect) return undefined;
  return normalizeMerchantBusinessCardIntroImageEffectDurationMs(previous.durationMs);
}

const DURATION_CSS = MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS.map(
  (ms) => `  .faolla-card-intro-img[data-intro-effect-duration-ms="${ms}"], .faolla-card-intro-decoration[data-intro-effect-duration-ms="${ms}"] { --faolla-card-intro-duration: ${ms}ms; }`,
).join("\n");

function renderEffectCss(animations: readonly (typeof MERCHANT_BUSINESS_CARD_INTRO_ANIMATIONS)[number][]) {
  return `@media (prefers-reduced-motion: no-preference) {\n${DURATION_CSS}\n${animations.map((animation) => {
    const { id, animationName, easing, keyframes } = animation;
    const fallbackMs = LEGACY_DURATION_MS[id] ?? MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS;
    const imageCss = `  .faolla-card-intro-img[data-intro-image-effect="${id}"] { animation: ${animationName} var(--faolla-card-intro-duration, ${fallbackMs}ms) ${easing} both; }\n  ${keyframes}`;
    const layers = "decoration" in animation ? animation.decoration : undefined;
    if (!layers?.length) return imageCss;
    const overlay = `.faolla-card-intro-decoration[data-intro-image-effect="${id}"]`;
    return `${imageCss}\n  ${overlay} { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }\n${
      layers.slice(0, 2).map((layer, index) => {
        const name = `${animationName}-decoration-${index + 1}`;
        return `  ${overlay}::${index === 0 ? "before" : "after"} { content: ""; position: absolute; inset: 0; z-index: 2; opacity: 0; background: ${layer.background};${
          layer.size ? ` background-size: ${layer.size};` : ""
        } mix-blend-mode: ${layer.blendMode ?? "screen"}; animation: ${name} var(--faolla-card-intro-duration, ${fallbackMs}ms) ${layer.easing ?? easing} both; }\n  @keyframes ${name} { ${layer.frames} }`;
      }).join("\n")}`;
  }).join("\n")}\n}`;
}

// Test the whole allowlist, but send only the selected definition to a visitor.
// Card-supplied values only select an entry; they never enter CSS syntax.
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS = /* @__PURE__ */ renderEffectCss(MERCHANT_BUSINESS_CARD_INTRO_ANIMATIONS);

export function merchantBusinessCardIntroImageEffectCss(effect: MerchantBusinessCardIntroImageEffect) {
  const animation = MERCHANT_BUSINESS_CARD_INTRO_ANIMATIONS.find(({ id }) => id === effect);
  return animation ? renderEffectCss([animation]) : "";
}
