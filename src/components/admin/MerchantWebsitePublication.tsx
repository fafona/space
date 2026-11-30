"use client";

import { useEffect, useState } from "react";
import { MERCHANT_ID_REGEX } from "@/lib/merchantIdRules";

type Publication =
  | { state: "checking" | "unpublished" | "unavailable" }
  | { state: "published"; websiteUrl: string };

function readPublishedUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}

async function readPublication(siteId: string, signal: AbortSignal): Promise<Publication> {
  const response = await fetch(`/api/site-published?siteId=${encodeURIComponent(siteId)}&summary=1`, {
    cache: "no-store",
    signal,
  });
  const payload = await response.json() as { ok?: unknown; siteId?: unknown; websiteUrl?: unknown; error?: unknown } | null;
  if (response.status === 404 && payload?.error === "site_published_not_found") return { state: "unpublished" };
  const url = readPublishedUrl(payload?.websiteUrl);
  if (response.ok && payload?.ok === true && payload.siteId === siteId && url) return { state: "published", websiteUrl: url };
  return { state: "unavailable" };
}

const PUBLICATION_LABEL: Record<Publication["state"], string> = {
  checking: "正在核实",
  published: "已发布",
  unpublished: "未发布",
  unavailable: "暂无法核实",
};

const PUBLICATION_BADGE: Record<Publication["state"], string> = {
  checking: "bg-slate-100 text-slate-600",
  published: "bg-emerald-100 text-emerald-800",
  unpublished: "bg-slate-100 text-slate-700",
  unavailable: "bg-amber-100 text-amber-800",
};

const actionClass = "inline-flex min-h-9 items-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-600";

export default function MerchantWebsitePublication({ siteId, refreshKey }: { siteId?: string | null; refreshKey?: string | null }) {
  const normalizedSiteId = siteId?.trim() ?? "";
  if (!MERCHANT_ID_REGEX.test(normalizedSiteId)) return null;
  // Reset the scope synchronously: even the first render after switching
  // merchants or confirming a prefix must not display the prior site's URL.
  return <MerchantWebsitePublicationDetails key={JSON.stringify([normalizedSiteId, refreshKey])} siteId={normalizedSiteId} />;
}

function MerchantWebsitePublicationDetails({ siteId }: { siteId: string }) {
  const [publication, setPublication] = useState<Publication>({ state: "checking" });
  const [attempt, setAttempt] = useState(0);
  const [copyMessage, setCopyMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setPublication({ state: "unavailable" });
      controller.abort();
    }, 10_000);
    void readPublication(siteId, controller.signal).then(
      (result) => { if (active && !controller.signal.aborted) setPublication(result); },
      () => { if (active) setPublication({ state: "unavailable" }); },
    ).finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [siteId, attempt]);

  const refresh = () => {
    setCopyMessage("");
    setPublication({ state: "checking" });
    setAttempt((current) => current + 1);
  };

  const copyUrl = async () => {
    if (publication.state !== "published") return;
    try {
      await navigator.clipboard.writeText(publication.websiteUrl);
      setCopyMessage("网址已复制");
    } catch {
      setCopyMessage("复制失败，请手动复制网址");
    }
  };

  return (
    <section aria-label="官网发布状态" className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-slate-900">官网</span>
        <span role="status" className={`rounded-full px-2 py-1 text-xs font-semibold ${PUBLICATION_BADGE[publication.state]}`}>
          {PUBLICATION_LABEL[publication.state]}
        </span>
        {publication.state !== "checking" ? (
          <button type="button" onClick={refresh} className="min-h-8 rounded px-1.5 text-xs text-slate-600 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-sky-600">
            重新核实
          </button>
        ) : null}
      </div>
      {publication.state === "published" ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <code className="min-w-0 select-text break-all text-xs text-slate-700" data-no-translate="1" translate="no">{publication.websiteUrl}</code>
          <a className={actionClass} href={publication.websiteUrl} target="_blank" rel="noopener noreferrer">打开官网</a>
          <button type="button" className={actionClass} onClick={() => void copyUrl()}>复制网址</button>
          <span role="status" className="text-xs text-slate-600">{copyMessage}</span>
        </div>
      ) : publication.state === "unpublished" ? (
        <p className="mt-1 text-xs text-slate-600">可到「网站编辑」完成发布。</p>
      ) : null}
    </section>
  );
}
