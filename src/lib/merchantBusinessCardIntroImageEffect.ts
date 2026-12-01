export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS = [
  { value: "none", label: "直接显示" },
  { value: "fade", label: "淡入" },
  { value: "rise", label: "向上浮入" },
  { value: "zoom", label: "轻微推近" },
  { value: "slide", label: "横向滑入" },
  { value: "wipe", label: "幕布揭开" },
] as const;

export type MerchantBusinessCardIntroImageEffect =
  (typeof MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS)[number]["value"];

export function normalizeMerchantBusinessCardIntroImageEffect(value: unknown): MerchantBusinessCardIntroImageEffect {
  return MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_OPTIONS.find((option) => option.value === value)?.value ?? "none";
}

export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS = [500, 1000, 1500, 2000, 2500, 3000] as const;
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DEFAULT_DURATION_MS = 1000;
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_MIN_FULLY_VISIBLE_MS = 500;
// This writer requires the previously published compatibility reader as rollback.
export const MERCHANT_BUSINESS_CARD_INTRO_EFFECT_WRITES_ENABLED = true;

export function normalizeMerchantBusinessCardIntroImageEffectDurationMs(value: unknown): number | undefined {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && /^[1-9][0-9]{2,3}$/.test(value) ? Number(value) : undefined;
  return MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS.find((duration) => duration === parsed);
}

type IntroImageEffectWrite = {
  imageUrl?: unknown;
  videoUrl?: unknown;
  effect?: unknown;
  durationMs?: unknown;
};

function introMediaUrl(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function hasIntroVideo(value: unknown) {
  return value !== undefined && value !== null && (typeof value !== "string" || value.trim() !== "");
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

// Same bounded, one-shot entry motion in both public renderers and the editor.
// Only compile-time presets enter CSS; no card-supplied values reach CSS syntax.
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS = `
@media (prefers-reduced-motion: no-preference) {
${MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_DURATIONS_MS.map(
  (ms) => `  .faolla-card-intro-img[data-intro-effect-duration-ms="${ms}"] { --faolla-card-intro-duration: ${ms}ms; }`,
).join("\n")}
  .faolla-card-intro-img[data-intro-image-effect="fade"] { animation: faolla-card-intro-fade var(--faolla-card-intro-duration, 480ms) ease-out both; }
  .faolla-card-intro-img[data-intro-image-effect="rise"] { animation: faolla-card-intro-rise var(--faolla-card-intro-duration, 520ms) cubic-bezier(.18,.72,.23,1) both; }
  .faolla-card-intro-img[data-intro-image-effect="zoom"] { animation: faolla-card-intro-zoom var(--faolla-card-intro-duration, 560ms) ease-out both; }
  .faolla-card-intro-img[data-intro-image-effect="slide"] { animation: faolla-card-intro-slide var(--faolla-card-intro-duration, 510ms) cubic-bezier(.18,.72,.23,1) both; }
  .faolla-card-intro-img[data-intro-image-effect="wipe"] { animation: faolla-card-intro-wipe var(--faolla-card-intro-duration, 560ms) cubic-bezier(.25,.7,.25,1) both; }
  @keyframes faolla-card-intro-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes faolla-card-intro-rise { from { opacity: 0; transform: translateY(min(8%, 56px)); } to { opacity: 1; transform: none; } }
  @keyframes faolla-card-intro-zoom { from { opacity: .32; transform: scale(.9); } to { opacity: 1; transform: none; } }
  @keyframes faolla-card-intro-slide { from { opacity: 0; transform: translateX(min(14%, 100px)); } to { opacity: 1; transform: none; } }
  @keyframes faolla-card-intro-wipe { from { clip-path: inset(0 100% 0 0); opacity: .7; } to { clip-path: inset(0); opacity: 1; } }
}
`;
