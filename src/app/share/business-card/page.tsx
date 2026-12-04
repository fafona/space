import type { Metadata } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import type { CSSProperties } from "react";
import ServiceMaintenancePage from "@/components/ServiceMaintenancePage";
import PollBlock from "@/components/blocks/PollBlock";
import { SignedPublicTrafficProvider } from "@/components/PublicTrafficProvider";
import { signTrafficResource, trafficEnabled } from "@/lib/accountTraffic.server";
import { resolvePersonalCardTraffic } from "@/lib/accountTrafficCard.server";
import { trafficResourceKey, type TrafficResource } from "@/lib/accountTraffic";
import BusinessCardMediaExperience from "@/components/business-card/BusinessCardMediaExperience";
import {
  buildMerchantBusinessCardContactDownloadUrl,
  buildMerchantBusinessCardLegacyContactDownloadUrl,
  buildMerchantBusinessCardShareDescription,
  buildMerchantBusinessCardShareTitle,
  buildMerchantBusinessCardShareUrl,
  mergeMerchantBusinessCardSharePollFallback,
  normalizeMerchantBusinessCardShareKey,
  readMerchantBusinessCardShareKey,
  resolveMerchantBusinessCardSharePayload,
  type MerchantBusinessCardSharePayload,
} from "@/lib/merchantBusinessCardShare";
import { normalizeMerchantBusinessCardContactSectionOrder } from "@/lib/merchantBusinessCards";
import { collectPublishedPollBlocks, findPublishedPollConfig } from "@/lib/merchantPolls";
import {
  loadCurrentMerchantSnapshotSiteBySiteId,
  loadPublishedMerchantServiceStateByTargetUrl,
} from "@/lib/publishedMerchantService";
import { fetchPublishedSiteBlocksFromSupabase } from "@/lib/publishedSiteData";
import { resolveConfiguredPublicOriginFromHeaders } from "@/lib/requestOrigin";

type ShareBusinessCardPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function looksLikeMobileRequest(requestHeaders: Headers) {
  const userAgent = requestHeaders.get("user-agent")?.trim() || "";
  return /android|iphone|ipad|ipod|mobile|micromessenger|wechat/i.test(userAgent);
}

async function loadSharePageContactPresentation(
  payload: MerchantBusinessCardSharePayload,
  shareKey: string,
  origin: string,
) {
  const ownerId = payload.ownerMerchantId;
  const needsOwnedSnapshot = Boolean(
    ownerId && shareKey &&
      (payload.showContactPoll === undefined ||
        payload.showContactSaveButton === undefined ||
        payload.showContactWebsiteButton === undefined),
  );
  const [snapshotSite, storedPollPayload] = await Promise.all([
    needsOwnedSnapshot
      ? loadCurrentMerchantSnapshotSiteBySiteId(ownerId).catch(() => null)
      : Promise.resolve(null),
    payload.showContactPoll && payload.contactPagePollId && ownerId
      ? fetchPublishedSiteBlocksFromSupabase(ownerId).catch(() => null)
      : Promise.resolve(null),
  ]);
  // Only an authoritative keyed payload can borrow its own card's fields.
  // Never publish the inferred presentation back to the public manifest.
  const snapshotCard = shareKey && ownerId && snapshotSite?.id === ownerId
    ? snapshotSite.businessCards?.find((card) =>
        normalizeMerchantBusinessCardShareKey(card.shareKey) === shareKey,
      )
    : undefined;
  const presentation = snapshotCard
    ? mergeMerchantBusinessCardSharePollFallback(payload, {
        name: payload.name,
        targetUrl: payload.targetUrl,
        showContactPoll: snapshotCard.showContactPoll,
        contactPagePollId: snapshotCard.contactPagePollId,
        contactPagePollBlockId: snapshotCard.contactPagePollBlockId,
        contactPageSectionOrder: snapshotCard.contactPageSectionOrder,
        showContactSaveButton: snapshotCard.showContactSaveButton,
        showContactWebsiteButton: snapshotCard.showContactWebsiteButton,
      }, origin) ?? payload
    : payload;
  const publishedPollPayload =
    payload.showContactPoll === undefined && presentation.showContactPoll && presentation.contactPagePollId && ownerId
      ? await fetchPublishedSiteBlocksFromSupabase(ownerId).catch(() => null)
      : storedPollPayload;
  return { presentation, publishedPollPayload, snapshotSite };
}

