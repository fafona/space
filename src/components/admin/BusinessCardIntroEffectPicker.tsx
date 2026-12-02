"use client";

import { useId, useRef, useState } from "react";
import {
  MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS,
  merchantBusinessCardIntroImageEffectCss,
  resolveMerchantBusinessCardIntroImageEffectDurationForPlayback,
  type MerchantBusinessCardIntroImageEffect,
} from "@/lib/merchantBusinessCardIntroImageEffect";

const PAGE_SIZE = 6;
// First-page recommendations deliberately come from different motion families.
// The write gate still applies, so a reader-only rollout keeps the old order.
const FEATURED_EFFECTS = [
  "none", "ember-lift", "spectrum-beam", "three-panel-shutter", "rgb-offset", "cube-corner",
] as const satisfies readonly MerchantBusinessCardIntroImageEffect[];
const featuredOrder = new Map<MerchantBusinessCardIntroImageEffect, number>(
  FEATURED_EFFECTS.map((effect, index) => [effect, index]),
);
const PALETTES = [
  "from-slate-950 via-blue-900 to-indigo-500",
  "from-indigo-950 via-violet-900 to-fuchsia-500",
  "from-sky-950 via-cyan-900 to-teal-400",
  "from-rose-950 via-pink-900 to-orange-400",
  "from-emerald-950 via-teal-900 to-lime-500",
  "from-orange-950 via-amber-900 to-yellow-400",
];

const catalog = [
  { value: "none" as const, label: "直接显示", groupId: "", groupLabel: "无动画", palette: PALETTES[0] },
  ...MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS.flatMap(({ id, label, options }, index) =>
    options.map((option) => ({
      ...option,
      groupId: id,
      groupLabel: label,
      palette: PALETTES[index % PALETTES.length],
    })),
  ),
];

type PickerProps = {
  value: MerchantBusinessCardIntroImageEffect;
  onChange: (effect: MerchantBusinessCardIntroImageEffect) => void;
  canSelect: (effect: MerchantBusinessCardIntroImageEffect) => boolean;
  disabled?: boolean;
  notice?: string;
  imageUrl: string;
  durationMs?: number;
};

function searchKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, "");
}

function EffectThumbnail({ src, effect, durationMs }: {
  src: string;
  effect: MerchantBusinessCardIntroImageEffect;
  durationMs?: number;
}) {
  const resolvedDurationMs = resolveMerchantBusinessCardIntroImageEffectDurationForPlayback(effect, durationMs);
  const startWhenReady = (image: HTMLImageElement | null) => {
    if (!image?.complete || !image.naturalWidth) return;
    image.dataset.introImageEffect = effect;
    const decoration = image.nextElementSibling;
    if (decoration instanceof HTMLElement) decoration.dataset.introImageEffect = effect;
  };

  return (
    <>
      <style>{merchantBusinessCardIntroImageEffectCss(effect)}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={startWhenReady}
        onLoad={(event) => startWhenReady(event.currentTarget)}
        src={src}
        alt=""
        className="faolla-card-intro-img relative h-full w-full object-contain"
        data-intro-effect-duration-ms={resolvedDurationMs}
      />
      <span
        aria-hidden="true"
        className="faolla-card-intro-decoration pointer-events-none absolute inset-0"
        data-intro-effect-duration-ms={resolvedDurationMs}
      />
    </>
  );
}

