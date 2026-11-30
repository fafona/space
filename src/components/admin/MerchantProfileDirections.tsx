import React from "react";
import type { SiteLocation } from "@/data/platformControlStore";

type MerchantProfileDirectionsProps = {
  savedAddress?: string | null;
  savedLocation?: Partial<SiteLocation> | null;
};

function normalizePart(value?: string | null) {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

export function buildSavedMerchantDirectionsUrl({ savedAddress, savedLocation }: MerchantProfileDirectionsProps) {
  const address = normalizePart(savedAddress);
  if (!/[\p{L}\p{N}]/u.test(address) || /^(?:n\/a|未設定|未设置|暂无)$/i.test(address)) return null;

  const country = normalizePart(savedLocation?.country) || normalizePart(savedLocation?.countryCode);
  const parts = [address, savedLocation?.city, savedLocation?.province, country];
  const unique = new Map<string, string>();
  for (const part of parts) {
    const label = normalizePart(part);
    const key = label.toLowerCase();
    if (label && !unique.has(key)) unique.set(key, label);
  }

  // Google's cross-device Maps URL, not the metered Directions API. The
  // destination is all we send; Google can ask for the starting point.
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", [...unique.values()].join(", "));
  return url.href.length <= 2048 ? url.href : null;
}

export default function MerchantProfileDirections(props: MerchantProfileDirectionsProps) {
  const href = buildSavedMerchantDirectionsUrl(props);
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title="按已保存地址打开 Google 地图"
      className="inline-flex min-h-8 w-fit items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
    >
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 21s-6-4.5-6-11a6 6 0 0 1 12 0c0 6.5-6 11-6 11Z" />
        <circle cx="12" cy="10" r="2" />
      </svg>
      地图导航
    </a>
  );
}