function renderCopyableContactValue(value: string, label?: string) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      {label ? <span className="max-w-[55%] shrink-0 wrap-anywhere">{label}:</span> : null}
      <button
        type="button"
        className="min-w-0 cursor-pointer select-none truncate text-start focus-visible:outline focus-visible:outline-blue-500"
        style={{ WebkitTouchCallout: "none" }}
        title={value}
        data-contact-copy={value}
      >
        {value}
      </button>
    </div>
  );
}

function renderContactImage(
  payload: Pick<MerchantBusinessCardSharePayload, "detailImageUrl" | "detailImageHeight" | "detailImageX" | "detailImageY" | "detailImageScale">,
  title: string,
) {
  if (!payload.detailImageUrl) return null;
  const fitImageWidthOnMobile = (payload.detailImageX ?? 0) === 0 &&
    (payload.detailImageY ?? 0) === 0 && (payload.detailImageScale ?? 1) === 1;
  const mobileHeight = fitImageWidthOnMobile ? "[@media(max-width:520px)]:h-auto" : "";
  const fixedHeight = payload.detailImageHeight ? `${payload.detailImageHeight}px` : undefined;
  return (
    <div
      className={`overflow-hidden rounded-[28px] border border-slate-200 bg-slate-50 shadow-[0_16px_42px_rgba(15,23,42,.08)] ${fixedHeight ? "h-[var(--contact-image-height)]" : ""} ${mobileHeight}`}
      style={fixedHeight ? { "--contact-image-height": fixedHeight } as CSSProperties : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={payload.detailImageUrl}
        alt={title}
        className={`block w-full object-contain ${fixedHeight ? "h-full" : "h-auto"} ${mobileHeight}`}
      />
    </div>
  );
}

function renderContactSummary(payload: NonNullable<Awaited<ReturnType<typeof resolveMerchantBusinessCardSharePayload>>>) {
  const primaryRows = [
    { text: payload.contact?.title },
    { text: payload.contact?.displayName },
    { text: payload.contact?.phone, copy: true },
    { text: payload.contact?.phones?.filter(Boolean).join(" / "), copy: true },
    { text: payload.contact?.email, copy: true },
    { text: payload.contact?.address, copy: true },
  ].filter(({ text }) => Boolean(text));
  const invoiceRows = [
    payload.contact?.invoiceName ? `开票名称: ${payload.contact.invoiceName}` : "",
    payload.contact?.invoiceTaxNumber ? `税号: ${payload.contact.invoiceTaxNumber}` : "",
    payload.contact?.invoiceAddress ? `开票地址: ${payload.contact.invoiceAddress}` : "",
  ].filter(Boolean);
  const extraRows = (payload.contact?.note || "")
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean)
    .map((text) => {
      const field = text.match(/^(电话|工作\d*|邮箱|地址|微信|WhatsApp|Twitter|微博|Telegram|LinkedIn|Discord|Facebook|Instagram|TikTok|抖音|小红书)\s*[:：]\s*(.+)$/iu);
      return { text, label: field?.[1], value: field?.[2] };
    });
  const customRows = (payload.contact?.customLinks ?? [])
    .map((item, index) => {
      const label = String(item.label || `自定义${index + 1}`).trim();
      const value = String(item.displayText || item.url || "").trim();
      return { text: value ? `${label}: ${value}` : "", value, label };
    })
    .filter(({ text }) => Boolean(text));
  const mergedExtraRows = [...invoiceRows.map((text) => ({ text, value: undefined, label: undefined })), ...extraRows, ...customRows]
    .filter(({ text }, index, rows) => rows.findIndex((row) => row.text === text) === index);

  if (primaryRows.length === 0 && mergedExtraRows.length === 0) return null;

  return (
    <div
      className="mt-5 rounded-[28px] border border-slate-200 bg-slate-50 p-6 shadow-[0_16px_42px_rgba(15,23,42,.08)]"
      data-no-translate="1"
      translate="no"
    >
      <Script src="/contact-card-assets/value-copy.v1.js" strategy="afterInteractive" />
      <div className="space-y-4 text-slate-800">
        {primaryRows.map((row, index) => (
          <div
            key={`${index}-${row.text}`}
            className={index < 2 ? "text-[15px] font-medium leading-7 text-slate-900" : "text-sm leading-7 text-slate-700"}
          >
            {row.copy && row.text ? renderCopyableContactValue(row.text) : row.text}
          </div>
        ))}

        {mergedExtraRows.length > 0 ? (
          <div className="grid gap-x-6 gap-y-2 pt-1 text-sm leading-7 text-slate-700 sm:grid-cols-2">
            {mergedExtraRows.map(({ text, value, label }) => (
              <div key={text} className="min-w-0">{value ? renderCopyableContactValue(value, label) : text}</div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export async function generateMetadata({ searchParams }: ShareBusinessCardPageProps): Promise<Metadata> {
  const requestHeaders = await headers();
  const origin = resolveConfiguredPublicOriginFromHeaders(requestHeaders);
  const resolvedSearchParams = await searchParams;
  const payload = await resolveMerchantBusinessCardSharePayload(resolvedSearchParams, origin);
  const serviceState = payload
    ? await loadPublishedMerchantServiceStateByTargetUrl(payload.targetUrl).catch(() => null)
    : null;
  const metadataBase = origin ? new URL(origin) : undefined;

  if (!payload) {
    return {
      metadataBase,
      title: "商户名片",
      description: "名片链接无效",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  if (serviceState?.maintenance) {
    return {
      metadataBase,
      title: `${payload.name || "FAOLLA CARD"} | 服务维护中`,
      description: "该商户服务当前维护中，请联系官方服务支持。",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const title = buildMerchantBusinessCardShareTitle(payload.name);
  const description = buildMerchantBusinessCardShareDescription(payload.name, payload.targetUrl);
  const shareKey = readMerchantBusinessCardShareKey(resolvedSearchParams);
  const shareUrl = buildMerchantBusinessCardShareUrl({
    origin,
    shareKey,
    imageUrl: payload.imageUrl,
    detailImageUrl: payload.detailImageUrl,
    introVideoUrl: payload.introVideoUrl,
    introPosterUrl: payload.introPosterUrl,
    introVideoMuted: payload.introVideoMuted,
    introImageUrl: payload.introImageUrl,
    introImageDurationSeconds: payload.introImageDurationSeconds,
    introImageEffect: payload.introImageEffect,
    introImageEffectDurationMs: payload.introImageEffectDurationMs,
    introMusicUrl: payload.introMusicUrl,
    backgroundMusicUrl: payload.backgroundMusicUrl,
    targetUrl: payload.targetUrl,
    name: payload.name,
    contact: payload.contact,
  });

  return {
    metadataBase,
    title,
    description,
    alternates: shareUrl
      ? {
          canonical: shareUrl,
        }
      : undefined,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      type: "website",
      siteName: "Faolla",
      title,
      description,
      url: shareUrl || undefined,
      ...(payload.imageUrl
        ? {
            images: [
              {
                url: payload.imageUrl,
                alt: title,
                secureUrl: payload.imageUrl,
                width: payload.imageWidth,
                height: payload.imageHeight,
                type: "image/png",
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(payload.imageUrl ? { images: [payload.imageUrl] } : {}),
    },
  };
}

export default async function ShareBusinessCardPage({ searchParams }: ShareBusinessCardPageProps) {
  const requestHeaders = await headers();
  const origin = resolveConfiguredPublicOriginFromHeaders(requestHeaders);
  const resolvedSearchParams = await searchParams;
  const shareKey = readMerchantBusinessCardShareKey(resolvedSearchParams);
  const payload = await resolveMerchantBusinessCardSharePayload(resolvedSearchParams, origin);
  const isMobileRequest = looksLikeMobileRequest(requestHeaders);

  if (!payload) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f7efe3] px-6 py-12 text-slate-900">
        <section className="w-full max-w-lg rounded-[28px] border border-slate-200 bg-white px-8 py-10 shadow-[0_20px_60px_rgba(15,23,42,.08)]">
          <div className="text-lg font-semibold">链接无效</div>
          <p className="mt-3 text-sm leading-6 text-slate-600">这张联系卡缺少有效信息，暂时无法打开。</p>
        </section>
      </main>
    );
  }

  const [serviceState, { presentation, publishedPollPayload, snapshotSite }] = await Promise.all([
    loadPublishedMerchantServiceStateByTargetUrl(payload.targetUrl).catch(() => null),
    loadSharePageContactPresentation(payload, shareKey, origin),
  ]);
  if (serviceState?.maintenance) {
    return (
      <ServiceMaintenancePage
        title="联系卡维护中"
        merchantName={payload.name || serviceState.merchantName}
        reason={serviceState.reason}
      />
    );
  }

  const title = buildMerchantBusinessCardShareTitle(payload.name);
  const showContactSaveButton = presentation.showContactSaveButton ?? true;
  const showContactWebsiteButton = presentation.showContactWebsiteButton ?? true;
  const contactUrl =
    (shareKey
      ? buildMerchantBusinessCardContactDownloadUrl({
          origin,
          shareKey,
          targetUrl: payload.targetUrl,
        })
      : "") ||
    buildMerchantBusinessCardLegacyContactDownloadUrl({
      origin,
      name: payload.name,
      imageUrl: payload.imageUrl,
      detailImageUrl: payload.detailImageUrl,
      targetUrl: payload.targetUrl,
      contact: payload.contact,
    });
  const contactSections = normalizeMerchantBusinessCardContactSectionOrder(presentation.contactPageSectionOrder);
  const contactImageSection = renderContactImage(payload, title);
  const contactSummarySection = renderContactSummary(payload);
  const selectedPollMatch =
    presentation.showContactPoll && presentation.contactPagePollId && publishedPollPayload?.blocks
      ? findPublishedPollConfig(
          publishedPollPayload.blocks,
          presentation.contactPagePollId,
          presentation.contactPagePollBlockId,
        )
      : null;
  const selectedPollBlock = selectedPollMatch
    ? collectPublishedPollBlocks(publishedPollPayload?.blocks ?? []).find(
        (block) => block.id === selectedPollMatch.blockId,
      ) ?? null
    : null;
  const contactPollSection = selectedPollBlock && payload.ownerMerchantId ? (
    <div className="min-w-0 max-w-full overflow-x-hidden">
      <PollBlock
        {...selectedPollBlock.props}
        runtimeSiteId={payload.ownerMerchantId}
        runtimeBlockId={selectedPollBlock.id}
        runtimeSource="contact_card"
        interactive
      />
    </div>
  ) : null;
  const contactSectionMap = {
    image: contactImageSection,
    contacts: contactSummarySection,
    coupons: null,
    poll: contactPollSection,
  };
  const orderedContactSections = contactSections
    .map((sectionKey) => ({ sectionKey, section: contactSectionMap[sectionKey] }))
    .filter((item) => item.section);

  // Analytics needs a stored ownership binding, never a card ID from query data.
  // This extra read is entirely disabled until granular analytics is enabled.
  const trafficSite = trafficEnabled() && payload.ownerMerchantId && shareKey
    ? snapshotSite ?? await loadCurrentMerchantSnapshotSiteBySiteId(payload.ownerMerchantId).catch(() => null)
    : null;
  const trafficCard = trafficSite?.businessCards?.find((card) => normalizeMerchantBusinessCardShareKey(card.shareKey) === shareKey);
  const trafficResources: TrafficResource[] = trafficSite && trafficCard
    ? [{ siteId: trafficSite.id, module: "card", objectId: trafficCard.id, label: trafficCard.name }]
    : [];
  const personalTraffic = trafficResources.length ? null : await resolvePersonalCardTraffic(payload.ownerMerchantId, shareKey);
  if (personalTraffic) trafficResources.push({ siteId: personalTraffic.siteId, module: "card", objectId: personalTraffic.cardId, label: personalTraffic.name });
  if (trafficSite && trafficCard && selectedPollMatch && selectedPollBlock) {
    trafficResources.push({ siteId: trafficSite.id, module: "poll", objectId: `${selectedPollBlock.id}/${selectedPollMatch.config.pollId}`, label: selectedPollMatch.config.heading });
  }
  const trafficTokens = trafficResources.map((resource) => ({ key: trafficResourceKey(resource.module, resource.objectId), token: signTrafficResource(resource) }));

  return (
    <SignedPublicTrafficProvider key={trafficCard?.id ?? personalTraffic?.cardId ?? shareKey} tokens={trafficTokens} cardId={trafficCard?.id ?? personalTraffic?.cardId ?? ""}>
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(255,255,255,.96),_rgba(247,239,227,1)_58%,_rgba(229,218,200,1))] px-5 pb-6 pt-0 text-slate-900 sm:px-6 sm:pb-10 sm:pt-4">
      <BusinessCardMediaExperience
        introVideoUrl={payload.introVideoUrl}
        introPosterUrl={payload.introPosterUrl}
        introVideoMuted={payload.introVideoMuted}
        introImageUrl={payload.introImageUrl}
        introImageDurationSeconds={payload.introImageDurationSeconds}
        introImageEffect={payload.introImageEffect}
        introImageEffectDurationMs={payload.introImageEffectDurationMs}
        introMusicUrl={payload.introMusicUrl}
        backgroundMusicUrl={payload.backgroundMusicUrl}
      />
      <section className="mx-auto w-full max-w-xl rounded-[32px] border border-white/70 bg-white/90 p-5 shadow-[0_28px_90px_rgba(15,23,42,.12)] backdrop-blur sm:p-6">
        <div className="mb-4">
          <div className="text-xs font-medium uppercase tracking-[0.24em] text-slate-400">FAOLLA CARD</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900" data-no-translate={payload.name ? "1" : undefined} translate={payload.name ? "no" : undefined}>
            {payload.name || title}
          </h1>
        </div>

        {orderedContactSections.map(({ sectionKey, section }, index) => (
          <div key={sectionKey} className={index > 0 ? "mt-5" : ""}>
            {section}
          </div>
        ))}

        {(showContactSaveButton && contactUrl) || showContactWebsiteButton ? (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            {showContactSaveButton && contactUrl ? (
              <a
                href={contactUrl}
                data-traffic-action="contact_download_click"
                className="flex-1 rounded-full bg-slate-900 px-5 py-3 text-center text-base font-semibold text-white transition hover:bg-slate-700"
              >
                一键保存到通讯录
              </a>
            ) : null}
            {showContactWebsiteButton ? (
              <a
                href={payload.contact?.websiteUrl || payload.targetUrl}
                data-traffic-action="website_click"
                className="rounded-full border border-slate-300 bg-white px-5 py-3 text-center text-base font-medium text-slate-900 transition hover:bg-slate-50"
              >
                进入官网
              </a>
            ) : null}
          </div>
        ) : null}

        {isMobileRequest && showContactSaveButton && contactUrl ? (
          <div className="mt-3 text-xs leading-6 text-slate-500">
            如果微信提示无法直接打开，请选择“用其他应用打开”，再优先使用通讯录或联系人应用处理。
          </div>
        ) : null}
      </section>
    </main>
    </SignedPublicTrafficProvider>
  );
}