export function BusinessCardIntroEffectPicker({ value, onChange, canSelect, disabled, notice, imageUrl, durationMs }: PickerProps) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{ effect: MerchantBusinessCardIntroImageEffect; replay: number } | null>(null);

  const selectable = catalog.filter((option) => canSelect(option.value));
  const selectedLabel = catalog.find((option) => option.value === value)?.label ?? "直接显示";
  const normalizedQuery = searchKey(query);
  const results = selectable.filter((option) => (!category || option.groupId === category) &&
    (!normalizedQuery || searchKey(`${option.label} ${option.groupLabel} ${option.value}`).includes(normalizedQuery)));
  if (!category && !normalizedQuery) {
    results.sort((left, right) => (featuredOrder.get(left.value) ?? PAGE_SIZE) - (featuredOrder.get(right.value) ?? PAGE_SIZE));
  }
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const shownPage = Math.min(page, pageCount);
  const visible = results.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE);

  function closePanel() {
    setOpen(false);
    setPreview(null);
  }

  function goToPage(nextPage: number) {
    setPreview(null);
    setPage(Math.max(1, Math.min(nextPage, pageCount)));
  }

  return (
    <div
      className="mt-3"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open || disabled) return;
        event.preventDefault();
        event.stopPropagation();
        closePanel();
        triggerRef.current?.focus();
      }}
    >
      <div className="text-xs text-slate-600">开场图片特效</div>
      <button
        ref={triggerRef}
        type="button"
        className="mt-1 flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:border-cyan-600 focus-visible:outline-2 focus-visible:outline-cyan-700 disabled:opacity-50"
        aria-controls={open && !disabled ? panelId : undefined}
        aria-expanded={open && !disabled}
        disabled={disabled}
        onClick={() => open ? closePanel() : setOpen(true)}
      >
        <span className="font-medium">选择特效<span className="mx-2 text-slate-400" aria-hidden="true">·</span><span className="text-slate-950">{selectedLabel}</span></span>
        <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 ${open && !disabled ? "rotate-180" : ""}`} aria-hidden="true">
          <path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {notice ? <p className="mt-1 text-[11px] text-slate-500">{notice}</p> : null}
      {open && !disabled ? (
        <section id={panelId} aria-label="开场图片特效" className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0 text-xs font-medium text-slate-700">
              特效分类
              <select
                className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-700 sm:text-sm"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setPage(1);
                  setPreview(null);
                }}
              >
                <option value="">全部分类</option>
                {MERCHANT_BUSINESS_CARD_INTRO_IMAGE_EFFECT_GROUPS.filter(({ id }) => selectable.some((option) => option.groupId === id)).map(({ id, label }) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-xs font-medium text-slate-700">
              搜索特效
              <input
                className="mt-1 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-700 sm:text-sm"
                type="search"
                value={query}
                placeholder="输入名称"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                  setPreview(null);
                }}
              />
            </label>
          </div>
          {visible.length ? (
            <ul aria-label="本页特效" className="mt-2.5 grid grid-cols-2 content-start gap-2 md:grid-cols-3">
              {visible.map((option) => {
                const activePreview = preview?.effect === option.value;
                const selected = value === option.value;
                return (
                  <li
                    key={option.value}
                    className={`min-w-0 rounded-lg border bg-white p-1.5 ${selected ? "border-cyan-700 ring-1 ring-cyan-700" : "border-slate-200"}`}
                  >
                    <div className={`relative flex h-14 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br sm:h-16 ${option.palette}`} aria-hidden="true">
                      {activePreview && imageUrl ? (
                        <EffectThumbnail key={preview.replay} src={imageUrl} effect={option.value} durationMs={selected ? durationMs : undefined} />
                      ) : (
                        <svg viewBox="0 0 32 32" className="h-7 w-7 text-white/85" fill="none" aria-hidden="true">
                          {option.value === "none" ? (
                            <path d="M6 8h20v16H6zM9 21l5-5 3 3 3-4 3 6M22 11h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          ) : (
                            <path d="M15.5 4c1.2 7.3 2.8 9 10.5 10.5C18.3 16 16.7 17.7 15.5 25c-1.2-7.3-2.8-9-10.5-10.5C12.7 13 14.3 11.3 15.5 4ZM25 20v7m-3.5-3.5h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          )}
                        </svg>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 pt-0.5">
                      <button
                        type="button"
                        data-intro-effect-option={option.value}
                        aria-pressed={selected}
                        className="min-h-8 rounded px-1 text-left text-xs font-semibold leading-tight text-slate-950 hover:text-cyan-800 focus-visible:outline-2 focus-visible:outline-cyan-700 sm:text-sm"
                        onClick={() => {
                          setPreview(null);
                          onChange(option.value);
                        }}
                      >
                        {option.label}
                      </button>
                      {option.value !== "none" && imageUrl ? (
                        <button
                          type="button"
                          aria-label={`预览：${option.label}`}
                          className="min-h-8 shrink-0 rounded px-1.5 text-xs font-medium text-cyan-900 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-700"
                          onClick={() => setPreview((current) => ({ effect: option.value, replay: (current?.replay ?? 0) + 1 }))}
                        >
                          {activePreview ? "重播" : "预览"}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="my-2.5 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">没有匹配的特效，试试其他名称或切换分类。</p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200 pt-2.5 text-xs">
            <button type="button" className="min-h-9 rounded-md border border-slate-300 bg-white px-2.5 font-medium text-slate-800 enabled:hover:border-cyan-600 focus-visible:outline-2 focus-visible:outline-cyan-700 disabled:opacity-40" disabled={shownPage <= 1} onClick={() => goToPage(shownPage - 1)}>上一页</button>
            <span role="status" className="text-center text-slate-600">第 {shownPage} / {pageCount} 页 · {results.length} 项</span>
            <button type="button" className="min-h-9 rounded-md border border-slate-300 bg-white px-2.5 font-medium text-slate-800 enabled:hover:border-cyan-600 focus-visible:outline-2 focus-visible:outline-cyan-700 disabled:opacity-40" disabled={shownPage >= pageCount} onClick={() => goToPage(shownPage + 1)}>下一页</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
