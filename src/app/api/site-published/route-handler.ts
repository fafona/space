import { NextResponse } from "next/server";
import { resolveCanonicalPortalOrigin } from "@/lib/canonicalPortalRequest";
import { isMerchantNumericId } from "@/lib/merchantIdentity";
import { buildMerchantSeoCanonicalUrl } from "@/lib/merchantSeo";
import { fetchCurrentPublishedSiteSummary, fetchPublishedSiteBlocksFromSupabase } from "@/lib/publishedSiteData";
import { createServerTiming } from "@/lib/serverTiming";
import { isReservedPlatformSubdomain } from "@/lib/siteRouting";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export { isMissingPublishedSlugColumn, isPublishedBlocksPayload, pickPublishedPageRow } from "@/lib/publishedSiteData";

const SITE_PUBLISHED_SUCCESS_CACHE_CONTROL = "no-store, max-age=0";
const SITE_PUBLISHED_PAYLOAD_TIMEOUT_MS = 25_000;
const SITE_PUBLISHED_TIMEOUT = Symbol("site_published_timeout");

async function withSitePublishedTimeout<T>(promise: Promise<T>) {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<typeof SITE_PUBLISHED_TIMEOUT>((resolve) => {
        timeout = setTimeout(() => resolve(SITE_PUBLISHED_TIMEOUT), SITE_PUBLISHED_PAYLOAD_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function publicationSummaryUrl(siteId: string, slug: string) {
  // `home` can be the publisher's legacy fallback rather than a bound domain.
  const domainPrefix = slug !== "home" && !isReservedPlatformSubdomain(slug) && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)
    ? slug : "";
  return buildMerchantSeoCanonicalUrl({ id: siteId, domainPrefix }, resolveCanonicalPortalOrigin());
}

export async function GET(request: Request) {
  const timing = createServerTiming();
  const withTiming = (response: NextResponse) => {
    timing.apply(response.headers);
    return response;
  };
  const { searchParams } = new URL(request.url);
  const summaryOnly = searchParams.get("summary") === "1";
  const summaryHeaders = { "cache-control": SITE_PUBLISHED_SUCCESS_CACHE_CONTROL };
  const siteId = String(searchParams.get("siteId") ?? "").trim();
  if (!isMerchantNumericId(siteId)) {
    return withTiming(NextResponse.json({ error: "invalid_site_id" }, { status: 400, ...(summaryOnly ? { headers: summaryHeaders } : {}) }));
  }

  if (
    !(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim() ||
    !((process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim() || (process.env.NEXT_SUPABASE_SERVICE_ROLE_KEY ?? "").trim())
  ) {
    return withTiming(NextResponse.json({ error: "site_published_env_missing" }, { status: 503, ...(summaryOnly ? { headers: summaryHeaders } : {}) }));
  }

  try {
    if (summaryOnly) {
      const summary = await timing.time("payload", () => withSitePublishedTimeout(fetchCurrentPublishedSiteSummary(siteId)));
      if (summary === SITE_PUBLISHED_TIMEOUT) {
        return withTiming(NextResponse.json({ error: "site_published_timeout" }, { status: 503, headers: summaryHeaders }));
      }
      if (!summary) {
        return withTiming(NextResponse.json({ error: "site_published_not_found" }, { status: 404, headers: summaryHeaders }));
      }
      return withTiming(NextResponse.json({ ok: true, siteId: summary.siteId, websiteUrl: publicationSummaryUrl(summary.siteId, summary.slug) }, { headers: summaryHeaders }));
    }

    const payload = await timing.time("payload", () => withSitePublishedTimeout(fetchPublishedSiteBlocksFromSupabase(siteId)));
    if (payload === SITE_PUBLISHED_TIMEOUT) {
      return withTiming(NextResponse.json(
        { error: "site_published_timeout" },
        {
          status: 503,
          headers: {
            "cache-control": "no-store, max-age=0",
          },
        },
      ));
    }
    if (!payload || payload.blocks.length === 0) {
      return withTiming(NextResponse.json({ error: "site_published_not_found" }, { status: 404 }));
    }

    return withTiming(NextResponse.json(
      {
        ok: true,
        siteId: payload.siteId,
        slug: payload.slug,
        merchantName: "",
        serviceState: null,
        orderManagementEnabled: payload.orderManagementEnabled,
        blocks: payload.blocks,
      },
      {
        headers: {
          "cache-control": SITE_PUBLISHED_SUCCESS_CACHE_CONTROL,
        },
      },
    ));
  } catch (error) {
    if (summaryOnly) {
      return withTiming(NextResponse.json({ error: "site_published_failed" }, { status: 500, headers: summaryHeaders }));
    }
    return withTiming(NextResponse.json(
      {
        error: "site_published_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      },
      { status: 500 },
    ));
  }
}
