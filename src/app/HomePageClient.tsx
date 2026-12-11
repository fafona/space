"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import BlockRenderer from "@/components/blocks/BlockRenderer";
import { getBackgroundStyle } from "@/components/blocks/backgroundStyle";
import FaollaPullRefreshIndicator from "@/components/FaollaPullRefreshIndicator";
import { FaollaCookieConsentNotice } from "@/components/FaollaCookieConsentBanner";
import FrontendAuthEntry from "@/components/FrontendAuthEntry";
import { useI18n } from "@/components/I18nProvider";
import LoadingProgressScreen from "@/components/LoadingProgressScreen";
import { homeBlocks, type Block } from "@/data/homeBlocks";
import { loadPlatformState, subscribePlatformState } from "@/data/platformControlStore";
import { MOBILE_BREAKPOINT } from "@/lib/deviceViewport";
import { normalizeDomainPrefix } from "@/lib/merchantIdentity";
import { cloneBlocks, getPagePlanConfigFromBlocks } from "@/lib/pagePlans";
import { resolvePublishedSiteByPrefix } from "@/lib/publishedSiteLookup";
import { extractMerchantPrefixFromHost, resolveRuntimePortalBaseDomain } from "@/lib/siteRouting";
import { useHydrated } from "@/lib/useHydrated";
import { useMobileHorizontalScrollLock } from "@/lib/useMobileHorizontalScrollLock";
import usePullToRefresh from "@/lib/usePullToRefresh";

const DeferredSitePageClient = dynamic(() => import("@/app/site/[siteId]/SitePageClient"), {
  loading: () => <LoadingProgressScreen />,
});

const ANDROID_APP_DOWNLOAD_HREF = "/downloads/faolla-android-52.apk";

function readViewportWidth() {
  if (typeof window === "undefined") return 0;
  const visualViewportWidth = window.visualViewport?.width;
  if (typeof visualViewportWidth === "number" && Number.isFinite(visualViewportWidth) && visualViewportWidth > 0) {
    return visualViewportWidth;
  }
  const documentWidth = document.documentElement?.clientWidth;
  if (typeof documentWidth === "number" && Number.isFinite(documentWidth) && documentWidth > 0) {
    return documentWidth;
  }
  return window.innerWidth;
}

function isStandaloneDisplayMode() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches || navigatorWithStandalone.standalone === true;
}

function shouldSuppressStandaloneLaunchRedirect() {
  if (typeof window === "undefined") return false;
  try {
    return (new URLSearchParams(window.location.search || "").get("appShell") ?? "").trim().toLowerCase() === "faolla";
  } catch {
    return false;
  }
}

function getDocumentScrollElement() {
  if (typeof document === "undefined") return null;
  return document.scrollingElement instanceof HTMLElement ? document.scrollingElement : document.documentElement;
}

function reloadCurrentDocumentAfterPull() {
  if (typeof window === "undefined") return Promise.resolve();
  return new Promise<void>((resolve) => {
    window.setTimeout(() => {
      window.location.reload();
      resolve();
    }, 160);
  });
}

function isOpenedBlockActive() {
  if (typeof document === "undefined") return false;
  return (
    document.documentElement.dataset.faollaOpenedBlock === "true" ||
    document.body.dataset.faollaOpenedBlock === "true"
  );
}

function getEmbeddedMobilePlanConfig(sourceBlocks: Block[]) {
  const carrier = sourceBlocks.find(
    (block) => !!(block?.props as { pagePlanConfigMobile?: unknown } | undefined)?.pagePlanConfigMobile,
  );
  const rawMobile = (carrier?.props as { pagePlanConfigMobile?: unknown } | undefined)?.pagePlanConfigMobile;
  if (!rawMobile) return null;
  const cloned = cloneBlocks(sourceBlocks);
  const carrierIndex = cloned.findIndex(
    (block) => !!(block?.props as { pagePlanConfigMobile?: unknown } | undefined)?.pagePlanConfigMobile,
  );
  if (carrierIndex >= 0) {
    cloned[carrierIndex] = {
      ...cloned[carrierIndex],
      props: {
        ...cloned[carrierIndex].props,
        pagePlanConfig: rawMobile as never,
      } as never,
    } as Block;
    delete (cloned[carrierIndex].props as { pagePlanConfigMobile?: unknown }).pagePlanConfigMobile;
  }
  return getPagePlanConfigFromBlocks(cloned);
}

