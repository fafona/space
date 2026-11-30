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

// Same bounded, one-shot entry motion in both public renderers and the editor.
// Keep this stylesheet static: card-supplied values never enter CSS syntax.
export const MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_CSS = `
@media (prefers-reduced-motion: no-preference) {
  .faolla-card-intro-img[data-intro-image-effect="fade"] { animation: faolla-card-intro-fade 480ms ease-out both; }
  .faolla-card-intro-img[data-intro-image-effect="rise"] { animation: faolla-card-intro-rise 520ms cubic-bezier(.18,.72,.23,1) both; }
  .faolla-card-intro-img[data-intro-image-effect="zoom"] { animation: faolla-card-intro-zoom 560ms ease-out both; }
  .faolla-card-intro-img[data-intro-image-effect="slide"] { animation: faolla-card-intro-slide 510ms cubic-bezier(.18,.72,.23,1) both; }
  .faolla-card-intro-img[data-intro-image-effect="wipe"] { animation: faolla-card-intro-wipe 560ms cubic-bezier(.25,.7,.25,1) both; }
  @keyframes faolla-card-intro-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes faolla-card-intro-rise { from { opacity: 0; transform: translateY(min(8%, 56px)); } to { opacity: 1; transform: none; } }
  @keyframes faolla-card-intro-zoom { from { opacity: .32; transform: scale(.9); } to { opacity: 1; transform: none; } }
  @keyframes faolla-card-intro-slide { from { opacity: 0; transform: translateX(min(14%, 100px)); } to { opacity: 1; transform: none; } }
  @keyframes faolla-card-intro-wipe { from { clip-path: inset(0 100% 0 0); opacity: .7; } to { clip-path: inset(0); opacity: 1; } }
}
`;