function getInitialVisiblePageId(
  plan:
    | {
        activePageId?: string;
        pages?: Array<{ id: string }>;
      }
    | null
    | undefined,
) {
  const pages = Array.isArray(plan?.pages) ? plan.pages : [];
  if (typeof window !== "undefined") {
    try {
      const params = new URLSearchParams(window.location.search || "");
      const requestedPageId = (params.get("couponPageId") || params.get("pageId") || params.get("page") || "").trim();
      if (requestedPageId && pages.some((page) => page.id === requestedPageId)) return requestedPageId;
    } catch {
      // Fall back to the first public page when the URL cannot be parsed.
    }
  }
  const firstPage = pages.find((page) => page.id === "page-1") ?? pages[0];
  return firstPage?.id ?? "page-1";
}

type HomePageClientProps = {
  initialBlocks: Block[];
  initialIsMobileViewport?: boolean;
};

export default function HomePageClient({
  initialBlocks,
  initialIsMobileViewport = false,
}: HomePageClientProps) {
  const { locale } = useI18n();
  const hydrated = useHydrated();
  const [platformState, setPlatformState] = useState(() => loadPlatformState());
  const [isMobileViewport, setIsMobileViewport] = useState(initialIsMobileViewport);
  const suppressStandaloneLaunchRedirect = hydrated ? shouldSuppressStandaloneLaunchRedirect() : false;
  const standaloneSessionBooting = hydrated ? isStandaloneDisplayMode() && !suppressStandaloneLaunchRedirect : false;
  const [remoteHostLookup, setRemoteHostLookup] = useState<{ prefix: string; siteId: string }>({
    prefix: "",
    siteId: "",
  });
  const sourceBlocks = initialBlocks.length > 0 ? initialBlocks : homeBlocks;
  const desktopPlanConfig = getPagePlanConfigFromBlocks(sourceBlocks);
  const mobilePlanConfig = getEmbeddedMobilePlanConfig(sourceBlocks);
  const planConfig = isMobileViewport && mobilePlanConfig ? mobilePlanConfig : desktopPlanConfig;
  const activePlan = planConfig.plans.find((plan) => plan.id === planConfig.activePlanId) ?? planConfig.plans[0];
  const [currentPageId, setCurrentPageId] = useState<string>(getInitialVisiblePageId(activePlan));
  const resolvedPageId =
    activePlan?.pages?.some((page) => page.id === currentPageId) ? currentPageId : getInitialVisiblePageId(activePlan);

  useEffect(() => {
    return subscribePlatformState(() => {
      setPlatformState(loadPlatformState());
    });
  }, []);

  useEffect(() => {
    const syncViewport = () => {
      setIsMobileViewport(readViewportWidth() <= MOBILE_BREAKPOINT);
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.visualViewport?.addEventListener("resize", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.visualViewport?.removeEventListener("resize", syncViewport);
    };
  }, []);

  useMobileHorizontalScrollLock(isMobileViewport);

  useEffect(() => {
    if (!resolvedPageId) return;
    if (typeof window !== "undefined" && shouldSuppressStandaloneLaunchRedirect()) return;
    void import("@/lib/analytics").then(({ trackPageView }) => {
      trackPageView(`home:${resolvedPageId}`);
    });
  }, [resolvedPageId]);

  const activePage =
    activePlan?.pages?.find((page) => page.id === resolvedPageId) ??
    activePlan?.pages?.find((page) => page.id === activePlan.activePageId) ??
    activePlan?.pages?.[0];
  const activePageIndex = Math.max(0, activePlan?.pages?.findIndex((page) => page.id === activePage?.id) ?? 0);
  const activeBlocks = cloneBlocks(activePage?.blocks ?? activePlan?.blocks ?? sourceBlocks);
  const hostMatchedSite = useMemo(() => {
    if (typeof window === "undefined") return null;
    const mainSite = platformState.sites.find((site) => site.id === "site-main") ?? platformState.sites[0] ?? null;
    const portalBaseDomain = resolveRuntimePortalBaseDomain(process.env.NEXT_PUBLIC_PORTAL_BASE_DOMAIN ?? mainSite?.domain ?? "");
    const hostPrefix = extractMerchantPrefixFromHost(window.location.host, portalBaseDomain);
    if (!hostPrefix) return null;
    return (
      platformState.sites.find(
        (site) =>
          site.id !== "site-main" &&
          normalizeDomainPrefix(site.domainPrefix ?? site.domainSuffix) === hostPrefix,
      ) ?? null
    );
  }, [platformState]);
  const hostPrefix = useMemo(() => {
    if (typeof window === "undefined") return "";
    const mainSite = platformState.sites.find((site) => site.id === "site-main") ?? platformState.sites[0] ?? null;
    const portalBaseDomain = resolveRuntimePortalBaseDomain(process.env.NEXT_PUBLIC_PORTAL_BASE_DOMAIN ?? mainSite?.domain ?? "");
    return extractMerchantPrefixFromHost(window.location.host, portalBaseDomain);
  }, [platformState]);

  useEffect(() => {
    if (typeof window === "undefined" || hostMatchedSite || !hostPrefix) return;

    let mounted = true;
    void resolvePublishedSiteByPrefix(hostPrefix).then((resolved) => {
      if (!mounted) return;
      setRemoteHostLookup({
        prefix: hostPrefix,
        siteId: resolved?.siteId ?? "",
      });
    });
    return () => {
      mounted = false;
    };
  }, [hostMatchedSite, hostPrefix]);

  const resolvedHostSiteId = !hostMatchedSite && hostPrefix && remoteHostLookup.prefix === hostPrefix ? remoteHostLookup.siteId : "";
  const faollaPullRefreshEnabled =
    hydrated && isMobileViewport && suppressStandaloneLaunchRedirect && !hostMatchedSite && !resolvedHostSiteId;
  const {
    pullDistance: faollaPullDistance,
    readyToRefresh: faollaReadyToRefresh,
    refreshing: faollaRefreshing,
    bind: faollaPullRefreshBind,
  } = usePullToRefresh({
    disabled: !faollaPullRefreshEnabled,
    getScrollElement: getDocumentScrollElement,
    onRefresh: reloadCurrentDocumentAfterPull,
    shouldStart: () => !isOpenedBlockActive(),
    threshold: 64,
    maxPull: 104,
    resistance: 0.5,
  });
  const faollaPullOffset = faollaPullRefreshEnabled ? (faollaRefreshing ? 64 : faollaPullDistance) : 0;
  const faollaPullContentStyle =
    faollaPullRefreshEnabled
      ? {
          transform: `translateY(${Math.round(faollaPullOffset)}px)`,
          transition: faollaPullDistance > 0 && !faollaRefreshing ? "none" : "transform 180ms ease-out",
          willChange: faollaPullOffset > 0 ? "transform" : undefined,
        }
      : undefined;
  const pageBackgroundSource = activeBlocks[0]?.props;
  const pageBackgroundStyle = getBackgroundStyle({
    imageUrl: pageBackgroundSource?.pageBgImageUrl,
    fillMode: pageBackgroundSource?.pageBgFillMode,
    position: pageBackgroundSource?.pageBgPosition,
    color: pageBackgroundSource?.pageBgColor,
    opacity: pageBackgroundSource?.pageBgOpacity,
    imageOpacity: pageBackgroundSource?.pageBgImageOpacity,
    colorOpacity: pageBackgroundSource?.pageBgColorOpacity,
  });
  const maxBlockOffsetY = activeBlocks.reduce((max, block) => {
    if (!block) return max;
    const value =
      typeof block.props.blockOffsetY === "number" && Number.isFinite(block.props.blockOffsetY)
        ? Math.round(block.props.blockOffsetY)
        : 0;
    return Math.max(max, value);
  }, 0);
  const backgroundExtendPadding = Math.max(0, maxBlockOffsetY) + 160;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!hydrated) return;
    if (suppressStandaloneLaunchRedirect) return;
    if (!isStandaloneDisplayMode()) return;
    window.location.replace("/launch");
  }, [hydrated, suppressStandaloneLaunchRedirect]);

  if (hostMatchedSite) {
    return <DeferredSitePageClient forcedSiteId={hostMatchedSite.id} initialIsMobileViewport={isMobileViewport} />;
  }

  if (resolvedHostSiteId) {
    return <DeferredSitePageClient forcedSiteId={resolvedHostSiteId} initialIsMobileViewport={isMobileViewport} />;
  }

  if (standaloneSessionBooting) {
    return (
      <LoadingProgressScreen
        locale={locale}
        statusTitle={
          locale.startsWith("zh")
            ? "欢迎使用 FAOLLA 愿您生意兴隆！"
            : "Welcome to FAOLLA. Wishing you a thriving business!"
        }
        statusDescription=""
      />
    );
  }

  const authEntryClassName = suppressStandaloneLaunchRedirect
    ? "fixed right-16 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[2147483000] md:right-16 md:top-5"
    : "fixed right-16 top-3 z-[20000] md:right-20 md:top-5";
  const appDownloadCopy = locale.startsWith("zh")
    ? {
        title: "Faolla 安卓 App",
        description: "内测安装包，安卓手机可直接下载体验。",
        button: "下载安卓内测版",
      }
    : {
        title: "Faolla Android App",
        description: "Test build for Android phones.",
        button: "Download Android beta",
      };

  return (
    <main
      {...faollaPullRefreshBind}
      className="faolla-home-shell min-h-screen w-full overflow-x-hidden bg-gray-50 py-8"
      style={{ ...pageBackgroundStyle, paddingBottom: `calc(2rem + ${backgroundExtendPadding}px)` }}
    >
      <FaollaPullRefreshIndicator
        pullDistance={faollaPullDistance}
        readyToRefresh={faollaReadyToRefresh}
        refreshing={faollaRefreshing}
      />
      <div style={faollaPullContentStyle}>
        {hydrated && !suppressStandaloneLaunchRedirect ? <FaollaCookieConsentNotice /> : null}
        <div className={authEntryClassName}>
          <FrontendAuthEntry
            autoOpenWorkspace={!suppressStandaloneLaunchRedirect}
            hideLogin={suppressStandaloneLaunchRedirect}
          />
        </div>
        <BlockRenderer
          blocks={activeBlocks}
          currentPageId={activePage?.id}
          currentPageIndex={activePageIndex}
          availablePages={activePlan?.pages?.map((page) => ({ id: page.id, name: page.name })) ?? []}
          bookingSiteId=""
          bookingSiteName={platformState.sites.find((site) => site.id === "site-main")?.merchantName ?? "总站首页"}
          bookingInteractive={false}
          onNavigatePage={(pageId) => {
            if (activePlan?.pages?.some((page) => page.id === pageId)) setCurrentPageId(pageId);
          }}
        />
        <footer className="mx-auto mt-10 w-[calc(100%-2rem)] max-w-4xl border-t border-slate-200/80 px-1 py-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-900">{appDownloadCopy.title}</div>
              <div className="mt-1 text-xs leading-5 text-slate-500">{appDownloadCopy.description}</div>
            </div>
            <a
              href={ANDROID_APP_DOWNLOAD_HREF}
              download="faolla-android-52.apk"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99]"
            >
              {appDownloadCopy.button}
            </a>
          </div>
        </footer>
      </div>
    </main>
  );
}
