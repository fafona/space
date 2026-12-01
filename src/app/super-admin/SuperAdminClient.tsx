"use client";

import Link from "next/link";
import { handleChatComposerKeyDown } from "@/lib/chatComposerKeyboard";
import dynamic from "next/dynamic";
const WebsiteTemplateLibrary = dynamic(() => import("@/components/admin/WebsiteTemplateLibrary"), { ssr: false });
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import { buildMerchantBusinessCardShareUrl, resolveMerchantBusinessCardShareOrigin } from "@/lib/merchantBusinessCardShare";
import { showGlobalToast } from "@/lib/globalToast";
import { AccountEmailVerificationStatus, VerifyAccountEmailButton } from "@/components/admin/AccountEmailVerification";
import { confirmSuperAdminAccountEmail } from "@/lib/superAdminAccountEmailVerificationClient";
import {
  getBlocksSnapshot,
  getPublishedBlocksSnapshot,
  loadBlocksFromStorage,
  loadPublishedBlocksFromStorage,
  recordPublishedVersion,
  saveBlocksToStorage,
  savePublishedBlocksToStorage,
  subscribeBlocksStore,
  subscribePublishedBlocksStore,
} from "@/data/blockStore";
import type {
  Block,
  MerchantCardTextLayoutConfig,
  MerchantCardTextRole,
  MerchantListPublishedSite,
  TypographyEditableProps,
} from "@/data/homeBlocks";
import {
  FEATURE_CATALOG,
  MERCHANT_INDUSTRY_OPTIONS,
  MERCHANT_SORT_RULES,
  applyAlert,
  applyAudit,
  createAlertRecord,
  createApprovalRecord,
  createAuditRecord,
  createDefaultMerchantContactVisibility,
  createDefaultMerchantPermissionConfig,
  createDefaultMerchantSortConfig,
  createFeaturePackage,
  createHomeLayoutSection,
  createIndustryCategory,
  mergeMerchantConfigHistoryEntries,
  createPlanTemplate,
  createSite,
  loadPlatformState,
  nextIsoNow,
  PLAN_TEMPLATE_CATEGORY_OPTIONS,
  resolvePermissionsForUser,
  savePlatformState,
  subscribePlatformState,
  type ApprovalType,
  type FeatureKey,
  type HomeLayoutSection,
  type IndustryCategoryStatus,
  type MerchantConfigHistoryEntry,
  type MerchantConfigSnapshot,
  type PermissionKey,
  type PlanTemplate,
  type PlanTemplateCategory,
  type PlatformState,
  type PublishStatus,
  type Site,
  type MerchantSortConfig,
  type MerchantSortRule,
  type SiteStatus,
} from "@/data/platformControlStore";
import { SUPER_ADMIN_MESSAGES } from "@/constants/messages";
import { parseMerchantIdRuleInput, sortMerchantIdRules, type MerchantIdRule } from "@/lib/merchantIdRules";
import {
  matchPlanTemplateCategory,
  PLAN_TEMPLATE_FILTER_OPTIONS,
  summarizePlanTemplateBlocks,
  type PlanTemplateFilterCategory,
} from "@/lib/planTemplates";
import {
  createDefaultPersonalAccountServiceConfig,
  normalizePersonalAccountServiceConfig,
  type PersonalAccountServiceConfig,
} from "@/lib/personalAccountServiceConfig";
import type { PlatformAccountType } from "@/lib/platformAccounts";

function MoveArrowIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4">
      {direction === "up" ? (
        <path fill="currentColor" d="M10 4.5 4.75 10l1.1 1.05 3.37-3.53V16h1.56V7.52l3.37 3.53L15.25 10 10 4.5Z" />
      ) : (
        <path fill="currentColor" d="M10 15.5 15.25 10l-1.1-1.05-3.37 3.53V4H9.22v8.48L5.85 8.95 4.75 10 10 15.5Z" />
      )}
    </svg>
  );
}
import { buildMerchantSiteLinker } from "@/lib/merchantSiteLinking";
import {
  DEFAULT_PLAN_TEMPLATE_REPLACE_OPTIONS,
  applyPlanTemplateToBlocks,
  createDefaultPlanTemplateApplyScope,
  extractPlanTemplateCoverBackground,
  getPlanTemplateViewportOptions,
  hasPlanTemplateApplySelection,
  type PlanTemplateApplyScope,
  type PlanTemplateReplaceOptions,
} from "@/lib/planTemplateRuntime";
import {
  PLAN_TEMPLATE_PREVIEW_VARIANT,
} from "@/lib/planTemplatePreviewConstants";
import {
  buildPlatformMerchantSnapshotPayloadFromSites,
  normalizePlatformMerchantSnapshotPayload,
  type PlatformMerchantSnapshotPayload,
} from "@/lib/platformMerchantSnapshot";
import {
  normalizePlatformMerchantConfigArchivePayload,
  type PlatformMerchantConfigAuditEntry,
  type PlatformMerchantConfigBackupEntry,
  type PlatformMerchantConfigArchiveSource,
} from "@/lib/platformMerchantConfigArchive";
import {
  getDaysBetweenDateKeys,
  getMadridDateKey,
  type PlatformAdminDataBackupEntry,
  type PlatformAdminDataBackupListItem,
  type PlatformAdminDataBackupRestoreScope,
} from "@/lib/platformAdminDataBackup";
import { PLATFORM_ADMIN_DATA_BACKUP_SCOPE } from "@/lib/platformAdminDataBackupScope";
import type { PlatformAdminBackupRestorePreview } from "@/lib/platformAdminBackupRestorePreview";
import PlatformAdminBackupRestoreDialog from "@/components/admin/PlatformAdminBackupRestoreDialog";
import PlatformAdminBackupRestoreReceiptPanel from "@/components/admin/PlatformAdminBackupRestoreReceiptPanel";
import { createPlatformAdminBackupRestoreReceiptAttempt, lookupPlatformAdminBackupRestoreReceiptForAttempt,
  parsePlatformAdminBackupRestoreReceiptReply, readPlatformAdminBackupRestoreIdentityOnce,
  type PlatformAdminBackupRestoreReceiptAttempt, type PlatformAdminBackupRestoreReceiptProgress,
} from "@/lib/platformAdminBackupRestoreReceiptWorkflow";
import {
  createPlatformAdminBackupRestoreRequestGuard,
  createPlatformAdminBackupRestoreSyncGuard,
  isPlatformAdminBackupRestoreRejectedBeforeWrite,
  parsePlatformAdminBackupRestoreAuthoritativeSnapshot,
  parsePlatformAdminBackupRestorePreview,
  parsePlatformAdminBackupRestoreResult,
  parsePlatformAdminBackupRestoreSnapshotWriteAck,
  platformAdminBackupRestoreFailureMessage,
  readPlatformAdminBackupRestoreJson,
  requestPlatformAdminBackupRestoreOnce,
} from "@/lib/platformAdminBackupRestoreClient";
import { STORAGE_KEY as RESTORE_JOURNAL_KEY, readRestoreJournal, writeRestoreJournalAhead,
  clearRestoreJournalExact, withRestoreJournalExclusive, withRestoreJournalWriter,
} from "@/lib/platformAdminBackupRestoreJournal";
import { parsePlatformAdminBackupCreateAck } from "@/lib/platformAdminBackupCreateClient";
import { inspectPlatformAdminBackupRestoreForAttempt } from "@/lib/platformAdminBackupRestoreInspectionWorkflow";
import type { PlatformAdminBackupRestoreInspectionResult } from "@/lib/platformAdminBackupRestoreInspectionClient";
import PlatformAdminBackupRestoreInspectionPanel from "@/components/admin/PlatformAdminBackupRestoreInspectionPanel";
import type { SupportMessageImageActivatePayload } from "@/components/support/SupportMessageContent";
import { resolveMerchantBusinessCardForChatDisplay, type MerchantBusinessCardAsset } from "@/lib/merchantBusinessCards";
import { type PlatformSupportMessage, type PlatformSupportThread } from "@/lib/platformSupportInbox";
import { getMerchantServiceState } from "@/lib/merchantServiceStatus";
import { getBackgroundStyle } from "@/components/blocks/backgroundStyle";
import { buildMerchantFrontendHref, buildPlatformHomeHref, buildSiteStoreScope, PLATFORM_EDITOR_SCOPE } from "@/lib/siteRouting";
import { MOBILE_SWIPE_BACK_EVENT } from "@/lib/mobileSwipeBack";
import { getPagePlanConfigFromBlocks } from "@/lib/pagePlans";
import {
  formatSupportConversationPreview,
  parseSupportMessageAttachmentPreview,
} from "@/lib/supportMessageAttachments";
import {
  buildCurrentSuperAdminDeviceLabel,
  buildSuperAdminLoginHref,
  clearSuperAdminAuthenticated,
  getOrCreateSuperAdminDeviceId,
  refreshSuperAdminAuthenticatedState,
} from "@/lib/superAdminAuth";
import { type SuperAdminTrustedDeviceRecord } from "@/lib/superAdminTrustedDevices";
import { useHydrated } from "@/lib/useHydrated";
import { uploadImageDataUrlToPublicStorage } from "@/lib/publicAssetUpload";
import { normalizePublicAssetUrl } from "@/lib/publicAssetUrl";
import { useNotificationSound } from "@/lib/useNotificationSound";

function getRestoreJournalStorage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; }
  catch { return null; }
}

const AccountTrafficPanel = dynamic(() => import("@/components/admin/AccountTrafficPanel"), { ssr: false });
const ChatBusinessCardDialog = dynamic(() => import("@/components/admin/ChatBusinessCardDialog"), {
  ssr: false,
  loading: () => null,
});
const SupportMessageContent = dynamic(() => import("@/components/support/SupportMessageContent"), {
  ssr: false,
  loading: () => null,
});
const SupportMessageImagePreviewOverlay = dynamic(
  () => import("@/components/support/SupportMessageImagePreviewOverlay"),
  {
    ssr: false,
    loading: () => null,
  },
);

const SUPPORT_THREADS_OPEN_POLL_INTERVAL_MS = 1200;
const SUPPORT_THREADS_IDLE_POLL_INTERVAL_MS = 5000;
const SUPER_ADMIN_SUPPORT_LAST_READ_STORAGE_KEY_PREFIX = "super-admin-support-last-read:";
const SUPER_ADMIN_PAGE_VIEW_DAILY_KEY = "merchant-space:page-views-daily:v1";
const PLATFORM_MERCHANT_SNAPSHOT_LOAD_TIMEOUT_MS = 45_000;
const PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS = 60_000;
const PLATFORM_MERCHANT_SNAPSHOT_BACKGROUND_SYNC_TIMEOUT_MS = 15_000;

function isAbortRequestError(error: unknown) {
  return (
    (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && /abort/i.test(error.name || error.message))
  );
}

function describePlatformMerchantSnapshotRequestError(error: unknown, fallback: string) {
  if (error instanceof Error) {
    if (error.message === "request_timeout" || isAbortRequestError(error)) {
      return "请求超时，请检查网络后重试";
    }
    if (/failed to fetch|fetch failed|networkerror|load failed/i.test(error.message)) {
      return "网络请求失败，请检查连接后重试";
    }
    return error.message || fallback;
  }
  return fallback;
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const sourceSignal = init.signal;
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (sourceSignal?.aborted) {
    controller.abort();
  } else {
    sourceSignal?.addEventListener("abort", abort, { once: true });
  }
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (sourceSignal?.aborted) throw error;
    if (isAbortRequestError(error)) throw new Error("request_timeout");
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
    sourceSignal?.removeEventListener("abort", abort);
  }
}

function fmt(iso: string | null) {
  if (!iso) return "-";
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? date.toLocaleString("zh-CN", { hour12: false }) : iso;
}

function formatMerchantConfigArchiveSourceLabel(source: PlatformMerchantConfigArchiveSource) {
  if (source === "restore") return "恢复";
  if (source === "rollback") return "回滚";
  return "更新";
}

function buildMerchantConfigHistoryEntryFromArchiveAudit(
  audit: PlatformMerchantConfigAuditEntry,
): MerchantConfigHistoryEntry {
  return {
    id: audit.id,
    at: audit.at,
    operator: audit.operator,
    summary: audit.summary,
    changes: audit.changes,
    before: audit.before,
    after: audit.after,
  };
}

function formatTrustedDeviceTypeLabel(type: "desktop" | "mobile" | "tablet" | "unknown") {
  if (type === "mobile") return "手机";
  if (type === "tablet") return "平板";
  if (type === "desktop") return "桌面";
  return "未知";
}

function formatTrustedDeviceBrowserSummary(device: SuperAdminTrustedDeviceRecord) {
  const browser = (device.details?.browser ?? "").trim();
  const browserVersion = (device.details?.browserVersion ?? "").trim();
  if (!browser) return "-";
  return browserVersion ? `${browser} ${browserVersion}` : browser;
}

function formatTrustedDevicePlatformSummary(device: SuperAdminTrustedDeviceRecord) {
  const model = (device.details?.model ?? "").trim();
  const platform = (device.details?.platform ?? "").trim();
  const os = (device.details?.os ?? "").trim();
  const typeLabel = formatTrustedDeviceTypeLabel(device.details?.deviceType ?? "unknown");
  const primary = model || platform || "-";
  return [primary, os, typeLabel !== "未知" ? typeLabel : ""].filter(Boolean).join(" / ");
}

function formatTrustedDeviceLocaleSummary(device: SuperAdminTrustedDeviceRecord) {
  const language = (device.details?.language ?? "").trim();
  const timezone = (device.details?.timezone ?? "").trim();
  if (!language && !timezone) return "-";
  return [language || "-", timezone || "-"].join(" / ");
}

function formatTrustedDeviceDisplaySummary(device: SuperAdminTrustedDeviceRecord) {
  const screen = (device.details?.screen ?? "").trim();
  const viewport = (device.details?.viewport ?? "").trim();
  if (!screen && !viewport) return "-";
  return [screen || "-", viewport ? `视口 ${viewport}` : ""].filter(Boolean).join(" / ");
}

function formatSupportMessageTime(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return "-";
  const timestamp = new Date(normalized).getTime();
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleString("zh-CN", { hour12: false })
    : normalized;
}

function formatSupportClockTime(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return "-";
  const timestamp = new Date(normalized).getTime();
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toLocaleTimeString("zh-CN", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
      })
    : normalized;
}

function formatSupportConversationTime(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return "-";
  const date = new Date(normalized);
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return normalized;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86400000);

  if (dayDiff === 0) return formatSupportClockTime(normalized);
  if (dayDiff === 1) return "昨天";
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString("zh-CN", {
      month: "numeric",
      day: "numeric",
    });
  }
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
}

function formatSupportThreadDateLabel(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return "";
  const date = new Date(normalized);
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return normalized;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86400000);

  if (dayDiff === 0) return "今天";
  if (dayDiff === 1) return "昨天";
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString("zh-CN", {
      month: "long",
      day: "numeric",
    });
  }
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function normalizeSuperAdminLogKeyword(value: string) {
  return value.trim().toLocaleLowerCase();
}

function buildSuperAdminAuditSearchText(item: {
  id: string;
  at: string;
  operator: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
}) {
  return [item.id, item.at, item.operator, item.action, item.targetType, item.targetId, item.detail]
    .join(" ")
    .toLocaleLowerCase();
}

function buildSuperAdminAlertSearchText(item: {
  id: string;
  level: string;
  title: string;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}) {
  return [item.id, item.level, item.title, item.message, item.createdAt, item.resolvedAt ?? "", item.resolvedBy ?? ""]
    .join(" ")
    .toLocaleLowerCase();
}

function parseSuperAdminLogDateTimeInput(value: string, boundary: "start" | "end") {
  const normalized = value.trim();
  if (!normalized) return boundary === "start" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  const date = new Date(normalized);
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return boundary === "start" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  return timestamp;
}

function isWithinSuperAdminLogTimeRange(iso: string | null | undefined, startMs: number, endMs: number) {
  const timestamp = new Date(String(iso ?? "").trim()).getTime();
  if (!Number.isFinite(timestamp)) return false;
  return timestamp >= startMs && timestamp <= endMs;
}

function hasAddedAuditRecord(prev: PlatformState, next: PlatformState) {
  const nextAuditId = next.audits[0]?.id ?? "";
  if (!nextAuditId) return false;
  return nextAuditId !== (prev.audits[0]?.id ?? "");
}

function formatSuperAdminMenuLabel(key: string) {
  if (key === "site_editor") return "网站编辑";
  if (key === "template_library") return "模板管理";
  if (key === "user_manage") return "用户管理";
  if (key === "support_messages") return "信息处理";
  if (key === "merchant_id_rules") return "禁用ID设置";
  if (key === "trusted_devices") return "白名单设备";
  if (key === "stats") return "数据统计";
  if (key === "online_payments") return "线上支付";
  if (key === "logs") return "日志";
  return key || "-";
}

function buildSuperAdminAuditDetail(detail: string, menuKey: string) {
  const normalizedDetail = detail.trim() || "-";
  return [`详情：${normalizedDetail}`, `菜单：${formatSuperAdminMenuLabel(menuKey)}`].join(" | ");
}

function formatPlatformAdminBackupSourceLabel(source: "manual" | "auto") {
  return source === "auto" ? "自动备份" : "手动备份";
}

function formatFaollaBillingIntervalLabel(value: string) {
  if (value === "year") return "按年";
  if (value === "month") return "按月";
  return value || "-";
}

function formatFaollaSubscriptionStatusLabel(value: string) {
  if (value === "active") return "生效中";
  if (value === "trialing") return "试用中";
  if (value === "past_due") return "逾期宽限";
  if (value === "canceled") return "已取消";
  if (value === "unpaid") return "未支付";
  if (value === "paused") return "已暂停";
  if (value === "incomplete") return "未完成";
  if (value === "incomplete_expired") return "未完成已过期";
  return value || "-";
}

function formatOnlinePaymentAvailability(value: boolean) {
  return value ? "已具备" : "未具备";
}

function formatMerchantCollectionStatusLabel(value: string) {
  if (value === "pending_setup") return "待接入";
  if (value === "not_available") return "未开放";
  if (value === "not_configured") return "未配置";
  return value || "-";
}

function isSameSupportCalendarDay(left: string | null | undefined, right: string | null | undefined) {
  const leftDate = new Date(String(left ?? "").trim());
  const rightDate = new Date(String(right ?? "").trim());
  if (!Number.isFinite(leftDate.getTime()) || !Number.isFinite(rightDate.getTime())) return false;
  return (
    leftDate.getFullYear() === rightDate.getFullYear() &&
    leftDate.getMonth() === rightDate.getMonth() &&
    leftDate.getDate() === rightDate.getDate()
  );
}

function getSupportAvatarLabel(value: string | null | undefined, fallback = "商") {
  const normalized = String(value ?? "").trim();
  if (!normalized) return fallback;
  const compact = normalized.replace(/\s+/g, "");
  if (!compact) return fallback;
  return compact.slice(0, 2).toUpperCase();
}

function normalizeSupportDetailText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeSupportDisplayValue(value: unknown) {
  const normalized = normalizeSupportDetailText(value);
  return normalized && normalized !== "-" ? normalized : "";
}

function resolveSupportAvatarImageUrl(...values: unknown[]) {
  for (const value of values) {
    const normalized = normalizeSupportDisplayValue(value);
    if (normalized) return normalized;
  }
  return "";
}

type SupportAvatarBadgeProps = {
  label: string;
  imageUrl?: string | null;
  className?: string;
  labelClassName?: string;
  imageAlt?: string;
};

function SupportAvatarBadge({
  label,
  imageUrl,
  className = "",
  labelClassName = "",
  imageAlt = "",
}: SupportAvatarBadgeProps) {
  const normalizedImageUrl = normalizePublicAssetUrl(imageUrl ?? "");
  if (normalizedImageUrl) {
    return (
      <div className={`overflow-hidden bg-slate-100 ${className}`.trim()} data-no-translate="1" translate="no">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={normalizedImageUrl} alt={imageAlt || label} className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div className={className} data-no-translate="1" translate="no">
      <span className={labelClassName}>{label}</span>
    </div>
  );
}

function buildSupportMerchantCardLink(card: MerchantBusinessCardAsset | null) {
  if (!card || card.mode !== "link") return "";
  const targetUrl = normalizeSupportDetailText(card.targetUrl);
  if (!targetUrl) return "";
  return buildMerchantBusinessCardShareUrl({
    origin: resolveMerchantBusinessCardShareOrigin(undefined, targetUrl),
    shareKey: normalizeSupportDetailText(card.shareKey),
    name: normalizeSupportDetailText(card.name),
    imageUrl: normalizeSupportDetailText(card.shareImageUrl) || normalizeSupportDetailText(card.imageUrl),
    detailImageUrl:
      normalizeSupportDetailText(card.contactPagePublicImageUrl) || normalizeSupportDetailText(card.contactPageImageUrl),
    detailImageHeight: card.contactPageImageHeight,
    introVideoUrl: normalizeSupportDetailText(card.contactIntroVideoUrl),
    introPosterUrl: normalizeSupportDetailText(card.contactIntroVideoPosterUrl),
    introVideoMuted: card.contactIntroVideoMuted,
    introImageUrl: normalizeSupportDetailText(card.contactIntroImageUrl),
    introImageDurationSeconds: card.contactIntroImageDurationSeconds,
    introImageEffect: card.contactIntroImageEffect,
    introImageEffectDurationMs: card.contactIntroImageEffectDurationMs,
    introMusicUrl: normalizeSupportDetailText(card.contactIntroMusicUrl),
    backgroundMusicUrl: normalizeSupportDetailText(card.contactBackgroundMusicUrl),
    targetUrl,
    contact: {
      displayName: normalizeSupportDetailText(card.contacts.contactName) || normalizeSupportDetailText(card.name),
      organization: normalizeSupportDetailText(card.name),
      title: normalizeSupportDetailText(card.title),
      phone: normalizeSupportDetailText(card.contacts.phone),
      phones: Array.isArray(card.contacts.phones) ? card.contacts.phones.filter(Boolean) : [],
      contactFieldOrder: card.contactFieldOrder,
      contactOnlyFields: card.contactOnlyFields,
      contactDisplayFields: card.contactDisplayFields,
      email: normalizeSupportDetailText(card.contacts.email),
      address: normalizeSupportDetailText(card.contacts.address),
      invoiceName: normalizeSupportDetailText(card.invoice?.name),
      invoiceTaxNumber: normalizeSupportDetailText(card.invoice?.taxNumber),
      invoiceAddress: normalizeSupportDetailText(card.invoice?.address),
      wechat: normalizeSupportDetailText(card.contacts.wechat),
      whatsapp: normalizeSupportDetailText(card.contacts.whatsapp),
      twitter: normalizeSupportDetailText(card.contacts.twitter),
      weibo: normalizeSupportDetailText(card.contacts.weibo),
      telegram: normalizeSupportDetailText(card.contacts.telegram),
      linkedin: normalizeSupportDetailText(card.contacts.linkedin),
      discord: normalizeSupportDetailText(card.contacts.discord),
      facebook: normalizeSupportDetailText(card.contacts.facebook),
      instagram: normalizeSupportDetailText(card.contacts.instagram),
      tiktok: normalizeSupportDetailText(card.contacts.tiktok),
      douyin: normalizeSupportDetailText(card.contacts.douyin),
      xiaohongshu: normalizeSupportDetailText(card.contacts.xiaohongshu),
      googleReview: normalizeSupportDetailText(card.contacts.googleReview),
      websiteUrl: targetUrl,
    },
  });
}

function normalizeSupportExternalUrl(value: string | null | undefined, fallbackOrigin?: string | null) {
  const normalized = normalizeSupportDetailText(value);
  if (!normalized) return "";
  if (/^https?:\/\//i.test(normalized)) return normalized;
  if (normalized.startsWith("/")) {
    const baseOrigin =
      normalizeSupportDetailText(fallbackOrigin) ||
      (typeof window !== "undefined" ? normalizeSupportDetailText(window.location.origin) : "");
    if (!baseOrigin) return normalized;
    try {
      return new URL(normalized, baseOrigin).toString();
    } catch {
      return normalized;
    }
  }
  return `https://${normalized}`;
}

function formatSupportUrlLabel(value: string | null | undefined) {
  const normalized = normalizeSupportDetailText(value);
  if (!normalized) return "-";
  try {
    const url = new URL(normalizeSupportExternalUrl(normalized));
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`.replace(/\/+$/g, "") || normalized;
  } catch {
    return normalized.replace(/^https?:\/\//i, "").replace(/\/+$/g, "") || normalized;
  }
}

function isSupportIpOrLocalHost(value: string) {
  return (
    /^https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:\/|$)/i.test(value) ||
    /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(value)
  );
}

function hasSupportMerchantProfileCoverage(profile: MerchantListPublishedSite | null | undefined) {
  if (!profile) return false;
  const hasWebsite = Boolean(
    normalizeSupportDisplayValue(profile.domainPrefix) ||
      normalizeSupportDisplayValue(profile.domainSuffix) ||
      normalizeSupportDisplayValue(profile.domain),
  );
  return Boolean(
    normalizeSupportDisplayValue(profile.contactPhone) ||
      normalizeSupportDisplayValue(profile.contactEmail) ||
      normalizeSupportDisplayValue(profile.industry) ||
      normalizeSupportDisplayValue(profile.location?.city) ||
      hasWebsite ||
      profile.chatBusinessCard,
  );
}

function buildSupportThreadsDigest(threads: PlatformSupportThread[]) {
  return threads
    .map((thread) => {
      const lastMessage = thread.messages[thread.messages.length - 1];
      return [
        thread.merchantId,
        thread.siteId,
        thread.updatedAt,
        thread.messages.length,
        lastMessage?.id ?? "",
        lastMessage?.createdAt ?? "",
        lastMessage?.sender ?? "",
      ].join("|");
    })
    .join("||");
}

function normalizeSupportMessageTimestamp(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return "";
  const timestamp = new Date(normalized).getTime();
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : "";
}

function buildSuperAdminSupportLastReadStorageKey(merchantId: string) {
  return `${SUPER_ADMIN_SUPPORT_LAST_READ_STORAGE_KEY_PREFIX}${merchantId.trim() || "default"}`;
}

function normalizeEmailValue(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase();
}

function isValidEmailValue(value: string | null | undefined) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmailValue(value));
}

function normalizeMerchantIdValue(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  return /^\d+$/.test(normalized) ? normalized : "";
}

function buildSupportMerchantSelectionKey(merchantId: string | null | undefined, siteId: string | null | undefined) {
  return normalizeMerchantIdValue(merchantId) || String(siteId ?? "").trim();
}

function getMerchantProfileName(site: Pick<Site, "merchantName"> | null | undefined) {
  return (site?.merchantName ?? "").trim();
}

function pickPreferredText(...values: Array<string | null | undefined>) {
  for (const value of values) {
    const normalized = String(value ?? "").trim();
    if (normalized) return normalized;
  }
  return "";
}

function normalizeMerchantIndustryValue(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  return MERCHANT_INDUSTRY_OPTIONS.find((item) => item === normalized) ?? "";
}

function normalizeUnitInterval(value: unknown, fallback = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function mergeSnapshotLocation(
  siteLocation: Site["location"] | null | undefined,
  snapshotLocation: MerchantListPublishedSite["location"] | null | undefined,
): Site["location"] {
  return {
    countryCode: pickPreferredText(snapshotLocation?.countryCode, siteLocation?.countryCode),
    country: pickPreferredText(snapshotLocation?.country, siteLocation?.country),
    provinceCode: pickPreferredText(snapshotLocation?.provinceCode, siteLocation?.provinceCode),
    province: pickPreferredText(snapshotLocation?.province, siteLocation?.province),
    city: pickPreferredText(snapshotLocation?.city, siteLocation?.city),
  };
}

function applyBackendProfileSnapshot(
  site: Site,
  snapshot: MerchantListPublishedSite | null | undefined,
  fallbackEmail?: string,
): Site {
  if (!snapshot) return site;
  const mergedPrefix = pickPreferredText(snapshot.domainPrefix, snapshot.domainSuffix, site.domainPrefix, site.domainSuffix);
  return {
    ...site,
    merchantName: pickPreferredText(snapshot.merchantName, site.merchantName),
    domainPrefix: mergedPrefix || site.domainPrefix,
    domainSuffix: mergedPrefix || site.domainSuffix,
    domain: pickPreferredText(snapshot.domain, site.domain),
    industry: normalizeMerchantIndustryValue(pickPreferredText(snapshot.industry, site.industry)),
    location: mergeSnapshotLocation(site.location, snapshot.location),
    contactAddress: pickPreferredText(snapshot.contactAddress, site.contactAddress),
    contactName: pickPreferredText(snapshot.contactName, site.contactName),
    contactPhone: pickPreferredText(snapshot.contactPhone, site.contactPhone),
    contactEmail: pickPreferredText(snapshot.contactEmail, site.contactEmail, fallbackEmail),
    merchantCardImageUrl: pickPreferredText(snapshot.merchantCardImageUrl, site.merchantCardImageUrl),
    chatAvatarImageUrl: pickPreferredText(snapshot.chatAvatarImageUrl, site.chatAvatarImageUrl),
    merchantCardImageOpacity: normalizeUnitInterval(snapshot.merchantCardImageOpacity, site.merchantCardImageOpacity ?? 1),
    permissionConfig: snapshot.permissionConfig ?? site.permissionConfig ?? createDefaultMerchantPermissionConfig(),
    serviceExpiresAt: snapshot.serviceExpiresAt ?? site.serviceExpiresAt ?? null,
    sortConfig: snapshot.sortConfig ?? site.sortConfig ?? createDefaultMerchantSortConfig(),
    status: snapshot.status ?? site.status,
    name: pickPreferredText(snapshot.name, site.name, snapshot.merchantName, site.merchantName),
  };
}

function normalizePublishedSitePrefix(value: string | null | undefined) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return "";
  if (normalized.toLowerCase() === "home") return "";
  return normalized;
}

type PlanTemplatePreviewOption = {
  planId: string;
  planName: string;
};

function getPlanTemplatePreviewOptions(rawBlocks: unknown): PlanTemplatePreviewOption[] {
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) return [];
  try {
    return getPagePlanConfigFromBlocks(rawBlocks as Block[]).plans
      .map((plan, index) => {
        const planId = String(plan.id ?? "").trim();
        if (!planId) return null;
        const planName = String(plan.name ?? "").trim() || `方案${index + 1}`;
        return {
          planId,
          planName,
        };
      })
      .filter((item): item is PlanTemplatePreviewOption => !!item);
  } catch {
    return [];
  }
}

function buildBackendOnlySite(account: BackendMerchantAccount): Site {
  const timestamp = account.createdAt ?? nextIsoNow();
  const normalizedMerchantId = normalizeMerchantIdValue(account.merchantId);
  const publishedPrefix = normalizePublishedSitePrefix(account.siteSlug || account.profileSnapshot?.domainPrefix || account.profileSnapshot?.domainSuffix);
  const merchantLabel =
    account.merchantName ||
    account.profileSnapshot?.merchantName ||
    account.username ||
    account.loginId ||
    account.email ||
    account.merchantId ||
    "";
  const baseSite: Site = {
    id: normalizedMerchantId || `backend-${account.merchantId || account.email || "merchant"}`,
    tenantId: "backend-only",
    merchantName: merchantLabel,
    domainPrefix: publishedPrefix,
    domainSuffix: publishedPrefix,
    contactAddress: "",
    contactName: "",
    contactPhone: "",
    contactEmail: account.email,
    name: merchantLabel,
    domain: buildMerchantFrontendHref(normalizedMerchantId || account.merchantId, publishedPrefix),
    categoryId: "unlinked",
    category: account.hasPublishedSite ? "已建站" : "未建站",
    industry: "",
    status: account.hasPublishedSite ? "online" : "offline",
    publishedVersion: 0,
    lastPublishedAt: null,
    features: createFeaturePackage("basic"),
    location: {
      countryCode: "",
      country: "",
      provinceCode: "",
      province: "",
      city: "",
    },
    serviceExpiresAt: null,
    permissionConfig: createDefaultMerchantPermissionConfig(),
    merchantCardImageUrl: "",
    chatAvatarImageUrl: "",
    merchantCardImageOpacity: 1,
    sortConfig: createDefaultMerchantSortConfig(),
    configHistory: account.profileConfigHistory ?? [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return applyBackendProfileSnapshot(baseSite, account.profileSnapshot, account.email);
}

function buildThreadOnlyMerchantRow(thread: PlatformSupportThread): MerchantUserRow {
  const normalizedMerchantId =
    normalizeMerchantIdValue(thread.merchantId) || normalizeMerchantIdValue(thread.siteId);
  const timestamp = thread.updatedAt || nextIsoNow();
  const merchantLabel =
    (thread.merchantName ?? "").trim() || normalizedMerchantId || (thread.siteId ?? "").trim() || "商户";
  const siteId = normalizedMerchantId || (thread.siteId ?? "").trim() || `support-${merchantLabel}`;
  const prefix = normalizePublishedSitePrefix(thread.siteId);
  const site: Site = {
    id: siteId,
    tenantId: "support-thread",
    merchantName: merchantLabel,
    domainPrefix: prefix,
    domainSuffix: prefix,
    contactAddress: "",
    contactName: "",
    contactPhone: "",
    contactEmail: (thread.merchantEmail ?? "").trim(),
    name: merchantLabel,
    domain: buildMerchantFrontendHref(normalizedMerchantId || siteId, prefix),
    categoryId: "support-thread",
    category: "商户",
    industry: "",
    status: "online",
    publishedVersion: 0,
    lastPublishedAt: null,
    features: createFeaturePackage("basic"),
    location: {
      countryCode: "",
      country: "",
      provinceCode: "",
      province: "",
      city: "",
    },
    serviceExpiresAt: null,
    permissionConfig: createDefaultMerchantPermissionConfig(),
    merchantCardImageUrl: "",
    chatAvatarImageUrl: "",
    merchantCardImageOpacity: 1,
    sortConfig: createDefaultMerchantSortConfig(),
    configHistory: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return {
    site,
    hasSite: Boolean(normalizedMerchantId),
    hasLocalSite: false,
    backendAccount: null,
    merchantId: normalizedMerchantId || (thread.merchantId ?? "").trim() || "-",
    loginAccount: (thread.merchantEmail ?? "").trim() || normalizedMerchantId || "-",
    userEmail: (thread.merchantEmail ?? "").trim() || "-",
    merchantName: merchantLabel,
    prefix: prefix || "-",
    industry: "-",
    city: "-",
    sizeBytes: 0,
    sizeKnown: false,
    visits: { today: 0, day7: 0, day30: 0, total: 0 },
    visitsKnown: false,
    registerAt: timestamp,
    expireAt: null,
    expired: false,
    statusLabel: "已建站",
    statusKey: "linked",
  };
}

function buildMerchantSiteContext(site: Site, owner: PlatformState["users"][number] | null, nowMs: number): MerchantSiteContext {
  const userEmail = (site.contactEmail ?? "").trim() || owner?.email || "";
  const prefix = (site.domainPrefix ?? site.domainSuffix ?? "").trim();
  const industry = (site.industry ?? "").trim() || "未设置";
  const city = (site.location?.city ?? "").trim() || "-";
  const sizeBytes = readMerchantPublishedBytes(site.id);
  const visits = readMerchantVisits(site.id, nowMs);
  const serviceState = getMerchantServiceState(site.status, site.serviceExpiresAt, nowMs);
  const expireAt = serviceState.serviceExpiresAt;
  const statusKey: "active" | "paused" = serviceState.maintenance ? "paused" : "active";
  return {
    site,
    userEmail,
    prefix,
    industry,
    city,
    sizeBytes,
    visits,
    expireAt,
    expired: serviceState.expired,
    statusKey,
    statusLabel: statusKey === "active" ? "正常" : "暂停",
  };
}

async function fetchPublishedBlocksForTemplateCapture(siteId: string) {
  const normalizedSiteId = String(siteId ?? "").trim();
  if (!normalizedSiteId) return [] as Block[];
  try {
    const response = await fetch(`/api/site-published?siteId=${encodeURIComponent(normalizedSiteId)}`, {
      method: "GET",
      cache: "no-store",
    });
    if (response.ok) {
      const json = (await response.json().catch(() => null)) as { blocks?: unknown } | null;
      if (Array.isArray(json?.blocks) && json.blocks.length > 0) {
        return json.blocks as Block[];
      }
    }
  } catch {
    // Fallback to local published cache below.
  }
  const scoped = loadPublishedBlocksFromStorage([], buildSiteStoreScope(normalizedSiteId));
  if (scoped.length > 0) return scoped;
  return loadPublishedBlocksFromStorage([], normalizedSiteId);
}

async function saveMerchantDraftViaApi(siteId: string, blocks: Block[], updatedAt?: string) {
  const normalizedSiteId = String(siteId ?? "").trim();
  if (!normalizedSiteId) {
    return { ok: false as const, message: "缺少站点 ID，无法同步商户草稿" };
  }
  try {
    const response = await fetch("/api/merchant-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        siteId: normalizedSiteId,
        blocks,
        updatedAt: String(updatedAt ?? "").trim() || new Date().toISOString(),
      }),
    });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) {
      return {
        ok: false as const,
        message: payload?.message || "商户后台草稿同步失败，请稍后重试",
      };
    }
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "商户后台草稿同步失败，请稍后重试",
    };
  }
}

function badgeClass(value: string) {
  if (["active", "online", "success", "approved"].includes(value)) {
    return "border-emerald-300 bg-emerald-50 text-emerald-700";
  }
  if (["pending", "maintenance", "warning"].includes(value)) {
    return "border-amber-300 bg-amber-50 text-amber-700";
  }
  if (["failed", "offline", "disabled", "suspended", "rejected", "critical"].includes(value)) {
    return "border-rose-300 bg-rose-50 text-rose-700";
  }
  return "border-slate-300 bg-slate-50 text-slate-700";
}

function buildPersonalSupportRow(account: BackendMerchantAccount): MerchantUserRow | null {
  const accountId =
    normalizeMerchantIdValue(account.accountId) ||
    normalizeMerchantIdValue(account.loginId) ||
    normalizeMerchantIdValue(account.merchantId);
  if (!accountId) return null;
  const timestamp = account.createdAt ?? nextIsoNow();
  const displayName = pickPreferredText(account.username, account.loginId, account.email, accountId, "个人用户");
  const site: Site = {
    id: accountId,
    tenantId: "personal-support",
    merchantName: displayName,
    domainPrefix: "",
    domainSuffix: "",
    contactAddress: "",
    contactName: displayName,
    contactPhone: "",
    contactEmail: account.email,
    name: displayName,
    domain: "",
    categoryId: "personal-support",
    category: "个人用户",
    industry: "",
    status: account.personalServicePaused ? "offline" : "online",
    publishedVersion: 0,
    lastPublishedAt: null,
    features: createFeaturePackage("basic"),
    location: {
      countryCode: "",
      country: "",
      provinceCode: "",
      province: "",
      city: "",
    },
    serviceExpiresAt: null,
    permissionConfig: createDefaultMerchantPermissionConfig(),
    merchantCardImageUrl: "",
    chatAvatarImageUrl: "",
    merchantCardImageOpacity: 1,
    sortConfig: createDefaultMerchantSortConfig(),
    configHistory: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return {
    site,
    hasSite: false,
    hasLocalSite: false,
    backendAccount: account,
    merchantId: accountId,
    loginAccount: account.email || account.loginId || account.username || accountId,
    userEmail: account.email || "-",
    merchantName: displayName,
    prefix: "-",
    industry: "个人用户",
    city: "-",
    sizeBytes: 0,
    sizeKnown: false,
    visits: { today: 0, day7: 0, day30: 0, total: 0 },
    visitsKnown: false,
    registerAt: timestamp,
    expireAt: null,
    expired: false,
    statusLabel: account.personalServicePaused ? "暂停" : "正常",
    statusKey: account.personalServicePaused ? "paused" : "active",
  };
}

function formatBackendAccountSourceLabel(account: Pick<BackendMerchantAccount, "manualCreated">) {
  return account.manualCreated ? "手动创建" : "前台注册";
}

function describeBackendMerchantAccountsError(message: string) {
  if (!message) return "";
  if (message === "merchant_account_timeout") {
    return "后端用户接口超时，当前先显示本地站点用户。";
  }
  if (message === "merchant_account_network_failed") {
    return "后端用户接口网络请求失败，请刷新后重试。";
  }
  if (message === "merchant_account_load_failed") {
    return "后端注册账号接口暂时不可用，当前先显示本地站点用户。";
  }
  if (/merchant_account_http_401/i.test(message)) {
    return "后端注册账号接口未授权，请重新登录超级后台。";
  }
  if (/merchant_account_http_5\d{2}/i.test(message)) {
    return "后端注册账号接口暂时不可用，当前先显示本地站点用户。";
  }
  if (/PGRST002|schema cache/i.test(message)) {
    return "Supabase 数据库 schema cache 暂时不可用，请稍后重试。";
  }
  if (/Database error finding users/i.test(message)) {
    return "Supabase Auth 用户列表暂时不可用，请稍后重试。";
  }
  return message;
}

function describeBackendMerchantAccountsWarning(message: string) {
  if (!message) return "";
  const descriptions = message
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      if (item === "auth_users_unavailable") {
        return "认证用户列表暂时不可用，已先显示商户表账号；个人账号可能暂时不完整。";
      }
      if (item === "merchant_rows_unavailable") {
        return "商户表读取暂时不可用，已先显示快照/认证账号数据；列表可能暂时不完整。";
      }
      if (item === "merchant_rows_empty_fallback") {
        return "商户表暂时返回空列表，已使用发布快照显示商户账号。";
      }
      return item;
    });
  return descriptions.join(" ");
}

function merchantIdRuleTypeLabel(type: MerchantIdRule["type"]) {
  if (type === "exact") return "单个号码";
  if (type === "range") return "号段范围";
  return "通配规则";
}

function describeMerchantIdRuleExpression(rule: MerchantIdRule) {
  if (rule.type !== "pattern") return rule.expression;
  return `${rule.expression}（* 表示任意单个数字）`;
}

function publishStatusLabel(status: PublishStatus) {
  if (status === "success") return "发布成功";
  if (status === "failed") return "发布失败";
  return "回滚";
}

function siteStatusLabel(status: SiteStatus) {
  if (status === "online") return "在线";
  if (status === "maintenance") return "维护中";
  return "离线";
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

function formatOptionalBytes(bytes: number, known: boolean) {
  return known ? formatBytes(bytes) : "-";
}

function formatOptionalCount(value: number, known: boolean) {
  return known ? `${value}` : "-";
}

function estimateUtf8Size(text: string) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length;
  return text.length;
}

function daysBetweenNow(isoDate: string, nowMs: number) {
  const at = new Date(isoDate).getTime();
  if (!Number.isFinite(at)) return Number.POSITIVE_INFINITY;
  return (nowMs - at) / 86400_000;
}

function readMerchantPublishedBytes(siteId: string) {
  if (typeof window === "undefined") return 0;
  const scopedKey = `merchant-space:homeBlocks:published:v1:${buildSiteStoreScope(siteId)}`;
  const fallbackKey = "merchant-space:homeBlocks:published:v1";
  const raw = localStorage.getItem(scopedKey) ?? (siteId === "site-main" ? localStorage.getItem(fallbackKey) : null);
  if (!raw) return 0;
  return estimateUtf8Size(raw);
}

function readSuperAdminPageViewDailyStats(): Record<string, Record<string, number>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SUPER_ADMIN_PAGE_VIEW_DAILY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};
    const next: Record<string, Record<string, number>> = {};
    Object.entries(parsed).forEach(([bucket, dayStats]) => {
      if (!dayStats || typeof dayStats !== "object") return;
      const safeStats: Record<string, number> = {};
      Object.entries(dayStats as Record<string, unknown>).forEach(([day, value]) => {
        if (typeof value === "number" && Number.isFinite(value) && value > 0) {
          safeStats[day] = Math.round(value);
        }
      });
      if (Object.keys(safeStats).length > 0) next[bucket] = safeStats;
    });
    return next;
  } catch {
    return {};
  }
}

function readMerchantVisits(siteId: string, nowMs: number): MerchantVisits {
  const all = readSuperAdminPageViewDailyStats();
  const prefix = `site:${siteId}:`;
  let today = 0;
  let day7 = 0;
  let day30 = 0;
  let total = 0;

  Object.entries(all).forEach(([bucket, stats]) => {
    if (!bucket.startsWith(prefix)) return;
    Object.entries(stats).forEach(([day, value]) => {
      const count = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
      if (count <= 0) return;
      total += count;
      const diff = daysBetweenNow(day, nowMs);
      if (diff < 1) today += count;
      if (diff < 7) day7 += count;
      if (diff < 30) day30 += count;
    });
  });

  return { today, day7, day30, total };
}

const MAX_MERCHANT_CARD_IMAGE_DATA_URL_BYTES = 900_000;
const MAX_PLATFORM_STATE_STORAGE_BYTES = 4_500_000;
const MERCHANT_CARD_IMAGE_MAX_SIDE = 1280;
const MERCHANT_CARD_IMAGE_MIN_SIDE = 160;
const MERCHANT_CARD_IMAGE_TARGET_BYTES = 80_000;
const STORAGE_SAFE_AUDIT_RECORDS = 500;
const STORAGE_SAFE_ALERT_RECORDS = 240;
const STORAGE_SAFE_APPROVAL_RECORDS = 300;
const STORAGE_SAFE_PUBLISH_RECORDS = 360;

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("读取图片失败，请重试"));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error("读取图片失败，请重试"));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("解析图片失败，请更换图片"));
    image.src = src;
  });
}

async function optimizeMerchantCardImage(file: File) {
  const original = await readFileAsDataUrl(file);
  if (!file.type.startsWith("image/")) {
    throw new Error("仅支持上传图片文件");
  }
  if (file.type === "image/svg+xml") {
    return original;
  }
  const image = await loadImageElement(original);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("图片尺寸异常，请更换图片");
  }
  const originalBytes = estimateUtf8Size(original);
  if (originalBytes <= MERCHANT_CARD_IMAGE_TARGET_BYTES && Math.max(width, height) <= MERCHANT_CARD_IMAGE_MAX_SIDE) {
    return original;
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("图片处理失败，请重试");

  const maxSide = Math.max(width, height);
  const initialSide = Math.min(MERCHANT_CARD_IMAGE_MAX_SIDE, Math.max(MERCHANT_CARD_IMAGE_MIN_SIDE, Math.round(maxSide)));
  const sideCandidates: number[] = [];
  let side = initialSide;
  while (side >= MERCHANT_CARD_IMAGE_MIN_SIDE) {
    if (!sideCandidates.includes(side)) sideCandidates.push(side);
    if (side === MERCHANT_CARD_IMAGE_MIN_SIDE) break;
    const next = Math.max(MERCHANT_CARD_IMAGE_MIN_SIDE, Math.round(side * 0.82));
    if (next === side) break;
    side = next;
  }
  if (!sideCandidates.includes(MERCHANT_CARD_IMAGE_MIN_SIDE)) sideCandidates.push(MERCHANT_CARD_IMAGE_MIN_SIDE);

  const outputCandidates: Array<{ type: "image/webp" | "image/jpeg"; quality: number[] }> = [
    { type: "image/webp", quality: [0.88, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4, 0.32, 0.24, 0.18] },
    { type: "image/jpeg", quality: [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.22, 0.16] },
  ];

  let best = original;
  let bestBytes = originalBytes;
  let reachedTarget = bestBytes <= MERCHANT_CARD_IMAGE_TARGET_BYTES;

  for (const candidateSide of sideCandidates) {
    const scale = Math.min(1, candidateSide / maxSide);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

    for (const format of outputCandidates) {
      for (const quality of format.quality) {
        const next = canvas.toDataURL(format.type, quality);
        if (!next || !next.startsWith("data:image/")) continue;
        const nextBytes = estimateUtf8Size(next);
        if (nextBytes < bestBytes) {
          best = next;
          bestBytes = nextBytes;
          reachedTarget = bestBytes <= MERCHANT_CARD_IMAGE_TARGET_BYTES;
        }
      }
    }

    if (reachedTarget && bestBytes <= MAX_MERCHANT_CARD_IMAGE_DATA_URL_BYTES) {
      break;
    }
  }

  return best;
}

async function uploadMerchantCardImageDataUrlToSupabase(dataUrl: string, siteHint = "merchant-card") {
  return uploadImageDataUrlToPublicStorage(dataUrl, siteHint, "business-card-background");
}

function parseDateInputToIso(value: string) {
  const raw = value.trim();
  if (!raw) return null;
  const at = new Date(`${raw}T00:00:00`).getTime();
  if (!Number.isFinite(at)) return null;
  return new Date(at).toISOString();
}

function isoToDateInput(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function rankInput(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.max(1, Math.round(value))}` : "";
}

function parseRankInput(value: string) {
  const raw = value.trim();
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.max(1, Math.round(num));
}

function isGradientToken(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^(linear-gradient|radial-gradient|conic-gradient)\(/i.test(trimmed);
}

function buildTypographyInlineStyle(style: TypographyEditableProps | undefined): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  const fontFamily = (style?.fontFamily ?? "").trim();
  const fontColor = (style?.fontColor ?? "").trim();
  if (fontFamily) result.fontFamily = fontFamily;
  if (typeof style?.fontSize === "number" && Number.isFinite(style.fontSize) && style.fontSize > 0) {
    result.fontSize = Math.max(8, Math.min(120, style.fontSize));
  }
  if (style?.fontWeight) result.fontWeight = style.fontWeight;
  if (style?.fontStyle) result.fontStyle = style.fontStyle;
  if (style?.textDecoration) result.textDecoration = style.textDecoration;
  if (fontColor) {
    if (isGradientToken(fontColor)) {
      result.backgroundImage = fontColor;
      result.backgroundClip = "text";
      result.WebkitBackgroundClip = "text";
      result.color = "transparent";
    } else {
      result.color = fontColor;
    }
  }
  return result;
}

const DEFAULT_MERCHANT_CARD_TEXT_LAYOUT: Record<MerchantCardTextRole, { x: number; y: number }> = {
  name: { x: 0, y: 0 },
  industry: { x: 0, y: 30 },
  domain: { x: 0, y: 52 },
};

function resolveMerchantCardTextPosition(layout: MerchantCardTextLayoutConfig | undefined, role: MerchantCardTextRole) {
  const fallback = DEFAULT_MERCHANT_CARD_TEXT_LAYOUT[role];
  const current = layout?.[role] ?? {};
  const x = typeof current.x === "number" && Number.isFinite(current.x) ? Math.max(0, Math.round(current.x)) : fallback.x;
  const y = typeof current.y === "number" && Number.isFinite(current.y) ? Math.max(0, Math.round(current.y)) : fallback.y;
  return { x, y };
}

type MerchantListPreviewProps = {
  merchantCardTypography?: Partial<Record<MerchantCardTextRole, TypographyEditableProps>>;
  merchantCardTextLayout?: MerchantCardTextLayoutConfig;
  merchantCardTextBoxVisible?: boolean;
};

function pickMerchantListBlock(blocks: Block[]) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;
  const planConfig = getPagePlanConfigFromBlocks(blocks);
  const activePlan = planConfig.plans.find((plan) => plan.id === planConfig.activePlanId) ?? planConfig.plans[0];
  const activePage =
    activePlan?.pages?.find((page) => page.id === activePlan.activePageId) ?? activePlan?.pages?.[0];
  const pageBlocks = activePage?.blocks ?? activePlan?.blocks ?? blocks;
  const fromActivePage = pageBlocks.find((item) => item.type === "merchant-list");
  if (fromActivePage) return fromActivePage;
  for (const plan of planConfig.plans) {
    const direct = plan.blocks.find((item) => item.type === "merchant-list");
    if (direct) return direct;
    for (const page of plan.pages) {
      const found = page.blocks.find((item) => item.type === "merchant-list");
      if (found) return found;
    }
  }
  return blocks.find((item) => item.type === "merchant-list") ?? null;
}

type MerchantVisits = { today: number; day7: number; day30: number; total: number };

const EMPTY_BLOCKS: Block[] = [];
const RELEASE_REGRESSION_CHECKLIST = [
  { id: "new-user-nav-tip", label: "新用户后台默认仅导航区块，并展示“在此处增加区块”引导" },
  { id: "merchant-info-guard", label: "未填商户信息时不能去前台，商户信息按钮有高亮/抖动提示" },
  { id: "merchant-card-preview-sync", label: "配置中的商户框预览文字样式/排布与超级后台对应区块一致" },
  { id: "contact-font-sync", label: "联系方式区块字体样式前后台一致（含固定前缀）" },
  { id: "manual-rank-fallback", label: "排序数字生效；同排名时按默认排序规则决定先后" },
] as const;
const INLINE_IMAGE_HISTORY_PLACEHOLDER = "__inline_image_omitted__";
const SORT_PREVIEW_FILTER_LABELS = {
  all: "全部",
  country: "同国家",
  province: "同省",
  city: "同城",
} as const;
const RELEASE_CHECKLIST_STORAGE_KEY_PREFIX = "merchant-space:release-checklist:v1";
const MERCHANT_USER_PAGE_SIZE_DEFAULT = 20;
const ACCOUNT_DELETE_VERIFICATION_EMAIL = "caimin6669@qq.com";
type SortPreviewScope = "recommended" | "industry";
type SortPreviewLevel = "country" | "province" | "city" | null;
type SortPreviewFilter = "all" | "country" | "province" | "city";

function createEmptyReleaseChecklistState() {
  return RELEASE_REGRESSION_CHECKLIST.reduce<Record<string, boolean>>((acc, item) => {
    acc[item.id] = false;
    return acc;
  }, {});
}

function normalizeReleaseChecklistState(value: unknown) {
  const base = createEmptyReleaseChecklistState();
  if (!value || typeof value !== "object") return base;
  const record = value as Record<string, unknown>;
  RELEASE_REGRESSION_CHECKLIST.forEach((item) => {
    base[item.id] = record[item.id] === true;
  });
  return base;
}

function releaseChecklistStorageKeyForToday(date = new Date()) {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${RELEASE_CHECKLIST_STORAGE_KEY_PREFIX}:${yyyy}-${mm}-${dd}`;
}

function loadReleaseChecklistStateFromStorage() {
  if (typeof window === "undefined") return createEmptyReleaseChecklistState();
  try {
    const raw = window.localStorage.getItem(releaseChecklistStorageKeyForToday());
    if (!raw) return createEmptyReleaseChecklistState();
    return normalizeReleaseChecklistState(JSON.parse(raw));
  } catch {
    return createEmptyReleaseChecklistState();
  }
}

function createMerchantConfigSnapshot(site: Site): MerchantConfigSnapshot {
  return {
    serviceExpiresAt: site.serviceExpiresAt ?? null,
    permissionConfig: site.permissionConfig ?? createDefaultMerchantPermissionConfig(),
    merchantCardImageUrl: (site.merchantCardImageUrl ?? "").trim(),
    chatAvatarImageUrl: (site.chatAvatarImageUrl ?? "").trim(),
    contactVisibility: site.contactVisibility ?? createDefaultMerchantContactVisibility(),
    merchantCardImageOpacity: normalizeUnitInterval(site.merchantCardImageOpacity, 1),
    sortConfig: site.sortConfig ?? createDefaultMerchantSortConfig(),
  };
}

function buildSnapshotBackedSite(
  snapshot: MerchantListPublishedSite,
  templateSite: Site | null,
  configHistory: MerchantConfigHistoryEntry[],
): Site {
  const timestamp = snapshot.createdAt || nextIsoNow();
  const prefix = normalizePublishedSitePrefix(snapshot.domainPrefix || snapshot.domainSuffix);
  const merchantName = (snapshot.merchantName ?? "").trim() || snapshot.name || snapshot.id;
  return {
    id: snapshot.id,
    tenantId: templateSite?.tenantId ?? "backend-only",
    merchantName,
    signature: (snapshot.signature ?? "").trim(),
    domainPrefix: prefix,
    domainSuffix: prefix,
    contactAddress: (snapshot.contactAddress ?? "").trim(),
    contactName: (snapshot.contactName ?? "").trim(),
    contactPhone: (snapshot.contactPhone ?? "").trim(),
    contactEmail: (snapshot.contactEmail ?? "").trim(),
    name: (snapshot.name ?? "").trim() || merchantName || snapshot.id,
    domain: (snapshot.domain ?? "").trim() || buildMerchantFrontendHref(snapshot.id, prefix),
    categoryId: templateSite?.categoryId ?? "snapshot",
    category: (snapshot.category ?? "").trim() || (templateSite?.category ?? "商户"),
    industry: normalizeMerchantIndustryValue(snapshot.industry),
    status: snapshot.status ?? "online",
    publishedVersion: 0,
    lastPublishedAt: null,
    features: templateSite?.features ?? createFeaturePackage("basic"),
    location: mergeSnapshotLocation(templateSite?.location, snapshot.location),
    serviceExpiresAt: snapshot.serviceExpiresAt ?? null,
    permissionConfig: snapshot.permissionConfig ?? createDefaultMerchantPermissionConfig(),
    merchantCardImageUrl: (snapshot.merchantCardImageUrl ?? "").trim(),
    merchantCardImageOpacity: normalizeUnitInterval(snapshot.merchantCardImageOpacity, 1),
    chatAvatarImageUrl: (snapshot.chatAvatarImageUrl ?? "").trim(),
    contactVisibility: snapshot.contactVisibility ?? createDefaultMerchantContactVisibility(),
    businessCards: snapshot.businessCards ?? [],
    sortConfig: snapshot.sortConfig ?? createDefaultMerchantSortConfig(),
    configHistory,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function applyServerMerchantSnapshotPayloadToState(
  state: PlatformState,
  payload: PlatformMerchantSnapshotPayload,
): PlatformState {
  if (
    payload.snapshot.length === 0 &&
    Object.keys(payload.merchantConfigHistoryBySiteId ?? {}).length === 0
  ) {
    return state;
  }
  const snapshotById = new Map(payload.snapshot.map((site) => [site.id, site] as const));
  const serverHistoryBySiteId = payload.merchantConfigHistoryBySiteId ?? {};
  const templateSite = state.sites.find((site) => site.id === "site-main") ?? state.sites[0] ?? null;
  const nextSites = state.sites.map((site) => {
    const snapshot = snapshotById.get(site.id);
    if (!snapshot) return site;
    snapshotById.delete(site.id);
    const serverHistory = serverHistoryBySiteId[site.id];
    return {
      ...applyBackendProfileSnapshot(site, snapshot, site.contactEmail),
      configHistory:
        Array.isArray(serverHistory) && serverHistory.length > 0
          ? mergeMerchantConfigHistoryEntries(serverHistory)
          : site.configHistory ?? [],
    };
  });

  snapshotById.forEach((snapshot, siteId) => {
    nextSites.push(
      buildSnapshotBackedSite(
        snapshot,
        templateSite,
        mergeMerchantConfigHistoryEntries(serverHistoryBySiteId[siteId]),
      ),
    );
  });

  return {
    ...state,
    sites: nextSites,
    homeLayout: {
      ...state.homeLayout,
      merchantDefaultSortRule:
        payload.snapshot.length > 0
          ? payload.defaultSortRule || state.homeLayout.merchantDefaultSortRule
          : state.homeLayout.merchantDefaultSortRule,
    },
  };
}

function compactSnapshotForHistory(snapshot: MerchantConfigSnapshot): MerchantConfigSnapshot {
  const image = (snapshot.merchantCardImageUrl ?? "").trim();
  const compactImage = /^data:image\//i.test(image) ? INLINE_IMAGE_HISTORY_PLACEHOLDER : image;
  return {
    ...snapshot,
    merchantCardImageUrl: compactImage,
  };
}

function compactMerchantConfigHistory(history: MerchantConfigHistoryEntry[] | undefined): MerchantConfigHistoryEntry[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  return history.map((item) => ({
    ...item,
    before: compactSnapshotForHistory(item.before),
    after: compactSnapshotForHistory(item.after),
  }));
}

function compactSitesForStorage(sites: Site[]): Site[] {
  return sites.map((site) => ({
    ...site,
    merchantCardImageUrl: compactMerchantCardImageForStorage(site.merchantCardImageUrl),
    configHistory: [],
  }));
}

function isInlineImageHistoryPlaceholder(value: string | null | undefined) {
  return (value ?? "").trim() === INLINE_IMAGE_HISTORY_PLACEHOLDER;
}

function compactMerchantCardImageForStorage(value: string | null | undefined) {
  const image = (value ?? "").trim();
  if (!image) return "";
  if (!/^data:image\//i.test(image)) return image;
  return estimateUtf8Size(image) <= MAX_MERCHANT_CARD_IMAGE_DATA_URL_BYTES ? image : "";
}

function compactPlatformStateForStorage(state: PlatformState): PlatformState {
  return {
    ...state,
    sites: compactSitesForStorage(state.sites),
    audits: state.audits.slice(0, STORAGE_SAFE_AUDIT_RECORDS),
    alerts: state.alerts.slice(0, STORAGE_SAFE_ALERT_RECORDS),
    approvals: state.approvals.slice(0, STORAGE_SAFE_APPROVAL_RECORDS),
    publishRecords: state.publishRecords.slice(0, STORAGE_SAFE_PUBLISH_RECORDS),
  };
}

function appendMerchantConfigHistory(
  history: MerchantConfigHistoryEntry[] | undefined,
  entry: MerchantConfigHistoryEntry,
) {
  return [entry, ...compactMerchantConfigHistory(history)];
}

function resolveSortPreviewLevel(site: Site): SortPreviewLevel {
  if ((site.location?.city ?? "").trim()) return "city";
  if ((site.location?.provinceCode ?? "").trim() || (site.location?.province ?? "").trim()) return "province";
  if ((site.location?.countryCode ?? "").trim() || (site.location?.country ?? "").trim()) return "country";
  return null;
}

function getManualRankValue(
  sortConfig: MerchantSortConfig,
  scope: SortPreviewScope,
  level: SortPreviewLevel,
) {
  if (!level) return null;
  const value =
    scope === "recommended"
      ? level === "country"
        ? sortConfig.recommendedCountryRank
        : level === "province"
          ? sortConfig.recommendedProvinceRank
          : sortConfig.recommendedCityRank
      : level === "country"
        ? sortConfig.industryCountryRank
        : level === "province"
          ? sortConfig.industryProvinceRank
          : sortConfig.industryCityRank;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(1, Math.round(value));
}

function compareByMerchantDefaultRule(
  left: Site,
  right: Site,
  sortRule: MerchantSortRule,
  visit30BySiteId: Map<string, number>,
) {
  const leftName = ((left.merchantName ?? "").trim() || left.name).trim();
  const rightName = ((right.merchantName ?? "").trim() || right.name).trim();
  if (sortRule === "name_asc") {
    const byName = leftName.localeCompare(rightName, "zh-CN");
    if (byName !== 0) return byName;
  } else if (sortRule === "name_desc") {
    const byName = rightName.localeCompare(leftName, "zh-CN");
    if (byName !== 0) return byName;
  } else if (sortRule === "created_asc") {
    const byCreated = new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
    if (byCreated !== 0) return byCreated;
  } else if (sortRule === "monthly_views_desc") {
    const byViews = (visit30BySiteId.get(right.id) ?? 0) - (visit30BySiteId.get(left.id) ?? 0);
    if (byViews !== 0) return byViews;
  } else {
    const byCreated = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
    if (byCreated !== 0) return byCreated;
  }
  const fallbackCreated = new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
  if (fallbackCreated !== 0) return fallbackCreated;
  return leftName.localeCompare(rightName, "zh-CN");
}

function getSiteDisplayName(site: Site) {
  return ((site.merchantName ?? "").trim() || site.name || "").trim();
}

function normalizeSortPreviewLocationKey(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function matchSortPreviewFilter(site: Site, selectedSite: Site, filter: SortPreviewFilter) {
  if (filter === "all") return true;
  const selectedCountry = normalizeSortPreviewLocationKey(
    selectedSite.location.countryCode || selectedSite.location.country,
  );
  const selectedProvince = normalizeSortPreviewLocationKey(
    selectedSite.location.provinceCode || selectedSite.location.province,
  );
  const selectedCity = normalizeSortPreviewLocationKey(selectedSite.location.city);
  const siteCountry = normalizeSortPreviewLocationKey(site.location.countryCode || site.location.country);
  const siteProvince = normalizeSortPreviewLocationKey(site.location.provinceCode || site.location.province);
  const siteCity = normalizeSortPreviewLocationKey(site.location.city);
  if (filter === "country") return !!selectedCountry && selectedCountry === siteCountry;
  if (filter === "province") return !!selectedProvince && selectedProvince === siteProvince;
  return !!selectedCity && selectedCity === siteCity;
}

function describePermissionValue(
  key: keyof MerchantConfigSnapshot["permissionConfig"],
  value: MerchantConfigSnapshot["permissionConfig"][keyof MerchantConfigSnapshot["permissionConfig"]],
) {
  if (
    key === "allowBusinessCardLinkMode" ||
    key === "allowBusinessCardIntroVideo" ||
    key === "allowBookingEmailPrefill" ||
    key === "allowBookingAutoEmail" ||
    key === "allowInsertBackground" ||
    key === "allowThemeEffects" ||
    key === "allowButtonBlock" ||
    key === "allowGalleryBlock" ||
    key === "allowMusicBlock" ||
    key === "allowProductBlock" ||
    key === "allowOrderManagement" ||
    key === "allowEnterpriseManagement" ||
    key === "allowEmployeeAttendance" ||
    key === "allowCouponModule" ||
    key === "allowCouponBlock" ||
    key === "allowMembershipManagement" ||
    key === "allowPointsRedemption" ||
    key === "allowBookingBlock"
  ) {
    return value === true ? "是" : "否";
  }
  return `${value ?? "-"}`;
}

function describeSortRankValue(value: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.max(1, Math.round(value))}` : "默认规则";
}

function buildMerchantConfigDiffLines(current: MerchantConfigSnapshot, target: MerchantConfigSnapshot) {
  const lines: string[] = [];
  if ((current.serviceExpiresAt ?? null) !== (target.serviceExpiresAt ?? null)) {
    lines.push(`到期时间：${fmt(current.serviceExpiresAt)} -> ${fmt(target.serviceExpiresAt)}`);
  }
  if ((current.merchantCardImageUrl ?? "").trim() !== (target.merchantCardImageUrl ?? "").trim()) {
    const fromLabel = (current.merchantCardImageUrl ?? "").trim() ? "已配置" : "未配置";
    const toLabel = (target.merchantCardImageUrl ?? "").trim() ? "已配置" : "未配置";
    lines.push(`商户卡图片：${fromLabel} -> ${toLabel}`);
  }
  if (normalizeUnitInterval(current.merchantCardImageOpacity, 1) !== normalizeUnitInterval(target.merchantCardImageOpacity, 1)) {
    lines.push(
      `商户卡图片透明度：${Math.round(normalizeUnitInterval(current.merchantCardImageOpacity, 1) * 100)}% -> ${Math.round(normalizeUnitInterval(target.merchantCardImageOpacity, 1) * 100)}%`,
    );
  }
  const permissionFields: Array<{
    key: keyof MerchantConfigSnapshot["permissionConfig"];
    label: string;
  }> = [
    { key: "planLimit", label: "方案上限" },
    { key: "pageLimit", label: "页面上限" },
    { key: "businessCardLimit", label: "名片夹上限" },
    { key: "allowBusinessCardLinkMode", label: "可链接模式名片" },
    { key: "allowBusinessCardIntroVideo", label: "可开场视频" },
    { key: "businessCardIntroVideoLimitMb", label: "开场视频成品上限(MB)" },
    { key: "allowBookingEmailPrefill", label: "邮件自动带入预约信息" },
    { key: "allowBookingAutoEmail", label: "可自动发预约邮件" },
    { key: "businessCardBackgroundImageLimitKb", label: "名片背景图上限(KB)" },
    { key: "businessCardContactImageLimitKb", label: "联系卡展示图上限(KB)" },
    { key: "businessCardExportImageLimitKb", label: "导出名片图片上限(KB)" },
    { key: "commonBlockImageLimitKb", label: "通用区块图片上限(KB)" },
    { key: "galleryBlockImageLimitKb", label: "相册区块图片上限(KB)" },
    { key: "publishSizeLimitMb", label: "发布体积上限(MB)" },
    { key: "allowInsertBackground", label: "可插入背景" },
    { key: "allowThemeEffects", label: "可主题效果" },
    { key: "allowButtonBlock", label: "可按钮区块" },
    { key: "allowGalleryBlock", label: "可相册区块" },
    { key: "allowMusicBlock", label: "可音乐区块" },
    { key: "allowProductBlock", label: "可产品区块" },
    { key: "allowOrderManagement", label: "可订单管理" },
    { key: "allowEnterpriseManagement", label: "可企业管理" },
    { key: "allowEmployeeAttendance", label: "可员工考勤" },
    { key: "allowCouponModule", label: "可优惠券模块" },
    { key: "allowCouponBlock", label: "可优惠券区块" },
    { key: "allowMembershipManagement", label: "可会员管理" },
    { key: "allowPointsRedemption", label: "可积分兑换" },
    { key: "allowBookingBlock", label: "可预约区块" },
  ];
  permissionFields.forEach(({ key, label }) => {
    const fromValue = current.permissionConfig[key];
    const toValue = target.permissionConfig[key];
    if (fromValue === toValue) return;
    lines.push(`权限-${label}：${describePermissionValue(key, fromValue)} -> ${describePermissionValue(key, toValue)}`);
  });
  const sortFields: Array<{ key: keyof MerchantSortConfig; label: string }> = [
    { key: "recommendedCountryRank", label: "推荐-国家排序" },
    { key: "recommendedProvinceRank", label: "推荐-省排序" },
    { key: "recommendedCityRank", label: "推荐-城市排序" },
    { key: "industryCountryRank", label: "行业-国家排序" },
    { key: "industryProvinceRank", label: "行业-省排序" },
    { key: "industryCityRank", label: "行业-城市排序" },
  ];
  sortFields.forEach(({ key, label }) => {
    const fromValue = current.sortConfig[key];
    const toValue = target.sortConfig[key];
    if (fromValue === toValue) return;
    lines.push(`排序-${label}：${describeSortRankValue(fromValue)} -> ${describeSortRankValue(toValue)}`);
  });
  return lines;
}

function buildMerchantConfigHistoryEntry(input: {
  operator: string;
  summary: string;
  changes: string[];
  before: MerchantConfigSnapshot;
  after: MerchantConfigSnapshot;
}): MerchantConfigHistoryEntry {
  return {
    id: `merchant-config-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: nextIsoNow(),
    operator: input.operator,
    summary: input.summary.trim() || "配置更新",
    changes: input.changes.map((item) => item.trim()).filter(Boolean),
    before: compactSnapshotForHistory(input.before),
    after: compactSnapshotForHistory(input.after),
  };
}

function resolveMerchantConfigHistoryChanges(history: MerchantConfigHistoryEntry) {
  const explicitChanges = Array.isArray(history.changes) ? history.changes.map((item) => item.trim()).filter(Boolean) : [];
  if (explicitChanges.length > 0) return explicitChanges;
  return buildMerchantConfigDiffLines(history.before, history.after);
}

type PortalDraft = {
  heroTitle: string;
  heroSubtitle: string;
  sections: HomeLayoutSection[];
};

type MerchantSiteContext = {
  site: Site;
  userEmail: string;
  prefix: string;
  industry: string;
  city: string;
  sizeBytes: number;
  visits: MerchantVisits;
  expireAt: string | null;
  expired: boolean;
  statusKey: "active" | "paused";
  statusLabel: "正常" | "暂停";
};

type MerchantUserRow = {
  site: Site;
  hasSite: boolean;
  hasLocalSite: boolean;
  backendAccount: BackendMerchantAccount | null;
  merchantId: string;
  loginAccount: string;
  userEmail: string;
  merchantName: string;
  prefix: string;
  industry: string;
  city: string;
  sizeBytes: number;
  sizeKnown: boolean;
  visits: MerchantVisits;
  visitsKnown: boolean;
  registerAt: string;
  expireAt: string | null;
  expired: boolean;
  statusLabel: "正常" | "暂停" | "已建站" | "未建站";
  statusKey: "active" | "paused" | "linked" | "unlinked";
};

type SupportForwardTarget = {
  merchantId: string;
  siteId: string;
  merchantName: string;
  merchantEmail: string;
};

type BackendMerchantAccount = {
  accountType: "merchant" | "personal";
  accountId: string;
  merchantId: string;
  merchantName: string;
  email: string;
  username: string;
  loginId: string;
  createdAt: string | null;
  authUserId: string | null;
  emailConfirmed: boolean;
  emailVerificationKnown?: boolean;
  emailConfirmedAt: string | null;
  lastSignInAt: string | null;
  manualCreated: boolean;
  hasPublishedSite: boolean;
  siteSlug: string;
  siteUpdatedAt: string | null;
  publishedBytes: number;
  publishedBytesKnown: boolean;
  visits: MerchantVisits;
  visitsKnown: boolean;
  profileSnapshot: MerchantListPublishedSite | null;
  profileConfigHistory: MerchantConfigHistoryEntry[];
  personalServiceConfig: PersonalAccountServiceConfig | null;
  personalServicePaused: boolean;
};

function getBackendAccountSelectionKey(account: BackendMerchantAccount | null | undefined) {
  return (
    String(account?.authUserId ?? "").trim() ||
    String(account?.accountId ?? "").trim() ||
    String(account?.email ?? "").trim() ||
    String(account?.loginId ?? "").trim()
  );
}

type MerchantTableSortField =
  | "seq"
  | "user"
  | "id"
  | "name"
  | "prefix"
  | "industry"
  | "city"
  | "size"
  | "monthlyViews"
  | "registerAt"
  | "expireAt"
  | "status";

type SuperAdminMenuKey =
  | "site_editor"
  | "template_library"
  | "user_manage"
  | "support_messages"
  | "merchant_id_rules"
  | "trusted_devices"
  | "stats"
  | "online_payments"
  | "logs";

type OnlinePaymentTab = "subscriptions" | "merchant_collections";

type OnlinePaymentSubscriptionRow = {
  merchantId: string;
  merchantName: string;
  merchantEmail: string;
  domainPrefix: string;
  planKey: string;
  planLabel: string;
  billingInterval: string;
  status: string;
  entitled: boolean;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  stripeCheckoutSessionId: string;
  stripePriceId: string;
  updatedAt: string;
  rulesFinalized: boolean;
  paymentFeatures: {
    allowPaymentModule: boolean;
    allowMerchantConnectPayments: boolean;
  };
};

type OnlinePaymentBillingEventRow = {
  id: string;
  type: string;
  merchantId: string;
  processedAt: string;
};

type OnlinePaymentMerchantCollectionRow = {
  merchantId: string;
  merchantName: string;
  merchantEmail: string;
  domainPrefix: string;
  connectStatus: string;
  splitStatus: string;
  collectionItems: {
    booking: boolean;
    order: boolean;
    membershipRecharge: boolean;
  };
  updatedAt: string;
};

type OnlinePaymentDashboardPayload = {
  loadedAt: string;
  subscriptionRulesFinalized: boolean;
  subscriptions: OnlinePaymentSubscriptionRow[];
  billingEvents: OnlinePaymentBillingEventRow[];
  merchantCollections: OnlinePaymentMerchantCollectionRow[];
};

const EMPTY_ONLINE_PAYMENT_DASHBOARD: OnlinePaymentDashboardPayload = {
  loadedAt: "",
  subscriptionRulesFinalized: false,
  subscriptions: [],
  billingEvents: [],
  merchantCollections: [],
};

function normalizeOnlinePaymentDashboardPayload(value: unknown): OnlinePaymentDashboardPayload {
  const input = value && typeof value === "object" ? (value as Partial<OnlinePaymentDashboardPayload>) : {};
  const normalizeSubscription = (row: unknown): OnlinePaymentSubscriptionRow | null => {
    if (!row || typeof row !== "object") return null;
    const item = row as Partial<OnlinePaymentSubscriptionRow>;
    const merchantId = String(item.merchantId ?? "").trim();
    if (!merchantId) return null;
    return {
      merchantId,
      merchantName: String(item.merchantName ?? "").trim(),
      merchantEmail: String(item.merchantEmail ?? "").trim(),
      domainPrefix: String(item.domainPrefix ?? "").trim(),
      planKey: String(item.planKey ?? "").trim(),
      planLabel: String(item.planLabel ?? "").trim(),
      billingInterval: String(item.billingInterval ?? "").trim(),
      status: String(item.status ?? "").trim(),
      entitled: item.entitled === true,
      currentPeriodStart: item.currentPeriodStart ?? null,
      currentPeriodEnd: item.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: item.cancelAtPeriodEnd === true,
      stripeCustomerId: String(item.stripeCustomerId ?? "").trim(),
      stripeSubscriptionId: String(item.stripeSubscriptionId ?? "").trim(),
      stripeCheckoutSessionId: String(item.stripeCheckoutSessionId ?? "").trim(),
      stripePriceId: String(item.stripePriceId ?? "").trim(),
      updatedAt: String(item.updatedAt ?? "").trim(),
      rulesFinalized: item.rulesFinalized === true,
      paymentFeatures: {
        allowPaymentModule: item.paymentFeatures?.allowPaymentModule === true,
        allowMerchantConnectPayments: item.paymentFeatures?.allowMerchantConnectPayments === true,
      },
    };
  };
  const normalizeEvent = (row: unknown): OnlinePaymentBillingEventRow | null => {
    if (!row || typeof row !== "object") return null;
    const item = row as Partial<OnlinePaymentBillingEventRow>;
    const id = String(item.id ?? "").trim();
    if (!id) return null;
    return {
      id,
      type: String(item.type ?? "").trim(),
      merchantId: String(item.merchantId ?? "").trim(),
      processedAt: String(item.processedAt ?? "").trim(),
    };
  };
  const normalizeCollection = (row: unknown): OnlinePaymentMerchantCollectionRow | null => {
    if (!row || typeof row !== "object") return null;
    const item = row as Partial<OnlinePaymentMerchantCollectionRow>;
    const merchantId = String(item.merchantId ?? "").trim();
    if (!merchantId) return null;
    return {
      merchantId,
      merchantName: String(item.merchantName ?? "").trim(),
      merchantEmail: String(item.merchantEmail ?? "").trim(),
      domainPrefix: String(item.domainPrefix ?? "").trim(),
      connectStatus: String(item.connectStatus ?? "").trim(),
      splitStatus: String(item.splitStatus ?? "").trim(),
      collectionItems: {
        booking: item.collectionItems?.booking === true,
        order: item.collectionItems?.order === true,
        membershipRecharge: item.collectionItems?.membershipRecharge === true,
      },
      updatedAt: String(item.updatedAt ?? "").trim(),
    };
  };
  return {
    loadedAt: String(input.loadedAt ?? "").trim(),
    subscriptionRulesFinalized: input.subscriptionRulesFinalized === true,
    subscriptions: Array.isArray(input.subscriptions)
      ? input.subscriptions.map(normalizeSubscription).filter((item): item is OnlinePaymentSubscriptionRow => !!item)
      : [],
    billingEvents: Array.isArray(input.billingEvents)
      ? input.billingEvents.map(normalizeEvent).filter((item): item is OnlinePaymentBillingEventRow => !!item)
      : [],
    merchantCollections: Array.isArray(input.merchantCollections)
      ? input.merchantCollections
          .map(normalizeCollection)
          .filter((item): item is OnlinePaymentMerchantCollectionRow => !!item)
      : [],
  };
}

function sortPlanTemplatesByUpdatedAt(planTemplates: PlanTemplate[]) {
  return [...planTemplates].sort((left, right) => {
    const leftTime = new Date(left.updatedAt).getTime();
    const rightTime = new Date(right.updatedAt).getTime();
    return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
  });
}

function buildPortalDraft(state: PlatformState): PortalDraft {
  return {
    heroTitle: state.homeLayout.heroTitle,
    heroSubtitle: state.homeLayout.heroSubtitle,
    sections: [...state.homeLayout.sections].sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

export default function SuperAdminClient() {
  const hydrated = useHydrated();
  const [authed, setAuthed] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      const authenticated = await refreshSuperAdminAuthenticatedState();
      if (cancelled) return;
      setAuthed(authenticated);
      setAuthChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated]);
  useEffect(() => {
    if (!hydrated || !authChecked || authed) return;
    const next = `${window.location.pathname}${window.location.search}`;
    window.location.href = buildSuperAdminLoginHref(next);
  }, [authChecked, authed, hydrated]);
  const [activeMenu, setActiveMenu] = useState<SuperAdminMenuKey>("site_editor");
  const [isMobileSupportOnlyMode, setIsMobileSupportOnlyMode] = useState(false);
  const [supportMobileView, setSupportMobileView] = useState<"list" | "thread">("list");
  const [state, setState] = useState<PlatformState>(() => loadPlatformState());
  const stateRef = useRef<PlatformState>(state);
  const [tip, setTip] = useState("");
  const [capturingTemplateSiteId, setCapturingTemplateSiteId] = useState("");
  const [planTemplateDialogOpen, setPlanTemplateDialogOpen] = useState(false);
  const [planTemplateTargetSiteId, setPlanTemplateTargetSiteId] = useState("");
  const [planTemplateSearch, setPlanTemplateSearch] = useState("");
  const [planTemplateFilter, setPlanTemplateFilter] = useState<PlanTemplateFilterCategory>("全部");
  const [planTemplateNameDrafts, setPlanTemplateNameDrafts] = useState<Record<string, string>>({});
  const [planTemplateCoverPreview, setPlanTemplateCoverPreview] = useState<{ url: string; name: string } | null>(null);
  const [planTemplateCoverPreviewScale, setPlanTemplateCoverPreviewScale] = useState(1);
  const [planTemplateApplyDialog, setPlanTemplateApplyDialog] = useState<{ templateId: string } | null>(null);
  const [planTemplateApplyScope, setPlanTemplateApplyScope] = useState<PlanTemplateApplyScope>(() =>
    createDefaultPlanTemplateApplyScope([]),
  );
  const [planTemplateReplaceOptions, setPlanTemplateReplaceOptions] = useState<PlanTemplateReplaceOptions>(
    DEFAULT_PLAN_TEMPLATE_REPLACE_OPTIONS,
  );
  const [applyingPlanTemplateKey, setApplyingPlanTemplateKey] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [siteTenantId, setSiteTenantId] = useState("");
  const [siteName, setSiteName] = useState("");
  const [siteDomain, setSiteDomain] = useState("");
  const [siteCategoryId, setSiteCategoryId] = useState("");

  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [portalDraft, setPortalDraft] = useState<PortalDraft>(() => buildPortalDraft(loadPlatformState()));
  const [selectedPortalSectionId, setSelectedPortalSectionId] = useState("");
  const [portalDirty, setPortalDirty] = useState(false);
  const portalDirtyRef = useRef(false);

  const [featureSiteId, setFeatureSiteId] = useState("");

  const [publishSiteId, setPublishSiteId] = useState("");
  const [publishNote, setPublishNote] = useState("");
  const [userKeyword, setUserKeyword] = useState("");
  const [merchantDetailSiteId, setMerchantDetailSiteId] = useState("");
  const [userPanelMode, setUserPanelMode] = useState<"detail" | "config" | "history" | "backup">("detail");
  const [trafficPanelSiteId, setTrafficPanelSiteId] = useState("");
  const [configExpireDate, setConfigExpireDate] = useState("");
  const [configPlanLimit, setConfigPlanLimit] = useState("1");
  const [configPageLimit, setConfigPageLimit] = useState("3");
  const [configBusinessCardLimit, setConfigBusinessCardLimit] = useState("1");
  const [configAllowBusinessCardLinkMode, setConfigAllowBusinessCardLinkMode] = useState(false);
  const [configAllowBusinessCardIntroVideo, setConfigAllowBusinessCardIntroVideo] = useState(true);
  const [configBusinessCardIntroVideoLimitMb, setConfigBusinessCardIntroVideoLimitMb] = useState("3");
  const [configAllowBookingEmailPrefill, setConfigAllowBookingEmailPrefill] = useState(false);
  const [configAllowBookingAutoEmail, setConfigAllowBookingAutoEmail] = useState(false);
  const [configBusinessCardBackgroundImageLimitKb, setConfigBusinessCardBackgroundImageLimitKb] = useState("200");
  const [configBusinessCardContactImageLimitKb, setConfigBusinessCardContactImageLimitKb] = useState("200");
  const [configBusinessCardExportImageLimitKb, setConfigBusinessCardExportImageLimitKb] = useState("400");
  const [configCommonBlockImageLimitKb, setConfigCommonBlockImageLimitKb] = useState("300");
  const [configGalleryBlockImageLimitKb, setConfigGalleryBlockImageLimitKb] = useState("300");
  const [configPublishLimitMb, setConfigPublishLimitMb] = useState("5");
  const [configAllowInsertBackground, setConfigAllowInsertBackground] = useState(false);
  const [configAllowThemeEffects, setConfigAllowThemeEffects] = useState(false);
  const [configAllowButtonBlock, setConfigAllowButtonBlock] = useState(false);
  const [configAllowGalleryBlock, setConfigAllowGalleryBlock] = useState(false);
  const [configAllowMusicBlock, setConfigAllowMusicBlock] = useState(false);
  const [configAllowProductBlock, setConfigAllowProductBlock] = useState(false);
  const [configAllowOrderManagement, setConfigAllowOrderManagement] = useState(false);
  const [configAllowEnterpriseManagement, setConfigAllowEnterpriseManagement] = useState(false);
  const [configAllowEmployeeAttendance, setConfigAllowEmployeeAttendance] = useState(false);
  const [configAllowCouponModule, setConfigAllowCouponModule] = useState(false);
  const [configAllowCouponBlock, setConfigAllowCouponBlock] = useState(false);
  const [configAllowMembershipManagement, setConfigAllowMembershipManagement] = useState(false);
  const [configAllowPointsRedemption, setConfigAllowPointsRedemption] = useState(false);
  const [configAllowBookingBlock, setConfigAllowBookingBlock] = useState(false);
  const [configMerchantCardImage, setConfigMerchantCardImage] = useState("");
  const [configMerchantCardImageOpacity, setConfigMerchantCardImageOpacity] = useState(1);
  const [configRecommendedCountryRank, setConfigRecommendedCountryRank] = useState("");
  const [configRecommendedProvinceRank, setConfigRecommendedProvinceRank] = useState("");
  const [configRecommendedCityRank, setConfigRecommendedCityRank] = useState("");
  const [configIndustryCountryRank, setConfigIndustryCountryRank] = useState("");
  const [configIndustryProvinceRank, setConfigIndustryProvinceRank] = useState("");
  const [configIndustryCityRank, setConfigIndustryCityRank] = useState("");
  const [onlinePaymentTab, setOnlinePaymentTab] = useState<OnlinePaymentTab>("subscriptions");
  const [onlinePaymentKeyword, setOnlinePaymentKeyword] = useState("");
  const [onlinePaymentLoading, setOnlinePaymentLoading] = useState(false);
  const [onlinePaymentError, setOnlinePaymentError] = useState("");
  const [onlinePaymentData, setOnlinePaymentData] = useState<OnlinePaymentDashboardPayload>(
    EMPTY_ONLINE_PAYMENT_DASHBOARD,
  );
  const [configCardPreviewWidth, setConfigCardPreviewWidth] = useState("280");
  const [configCardPreviewHeight, setConfigCardPreviewHeight] = useState("150");
  const [sortPreviewFilter, setSortPreviewFilter] = useState<SortPreviewFilter>("all");
  const [merchantTableSortField, setMerchantTableSortField] = useState<MerchantTableSortField>("seq");
  const [merchantTableSortOrder, setMerchantTableSortOrder] = useState<"asc" | "desc">("asc");
  const [merchantTablePage, setMerchantTablePage] = useState(1);
  const [userManageAccountTypeFilter, setUserManageAccountTypeFilter] = useState<"all" | "merchant" | "personal">("all");
  const [merchantPanelOpen, setMerchantPanelOpen] = useState(false);
  const [merchantConfigArchiveLoading, setMerchantConfigArchiveLoading] = useState(false);
  const [merchantConfigArchiveError, setMerchantConfigArchiveError] = useState("");
  const [merchantConfigArchiveSiteId, setMerchantConfigArchiveSiteId] = useState("");
  const [merchantConfigAuditEntries, setMerchantConfigAuditEntries] = useState<PlatformMerchantConfigAuditEntry[]>([]);
  const [merchantConfigBackupEntries, setMerchantConfigBackupEntries] = useState<PlatformMerchantConfigBackupEntry[]>([]);
  const [merchantConfigRestoreSubmittingId, setMerchantConfigRestoreSubmittingId] = useState("");
  const [merchantConfigSubmitting, setMerchantConfigSubmitting] = useState(false);
  const [merchantConfigSaveMessage, setMerchantConfigSaveMessage] = useState<{
    kind: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const [dataBackups, setDataBackups] = useState<PlatformAdminDataBackupListItem[]>([]);
  const [dataBackupsLoading, setDataBackupsLoading] = useState(false);
  const [dataBackupsError, setDataBackupsError] = useState("");
  const [dataBackupCreating, setDataBackupCreating] = useState(false);
  const [dataBackupRestoringKey, setDataBackupRestoringKey] = useState("");
  const [dataBackupPreviewingKey, setDataBackupPreviewingKey] = useState("");
  const [dataBackupRestorePreview, setDataBackupRestorePreview] = useState<PlatformAdminBackupRestorePreview | null>(null);
  const [dataBackupConfirmEmpty, setDataBackupConfirmEmpty] = useState(false);
  const [dataBackupSyncPaused, setDataBackupSyncPaused] = useState(true);
  const [dataBackupJournalReady, setDataBackupJournalReady] = useState(false);
  const dataBackupJournalReadyRef = useRef(false);
  const [dataBackupJournalEpoch, setDataBackupJournalEpoch] = useState(0);
  const [dataBackupJournalNotice, setDataBackupJournalNotice] = useState("");
  const [dataBackupReceiptRetained, setDataBackupReceiptRetained] = useState(false);
  const dataBackupRestoreRequestGuardRef = useRef(createPlatformAdminBackupRestoreRequestGuard());
  // Paused before any hydration effect or timer can send old browser configuration.
  const dataBackupRestoreSyncGuardRef = useRef(createPlatformAdminBackupRestoreSyncGuard({ initiallyPaused: true }));
  const dataBackupRestoreRequestRef = useRef<AbortController | null>(null);
  const dataBackupRestoreAttemptedRef = useRef(false);
  const dataBackupRestoreBusyRef = useRef(false);
  const dataBackupPreviewLocalStateRef = useRef<PlatformState | null>(null);
  const dataBackupPreviewDeviceRef = useRef<string | null>(null);
  const dataBackupReceiptAttemptRef = useRef<PlatformAdminBackupRestoreReceiptAttempt | null>(null);
  const [dataBackupReceiptProgress, setDataBackupReceiptProgress] = useState<PlatformAdminBackupRestoreReceiptProgress | null>(null);
  const [dataBackupReceiptQuerying, setDataBackupReceiptQuerying] = useState(false);
  const [dataBackupReceiptQueryError, setDataBackupReceiptQueryError] = useState("");
  const dataBackupReceiptQueryRef = useRef<AbortController | null>(null);
  const dataBackupReceiptQueryGuardRef = useRef(createPlatformAdminBackupRestoreRequestGuard());
  const [dataBackupInspection, setDataBackupInspection] = useState<{
    attempt: PlatformAdminBackupRestoreReceiptAttempt; result: PlatformAdminBackupRestoreInspectionResult;
  } | null>(null);
  const [dataBackupInspecting, setDataBackupInspecting] = useState(false);
  const [dataBackupInspectionError, setDataBackupInspectionError] = useState(false);
  const dataBackupInspectionRequestRef = useRef<AbortController | null>(null);
  const dataBackupInspectionGuardRef = useRef(createPlatformAdminBackupRestoreRequestGuard());
  const runDataBackupSnapshotWrite = useCallback(<T,>(write: (isCurrent: () => boolean) => Promise<T>) =>
    dataBackupRestoreSyncGuardRef.current.runWrite((isCurrent) =>
      withRestoreJournalWriter(getRestoreJournalStorage(), navigator.locks, () => {
        if (!isCurrent()) throw new Error("super_admin_backup_restore_sync_paused");
        return write(isCurrent);
      })), []);
  const [dataBackupDetail, setDataBackupDetail] = useState<PlatformAdminDataBackupEntry | null>(null);
  const [dataBackupDetailLoadingId, setDataBackupDetailLoadingId] = useState("");
  const [dataBackupDetailError, setDataBackupDetailError] = useState<{ id: string; text: string } | null>(null);
  const [dataBackupAutoChecked, setDataBackupAutoChecked] = useState(false);
  const [backendMerchantAccounts, setBackendMerchantAccounts] = useState<BackendMerchantAccount[]>([]);
  const [backendMerchantAccountsLoading, setBackendMerchantAccountsLoading] = useState(false);
  const [backendMerchantAccountsError, setBackendMerchantAccountsError] = useState("");
  const [backendMerchantAccountsWarning, setBackendMerchantAccountsWarning] = useState("");
  const [personalPanelOpen, setPersonalPanelOpen] = useState(false);
  const [selectedPersonalAccountId, setSelectedPersonalAccountId] = useState("");
  const [personalPanelMode, setPersonalPanelMode] = useState<"detail" | "config">("detail");
  const [personalConfigBusinessCardLimit, setPersonalConfigBusinessCardLimit] = useState("1");
  const [personalConfigAllowBusinessCardLinkMode, setPersonalConfigAllowBusinessCardLinkMode] = useState(false);
  const [personalConfigBusinessCardBackgroundImageLimitKb, setPersonalConfigBusinessCardBackgroundImageLimitKb] = useState("100");
  const [personalConfigBusinessCardContactImageLimitKb, setPersonalConfigBusinessCardContactImageLimitKb] = useState("200");
  const [personalConfigError, setPersonalConfigError] = useState("");
  const [personalConfigSubmitting, setPersonalConfigSubmitting] = useState(false);
  const [personalAccountActionSubmittingId, setPersonalAccountActionSubmittingId] = useState("");
  const [accountEmailVerificationSubmittingId, setAccountEmailVerificationSubmittingId] = useState("");
  const accountEmailVerificationBusyRef = useRef(false);
  const [supportThreads, setSupportThreads] = useState<PlatformSupportThread[]>([]);
  const [supportThreadsLoading, setSupportThreadsLoading] = useState(false);
  const [supportThreadsError, setSupportThreadsError] = useState("");
  const [supportSelectedMerchantId, setSupportSelectedMerchantId] = useState("");
  const [supportMerchantKeyword, setSupportMerchantKeyword] = useState("");
  const [supportReplyDraft, setSupportReplyDraft] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const [supportBusinessCardDialogOpen, setSupportBusinessCardDialogOpen] = useState(false);
  const [supportMerchantInfoSheetOpen, setSupportMerchantInfoSheetOpen] = useState(false);
  const [supportImagePreview, setSupportImagePreview] = useState<{
    rawText: string;
    imageUrl: string;
    linkUrl: string;
    title: string;
  } | null>(null);
  const [supportMerchantProfilesByMerchantId, setSupportMerchantProfilesByMerchantId] = useState<
    Record<string, MerchantListPublishedSite | null>
  >({});
  const [supportLastReadMap, setSupportLastReadMap] = useState<Record<string, string>>({});
  const [supportReadStateHydrated, setSupportReadStateHydrated] = useState(false);
  const supportMessagesViewportRef = useRef<HTMLDivElement>(null);
  const supportReplyInputRef = useRef<HTMLTextAreaElement>(null);
  const supportLastMessageKeyRef = useRef("");
  const supportLastIncomingMerchantMessageKeyRef = useRef("");
  const supportMobileSwipeStartRef = useRef<{ x: number; y: number; fromEdge: boolean } | null>(null);
  const supportMerchantProfileLoadingIdsRef = useRef(new Set<string>());
  const supportThreadsRequestIdRef = useRef(0);
  const supportThreadsDigestRef = useRef("");
  const supportThreadsLoadTaskRef = useRef<Promise<void> | null>(null);
  const loadSupportThreadsActionRef = useRef<(options?: { silent?: boolean; suppressError?: boolean }) => Promise<void>>(async () => {});
  const applySupportThreadsState = useCallback((threads: PlatformSupportThread[]) => {
    const nextThreads = Array.isArray(threads) ? threads : [];
    const nextDigest = buildSupportThreadsDigest(nextThreads);
    if (nextDigest === supportThreadsDigestRef.current) {
      return false;
    }
    supportThreadsDigestRef.current = nextDigest;
    setSupportThreads(nextThreads);
    return true;
  }, []);
  const focusSupportReplyInput = useCallback(() => {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      const input = supportReplyInputRef.current;
      if (!input || input.disabled) return;
      input.focus({ preventScroll: true });
      const caretPosition = input.value.length;
      try {
        input.setSelectionRange(caretPosition, caretPosition);
      } catch {
        // Ignore browsers that do not allow selection updates on this field.
      }
    });
  }, []);
  const closeMobileSupportThread = useCallback(() => {
    setSupportMerchantInfoSheetOpen(false);
    setSupportMobileView("list");
  }, []);
  const handleSupportMobileThreadTouchStart = useCallback((event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    supportMobileSwipeStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      fromEdge: touch.clientX <= 36,
    };
  }, []);
  const handleSupportMobileThreadTouchEnd = useCallback(
    (event: TouchEvent<HTMLDivElement>) => {
      const start = supportMobileSwipeStartRef.current;
      supportMobileSwipeStartRef.current = null;
      if (!start?.fromEdge) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;
      if (deltaX >= 72 && Math.abs(deltaY) <= 64 && deltaX > Math.abs(deltaY) * 1.2) {
        closeMobileSupportThread();
      }
    },
    [closeMobileSupportThread],
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(max-width: 1023px)");
    const updateMobileSupportOnlyMode = () => setIsMobileSupportOnlyMode(media.matches);
    updateMobileSupportOnlyMode();
    media.addEventListener("change", updateMobileSupportOnlyMode);
    return () => media.removeEventListener("change", updateMobileSupportOnlyMode);
  }, []);
  const [manualUserDialogOpen, setManualUserDialogOpen] = useState(false);
  const [manualUserAccountType, setManualUserAccountType] = useState<PlatformAccountType>("merchant");
  const [manualUserId, setManualUserId] = useState("");
  const [manualUserEmail, setManualUserEmail] = useState("");
  const [manualUserPassword, setManualUserPassword] = useState("");
  const [manualUserSubmitting, setManualUserSubmitting] = useState(false);
  const [manualUserError, setManualUserError] = useState("");
  const [accountDeleteDialog, setAccountDeleteDialog] = useState<{
    accountType: PlatformAccountType;
    accountId: string;
    authUserId: string;
    label: string;
  } | null>(null);
  const [accountDeleteCode, setAccountDeleteCode] = useState("");
  const [accountDeleteError, setAccountDeleteError] = useState("");
  const [accountDeleteCodeSending, setAccountDeleteCodeSending] = useState(false);
  const [accountDeleting, setAccountDeleting] = useState(false);
  const [merchantIdRules, setMerchantIdRules] = useState<MerchantIdRule[]>([]);
  const [merchantIdRulesLoading, setMerchantIdRulesLoading] = useState(false);
  const [merchantIdRulesError, setMerchantIdRulesError] = useState("");
  const [merchantIdRuleInput, setMerchantIdRuleInput] = useState("");
  const [merchantIdRuleNote, setMerchantIdRuleNote] = useState("");
  const [merchantIdRuleSubmitting, setMerchantIdRuleSubmitting] = useState(false);
  const [merchantIdRuleDeletingId, setMerchantIdRuleDeletingId] = useState("");
  const [trustedDevices, setTrustedDevices] = useState<SuperAdminTrustedDeviceRecord[]>([]);
  const [trustedDevicesLoading, setTrustedDevicesLoading] = useState(false);
  const [trustedDevicesError, setTrustedDevicesError] = useState("");
  const [trustedDeviceDeletingId, setTrustedDeviceDeletingId] = useState("");
  const [trustedDeviceLimit, setTrustedDeviceLimit] = useState(3);
  const [trustedDeviceLimitInput, setTrustedDeviceLimitInput] = useState("3");
  const [trustedDeviceLimitSaving, setTrustedDeviceLimitSaving] = useState(false);
  const [currentSuperAdminDeviceId, setCurrentSuperAdminDeviceId] = useState("");
  const [currentSuperAdminDeviceLabel, setCurrentSuperAdminDeviceLabel] = useState("");
  const [logKeyword, setLogKeyword] = useState("");
  const [logStartAt, setLogStartAt] = useState("");
  const [logEndAt, setLogEndAt] = useState("");
  const checklistStorageKeyRef = useRef(releaseChecklistStorageKeyForToday());
  const platformSnapshotRevisionRef = useRef("");
  const platformSnapshotBackgroundSyncBaselineRef = useRef("");
  const [releaseChecklistState, setReleaseChecklistState] = useState<Record<string, boolean>>(() =>
    loadReleaseChecklistStateFromStorage(),
  );
  const [platformSnapshotServerReady, setPlatformSnapshotServerReady] = useState(false);
  const playNotificationSound = useNotificationSound();
  const applyLocalPlatformState = useCallback(
    (next: PlatformState, options: { allowVolatile?: boolean } = {}) => {
      const prev = stateRef.current;
      let nextState = next;
      let persisted = savePlatformState(nextState);
      if (!persisted && hasAddedAuditRecord(prev, nextState)) {
        const withoutNewAudit: PlatformState = {
          ...nextState,
          audits: prev.audits,
        };
        const persistedWithoutAudit = savePlatformState(withoutNewAudit);
        if (persistedWithoutAudit) {
          nextState = withoutNewAudit;
          persisted = true;
          if (typeof console !== "undefined") {
            console.warn("[super-admin-audit] audit record skipped to keep the primary operation available");
          }
        }
      }
      if (!persisted && !options.allowVolatile) return false;
      stateRef.current = nextState;
      setState(nextState);
      setNowMs(Date.now());
      return persisted;
    },
    [],
  );
  const platformMerchantSnapshotPayload = useMemo(
    () => buildPlatformMerchantSnapshotPayloadFromSites(state.sites, state.homeLayout.merchantDefaultSortRule),
    [state.sites, state.homeLayout.merchantDefaultSortRule],
  );
  const buildPlatformMerchantSnapshotSyncPayload = useCallback(
    (nextState: PlatformState, options: { siteIds?: string[] } = {}) => {
      const siteIdSet = new Set((options.siteIds ?? []).map((item) => String(item ?? "").trim()).filter(Boolean));
      const sites = siteIdSet.size > 0 ? nextState.sites.filter((site) => siteIdSet.has(site.id)) : nextState.sites;
      return normalizePlatformMerchantSnapshotPayload({
        ...buildPlatformMerchantSnapshotPayloadFromSites(
          sites,
          nextState.homeLayout.merchantDefaultSortRule,
        ),
        revision: platformSnapshotRevisionRef.current,
      });
    },
    [],
  );

  useEffect(() => {
    setPlanTemplateCoverPreviewScale(1);
  }, [planTemplateCoverPreview?.url]);

  function renderTopMostOverlay(content: ReactNode) {
    if (typeof document === "undefined") return null;
    return createPortal(content, document.body);
  }
  const portalDraftBlocks = useSyncExternalStore(
    (onChange) => subscribeBlocksStore(onChange, PLATFORM_EDITOR_SCOPE),
    () => getBlocksSnapshot(EMPTY_BLOCKS, PLATFORM_EDITOR_SCOPE),
    () => EMPTY_BLOCKS,
  );
  const portalPublishedBlocks = useSyncExternalStore(
    (onChange) => subscribePublishedBlocksStore(onChange, PLATFORM_EDITOR_SCOPE),
    () => getPublishedBlocksSnapshot(EMPTY_BLOCKS, PLATFORM_EDITOR_SCOPE),
    () => EMPTY_BLOCKS,
  );

  useEffect(
    () =>
      subscribePlatformState(() => {
        const next = loadPlatformState();
        stateRef.current = next;
        setState(next);
        if (!portalDirtyRef.current) {
          setPortalDraft(buildPortalDraft(next));
        }
        setNowMs(Date.now());
      }),
    [],
  );

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const hydratePlatformMerchantSnapshotFromServerPayload = useCallback(
    (
      payload: PlatformMerchantSnapshotPayload,
      options: {
        conflictTip?: string;
      } = {},
    ) => {
      platformSnapshotRevisionRef.current = payload.revision ?? "";
      const next = applyServerMerchantSnapshotPayloadToState(stateRef.current, payload);
      const persisted = applyLocalPlatformState(next, { allowVolatile: true });
      if (!persisted) {
        setTip("服务端配置已加载，本地缓存写入失败，请稍后检查浏览器存储空间");
      } else if (options.conflictTip) {
        setTip(options.conflictTip);
      }
      setPlatformSnapshotServerReady(true);
      return next;
    },
    [applyLocalPlatformState],
  );

  const loadPlatformMerchantSnapshotFromServer = useCallback(
    async (
      options: {
        signal?: AbortSignal;
        failureTip?: string;
        conflictTip?: string;
        markBackgroundSyncBaseline?: boolean;
      } = {},
    ) => {
      const isCurrent = dataBackupRestoreSyncGuardRef.current.captureCurrent();
      return withRestoreJournalWriter(getRestoreJournalStorage(), navigator.locks, async () => {
      if (!isCurrent()) throw new Error("super_admin_backup_restore_sync_paused");
      const response = await fetchWithTimeout(
        "/api/super-admin/platform-merchant-snapshot",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal: options.signal,
        },
        PLATFORM_MERCHANT_SNAPSHOT_LOAD_TIMEOUT_MS,
      );
      const raw = (await readPlatformAdminBackupRestoreJson(response, PLATFORM_MERCHANT_SNAPSHOT_LOAD_TIMEOUT_MS, options.signal)) as
        | {
            payload?: unknown;
            error?: string;
            message?: string;
          }
        | null;
      if (!response.ok) {
        throw new Error(raw?.message || raw?.error || "platform_merchant_snapshot_load_failed");
      }
      if (!isCurrent()) {
        throw new Error("super_admin_backup_restore_sync_paused");
      }
      const payload = normalizePlatformMerchantSnapshotPayload(raw?.payload ?? {});
      if (options.markBackgroundSyncBaseline) {
        platformSnapshotBackgroundSyncBaselineRef.current = `${payload.revision}:${payload.snapshot.length}`;
      }
      hydratePlatformMerchantSnapshotFromServerPayload(payload, {
        conflictTip: options.conflictTip,
      });
      return payload;
      });
    },
    [hydratePlatformMerchantSnapshotFromServerPayload],
  );

  const loadMerchantConfigArchiveAction = useCallback(
    async (
      siteId: string,
      options: {
        signal?: AbortSignal;
        silent?: boolean;
      } = {},
    ) => {
      const normalizedSiteId = String(siteId ?? "").trim();
      if (!normalizedSiteId) {
        setMerchantConfigArchiveSiteId("");
        setMerchantConfigArchiveError("");
        setMerchantConfigAuditEntries([]);
        setMerchantConfigBackupEntries([]);
        return normalizePlatformMerchantConfigArchivePayload({});
      }

      setMerchantConfigArchiveLoading(true);
      setMerchantConfigArchiveError("");
      try {
        const response = await fetch(
          `/api/super-admin/platform-merchant-config-archive?siteId=${encodeURIComponent(normalizedSiteId)}&limit=80`,
          {
            method: "GET",
            cache: "no-store",
            signal: options.signal,
          },
        );
        const raw = (await response.json().catch(() => null)) as
          | {
              payload?: unknown;
              error?: string;
              message?: string;
            }
          | null;
        if (!response.ok) {
          throw new Error(raw?.message || raw?.error || "platform_merchant_config_archive_load_failed");
        }
        const payload = normalizePlatformMerchantConfigArchivePayload(raw?.payload ?? {});
        setMerchantConfigArchiveSiteId(normalizedSiteId);
        setMerchantConfigAuditEntries(payload.audits);
        setMerchantConfigBackupEntries(payload.backups);
        setMerchantConfigArchiveError("");
        return payload;
      } catch (error) {
        if (options.signal?.aborted) {
          throw error;
        }
        const message = error instanceof Error ? error.message : "platform_merchant_config_archive_load_failed";
        setMerchantConfigArchiveError(message);
        setMerchantConfigAuditEntries([]);
        setMerchantConfigBackupEntries([]);
        if (!options.silent) {
          setTip(`配置归档读取失败：${message}`);
        }
        throw error;
      } finally {
        if (!options.signal?.aborted) {
          setMerchantConfigArchiveLoading(false);
        }
      }
    },
    [],
  );

  const loadOnlinePaymentsAction = useCallback(async () => {
    setOnlinePaymentLoading(true);
    setOnlinePaymentError("");
    try {
      const response = await fetch("/api/super-admin/online-payments", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      const raw = (await response.json().catch(() => null)) as
        | {
            payload?: unknown;
            error?: string;
            message?: string;
          }
        | null;
      if (!response.ok) {
        throw new Error(raw?.message || raw?.error || "online_payments_load_failed");
      }
      setOnlinePaymentData(normalizeOnlinePaymentDashboardPayload(raw?.payload ?? {}));
    } catch (error) {
      const message = error instanceof Error ? error.message : "online_payments_load_failed";
      setOnlinePaymentError(message);
      setOnlinePaymentData(EMPTY_ONLINE_PAYMENT_DASHBOARD);
      setTip(`线上支付数据加载失败：${message}`);
    } finally {
      setOnlinePaymentLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !authed || !dataBackupJournalReady) return;
    if (isMobileSupportOnlyMode) return;
    const controller = new AbortController();
    const run = async () => {
      try {
        await loadPlatformMerchantSnapshotFromServer({
          signal: controller.signal,
          markBackgroundSyncBaseline: true,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setPlatformSnapshotServerReady(false);
        setTip(
          `服务端商户配置加载失败：${describePlatformMerchantSnapshotRequestError(
            error,
            "platform_merchant_snapshot_load_failed",
          )}，已暂停后台配置同步`,
        );
      }
    };
    void run();
    return () => controller.abort();
  }, [authed, dataBackupJournalReady, hydrated, isMobileSupportOnlyMode, loadPlatformMerchantSnapshotFromServer]);

  useEffect(() => {
    if (!hydrated || !authed || activeMenu !== "online_payments") return;
    void loadOnlinePaymentsAction();
  }, [activeMenu, authed, hydrated, loadOnlinePaymentsAction]);

  useEffect(() => {
    if (!hydrated || !authed) return;
    if (isMobileSupportOnlyMode) return;
    if (!platformSnapshotServerReady) return;
    if (dataBackupSyncPaused || dataBackupRestoreSyncGuardRef.current.isPaused()) return;
    if (platformMerchantSnapshotPayload.snapshot.length === 0) return;
    const baselineKey = `${platformSnapshotRevisionRef.current}:${platformMerchantSnapshotPayload.snapshot.length}`;
    if (platformSnapshotBackgroundSyncBaselineRef.current === baselineKey) {
      platformSnapshotBackgroundSyncBaselineRef.current = "";
      return;
    }
    const timer = window.setTimeout(() => {
      if (dataBackupRestoreSyncGuardRef.current.isPaused()) return;
      const payload = buildPlatformMerchantSnapshotSyncPayload(stateRef.current);
      void runDataBackupSnapshotWrite(async (isCurrent) => {
        const response = await fetchWithTimeout(
        "/api/super-admin/platform-merchant-snapshot",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "content-type": "application/json",
          },
          cache: "no-store",
          body: JSON.stringify(payload),
        },
        PLATFORM_MERCHANT_SNAPSHOT_BACKGROUND_SYNC_TIMEOUT_MS,
        );
          const result = (await readPlatformAdminBackupRestoreJson(response, PLATFORM_MERCHANT_SNAPSHOT_BACKGROUND_SYNC_TIMEOUT_MS)) as
            | { ok?: boolean; error?: string; message?: string; payload?: unknown }
            | null;
          if ((!response.ok && response.status !== 409) || (response.ok && result?.ok !== true)) {
            throw new Error("platform_merchant_snapshot_save_unconfirmed");
          }
          if (response.status === 409 && (result?.error !== "platform_merchant_snapshot_conflict" || result.ok === true)) {
            throw new Error("platform_merchant_snapshot_save_unconfirmed");
          }
          if (response.ok && !parsePlatformAdminBackupRestoreSnapshotWriteAck(result)) {
            throw new Error("platform_merchant_snapshot_save_unconfirmed");
          }
          if (!isCurrent()) return;
          if (response.status === 409) {
            const latestPayload = normalizePlatformMerchantSnapshotPayload(result?.payload ?? {});
            if (latestPayload.snapshot.length > 0 || latestPayload.revision) {
              hydratePlatformMerchantSnapshotFromServerPayload(latestPayload, {
                conflictTip: "检测到其他超级后台已更新配置，当前页面已自动同步到最新版本",
              });
            } else {
              await loadPlatformMerchantSnapshotFromServer({
                conflictTip: "检测到其他超级后台已更新配置，当前页面已自动同步到最新版本",
              });
            }
            return;
          }
          if (!response.ok) return;
          const savedPayload = normalizePlatformMerchantSnapshotPayload(result?.payload ?? {});
          if (savedPayload.revision) {
            platformSnapshotRevisionRef.current = savedPayload.revision;
          }
          setPlatformSnapshotServerReady(true);
        })
        .catch(() => {
          // Keep the super-admin screen responsive even if background sync fails.
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    authed,
    dataBackupSyncPaused,
    buildPlatformMerchantSnapshotSyncPayload,
    hydratePlatformMerchantSnapshotFromServerPayload,
    hydrated,
    isMobileSupportOnlyMode,
    loadPlatformMerchantSnapshotFromServer,
    platformMerchantSnapshotPayload.snapshot.length,
    platformSnapshotServerReady,
    runDataBackupSnapshotWrite,
  ]);

  useEffect(() => {
    if (!hydrated || !authed || typeof window === "undefined") return;
    void loadSupportThreadsActionRef.current({
      silent: activeMenu !== "support_messages",
      suppressError: activeMenu !== "support_messages",
    });
    const refreshSupportThreads = () => {
      void loadSupportThreadsActionRef.current({
        silent: true,
        suppressError: activeMenu !== "support_messages",
      });
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refreshSupportThreads();
    }, activeMenu === "support_messages" ? SUPPORT_THREADS_OPEN_POLL_INTERVAL_MS : SUPPORT_THREADS_IDLE_POLL_INTERVAL_MS);
    const handleFocus = () => refreshSupportThreads();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshSupportThreads();
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeMenu, authed, hydrated]);

  useEffect(() => {
    if (!hydrated || !authed) return;
    setCurrentSuperAdminDeviceId(getOrCreateSuperAdminDeviceId());
    setCurrentSuperAdminDeviceLabel(buildCurrentSuperAdminDeviceLabel());
  }, [authed, hydrated]);

  useEffect(() => {
    if (!hydrated || !authed) return;
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), isMobileSupportOnlyMode ? 6000 : 25_000);
    const loadAccounts = async () => {
      setBackendMerchantAccountsLoading(true);
      setBackendMerchantAccountsError("");
      setBackendMerchantAccountsWarning("");
      try {
        const requestUrl = isMobileSupportOnlyMode
          ? "/api/super-admin/merchant-accounts?scope=support"
          : "/api/super-admin/merchant-accounts";
        const requestAccounts = async () =>
          fetch(requestUrl, {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          });
        let response = await requestAccounts();
        if ((response.status === 401 || response.status === 403) && (await refreshSuperAdminAuthenticatedState())) {
          response = await requestAccounts();
        }
        const payload = (await response.json().catch(() => null)) as {
          items?: BackendMerchantAccount[];
          authUsersUnavailable?: boolean;
          merchantRowsUnavailable?: boolean;
          merchantRowsEmptyFallback?: boolean;
          message?: string;
        } | null;
        if (!response.ok) {
          throw new Error(payload?.message || `merchant_account_http_${response.status}`);
        }
        if (cancelled) return;
        setBackendMerchantAccounts(Array.isArray(payload?.items) ? payload.items : []);
        setBackendMerchantAccountsWarning(
          [
            payload?.merchantRowsUnavailable ? "merchant_rows_unavailable" : "",
            payload?.merchantRowsEmptyFallback ? "merchant_rows_empty_fallback" : "",
            payload?.authUsersUnavailable ? "auth_users_unavailable" : "",
          ]
            .filter(Boolean)
            .join("|"),
        );
      } catch (error) {
        if (cancelled) return;
        setBackendMerchantAccounts([]);
        setBackendMerchantAccountsWarning("");
        if (isAbortRequestError(error)) {
          setBackendMerchantAccountsError("merchant_account_timeout");
          return;
        }
        if (error instanceof Error && /failed to fetch|fetch failed|networkerror|load failed/i.test(error.message)) {
          setBackendMerchantAccountsError("merchant_account_network_failed");
          return;
        }
        setBackendMerchantAccountsError(error instanceof Error ? error.message : "merchant_account_load_failed");
      } finally {
        if (!cancelled) setBackendMerchantAccountsLoading(false);
      }
    };
    void loadAccounts();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [authed, hydrated, isMobileSupportOnlyMode]);

  useEffect(() => {
    if (!hydrated || !authed) return;
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    setMerchantIdRulesLoading(true);
    setMerchantIdRulesError("");
    fetch("/api/super-admin/merchant-id-rules", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`merchant_id_rule_http_${response.status}`);
        }
        const payload = (await response.json()) as { rules?: MerchantIdRule[] };
        if (cancelled) return;
        setMerchantIdRules(Array.isArray(payload.rules) ? sortMerchantIdRules(payload.rules) : []);
      })
      .catch((error) => {
        if (cancelled) return;
        setMerchantIdRules([]);
        if (error instanceof DOMException && error.name === "AbortError") {
          setMerchantIdRulesError("merchant_id_rule_timeout");
          return;
        }
        setMerchantIdRulesError(error instanceof Error ? error.message : "merchant_id_rule_load_failed");
      })
      .finally(() => {
        if (!cancelled) setMerchantIdRulesLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [authed, hydrated]);

  useEffect(() => {
    if (!hydrated || !authed) return;
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    setTrustedDevicesLoading(true);
    setTrustedDevicesError("");
    fetch("/api/super-admin/trusted-devices", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`trusted_devices_http_${response.status}`);
        }
        const payload = (await response.json()) as { items?: SuperAdminTrustedDeviceRecord[]; maxDevices?: number };
        if (cancelled) return;
        setTrustedDevices(Array.isArray(payload.items) ? payload.items : []);
        const nextMaxDevices =
          typeof payload.maxDevices === "number" && Number.isFinite(payload.maxDevices) ? payload.maxDevices : 3;
        setTrustedDeviceLimit(nextMaxDevices);
        setTrustedDeviceLimitInput(`${nextMaxDevices}`);
      })
      .catch((error) => {
        if (cancelled) return;
        setTrustedDevices([]);
        setTrustedDeviceLimit(3);
        setTrustedDeviceLimitInput("3");
        if (error instanceof DOMException && error.name === "AbortError") {
          setTrustedDevicesError("trusted_devices_timeout");
          return;
        }
        setTrustedDevicesError(error instanceof Error ? error.message : "trusted_devices_load_failed");
      })
      .finally(() => {
        if (!cancelled) setTrustedDevicesLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [authed, hydrated]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(checklistStorageKeyRef.current, JSON.stringify(releaseChecklistState));
    } catch {
      // Ignore quota/private mode failures.
    }
  }, [releaseChecklistState]);

  useEffect(() => {
    portalDirtyRef.current = portalDirty;
  }, [portalDirty]);

  useEffect(() => {
    if (!tip) return;
    showGlobalToast(tip);
    setTip("");
  }, [tip]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeOperatorId = state.users[0]?.id || "";
  const activeSiteTenantId = siteTenantId || state.tenants[0]?.id || "";
  const activeSiteCategoryId =
    siteCategoryId || state.industryCategories.find((item) => item.status === "active")?.id || "";
  const activeFeatureSiteId = featureSiteId || state.sites[0]?.id || "";
  const activePublishSiteId = publishSiteId || state.sites[0]?.id || "";

  const operator = state.users.find((item) => item.id === activeOperatorId) ?? null;
  const operatorName = operator?.name ?? "未知操作人";
  const permissions = useMemo(
    () => new Set(resolvePermissionsForUser(state, activeOperatorId)),
    [activeOperatorId, state],
  );
  const currentTrustedDevice = useMemo(
    () => trustedDevices.find((item) => item.deviceId === currentSuperAdminDeviceId) ?? null,
    [currentSuperAdminDeviceId, trustedDevices],
  );
  const hasPermission = useCallback((permission: PermissionKey) => permissions.has(permission), [permissions]);

  const tenantMap = useMemo(
    () => new Map(state.tenants.map((item) => [item.id, item.name])),
    [state.tenants],
  );
  const categoryMap = useMemo(
    () => new Map(state.industryCategories.map((item) => [item.id, item.name])),
    [state.industryCategories],
  );
  const sortedCategories = useMemo(
    () => [...state.industryCategories].sort((a, b) => a.sortOrder - b.sortOrder),
    [state.industryCategories],
  );
  const siteMap = useMemo(
    () => new Map(state.sites.map((item) => [item.id, item.name])),
    [state.sites],
  );
  const selectedPublishSite =
    state.sites.find((item) => item.id === activePublishSiteId) ?? null;
  const selectedFeatureSite =
    state.sites.find((item) => item.id === activeFeatureSiteId) ?? null;
  const merchantOwnerBySiteId = useMemo(() => {
    const map = new Map<string, PlatformState["users"][number]>();
    state.users.forEach((user) => {
      user.siteIds.forEach((siteId) => {
        if (!map.has(siteId)) map.set(siteId, user);
      });
    });
    return map;
  }, [state.users]);
  const merchantRows = useMemo(() => {
    const matchMerchantSite = buildMerchantSiteLinker(state.sites, state.users);
    const legacySiteContextByEmail = new Map<string, MerchantSiteContext>();

    state.sites
      .filter((site) => site.id !== "site-main")
      .forEach((site) => {
        const siteContext = buildMerchantSiteContext(site, merchantOwnerBySiteId.get(site.id) ?? null, nowMs);
        const emailKey = normalizeEmailValue(siteContext.userEmail);
        if (!emailKey) return;
        const current = legacySiteContextByEmail.get(emailKey);
        if (!current) {
          legacySiteContextByEmail.set(emailKey, siteContext);
          return;
        }
        const currentTs = new Date(current.site.createdAt).getTime();
        const candidateTs = new Date(siteContext.site.createdAt).getTime();
        if (candidateTs > currentTs) {
          legacySiteContextByEmail.set(emailKey, siteContext);
        }
      });

    const sorted: MerchantUserRow[] = backendMerchantAccounts
      .filter((account) => account.accountType === "merchant")
      .map((account) => {
      const merchantId = normalizeMerchantIdValue(account.merchantId) || "-";
      const matchedSite =
        matchMerchantSite({
          merchantId: account.merchantId,
          email: account.email,
          siteSlug: account.siteSlug,
          merchantName: account.merchantName,
          username: account.username,
        }) ?? null;
      const legacySiteContext = legacySiteContextByEmail.get(normalizeEmailValue(account.email)) ?? null;
      const localSite = matchedSite ?? legacySiteContext?.site ?? null;
      const mergedSite = localSite
        ? {
            ...applyBackendProfileSnapshot(localSite, account.profileSnapshot, account.email),
            status: localSite.status ?? account.profileSnapshot?.status ?? "online",
            serviceExpiresAt: localSite.serviceExpiresAt ?? null,
            permissionConfig: localSite.permissionConfig ?? createDefaultMerchantPermissionConfig(),
            merchantCardImageUrl: (localSite.merchantCardImageUrl ?? "").trim(),
            merchantCardImageOpacity: normalizeUnitInterval(localSite.merchantCardImageOpacity, 1),
            sortConfig: localSite.sortConfig ?? createDefaultMerchantSortConfig(),
            configHistory: mergeMerchantConfigHistoryEntries(
              account.profileConfigHistory,
              localSite.configHistory,
            ),
          }
        : null;
      const localSiteContext = mergedSite
        ? buildMerchantSiteContext(mergedSite, merchantOwnerBySiteId.get(mergedSite.id) ?? null, nowMs)
        : legacySiteContext;
      const hasPublishedSite = account.hasPublishedSite === true;
      const hasSyncedProfile = Boolean(account.profileSnapshot);
      const canOperateAsSite = hasPublishedSite || hasSyncedProfile;
      const publishedPrefix = normalizePublishedSitePrefix(account.siteSlug);
      if (localSiteContext) {
        const merchantName = getMerchantProfileName(localSiteContext.site);
        const accountEmail = account.email || localSiteContext.userEmail || "-";
        const loginAccount = accountEmail;
        return {
          site: localSiteContext.site,
          hasSite: true,
          hasLocalSite: true,
          backendAccount: account,
          merchantId,
          loginAccount,
          userEmail: accountEmail,
          merchantName,
          prefix: localSiteContext.prefix || publishedPrefix || "-",
          industry: localSiteContext.industry,
          city: localSiteContext.city,
          sizeBytes: account.publishedBytes,
          sizeKnown: account.publishedBytesKnown,
          visits: account.visits,
          visitsKnown: account.visitsKnown,
          registerAt: account.createdAt ?? localSiteContext.site.createdAt,
          expireAt: localSiteContext.expireAt,
          expired: localSiteContext.expired,
          statusLabel: localSiteContext.statusLabel,
          statusKey: localSiteContext.statusKey,
        };
      }
      const backendOnlySite = buildBackendOnlySite(account);
      return {
        site: backendOnlySite,
        hasSite: canOperateAsSite,
        hasLocalSite: false,
        backendAccount: account,
        merchantId,
        loginAccount: account.email || "-",
        userEmail: account.email || "-",
        merchantName: getMerchantProfileName(backendOnlySite),
        prefix: normalizePublishedSitePrefix(backendOnlySite.domainPrefix ?? backendOnlySite.domainSuffix) || publishedPrefix || "-",
        industry: (backendOnlySite.industry ?? "").trim() || "-",
        city: (backendOnlySite.location?.city ?? "").trim() || "-",
        sizeBytes: account.publishedBytes,
        sizeKnown: account.publishedBytesKnown,
        visits: account.visits,
        visitsKnown: account.visitsKnown,
        registerAt: account.createdAt ?? nextIsoNow(),
        expireAt: null,
        expired: false,
        statusLabel: canOperateAsSite ? "已建站" : "未建站",
        statusKey: canOperateAsSite ? "linked" : "unlinked",
      };
      });

    const sortRule = state.homeLayout.merchantDefaultSortRule;
    sorted.sort((a, b) => {
      if (sortRule === "name_asc") return a.merchantName.localeCompare(b.merchantName, "zh-CN");
      if (sortRule === "name_desc") return b.merchantName.localeCompare(a.merchantName, "zh-CN");
      if (sortRule === "created_asc") return new Date(a.registerAt).getTime() - new Date(b.registerAt).getTime();
      if (sortRule === "monthly_views_desc") return b.visits.day30 - a.visits.day30;
      return new Date(b.registerAt).getTime() - new Date(a.registerAt).getTime();
    });
      return sorted;
  }, [backendMerchantAccounts, merchantOwnerBySiteId, nowMs, state.homeLayout.merchantDefaultSortRule, state.sites, state.users]);
  const filteredMerchantRows = useMemo(
    () =>
      merchantRows.filter((row) => {
        const q = userKeyword.trim().toLowerCase();
        if (!q) return true;
        return [row.loginAccount, row.userEmail, row.merchantId, row.merchantName, row.prefix, row.industry, row.city, row.site.domain]
          .join(" ")
          .toLowerCase()
          .includes(q);
      }),
    [merchantRows, userKeyword],
  );
  const personalAccounts = useMemo(
    () => backendMerchantAccounts.filter((account) => account.accountType === "personal"),
    [backendMerchantAccounts],
  );
  const filteredPersonalAccounts = useMemo(
    () =>
      personalAccounts.filter((account) => {
        const q = userKeyword.trim().toLowerCase();
        if (!q) return true;
        return [
          account.email,
          account.accountId,
          account.username,
          account.loginId,
          account.createdAt,
          account.lastSignInAt,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      }),
    [personalAccounts, userKeyword],
  );
  const selectedPersonalAccount =
    personalAccounts.find((account) => getBackendAccountSelectionKey(account) === selectedPersonalAccountId) ?? null;
  const selectedPersonalServiceConfig = normalizePersonalAccountServiceConfig(
    selectedPersonalAccount?.personalServiceConfig ?? createDefaultPersonalAccountServiceConfig(),
  );
  const planTemplateTargetSite =
    merchantRows.find((row) => row.site.id === planTemplateTargetSiteId)?.site ??
    state.sites.find((site) => site.id === planTemplateTargetSiteId) ??
    null;
  const planTemplateApplyTemplate = planTemplateApplyDialog
    ? state.planTemplates.find((template) => template.id === planTemplateApplyDialog.templateId) ?? null
    : null;
  const planTemplateKeyword = planTemplateSearch.trim().toLowerCase();
  const filteredPlanTemplates = useMemo(
    () =>
      (state.planTemplates ?? []).filter((template) => {
        if (!matchPlanTemplateCategory(template, planTemplateFilter)) return false;
        if (!planTemplateKeyword) return true;
        const haystack = [
          template.name,
          template.sourceSiteName,
          template.sourceSiteDomain,
          template.sourceSiteId,
          template.category,
          template.sourceIndustry,
        ]
          .join("\n")
          .toLowerCase();
        return haystack.includes(planTemplateKeyword);
      }),
    [planTemplateFilter, planTemplateKeyword, state.planTemplates],
  );
  const planTemplateCards = useMemo(
    () =>
      filteredPlanTemplates.map((template) => ({
        template,
        summary: summarizePlanTemplateBlocks(template.blocks),
        previewPlans: getPlanTemplatePreviewOptions(template.blocks),
      })),
    [filteredPlanTemplates],
  );
  const planTemplateApplyPreviewPlans = useMemo(
    () => (planTemplateApplyTemplate ? getPlanTemplatePreviewOptions(planTemplateApplyTemplate.blocks) : []),
    [planTemplateApplyTemplate],
  );
  const planTemplateViewportOptions = useMemo(
    () => (planTemplateApplyTemplate ? getPlanTemplateViewportOptions(planTemplateApplyTemplate.blocks) : []),
    [planTemplateApplyTemplate],
  );
  const displayMerchantRows = useMemo(() => {
    const rows = filteredMerchantRows.map((row, idx) => ({ row, seq: idx + 1 }));
    const text = (value: string) => value.trim().toLowerCase();
    const merchantIdRank = (value: string) => {
      const normalized = value.trim();
      if (!normalized || normalized === "-") {
        return merchantTableSortOrder === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      }
      if (/^\d+$/.test(normalized)) return Number(normalized);
      return merchantTableSortOrder === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
    };
    const expireTs = (iso: string | null) => {
      if (!iso) return merchantTableSortOrder === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      const ts = new Date(iso).getTime();
      if (!Number.isFinite(ts)) return merchantTableSortOrder === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      return ts;
    };
    rows.sort((a, b) => {
      const left = a.row;
      const right = b.row;
      let delta = 0;
      switch (merchantTableSortField) {
        case "user":
          delta = text(left.loginAccount).localeCompare(text(right.loginAccount), "zh-CN");
          break;
        case "id":
          delta = merchantIdRank(left.merchantId) - merchantIdRank(right.merchantId);
          if (delta === 0) {
            delta = text(left.merchantId).localeCompare(text(right.merchantId), "zh-CN");
          }
          break;
        case "name":
          delta = text(left.merchantName).localeCompare(text(right.merchantName), "zh-CN");
          break;
        case "prefix":
          delta = text(left.prefix).localeCompare(text(right.prefix), "zh-CN");
          break;
        case "industry":
          delta = text(left.industry).localeCompare(text(right.industry), "zh-CN");
          break;
        case "city":
          delta = text(left.city).localeCompare(text(right.city), "zh-CN");
          break;
        case "size":
          delta = left.sizeBytes - right.sizeBytes;
          break;
        case "monthlyViews":
          delta = left.visits.day30 - right.visits.day30;
          break;
        case "registerAt":
          delta = new Date(left.registerAt).getTime() - new Date(right.registerAt).getTime();
          break;
        case "expireAt":
          delta = expireTs(left.expireAt) - expireTs(right.expireAt);
          break;
        case "status":
          delta = left.statusKey.localeCompare(right.statusKey);
          break;
        case "seq":
        default:
          delta = a.seq - b.seq;
          break;
      }
      if (delta === 0) delta = a.seq - b.seq;
      return merchantTableSortOrder === "asc" ? delta : -delta;
    });
    return rows;
  }, [filteredMerchantRows, merchantTableSortField, merchantTableSortOrder]);
  const merchantTableTotalPages = Math.max(
    1,
    Math.ceil(displayMerchantRows.length / MERCHANT_USER_PAGE_SIZE_DEFAULT),
  );
  const clampedMerchantTablePage = Math.min(
    Math.max(1, merchantTablePage),
    merchantTableTotalPages,
  );
  const pagedMerchantRows = useMemo(() => {
    const start = (clampedMerchantTablePage - 1) * MERCHANT_USER_PAGE_SIZE_DEFAULT;
    return displayMerchantRows.slice(start, start + MERCHANT_USER_PAGE_SIZE_DEFAULT);
  }, [clampedMerchantTablePage, displayMerchantRows]);
  const normalizedLogKeyword = useMemo(() => normalizeSuperAdminLogKeyword(logKeyword), [logKeyword]);
  const logStartMs = useMemo(() => parseSuperAdminLogDateTimeInput(logStartAt, "start"), [logStartAt]);
  const logEndMs = useMemo(() => parseSuperAdminLogDateTimeInput(logEndAt, "end"), [logEndAt]);
  const logTimeRangeActive = Boolean(logStartAt.trim() || logEndAt.trim());
  const logFilterActive = Boolean(normalizedLogKeyword || logTimeRangeActive);
  const filteredAuditRows = useMemo(() => {
    const rows = state.audits.filter((item) => {
      if (normalizedLogKeyword && !buildSuperAdminAuditSearchText(item).includes(normalizedLogKeyword)) return false;
      if (logTimeRangeActive && !isWithinSuperAdminLogTimeRange(item.at, logStartMs, logEndMs)) return false;
      return true;
    });
    return logFilterActive ? rows : rows.slice(0, 20);
  }, [logEndMs, logFilterActive, logStartMs, logTimeRangeActive, normalizedLogKeyword, state.audits]);
  const filteredAlertRows = useMemo(() => {
    const rows = state.alerts.filter((item) => {
      if (normalizedLogKeyword && !buildSuperAdminAlertSearchText(item).includes(normalizedLogKeyword)) return false;
      if (logTimeRangeActive && !isWithinSuperAdminLogTimeRange(item.createdAt, logStartMs, logEndMs)) return false;
      return true;
    });
    return logFilterActive ? rows : rows.slice(0, 12);
  }, [logEndMs, logFilterActive, logStartMs, logTimeRangeActive, normalizedLogKeyword, state.alerts]);
  const normalizedOnlinePaymentKeyword = onlinePaymentKeyword.trim().toLowerCase();
  const filteredOnlinePaymentSubscriptions = useMemo(
    () =>
      onlinePaymentData.subscriptions.filter((row) => {
        if (!normalizedOnlinePaymentKeyword) return true;
        return [
          row.merchantId,
          row.merchantName,
          row.merchantEmail,
          row.domainPrefix,
          row.planKey,
          row.planLabel,
          row.billingInterval,
          row.status,
          row.stripeCustomerId,
          row.stripeSubscriptionId,
          row.stripeCheckoutSessionId,
          row.stripePriceId,
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedOnlinePaymentKeyword);
      }),
    [normalizedOnlinePaymentKeyword, onlinePaymentData.subscriptions],
  );
  const filteredOnlinePaymentCollections = useMemo(
    () =>
      onlinePaymentData.merchantCollections.filter((row) => {
        if (!normalizedOnlinePaymentKeyword) return true;
        return [
          row.merchantId,
          row.merchantName,
          row.merchantEmail,
          row.domainPrefix,
          row.connectStatus,
          row.splitStatus,
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedOnlinePaymentKeyword);
      }),
    [normalizedOnlinePaymentKeyword, onlinePaymentData.merchantCollections],
  );
  const currentMadridDateKey = useMemo(() => getMadridDateKey(new Date(nowMs)), [nowMs]);
  const latestAutoDataBackup = useMemo(
    () => dataBackups.find((item) => item.source === "auto") ?? null,
    [dataBackups],
  );
  const nextAutoBackupHint = useMemo(() => {
    if (!latestAutoDataBackup) {
      return "尚未生成自动备份，下一次进入后台时会补当前周期。";
    }
    const latestDateKey = latestAutoDataBackup.scheduleDateKey ?? getMadridDateKey(new Date(latestAutoDataBackup.at));
    const passedDays = getDaysBetweenDateKeys(latestDateKey, currentMadridDateKey);
    if (!Number.isFinite(passedDays) || passedDays >= 3) {
      return "当前已到自动备份周期，系统会在本次后台会话中自动补备份。";
    }
    return `距下一次快照补建周期还差 ${Math.max(0, 3 - passedDays)} 天；到期后进入后台时检查补建，不保证凌晨执行。`;
  }, [currentMadridDateKey, latestAutoDataBackup]);
  const selectedMerchantRow =
    merchantRows.find((item) => item.site.id === merchantDetailSiteId) ?? filteredMerchantRows[0] ?? merchantRows[0] ?? null;
  useEffect(() => {
    if (!merchantPanelOpen) return;
    if (userPanelMode !== "history" && userPanelMode !== "backup") return;
    if (!selectedMerchantRow?.hasSite) return;
    const siteId = String(selectedMerchantRow.site.id ?? "").trim();
    if (!siteId) return;
    const controller = new AbortController();
    void loadMerchantConfigArchiveAction(siteId, {
      signal: controller.signal,
      silent: true,
    }).catch(() => {});
    return () => controller.abort();
  }, [
    loadMerchantConfigArchiveAction,
    merchantPanelOpen,
    selectedMerchantRow?.hasSite,
    selectedMerchantRow?.site.id,
    userPanelMode,
  ]);
  const supportThreadBySelectionKey = useMemo(() => {
    const map = new Map<string, PlatformSupportThread>();
    supportThreads.forEach((thread) => {
      const key = buildSupportMerchantSelectionKey(thread.merchantId, thread.siteId);
      if (key && !map.has(key)) {
        map.set(key, thread);
      }
    });
    return map;
  }, [supportThreads]);
  const localSupportSnapshotByMerchantId = useMemo(
    () => new Map(platformMerchantSnapshotPayload.snapshot.map((site) => [site.id, site] as const)),
    [platformMerchantSnapshotPayload],
  );
  const resolveSupportRowAvatarImageUrl = useCallback(
    (row: MerchantUserRow) => {
      const merchantId = normalizeSupportDisplayValue(row.merchantId);
      const fetchedProfile =
        merchantId && Object.prototype.hasOwnProperty.call(supportMerchantProfilesByMerchantId, merchantId)
          ? supportMerchantProfilesByMerchantId[merchantId] ?? null
          : null;
      const localProfile = merchantId ? localSupportSnapshotByMerchantId.get(merchantId) ?? null : null;
      return resolveSupportAvatarImageUrl(
        fetchedProfile?.chatAvatarImageUrl,
        fetchedProfile?.merchantCardImageUrl,
        localProfile?.chatAvatarImageUrl,
        localProfile?.merchantCardImageUrl,
        row.backendAccount?.profileSnapshot?.chatAvatarImageUrl,
        row.backendAccount?.profileSnapshot?.merchantCardImageUrl,
        row.site.chatAvatarImageUrl,
        row.site.merchantCardImageUrl,
      );
    },
    [localSupportSnapshotByMerchantId, supportMerchantProfilesByMerchantId],
  );
  const supportBaseRows = useMemo(() => {
    const merged = new Map<
      string,
      {
        row: MerchantUserRow;
        selectionKey: string;
        thread: PlatformSupportThread | null;
        lastMessage: PlatformSupportMessage | null;
      }
    >();

    merchantRows.forEach((row) => {
      const selectionKey = buildSupportMerchantSelectionKey(row.merchantId, row.site.id);
      if (!selectionKey) return;
      const thread = supportThreadBySelectionKey.get(selectionKey) ?? null;
      merged.set(selectionKey, {
        row,
        selectionKey,
        thread,
        lastMessage: thread?.messages[thread.messages.length - 1] ?? null,
      });
    });

    personalAccounts.forEach((account) => {
      const row = buildPersonalSupportRow(account);
      if (!row) return;
      const selectionKey = buildSupportMerchantSelectionKey(row.merchantId, row.site.id);
      if (!selectionKey || merged.has(selectionKey)) return;
      const thread = supportThreadBySelectionKey.get(selectionKey) ?? null;
      merged.set(selectionKey, {
        row,
        selectionKey,
        thread,
        lastMessage: thread?.messages[thread.messages.length - 1] ?? null,
      });
    });

    supportThreads.forEach((thread) => {
      const selectionKey = buildSupportMerchantSelectionKey(thread.merchantId, thread.siteId);
      if (!selectionKey || merged.has(selectionKey)) return;
      const row = buildThreadOnlyMerchantRow(thread);
      merged.set(selectionKey, {
        row,
        selectionKey,
        thread,
        lastMessage: thread.messages[thread.messages.length - 1] ?? null,
      });
    });

    return [...merged.values()];
  }, [merchantRows, personalAccounts, supportThreadBySelectionKey, supportThreads]);
  const supportListRows = useMemo(() => {
    const q = supportMerchantKeyword.trim().toLowerCase();
    return supportBaseRows
      .filter((item) => {
        if (!q) return true;
        return [
          item.row.userEmail,
          item.row.loginAccount,
          item.row.merchantId,
          item.row.merchantName,
          item.row.backendAccount?.accountId,
          item.row.backendAccount?.accountType,
          item.row.backendAccount?.username,
          item.row.backendAccount?.loginId,
          item.thread?.merchantEmail,
          item.thread?.merchantName,
          item.thread?.merchantId,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((left, right) => {
        const leftThreadTs = left.thread ? new Date(left.thread.updatedAt).getTime() : 0;
        const rightThreadTs = right.thread ? new Date(right.thread.updatedAt).getTime() : 0;
        if (leftThreadTs && !rightThreadTs) return -1;
        if (!leftThreadTs && rightThreadTs) return 1;
        if (leftThreadTs !== rightThreadTs) return rightThreadTs - leftThreadTs;
        const leftRegisterTs = new Date(left.row.registerAt).getTime();
        const rightRegisterTs = new Date(right.row.registerAt).getTime();
        if (leftRegisterTs !== rightRegisterTs) return rightRegisterTs - leftRegisterTs;
        return left.row.merchantName.localeCompare(right.row.merchantName, "zh-CN");
      });
  }, [supportBaseRows, supportMerchantKeyword]);
  const selectedSupportListRow =
    supportListRows.find((item) => item.selectionKey === supportSelectedMerchantId) ?? supportListRows[0] ?? null;
  const selectedSupportMerchantRow = selectedSupportListRow?.row ?? null;
  const selectedSupportThread = useMemo(
    () =>
      selectedSupportMerchantRow
        ? (selectedSupportListRow?.thread ?? {
            merchantId: buildSupportMerchantSelectionKey(selectedSupportMerchantRow.merchantId, selectedSupportMerchantRow.site.id),
            siteId: selectedSupportMerchantRow.site.id,
            merchantName: selectedSupportMerchantRow.merchantName,
            merchantEmail: selectedSupportMerchantRow.userEmail,
            updatedAt: selectedSupportMerchantRow.registerAt,
            messages: [],
          })
        : null,
    [selectedSupportListRow, selectedSupportMerchantRow],
  );
  const selectedSupportDisplayLabel =
    selectedSupportMerchantRow?.merchantName ||
    selectedSupportThread?.merchantName ||
    selectedSupportThread?.merchantId ||
    "-";
  const selectedSupportAccountType =
    selectedSupportMerchantRow?.backendAccount?.accountType === "personal" ? "personal" : "merchant";
  const selectedSupportAccountTypeLabel = selectedSupportAccountType === "personal" ? "个人用户" : "商户";
  const selectedSupportMerchantId =
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.merchantId) ||
    normalizeSupportDisplayValue(selectedSupportThread?.merchantId) ||
    "-";
  const selectedSupportFetchedProfile = useMemo(() => {
    if (!/^\d{8}$/.test(selectedSupportMerchantId)) return undefined;
    return Object.prototype.hasOwnProperty.call(supportMerchantProfilesByMerchantId, selectedSupportMerchantId)
      ? supportMerchantProfilesByMerchantId[selectedSupportMerchantId]
      : undefined;
  }, [selectedSupportMerchantId, supportMerchantProfilesByMerchantId]);
  const selectedSupportLocalProfile = useMemo(
    () => (/^\d{8}$/.test(selectedSupportMerchantId) ? localSupportSnapshotByMerchantId.get(selectedSupportMerchantId) ?? null : null),
    [localSupportSnapshotByMerchantId, selectedSupportMerchantId],
  );
  const selectedSupportProfile = selectedSupportFetchedProfile ?? selectedSupportLocalProfile ?? null;
  const selectedSupportMerchantEmail =
    normalizeSupportDisplayValue(selectedSupportProfile?.contactEmail) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.userEmail) ||
    normalizeSupportDisplayValue(selectedSupportThread?.merchantEmail) ||
    "-";
  const selectedSupportMerchantIndustry =
    normalizeSupportDisplayValue(selectedSupportProfile?.industry) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.industry) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.site.industry) ||
    "未设置行业";
  const selectedSupportMerchantCity =
    normalizeSupportDisplayValue(selectedSupportProfile?.location.city) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.city) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.site.location.city) ||
    "-";
  const selectedSupportMerchantPhone =
    normalizeSupportDisplayValue(selectedSupportProfile?.contactPhone) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.site.contactPhone) ||
    "-";
  const selectedSupportMerchantPrefix =
    normalizeSupportDisplayValue(selectedSupportProfile?.domainPrefix) ||
    normalizeSupportDisplayValue(selectedSupportProfile?.domainSuffix) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.site.domainPrefix) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.site.domainSuffix) ||
    normalizeSupportDisplayValue(selectedSupportMerchantRow?.prefix);
  const selectedSupportAvatarImageUrl = resolveSupportAvatarImageUrl(
    selectedSupportProfile?.chatAvatarImageUrl,
    selectedSupportProfile?.merchantCardImageUrl,
    selectedSupportMerchantRow?.backendAccount?.profileSnapshot?.chatAvatarImageUrl,
    selectedSupportMerchantRow?.backendAccount?.profileSnapshot?.merchantCardImageUrl,
    selectedSupportMerchantRow?.site.chatAvatarImageUrl,
    selectedSupportMerchantRow?.site.merchantCardImageUrl,
  );
  const selectedSupportBusinessCard = resolveMerchantBusinessCardForChatDisplay(
    selectedSupportMerchantRow?.site.businessCards ?? [],
  );
  const selectedSupportResolvedBusinessCard = selectedSupportProfile?.chatBusinessCard ?? selectedSupportBusinessCard;
  const selectedSupportLatestMessage = selectedSupportThread?.messages[selectedSupportThread.messages.length - 1] ?? null;
  const selectedSupportThreadMerchantId = selectedSupportThread?.merchantId?.trim() ?? "";
  const selectedSupportForwardTarget = useMemo<SupportForwardTarget | null>(() => {
    const merchantId =
      normalizeMerchantIdValue(selectedSupportMerchantRow?.merchantId) ||
      normalizeMerchantIdValue(selectedSupportThread?.merchantId) ||
      normalizeMerchantIdValue(selectedSupportThread?.siteId);
    if (!merchantId) return null;
    return {
      merchantId,
      siteId: String(selectedSupportMerchantRow?.site.id ?? selectedSupportThread?.siteId ?? merchantId).trim() || merchantId,
      merchantName: pickPreferredText(
        selectedSupportMerchantRow?.merchantName,
        selectedSupportThread?.merchantName,
        merchantId,
      ),
      merchantEmail: normalizeEmailValue(
        pickPreferredText(
          selectedSupportMerchantRow?.userEmail,
          selectedSupportThread?.merchantEmail,
          selectedSupportMerchantRow?.loginAccount,
        ),
      ),
    };
  }, [selectedSupportMerchantRow, selectedSupportThread]);
  const selectedSupportLatestMessageKey =
    selectedSupportThread && selectedSupportLatestMessage
      ? `${selectedSupportThread.merchantId}:${selectedSupportLatestMessage.id}:${selectedSupportLatestMessage.createdAt}`
      : "";
  useEffect(() => {
    if (activeMenu === "support_messages") return;
    setSupportImagePreview(null);
  }, [activeMenu]);

  const latestIncomingMerchantMessageKey = useMemo(() => {
    let latestKey = "";
    let latestTimestamp = 0;

    supportThreads.forEach((thread) => {
      for (let index = thread.messages.length - 1; index >= 0; index -= 1) {
        const message = thread.messages[index];
        if (!message || message.sender !== "merchant") continue;
        const timestamp = new Date(message.createdAt).getTime();
        const normalizedTimestamp = Number.isFinite(timestamp) ? timestamp : 0;
        const key = `${thread.merchantId}:${message.id}:${message.createdAt}`;
        if (
          normalizedTimestamp > latestTimestamp ||
          (normalizedTimestamp === latestTimestamp && key > latestKey)
        ) {
          latestTimestamp = normalizedTimestamp;
          latestKey = key;
        }
        break;
      }
    });

    return latestKey;
  }, [supportThreads]);
  const selectedSupportLatestMerchantMessageAt =
    selectedSupportLatestMessage?.sender === "merchant"
      ? normalizeSupportMessageTimestamp(selectedSupportLatestMessage.createdAt)
      : "";
  const supportUnreadMerchantIds = useMemo(() => {
    const unreadMerchantIds = new Set<string>();
    if (!supportReadStateHydrated) return unreadMerchantIds;
    supportThreads.forEach((thread) => {
      const lastMessage = thread.messages[thread.messages.length - 1];
      if (!lastMessage || lastMessage.sender !== "merchant") return;
      const lastMessageAt = normalizeSupportMessageTimestamp(lastMessage.createdAt);
      if (!lastMessageAt) return;
      const lastReadAt = normalizeSupportMessageTimestamp(supportLastReadMap[thread.merchantId]);
      if (new Date(lastMessageAt).getTime() > new Date(lastReadAt || 0).getTime()) {
        unreadMerchantIds.add(thread.merchantId);
      }
    });
    return unreadMerchantIds;
  }, [supportLastReadMap, supportReadStateHydrated, supportThreads]);
  const supportHasUnreadThreads = supportUnreadMerchantIds.size > 0;
  const supportUnreadThreadCount = supportUnreadMerchantIds.size;
  const superAdminTabBaseTitle = "Super Admin · FAOLLA";
  const selectedSupportMerchantMeta = [
    selectedSupportMerchantId !== "-" ? `ID ${selectedSupportMerchantId}` : null,
    selectedSupportMerchantRow?.loginAccount ? (
      <>账号 <span data-no-translate="1" translate="no">{selectedSupportMerchantRow.loginAccount}</span></>
    ) : null,
    selectedSupportMerchantEmail !== "-" ? selectedSupportMerchantEmail : null,
  ].filter((part) => part !== null);
  const selectedSupportMerchantHeaderIndustry =
    selectedSupportMerchantIndustry !== "-" ? selectedSupportMerchantIndustry : "未设置行业";
  const selectedSupportMerchantWebsiteHref = useMemo(() => {
    const publicBaseDomain = normalizeSupportDisplayValue(process.env.NEXT_PUBLIC_PORTAL_BASE_DOMAIN);
    const explicitDomain =
      normalizeSupportDisplayValue(selectedSupportProfile?.domain) ||
      normalizeSupportDisplayValue(selectedSupportMerchantRow?.site.domain);
    if (selectedSupportMerchantId !== "-" && selectedSupportMerchantPrefix) {
      const runtimeHref = normalizeSupportExternalUrl(
        buildMerchantFrontendHref(selectedSupportMerchantId, selectedSupportMerchantPrefix),
      );
      if (runtimeHref && !isSupportIpOrLocalHost(runtimeHref)) {
        return runtimeHref;
      }
      if (publicBaseDomain) {
        const publicHref = normalizeSupportExternalUrl(
          buildMerchantFrontendHref(selectedSupportMerchantId, selectedSupportMerchantPrefix, publicBaseDomain),
          `https://${publicBaseDomain.replace(/^https?:\/\//i, "")}`,
        );
        if (publicHref) {
          return publicHref;
        }
      }
    }
    if (explicitDomain && !isSupportIpOrLocalHost(normalizeSupportExternalUrl(explicitDomain))) {
      return normalizeSupportExternalUrl(
        explicitDomain,
        publicBaseDomain ? `https://${publicBaseDomain.replace(/^https?:\/\//i, "")}` : undefined,
      );
    }
    if (selectedSupportMerchantId === "-") return "";
    return normalizeSupportExternalUrl(explicitDomain);
  }, [
    selectedSupportMerchantId,
    selectedSupportMerchantPrefix,
    selectedSupportMerchantRow?.site.domain,
    selectedSupportProfile?.domain,
  ]);
  const selectedSupportMerchantWebsiteLabel =
    selectedSupportMerchantWebsiteHref ? formatSupportUrlLabel(selectedSupportMerchantWebsiteHref) : "-";
  const selectedSupportMerchantCardHref = useMemo(
    () => buildSupportMerchantCardLink(selectedSupportResolvedBusinessCard),
    [selectedSupportResolvedBusinessCard],
  );
  const selectedSupportMerchantCardLabel =
    selectedSupportMerchantCardHref ? formatSupportUrlLabel(selectedSupportMerchantCardHref) : "-";
  const selectedSupportMerchantInfoItems = useMemo(
    () => [
      { label: "ID", value: selectedSupportMerchantId },
      { label: "电话", value: selectedSupportMerchantPhone },
      { label: "邮箱", value: selectedSupportMerchantEmail },
      {
        label: "联系卡",
        value: selectedSupportMerchantCardLabel,
        href: selectedSupportMerchantCardHref,
        openInNewTab: false,
      },
      { label: "城市", value: selectedSupportMerchantCity },
      {
        label: "官网",
        value: selectedSupportMerchantWebsiteLabel,
        href: selectedSupportMerchantWebsiteHref,
        openInNewTab: true,
      },
    ],
    [
      selectedSupportMerchantCardHref,
      selectedSupportMerchantCardLabel,
      selectedSupportMerchantCity,
      selectedSupportMerchantEmail,
      selectedSupportMerchantId,
      selectedSupportMerchantPhone,
      selectedSupportMerchantWebsiteHref,
      selectedSupportMerchantWebsiteLabel,
    ],
  );
  const mobileSupportListSummary = supportThreadsLoading
    ? "正在同步会话..."
    : supportUnreadThreadCount > 0
      ? `${supportUnreadThreadCount} 个会话待处理`
      : `全部 ${supportListRows.length} 个会话已处理`;
  useEffect(() => {
    if (typeof document === "undefined") return;
    const nextTitle =
      supportUnreadThreadCount > 0
        ? `(${supportUnreadThreadCount}) ${superAdminTabBaseTitle}`
        : superAdminTabBaseTitle;
    if (document.title !== nextTitle) {
      document.title = nextTitle;
    }
  }, [superAdminTabBaseTitle, supportUnreadThreadCount]);
  const selectedMerchantDisplaySite = selectedMerchantRow?.site ?? null;
  const selectedMerchantSite =
    selectedMerchantRow?.hasLocalSite
      ? selectedMerchantRow.site ?? state.sites.find((site) => site.id === selectedMerchantRow.site.id) ?? null
      : null;
  const ensureSelectedMerchantConfigSite = () => {
    if (selectedMerchantSite) return selectedMerchantSite;
    if (!selectedMerchantRow?.hasSite) return null;
    return ensureLocalMerchantSiteFromRow(selectedMerchantRow);
  };
  const selectedMerchantArchiveSiteId = String(selectedMerchantRow?.site.id ?? "").trim();
  const selectedMerchantAuditEntries =
    merchantConfigArchiveSiteId === selectedMerchantArchiveSiteId ? merchantConfigAuditEntries : [];
  const selectedMerchantBackupEntries =
    merchantConfigArchiveSiteId === selectedMerchantArchiveSiteId ? merchantConfigBackupEntries : [];
  const selectedMerchantConfigHistory = mergeMerchantConfigHistoryEntries(
    selectedMerchantAuditEntries.map((audit) => buildMerchantConfigHistoryEntryFromArchiveAudit(audit)),
    selectedMerchantSite?.configHistory ?? [],
  );
  const merchantConfigHistoryContent = (
    <div className="space-y-3 text-xs">
      <div className="rounded border bg-slate-50 px-3 py-2 text-slate-600">
        配置对象：{selectedMerchantRow?.loginAccount || "-"}
      </div>
      <div className="rounded border p-2">
        <div className="mb-2 flex items-center justify-between text-slate-600">
          <span className="font-medium">配置变更历史</span>
          <span className="text-[11px]">{selectedMerchantConfigHistory.length} 条</span>
        </div>
        <div className="max-h-[56vh] space-y-2 overflow-y-auto pr-1">
          {selectedMerchantConfigHistory.length > 0 ? (
            selectedMerchantConfigHistory.map((history) => {
              const changeLines = resolveMerchantConfigHistoryChanges(history);
              return (
                <div key={history.id} className="rounded border px-2 py-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="break-words text-slate-700">{history.summary || "配置更新"}</div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {fmt(history.at)} | {history.operator || "-"} | {changeLines.length} 项
                      </div>
                    </div>
                    <button
                      type="button"
                      className="shrink-0 rounded border px-2 py-0.5 text-[11px] hover:bg-slate-50"
                      onClick={() => {
                        void rollbackMerchantConfigByHistoryAction(history.id);
                      }}
                    >
                      回滚到此版本
                    </button>
                  </div>
                  <div className="mt-2 space-y-1 rounded bg-slate-50 px-2 py-1.5 text-[12px] text-slate-700">
                    {changeLines.length > 0 ? (
                      changeLines.map((line, index) => (
                        <div key={`${history.id}-change-${index}`} className="break-all whitespace-pre-wrap">
                          {index + 1}. {line}
                        </div>
                      ))
                    ) : (
                      <div className="text-slate-400">未记录具体变更项</div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded border border-dashed px-2 py-2 text-[11px] text-slate-400">
              暂无配置变更历史
            </div>
          )}
        </div>
      </div>
    </div>
  );
  const merchantConfigBackupContent = (
    <div className="space-y-3 text-xs">
      <div className="rounded border bg-slate-50 px-3 py-2 text-slate-600">
        配置对象：{selectedMerchantRow?.loginAccount || "-"}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded border bg-slate-50 px-3 py-2">
          <div className="text-slate-500">独立审计记录</div>
          <div className="mt-1 text-lg font-semibold text-slate-900">{selectedMerchantAuditEntries.length}</div>
        </div>
        <div className="rounded border bg-slate-50 px-3 py-2">
          <div className="text-slate-500">可恢复备份</div>
          <div className="mt-1 text-lg font-semibold text-slate-900">{selectedMerchantBackupEntries.length}</div>
        </div>
      </div>
      {merchantConfigArchiveError ? (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800">
          配置归档读取失败：{merchantConfigArchiveError}
        </div>
      ) : null}
      <div className="rounded border p-2">
        <div className="mb-2 flex items-center justify-between text-slate-600">
          <span className="font-medium">备份恢复</span>
          <span className="text-[11px]">
            {merchantConfigArchiveLoading ? "读取中..." : `${selectedMerchantBackupEntries.length} 条`}
          </span>
        </div>
        <div className="max-h-[34vh] space-y-2 overflow-y-auto pr-1">
          {selectedMerchantBackupEntries.length > 0 ? (
            selectedMerchantBackupEntries.map((backup) => (
              <div key={backup.id} className="rounded border px-2 py-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="break-words text-slate-700">{backup.summary || "配置备份"}</div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {fmt(backup.at)} | {backup.operator || "-"} | {formatMerchantConfigArchiveSourceLabel(backup.source)} |{" "}
                      {backup.changes.length} 项
                    </div>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 rounded border px-2 py-0.5 text-[11px] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={merchantConfigRestoreSubmittingId === backup.id}
                    onClick={() => {
                      void restoreMerchantConfigByBackupAction(backup.id);
                    }}
                  >
                    {merchantConfigRestoreSubmittingId === backup.id ? "恢复中..." : "恢复到此备份"}
                  </button>
                </div>
                <div className="mt-2 space-y-1 rounded bg-slate-50 px-2 py-1.5 text-[12px] text-slate-700">
                  {backup.changes.length > 0 ? (
                    backup.changes.map((line, index) => (
                      <div key={`${backup.id}-change-${index}`} className="break-all whitespace-pre-wrap">
                        {index + 1}. {line}
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-400">该备份未记录具体变更项</div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="rounded border border-dashed px-2 py-2 text-[11px] text-slate-400">
              {merchantConfigArchiveLoading ? "正在读取服务端备份..." : "暂无可恢复的配置备份"}
            </div>
          )}
        </div>
      </div>
      <div className="rounded border p-2">
        <div className="mb-2 flex items-center justify-between text-slate-600">
          <span className="font-medium">追加式审计记录</span>
          <span className="text-[11px]">{selectedMerchantAuditEntries.length} 条</span>
        </div>
        <div className="max-h-[28vh] space-y-2 overflow-y-auto pr-1">
          {selectedMerchantAuditEntries.length > 0 ? (
            selectedMerchantAuditEntries.map((audit) => (
              <div key={audit.id} className="rounded border px-2 py-1.5">
                <div className="break-words text-slate-700">{audit.summary || "配置更新"}</div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {fmt(audit.at)} | {audit.operator || "-"} | {formatMerchantConfigArchiveSourceLabel(audit.source)} |{" "}
                  {audit.changes.length} 项
                </div>
                <div className="mt-2 space-y-1 rounded bg-slate-50 px-2 py-1.5 text-[12px] text-slate-700">
                  {audit.changes.length > 0 ? (
                    audit.changes.map((line, index) => (
                      <div key={`${audit.id}-change-${index}`} className="break-all whitespace-pre-wrap">
                        {index + 1}. {line}
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-400">该审计记录未附带具体变更项</div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="rounded border border-dashed px-2 py-2 text-[11px] text-slate-400">
              暂无追加式审计记录
            </div>
          )}
        </div>
      </div>
    </div>
  );
  const merchantDefaultSortRule = state.homeLayout.merchantDefaultSortRule;
  const merchantVisit30BySiteId = useMemo(
    () =>
      new Map(
        merchantRows.map((row) => [row.site.id, row.visits.day30] as const),
      ),
    [merchantRows],
  );
  const selectedSortPreviewLevel = selectedMerchantSite ? resolveSortPreviewLevel(selectedMerchantSite) : null;
  const selectedSortPreviewLevelLabel =
    selectedSortPreviewLevel === "city"
      ? "城市"
      : selectedSortPreviewLevel === "province"
        ? "省"
        : selectedSortPreviewLevel === "country"
          ? "国家"
          : "无地域";
  const selectedSortPreviewLocation = useMemo(
    () => ({
      country: (selectedMerchantSite?.location.country || "").trim() || "-",
      province: (selectedMerchantSite?.location.province || "").trim() || "-",
      city: (selectedMerchantSite?.location.city || "").trim() || "-",
    }),
    [selectedMerchantSite],
  );
  const selectedSortPreviewLocationKeys = useMemo(
    () => ({
      country: normalizeSortPreviewLocationKey(
        selectedMerchantSite?.location.countryCode || selectedMerchantSite?.location.country,
      ),
      province: normalizeSortPreviewLocationKey(
        selectedMerchantSite?.location.provinceCode || selectedMerchantSite?.location.province,
      ),
      city: normalizeSortPreviewLocationKey(selectedMerchantSite?.location.city),
    }),
    [selectedMerchantSite],
  );
  const canFilterByCountry = !!selectedSortPreviewLocationKeys.country;
  const canFilterByProvince = !!selectedSortPreviewLocationKeys.province;
  const canFilterByCity = !!selectedSortPreviewLocationKeys.city;
  const activeSortPreviewFilterLabel = SORT_PREVIEW_FILTER_LABELS[sortPreviewFilter];
  const filterSortPreviewCandidates = useMemo(
    () => (site: Site) =>
      selectedMerchantSite ? matchSortPreviewFilter(site, selectedMerchantSite, sortPreviewFilter) : true,
    [selectedMerchantSite, sortPreviewFilter],
  );
  useEffect(() => {
    if (sortPreviewFilter === "country" && !canFilterByCountry) {
      setSortPreviewFilter("all");
      return;
    }
    if (sortPreviewFilter === "province" && !canFilterByProvince) {
      setSortPreviewFilter("all");
      return;
    }
    if (sortPreviewFilter === "city" && !canFilterByCity) {
      setSortPreviewFilter("all");
    }
  }, [canFilterByCity, canFilterByCountry, canFilterByProvince, sortPreviewFilter]);
  useEffect(() => {
    setSupportSelectedMerchantId((current) =>
      supportListRows.some((item) => item.selectionKey === current) ? current : supportListRows[0]?.selectionKey ?? "",
    );
  }, [supportListRows]);
  useEffect(() => {
    if (!isMobileSupportOnlyMode) {
      setSupportMobileView("list");
      return;
    }
    if (activeMenu !== "support_messages") {
      setActiveMenu("support_messages");
    }
  }, [activeMenu, isMobileSupportOnlyMode]);
  useEffect(() => {
    if (!isMobileSupportOnlyMode || supportMobileView !== "thread") return;
    if (!selectedSupportMerchantRow) {
      setSupportMobileView("list");
    }
  }, [isMobileSupportOnlyMode, selectedSupportMerchantRow, supportMobileView]);
  useEffect(() => {
    if (activeMenu !== "support_messages" || !isMobileSupportOnlyMode || supportMobileView !== "thread" || !selectedSupportThread) {
      setSupportMerchantInfoSheetOpen(false);
    }
  }, [activeMenu, isMobileSupportOnlyMode, selectedSupportThread, supportMobileView]);
  useEffect(() => {
    if (!hydrated || !authed || typeof window === "undefined") {
      setSupportReadStateHydrated(false);
      return;
    }
    const nextLastReadMap = supportThreads.reduce<Record<string, string>>((accumulator, thread) => {
      const merchantId = thread.merchantId.trim();
      if (!merchantId) return accumulator;
      const stored = normalizeSupportMessageTimestamp(
        window.localStorage.getItem(buildSuperAdminSupportLastReadStorageKey(merchantId)),
      );
      if (stored) {
        accumulator[merchantId] = stored;
      }
      return accumulator;
    }, {});
    setSupportLastReadMap((current) => {
      const currentKeys = Object.keys(current);
      const nextKeys = Object.keys(nextLastReadMap);
      if (
        currentKeys.length === nextKeys.length &&
        nextKeys.every((merchantId) => current[merchantId] === nextLastReadMap[merchantId])
      ) {
        return current;
      }
      return nextLastReadMap;
    });
    setSupportReadStateHydrated(true);
  }, [authed, hydrated, supportThreads]);
  useEffect(() => {
    setSupportReplyDraft("");
  }, [supportSelectedMerchantId]);
  useEffect(() => {
    if (!hydrated || !authed || activeMenu !== "support_messages" || !supportReadStateHydrated) return;
    if (typeof window === "undefined" || supportThreads.length === 0) return;

    let changed = false;
    const nextLastReadMap = { ...supportLastReadMap };
    supportThreads.forEach((thread) => {
      const merchantId = thread.merchantId.trim();
      if (!merchantId) return;
      const latestMerchantMessage = [...thread.messages].reverse().find((message) => message.sender === "merchant");
      const latestMerchantMessageAt = normalizeSupportMessageTimestamp(latestMerchantMessage?.createdAt);
      if (!latestMerchantMessageAt) return;
      const currentLastReadAt = normalizeSupportMessageTimestamp(nextLastReadMap[merchantId]);
      if (new Date(latestMerchantMessageAt).getTime() <= new Date(currentLastReadAt || 0).getTime()) return;
      window.localStorage.setItem(buildSuperAdminSupportLastReadStorageKey(merchantId), latestMerchantMessageAt);
      nextLastReadMap[merchantId] = latestMerchantMessageAt;
      changed = true;
    });

    if (changed) {
      setSupportLastReadMap(nextLastReadMap);
    }
  }, [activeMenu, authed, hydrated, supportLastReadMap, supportReadStateHydrated, supportThreads]);
  useEffect(() => {
    if (!hydrated || !authed) {
      supportLastIncomingMerchantMessageKeyRef.current = "";
      return;
    }
    if (!latestIncomingMerchantMessageKey) return;
    const previousKey = supportLastIncomingMerchantMessageKeyRef.current;
    supportLastIncomingMerchantMessageKeyRef.current = latestIncomingMerchantMessageKey;
    if (!previousKey || previousKey === latestIncomingMerchantMessageKey) return;
    void playNotificationSound();
  }, [authed, hydrated, latestIncomingMerchantMessageKey, playNotificationSound]);
  useEffect(() => {
    if (!hydrated || !authed || activeMenu !== "support_messages" || typeof window === "undefined") return;
    const merchantId = selectedSupportThread?.merchantId?.trim();
    if (!merchantId || !selectedSupportLatestMerchantMessageAt) return;
    window.localStorage.setItem(
      buildSuperAdminSupportLastReadStorageKey(merchantId),
      selectedSupportLatestMerchantMessageAt,
    );
    setSupportLastReadMap((current) =>
      current[merchantId] === selectedSupportLatestMerchantMessageAt
        ? current
        : {
            ...current,
            [merchantId]: selectedSupportLatestMerchantMessageAt,
          },
    );
  }, [activeMenu, authed, hydrated, selectedSupportLatestMerchantMessageAt, selectedSupportThread]);
  useEffect(() => {
    if (activeMenu !== "support_messages") {
      supportLastMessageKeyRef.current = "";
      setSupportBusinessCardDialogOpen(false);
    }
  }, [activeMenu]);
  useEffect(() => {
    if (!hydrated || !authed || activeMenu !== "support_messages") return;
    if (!selectedSupportThread) return;
    if (!selectedSupportLatestMessageKey) {
      supportLastMessageKeyRef.current = "";
      return;
    }
    const viewport = supportMessagesViewportRef.current;
    if (!viewport) return;
    if (supportLastMessageKeyRef.current === selectedSupportLatestMessageKey) return;
    const previousKey = supportLastMessageKeyRef.current;
    const behavior: ScrollBehavior =
      previousKey && previousKey.startsWith(`${selectedSupportThread.merchantId}:`) ? "smooth" : "auto";
    supportLastMessageKeyRef.current = selectedSupportLatestMessageKey;
    const timer = window.setTimeout(() => {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior });
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [activeMenu, authed, hydrated, selectedSupportLatestMessageKey, selectedSupportThread]);
  useEffect(() => {
    if (!hydrated || !authed || activeMenu !== "support_messages" || supportSending) return;
    if (!selectedSupportThreadMerchantId) return;
    focusSupportReplyInput();
  }, [
    activeMenu,
    authed,
    focusSupportReplyInput,
    hydrated,
    selectedSupportThreadMerchantId,
    supportSending,
  ]);
  const selectedDraftSortConfig = useMemo<MerchantSortConfig>(
    () => ({
      recommendedCountryRank: parseRankInput(configRecommendedCountryRank),
      recommendedProvinceRank: parseRankInput(configRecommendedProvinceRank),
      recommendedCityRank: parseRankInput(configRecommendedCityRank),
      industryCountryRank: parseRankInput(configIndustryCountryRank),
      industryProvinceRank: parseRankInput(configIndustryProvinceRank),
      industryCityRank: parseRankInput(configIndustryCityRank),
    }),
    [
      configIndustryCityRank,
      configIndustryCountryRank,
      configIndustryProvinceRank,
      configRecommendedCityRank,
      configRecommendedCountryRank,
      configRecommendedProvinceRank,
    ],
  );
  const previewSortConfigBySiteId = useMemo(() => {
    const map = new Map<string, MerchantSortConfig>();
    state.sites.forEach((site) => {
      map.set(
        site.id,
        selectedMerchantSite && site.id === selectedMerchantSite.id
          ? selectedDraftSortConfig
          : site.sortConfig ?? createDefaultMerchantSortConfig(),
      );
    });
    return map;
  }, [selectedDraftSortConfig, selectedMerchantSite, state.sites]);
  const recommendedSortPreview = useMemo(() => {
    if (!selectedMerchantSite) return { top10: [] as Site[], selectedRank: -1, totalCount: 0 };
    const all = state.sites
      .filter((site) => site.id !== "site-main")
      .filter((site) => filterSortPreviewCandidates(site));
    const sorted = [...all].sort((left, right) => {
      const leftRank = getManualRankValue(
        previewSortConfigBySiteId.get(left.id) ?? createDefaultMerchantSortConfig(),
        "recommended",
        selectedSortPreviewLevel,
      );
      const rightRank = getManualRankValue(
        previewSortConfigBySiteId.get(right.id) ?? createDefaultMerchantSortConfig(),
        "recommended",
        selectedSortPreviewLevel,
      );
      if (leftRank !== null || rightRank !== null) {
        if (leftRank !== null && rightRank !== null && leftRank !== rightRank) return leftRank - rightRank;
        if (leftRank !== null && rightRank === null) return -1;
        if (leftRank === null && rightRank !== null) return 1;
      }
      return compareByMerchantDefaultRule(left, right, merchantDefaultSortRule, merchantVisit30BySiteId);
    });
    return {
      top10: sorted.slice(0, 10),
      selectedRank: sorted.findIndex((site) => site.id === selectedMerchantSite.id) + 1,
      totalCount: sorted.length,
    };
  }, [
    filterSortPreviewCandidates,
    merchantDefaultSortRule,
    merchantVisit30BySiteId,
    previewSortConfigBySiteId,
    selectedMerchantSite,
    selectedSortPreviewLevel,
    state.sites,
  ]);
  const industrySortPreview = useMemo(() => {
    if (!selectedMerchantSite) return { top10: [] as Site[], selectedRank: -1, industryLabel: "-", totalCount: 0 };
    const selectedIndustry = (selectedMerchantSite.industry ?? "").trim();
    const all = state.sites
      .filter((site) => site.id !== "site-main")
      .filter((site) => filterSortPreviewCandidates(site))
      .filter((site) => (selectedIndustry ? (site.industry ?? "").trim() === selectedIndustry : true));
    const sorted = [...all].sort((left, right) => {
      const leftRank = getManualRankValue(
        previewSortConfigBySiteId.get(left.id) ?? createDefaultMerchantSortConfig(),
        "industry",
        selectedSortPreviewLevel,
      );
      const rightRank = getManualRankValue(
        previewSortConfigBySiteId.get(right.id) ?? createDefaultMerchantSortConfig(),
        "industry",
        selectedSortPreviewLevel,
      );
      if (leftRank !== null || rightRank !== null) {
        if (leftRank !== null && rightRank !== null && leftRank !== rightRank) return leftRank - rightRank;
        if (leftRank !== null && rightRank === null) return -1;
        if (leftRank === null && rightRank !== null) return 1;
      }
      return compareByMerchantDefaultRule(left, right, merchantDefaultSortRule, merchantVisit30BySiteId);
    });
    return {
      top10: sorted.slice(0, 10),
      selectedRank: sorted.findIndex((site) => site.id === selectedMerchantSite.id) + 1,
      industryLabel: selectedIndustry || "未设置行业",
      totalCount: sorted.length,
    };
  }, [
    filterSortPreviewCandidates,
    merchantDefaultSortRule,
    merchantVisit30BySiteId,
    previewSortConfigBySiteId,
    selectedMerchantSite,
    selectedSortPreviewLevel,
    state.sites,
  ]);
  const previewCardWidth = Math.max(160, Math.min(640, Math.round(Number(configCardPreviewWidth) || 280)));
  const previewCardHeight = Math.max(30, Math.min(420, Math.round(Number(configCardPreviewHeight) || 150)));
  const portalBlocksForMerchantPreview = portalDraftBlocks.length > 0 ? portalDraftBlocks : portalPublishedBlocks;
  const portalMerchantListBlock = useMemo(
    () => pickMerchantListBlock(portalBlocksForMerchantPreview),
    [portalBlocksForMerchantPreview],
  );
  const merchantListPreviewProps = useMemo<MerchantListPreviewProps>(() => {
    const props = portalMerchantListBlock?.type === "merchant-list" ? portalMerchantListBlock.props : undefined;
    return {
      merchantCardTypography: props?.merchantCardTypography,
      merchantCardTextLayout: props?.merchantCardTextLayout,
      merchantCardTextBoxVisible: props?.merchantCardTextBoxVisible,
    };
  }, [portalMerchantListBlock]);
  const previewMerchantCardTypographyMap = (merchantListPreviewProps.merchantCardTypography ??
    {}) as Partial<Record<MerchantCardTextRole, TypographyEditableProps>>;
  const previewMerchantNameTextStyle = buildTypographyInlineStyle(previewMerchantCardTypographyMap.name);
  const previewMerchantIndustryTextStyle = buildTypographyInlineStyle(previewMerchantCardTypographyMap.industry);
  const previewMerchantDomainTextStyle = buildTypographyInlineStyle(previewMerchantCardTypographyMap.domain);
  const previewMerchantCardTextLayout = (merchantListPreviewProps.merchantCardTextLayout ?? {}) as MerchantCardTextLayoutConfig;
  const previewMerchantNameTextPosition = resolveMerchantCardTextPosition(previewMerchantCardTextLayout, "name");
  const previewMerchantIndustryTextPosition = resolveMerchantCardTextPosition(previewMerchantCardTextLayout, "industry");
  const previewMerchantDomainTextPosition = resolveMerchantCardTextPosition(previewMerchantCardTextLayout, "domain");
  const previewMerchantCardImageOpacity = normalizeUnitInterval(configMerchantCardImageOpacity, 1);
  const previewMerchantCardTextBoxClass =
    merchantListPreviewProps.merchantCardTextBoxVisible === true
      ? "inline-flex w-fit max-w-full rounded border border-slate-300 bg-white/90 px-1.5 py-0.5"
      : "inline-flex w-fit max-w-full";
  const filteredAccountCount = filteredMerchantRows.length + filteredPersonalAccounts.length;
  const filteredPersonalAccountCount = filteredPersonalAccounts.length;
  const filteredMerchantAccountCount = filteredMerchantRows.length;
  const merchantActiveCount = filteredMerchantRows.filter((item) => item.statusKey === "active" || item.statusKey === "linked").length;
  const supportMerchantListCount = supportListRows.length;
  const supportMerchantTotalCount = supportBaseRows.length;
  const releaseChecklistCheckedCount = RELEASE_REGRESSION_CHECKLIST.filter((item) => releaseChecklistState[item.id]).length;
  const portalSitesByCategory = useMemo(() => {
    const map = new Map<string, PlatformState["sites"]>();
    state.sites.forEach((site) => {
      const current = map.get(site.categoryId) ?? [];
      current.push(site);
      map.set(site.categoryId, current);
    });
    return map;
  }, [state.sites]);
  const portalNewestSites = useMemo(
    () =>
      [...state.sites]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6),
    [state.sites],
  );
  const activePortalCategoryId =
    state.industryCategories.find((item) => item.status === "active")?.id || state.industryCategories[0]?.id || "";
  const selectedPortalSection =
    portalDraft.sections.find((item) => item.id === selectedPortalSectionId) ?? portalDraft.sections[0] ?? null;
  const selectedPortalSectionIndex = selectedPortalSection
    ? portalDraft.sections.findIndex((item) => item.id === selectedPortalSection.id)
    : -1;
  const previewVisibleSections = useMemo(
    () =>
      [...portalDraft.sections]
        .filter((section) => section.visible)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [portalDraft.sections],
  );

  const publish30d = state.publishRecords.filter(
    (item) => nowMs - new Date(item.at).getTime() <= 30 * 86400_000,
  );

  const publishSuccessRate = publish30d.length
    ? `${Math.round(
        (publish30d.filter((item) => item.status === "success").length /
          publish30d.length) *
          100,
      )}%`
    : "-";

  const guard = useCallback((permission: PermissionKey, message: string) => {
    if (hasPermission(permission)) return true;
    setTip(message);
    return false;
  }, [hasPermission]);

  const commit = (updater: (prev: PlatformState) => PlatformState) => {
    const prev = stateRef.current;
    const next = updater(prev);
    return applyLocalPlatformState(next);
  };

  const syncPlatformMerchantSnapshotToServer = useCallback(
    async (
      nextState: PlatformState,
      options: {
        conflictTip?: string;
        siteIds?: string[];
      } = {},
    ) => {
      const payload = buildPlatformMerchantSnapshotSyncPayload(nextState, { siteIds: options.siteIds });
      if (payload.snapshot.length === 0) {
        throw new Error("empty_snapshot");
      }
      const outcome = await runDataBackupSnapshotWrite(async (isCurrent) => {
      const sendSnapshotRequest = () => {
        if (!isCurrent()) throw new Error("super_admin_backup_restore_sync_paused");
        return fetchWithTimeout(
          "/api/super-admin/platform-merchant-snapshot",
          {
            method: "POST",
            credentials: "same-origin",
            headers: {
              "content-type": "application/json",
            },
            cache: "no-store",
            body: JSON.stringify(payload),
          },
          PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS,
        );
      };
      let response = await sendSnapshotRequest();
      if (response.status === 401 || response.status === 403) {
        const recovered = await refreshSuperAdminAuthenticatedState();
        if (recovered) {
          setAuthed(true);
          response = await sendSnapshotRequest();
        } else {
          setAuthed(false);
        }
      }
      const result = (await readPlatformAdminBackupRestoreJson(response, PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS)) as
        | { ok?: boolean; error?: string; message?: string; payload?: unknown }
        | null;
      if ((!response.ok && response.status !== 409) || (response.ok && result?.ok !== true)) {
        throw new Error("platform_merchant_snapshot_save_unconfirmed");
      }
      if (response.status === 409 && (result?.error !== "platform_merchant_snapshot_conflict" || result.ok === true)) {
        throw new Error("platform_merchant_snapshot_save_unconfirmed");
      }
      if (response.ok && !parsePlatformAdminBackupRestoreSnapshotWriteAck(result)) {
        throw new Error("platform_merchant_snapshot_save_unconfirmed");
      }
      if (!isCurrent()) return;
      if (response.status === 409) {
        const latestPayload = normalizePlatformMerchantSnapshotPayload(result?.payload ?? {});
        if (latestPayload.snapshot.length > 0 || latestPayload.revision) {
          hydratePlatformMerchantSnapshotFromServerPayload(latestPayload, {
            conflictTip: options.conflictTip || "检测到其他超级后台已更新配置，当前页面已同步到最新版本",
          });
        } else {
          await loadPlatformMerchantSnapshotFromServer({
            conflictTip: options.conflictTip || "检测到其他超级后台已更新配置，当前页面已同步到最新版本",
          });
        }
        return "conflict" as const;
      }
      if (!response.ok) {
        throw new Error(result?.message || result?.error || "platform_merchant_snapshot_save_failed");
      }
      const savedPayload = normalizePlatformMerchantSnapshotPayload(result?.payload ?? {});
      if (savedPayload.revision) {
        platformSnapshotRevisionRef.current = savedPayload.revision;
      }
      setPlatformSnapshotServerReady(true);
      });
      if (outcome === "conflict") throw new Error("platform_merchant_snapshot_conflict");
    },
    [
      buildPlatformMerchantSnapshotSyncPayload,
      hydratePlatformMerchantSnapshotFromServerPayload,
      loadPlatformMerchantSnapshotFromServer,
      runDataBackupSnapshotWrite,
    ],
  );

  const withAudit = useCallback(
    (
      base: PlatformState,
      action: string,
      targetType: string,
      targetId: string,
      detail: string,
    ) =>
      applyAudit(
        base,
        createAuditRecord({
          operator: operatorName,
          action,
          targetType,
          targetId,
          detail: buildSuperAdminAuditDetail(detail, activeMenu),
        }),
      ),
    [activeMenu, operatorName],
  );

  const recordAuditBestEffort = useCallback((action: string, targetType: string, targetId: string, detail: string) => {
    try {
      const auditedState = withAudit(stateRef.current, action, targetType, targetId, detail);
      const persisted = applyLocalPlatformState(auditedState, { allowVolatile: true });
      if (!persisted && typeof console !== "undefined") {
        console.warn("[super-admin-audit] audit record kept in memory only", { action, targetType, targetId });
      }
    } catch (error) {
      if (typeof console !== "undefined") {
        console.warn("[super-admin-audit] audit record failed", error);
      }
    }
  }, [applyLocalPlatformState, withAudit]);

  function confirmPublishChecklistAction(actionLabel: string) {
    const missing = RELEASE_REGRESSION_CHECKLIST.filter((item) => !releaseChecklistState[item.id]);
    if (missing.length === 0) return true;
    if (typeof window === "undefined") return true;
    const message = [
      `${SUPER_ADMIN_MESSAGES.checklistPublishConfirmTitle}（${missing.length}/${RELEASE_REGRESSION_CHECKLIST.length} 未完成）`,
      ...missing.map((item, index) => `${index + 1}. ${item.label}`),
      "",
      `动作：${actionLabel}`,
      SUPER_ADMIN_MESSAGES.checklistPublishConfirmQuestion,
    ].join("\n");
    return window.confirm(message);
  }

  function hydrateMerchantConfigDraft(site: Site) {
    const permission = site.permissionConfig ?? createDefaultMerchantPermissionConfig();
    const sortConfig = site.sortConfig ?? createDefaultMerchantSortConfig();
    setConfigExpireDate(isoToDateInput(site.serviceExpiresAt ?? null));
    setConfigPlanLimit(`${permission.planLimit}`);
    setConfigPageLimit(`${permission.pageLimit}`);
    setConfigBusinessCardLimit(`${permission.businessCardLimit}`);
    setConfigAllowBusinessCardLinkMode(permission.allowBusinessCardLinkMode);
    setConfigAllowBusinessCardIntroVideo(permission.allowBusinessCardIntroVideo !== false);
    setConfigBusinessCardIntroVideoLimitMb(`${permission.businessCardIntroVideoLimitMb || 3}`);
    setConfigAllowBookingEmailPrefill(permission.allowBookingEmailPrefill);
    setConfigAllowBookingAutoEmail(permission.allowBookingBlock && permission.allowBookingAutoEmail);
    setConfigBusinessCardBackgroundImageLimitKb(`${permission.businessCardBackgroundImageLimitKb}`);
    setConfigBusinessCardContactImageLimitKb(`${permission.businessCardContactImageLimitKb}`);
    setConfigBusinessCardExportImageLimitKb(`${permission.businessCardExportImageLimitKb}`);
    setConfigCommonBlockImageLimitKb(`${permission.commonBlockImageLimitKb}`);
    setConfigGalleryBlockImageLimitKb(`${permission.galleryBlockImageLimitKb}`);
    setConfigPublishLimitMb(`${permission.publishSizeLimitMb}`);
    setConfigAllowInsertBackground(permission.allowInsertBackground);
    setConfigAllowThemeEffects(permission.allowThemeEffects);
    setConfigAllowButtonBlock(permission.allowButtonBlock);
    setConfigAllowGalleryBlock(permission.allowGalleryBlock);
    setConfigAllowMusicBlock(permission.allowMusicBlock);
    setConfigAllowProductBlock(permission.allowProductBlock);
    setConfigAllowOrderManagement(permission.allowProductBlock && permission.allowOrderManagement);
    setConfigAllowEnterpriseManagement(permission.allowEnterpriseManagement);
    setConfigAllowEmployeeAttendance(permission.allowEmployeeAttendance);
    setConfigAllowCouponModule(permission.allowCouponModule);
    setConfigAllowCouponBlock(permission.allowCouponModule && permission.allowCouponBlock);
    setConfigAllowMembershipManagement(permission.allowMembershipManagement);
    setConfigAllowPointsRedemption(permission.allowMembershipManagement && permission.allowPointsRedemption);
    setConfigAllowBookingBlock(permission.allowBookingBlock);
    setConfigMerchantCardImage((site.merchantCardImageUrl ?? "").trim());
    setConfigMerchantCardImageOpacity(normalizeUnitInterval(site.merchantCardImageOpacity, 1));
    setConfigRecommendedCountryRank(rankInput(sortConfig.recommendedCountryRank));
    setConfigRecommendedProvinceRank(rankInput(sortConfig.recommendedProvinceRank));
    setConfigRecommendedCityRank(rankInput(sortConfig.recommendedCityRank));
    setConfigIndustryCountryRank(rankInput(sortConfig.industryCountryRank));
    setConfigIndustryProvinceRank(rankInput(sortConfig.industryProvinceRank));
    setConfigIndustryCityRank(rankInput(sortConfig.industryCityRank));
  }

  function openMerchantDetailPanel(siteId: string) {
    setMerchantDetailSiteId(siteId);
    setUserPanelMode("detail");
    setMerchantPanelOpen(true);
  }

  function openMerchantDetailPanelForRow(row: MerchantUserRow | null | undefined) {
    if (!row) return;
    const resolvedSite = row.hasSite ? ensureLocalMerchantSiteFromRow(row) ?? row.site : row.site;
    const resolvedSiteId = String(resolvedSite?.id ?? row.site.id ?? "").trim();
    if (!resolvedSiteId) {
      setTip("商户详情初始化失败，请稍后重试");
      return;
    }
    openMerchantDetailPanel(resolvedSiteId);
  }

  const requestSuperAdminWithSessionRecovery = useCallback(async (url: string, init: RequestInit) => {
    const sendRequest = () =>
      fetch(url, {
        credentials: "same-origin",
        ...init,
      });

    let response = await sendRequest();
    if (response.status !== 401 && response.status !== 403) {
      return response;
    }

    const recovered = await refreshSuperAdminAuthenticatedState();
    if (!recovered) {
      setAuthed(false);
      return response;
    }
    setAuthed(true);
    response = await sendRequest();
    return response;
  }, []);

  const requestSupportThreadsWithSessionRecovery = useCallback(
    (init: RequestInit) => requestSuperAdminWithSessionRecovery("/api/super-admin/support-messages", init),
    [requestSuperAdminWithSessionRecovery],
  );
  const requestDataBackupsWithSessionRecovery = useCallback(
    (init: RequestInit) => requestSuperAdminWithSessionRecovery("/api/super-admin/data-backups", init),
    [requestSuperAdminWithSessionRecovery],
  );
  const replaceBackendMerchantAccount = useCallback((nextItem: BackendMerchantAccount) => {
    setBackendMerchantAccounts((prev) => {
      const isSameAccount = (item: BackendMerchantAccount) =>
        item.accountType === nextItem.accountType &&
        ((!!item.accountId && !!nextItem.accountId && item.accountId === nextItem.accountId) ||
          (!!item.authUserId && !!nextItem.authUserId && item.authUserId === nextItem.authUserId));
      let replaced = false;
      const next = prev.map((item) => {
        if (!isSameAccount(item)) return item;
        replaced = true;
        return nextItem;
      });
      return replaced ? next : [nextItem, ...prev];
    });
  }, []);
  const updateBackendMerchantAccountProfileSnapshot = useCallback((site: Site) => {
    const merchantId = normalizeMerchantIdValue(site.id);
    if (!merchantId) return;
    const snapshot = buildPlatformMerchantSnapshotPayloadFromSites([site]).snapshot[0] ?? null;
    if (!snapshot) return;
    setBackendMerchantAccounts((prev) =>
      prev.map((account) => {
        if (account.accountType !== "merchant") return account;
        const accountMerchantId =
          normalizeMerchantIdValue(account.merchantId) ||
          normalizeMerchantIdValue(account.accountId) ||
          normalizeMerchantIdValue(account.profileSnapshot?.id);
        if (accountMerchantId !== merchantId) return account;
        return {
          ...account,
          profileSnapshot: snapshot,
          profileConfigHistory: mergeMerchantConfigHistoryEntries(site.configHistory),
        };
      }),
    );
  }, []);
  const hydratePersonalConfigDraft = useCallback((account: BackendMerchantAccount | null | undefined) => {
    const config = normalizePersonalAccountServiceConfig(
      account?.personalServiceConfig ?? createDefaultPersonalAccountServiceConfig(),
    );
    setPersonalConfigBusinessCardLimit(`${config.businessCardLimit}`);
    setPersonalConfigAllowBusinessCardLinkMode(config.allowBusinessCardLinkMode);
    setPersonalConfigBusinessCardBackgroundImageLimitKb(`${config.businessCardBackgroundImageLimitKb}`);
    setPersonalConfigBusinessCardContactImageLimitKb(`${config.businessCardContactImageLimitKb}`);
    setPersonalConfigError("");
  }, []);
  const openPersonalDetailPanel = useCallback((account: BackendMerchantAccount) => {
    setSelectedPersonalAccountId(getBackendAccountSelectionKey(account));
    setPersonalPanelMode("detail");
    setPersonalPanelOpen(true);
    setPersonalConfigError("");
  }, []);
  const openPersonalConfigPanel = useCallback(
    (account: BackendMerchantAccount) => {
      setSelectedPersonalAccountId(getBackendAccountSelectionKey(account));
      hydratePersonalConfigDraft(account);
      setPersonalPanelMode("config");
      setPersonalPanelOpen(true);
    },
    [hydratePersonalConfigDraft],
  );
  const closePersonalPanel = useCallback(() => {
    setPersonalPanelOpen(false);
    setPersonalConfigError("");
  }, []);

  async function verifyAccountEmailAction(account: BackendMerchantAccount | null | undefined) {
    if (!account || account.emailConfirmed || account.emailVerificationKnown === false || accountEmailVerificationBusyRef.current) return;
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    accountEmailVerificationBusyRef.current = true;
    setAccountEmailVerificationSubmittingId(account.authUserId || account.accountId);
    try {
      const result = await confirmSuperAdminAccountEmail(account, {
        confirm: (message) => window.confirm(message), request: requestSuperAdminWithSessionRecovery,
      });
      if (!result) return;
      const verified = result.verification;
      setBackendMerchantAccounts(prev => prev.map(item => item.authUserId === verified.authUserId &&
        item.accountType === verified.accountType && item.accountId === verified.accountId ? {...item,
          emailConfirmed: true, emailVerificationKnown: true, emailConfirmedAt: verified.emailConfirmedAt} : item));
      if (!result.alreadyVerified) recordAuditBestEffort("account_email_verify", account.accountType, account.accountId,
        `人工完成注册邮箱验证；账号：${account.email}；authUserId:${account.authUserId}；用户无需再次输入注册验证码`);
      setTip(result.alreadyVerified ? "该账号已完成验证" : "账号验证完成，用户可使用原邮箱和密码登录");
    } catch (error) {
      setTip(error instanceof Error ? error.message : "验证结果未确认，请刷新后重试");
    } finally {
      accountEmailVerificationBusyRef.current = false;
      setAccountEmailVerificationSubmittingId("");
    }
  }

  function buildAccountDeleteTargetFromMerchantRow(row: MerchantUserRow | null | undefined) {
    if (!row) return null;
    const accountId = row.backendAccount?.accountId || row.merchantId || "";
    if (!accountId) return null;
    return {
      accountType: "merchant" as const,
      accountId,
      authUserId: row.backendAccount?.authUserId || "",
      label: row.loginAccount || row.userEmail || row.merchantName || accountId,
    };
  }

  function buildAccountDeleteTargetFromPersonalAccount(account: BackendMerchantAccount | null | undefined) {
    if (!account) return null;
    return {
      accountType: "personal" as const,
      accountId: account.accountId,
      authUserId: account.authUserId || "",
      label: account.email || account.username || account.accountId,
    };
  }

  async function requestAccountDeleteCodeAction(
    target: {
      accountType: PlatformAccountType;
      accountId: string;
      authUserId: string;
      label: string;
    } | null = accountDeleteDialog,
  ) {
    if (!target) return;
    setAccountDeleteCodeSending(true);
    setAccountDeleteError("");
    try {
      const response = await requestSuperAdminWithSessionRecovery("/api/super-admin/merchant-accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "request_delete_code",
          accountType: target.accountType,
          accountId: target.accountId,
          authUserId: target.authUserId,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string; verificationEmail?: string } | null;
      if (!response.ok) {
        setAccountDeleteError(payload?.message || "删除验证码发送失败，请稍后重试");
        return;
      }
      recordAuditBestEffort(
        "account_delete_code_request",
        target.accountType,
        target.accountId || target.authUserId,
        `账号：${target.label}；authUserId:${target.authUserId || "-"}；验证码邮箱:${payload?.verificationEmail || ACCOUNT_DELETE_VERIFICATION_EMAIL}`,
      );
      setTip(`删除验证码已发送至 ${payload?.verificationEmail || ACCOUNT_DELETE_VERIFICATION_EMAIL}`);
    } catch (error) {
      setAccountDeleteError(error instanceof Error ? error.message : "删除验证码发送失败，请稍后重试");
    } finally {
      setAccountDeleteCodeSending(false);
    }
  }

  function openAccountDeleteDialog(target: {
    accountType: PlatformAccountType;
    accountId: string;
    authUserId: string;
    label: string;
  } | null) {
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    if (!target?.accountId && !target?.authUserId) {
      setTip("账号信息不完整，不能删除");
      return;
    }
    setAccountDeleteDialog(target);
    setAccountDeleteCode("");
    setAccountDeleteError("");
    void requestAccountDeleteCodeAction(target);
  }

  function closeAccountDeleteDialog() {
    if (accountDeleting) return;
    setAccountDeleteDialog(null);
    setAccountDeleteCode("");
    setAccountDeleteError("");
  }

  async function confirmAccountDeleteAction() {
    if (!accountDeleteDialog) return;
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    const code = accountDeleteCode.trim();
    if (!code) {
      setAccountDeleteError("请输入邮件验证码");
      return;
    }
    setAccountDeleting(true);
    setAccountDeleteError("");
    try {
      const target = accountDeleteDialog;
      const response = await requestSuperAdminWithSessionRecovery("/api/super-admin/merchant-accounts", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accountType: target.accountType,
          accountId: target.accountId,
          authUserId: target.authUserId,
          code,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setAccountDeleteError(payload?.message || "删除账号失败，请稍后重试");
        return;
      }
      setBackendMerchantAccounts((prev) =>
        prev.filter((item) => {
          if (item.accountType !== target.accountType) return true;
          if (target.authUserId) return item.authUserId !== target.authUserId;
          if (target.accountId) return item.accountId !== target.accountId;
          return true;
        }),
      );
      if (target.accountType === "merchant") {
        setMerchantPanelOpen(false);
        setMerchantDetailSiteId("");
      } else {
        setPersonalPanelOpen(false);
        setSelectedPersonalAccountId("");
      }
      setAccountDeleteDialog(null);
      setAccountDeleteCode("");
      setAccountDeleteError("");
      recordAuditBestEffort(
        "account_delete",
        target.accountType,
        target.accountId || target.authUserId,
        `账号：${target.label}；authUserId:${target.authUserId || "-"}；验证码已校验`,
      );
      setTip(`已删除账号：${target.label}`);
    } catch (error) {
      setAccountDeleteError(error instanceof Error ? error.message : "删除账号失败，请稍后重试");
    } finally {
      setAccountDeleting(false);
    }
  }

  const togglePersonalServiceAction = useCallback(
    async (account: BackendMerchantAccount) => {
      if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
      const accountKey = getBackendAccountSelectionKey(account);
      setPersonalAccountActionSubmittingId(accountKey);
      setPersonalConfigError("");
      try {
        const response = await requestSuperAdminWithSessionRecovery("/api/super-admin/merchant-accounts", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            accountId: account.accountId,
            authUserId: account.authUserId,
            servicePaused: !account.personalServicePaused,
          }),
        });
        const payload = (await response.json().catch(() => null)) as
          | { item?: BackendMerchantAccount; message?: string }
          | null;
        if (!response.ok || !payload?.item) {
          const message = payload?.message || "个人账号服务状态更新失败，请稍后重试";
          setPersonalConfigError(message);
          setTip(message);
          return;
        }
        replaceBackendMerchantAccount(payload.item);
        if (
          selectedPersonalAccountId &&
          selectedPersonalAccountId === getBackendAccountSelectionKey(payload.item) &&
          personalPanelMode === "config"
        ) {
          hydratePersonalConfigDraft(payload.item);
        }
        recordAuditBestEffort(
          "personal_service_toggle",
          "personal",
          payload.item.accountId || payload.item.authUserId || account.accountId,
          `账号:${payload.item.email || payload.item.username || payload.item.accountId}；状态:${payload.item.personalServicePaused ? "暂停服务" : "开启服务"}；authUserId:${payload.item.authUserId || "-"}`,
        );
        setTip(
          `${payload.item.email || payload.item.username || payload.item.accountId} 已${payload.item.personalServicePaused ? "暂停" : "开启"}服务`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "个人账号服务状态更新失败，请稍后重试";
        setPersonalConfigError(message);
        setTip(message);
      } finally {
        setPersonalAccountActionSubmittingId("");
      }
    },
    [
      guard,
      hydratePersonalConfigDraft,
      personalPanelMode,
      recordAuditBestEffort,
      replaceBackendMerchantAccount,
      requestSuperAdminWithSessionRecovery,
      selectedPersonalAccountId,
    ],
  );
  const savePersonalConfigAction = useCallback(async () => {
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    if (!selectedPersonalAccount) {
      setPersonalConfigError("请先选择个人账号");
      return;
    }

    const businessCardLimit = Number(personalConfigBusinessCardLimit.trim());
    const backgroundLimit = Number(personalConfigBusinessCardBackgroundImageLimitKb.trim());
    const contactLimit = Number(personalConfigBusinessCardContactImageLimitKb.trim());
    if (!Number.isFinite(businessCardLimit) || businessCardLimit < 1 || businessCardLimit > 100) {
      setPersonalConfigError("名片数量需在 1 - 100 之间");
      return;
    }
    if (!Number.isFinite(backgroundLimit) || backgroundLimit < 50 || backgroundLimit > 5000) {
      setPersonalConfigError("名片背景图上限需在 50 - 5000 KB 之间");
      return;
    }
    if (!Number.isFinite(contactLimit) || contactLimit < 50 || contactLimit > 5000) {
      setPersonalConfigError("联系卡展示图上限需在 50 - 5000 KB 之间");
      return;
    }

    setPersonalConfigSubmitting(true);
    setPersonalConfigError("");
    try {
      const response = await requestSuperAdminWithSessionRecovery("/api/super-admin/merchant-accounts", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accountId: selectedPersonalAccount.accountId,
          authUserId: selectedPersonalAccount.authUserId,
          config: {
            businessCardLimit: Math.round(businessCardLimit),
            allowBusinessCardLinkMode: personalConfigAllowBusinessCardLinkMode,
            businessCardBackgroundImageLimitKb: Math.round(backgroundLimit),
            businessCardContactImageLimitKb: Math.round(contactLimit),
          },
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { item?: BackendMerchantAccount; message?: string }
        | null;
      if (!response.ok || !payload?.item) {
        setPersonalConfigError(payload?.message || "个人账号配置保存失败，请稍后重试");
        return;
      }
      replaceBackendMerchantAccount(payload.item);
      hydratePersonalConfigDraft(payload.item);
      setSelectedPersonalAccountId(getBackendAccountSelectionKey(payload.item));
      setPersonalPanelMode("detail");
      recordAuditBestEffort(
        "personal_service_config_update",
        "personal",
        payload.item.accountId || payload.item.authUserId || selectedPersonalAccount.accountId,
        `账号:${payload.item.email || payload.item.username || payload.item.accountId}；名片数量:${Math.round(businessCardLimit)}；链接模式:${personalConfigAllowBusinessCardLinkMode ? "开启" : "关闭"}；背景图:${Math.round(backgroundLimit)}KB；联系图:${Math.round(contactLimit)}KB；authUserId:${payload.item.authUserId || "-"}`,
      );
      setTip(`已保存个人账号 ${payload.item.email || payload.item.username || payload.item.accountId} 的服务配置`);
    } catch (error) {
      setPersonalConfigError(error instanceof Error ? error.message : "个人账号配置保存失败，请稍后重试");
    } finally {
      setPersonalConfigSubmitting(false);
    }
  }, [
    guard,
    hydratePersonalConfigDraft,
    personalConfigAllowBusinessCardLinkMode,
    personalConfigBusinessCardBackgroundImageLimitKb,
    personalConfigBusinessCardContactImageLimitKb,
    personalConfigBusinessCardLimit,
    recordAuditBestEffort,
    replaceBackendMerchantAccount,
    requestSuperAdminWithSessionRecovery,
    selectedPersonalAccount,
  ]);
  useEffect(() => {
    if (!authed || !hydrated || activeMenu !== "support_messages") return;
    const merchantId = selectedSupportMerchantId.trim();
    if (!/^\d{8}$/.test(merchantId)) return;
    if (Object.prototype.hasOwnProperty.call(supportMerchantProfilesByMerchantId, merchantId)) return;
    const localProfile = localSupportSnapshotByMerchantId.get(merchantId) ?? null;
    const shouldWarmSupportMerchantProfile =
      supportMerchantInfoSheetOpen || (isMobileSupportOnlyMode && supportMobileView === "thread" && !!selectedSupportThread);
    if (!shouldWarmSupportMerchantProfile) return;
    if (!supportMerchantInfoSheetOpen && hasSupportMerchantProfileCoverage(localProfile)) return;
    if (supportMerchantProfileLoadingIdsRef.current.has(merchantId)) return;
    let cancelled = false;
    supportMerchantProfileLoadingIdsRef.current.add(merchantId);
    void (async () => {
      try {
        const response = await requestSuperAdminWithSessionRecovery(
          `/api/merchant-chat-business-card?merchantId=${encodeURIComponent(merchantId)}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );
        const payload = (await response.json().catch(() => null)) as
          | {
              profile?: MerchantListPublishedSite | null;
            }
          | null;
        if (cancelled || !response.ok) return;
        setSupportMerchantProfilesByMerchantId((current) => ({
          ...current,
          [merchantId]: payload?.profile ?? null,
        }));
      } catch {
        if (cancelled) return;
      } finally {
        supportMerchantProfileLoadingIdsRef.current.delete(merchantId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    activeMenu,
    authed,
    hydrated,
    localSupportSnapshotByMerchantId,
    requestSuperAdminWithSessionRecovery,
    selectedSupportMerchantId,
    selectedSupportThread,
    isMobileSupportOnlyMode,
    supportMobileView,
    supportMerchantInfoSheetOpen,
    supportMerchantProfilesByMerchantId,
  ]);

  async function loadSupportThreadsAction(options?: { silent?: boolean; suppressError?: boolean }) {
    if (supportThreadsLoadTaskRef.current) {
      return supportThreadsLoadTaskRef.current;
    }

    const silent = options?.silent === true;
    const suppressError = options?.suppressError === true;
    const task = (async () => {
      const requestId = ++supportThreadsRequestIdRef.current;
      if (!silent) {
        setSupportThreadsLoading(true);
      }
      if (!suppressError) {
        setSupportThreadsError("");
      }
      try {
        const response = await requestSupportThreadsWithSessionRecovery({
          method: "GET",
          cache: "no-store",
        });
        const payload = (await response.json().catch(() => null)) as
          | {
              threads?: PlatformSupportThread[];
              error?: string;
            }
          | null;
        if (requestId !== supportThreadsRequestIdRef.current) return;
        if (!response.ok) {
          if (!suppressError) {
            setSupportThreadsError(payload?.error === "unauthorized" ? "超级后台登录已失效，请重新登录" : "信息处理加载失败，请稍后重试");
          }
          return;
        }
        setSupportThreadsError("");
        applySupportThreadsState(Array.isArray(payload?.threads) ? payload.threads : []);
      } catch {
        if (requestId !== supportThreadsRequestIdRef.current) return;
        if (!suppressError) {
          setSupportThreadsError("信息处理加载失败，请稍后重试");
        }
      } finally {
        if (!silent && requestId === supportThreadsRequestIdRef.current) {
          setSupportThreadsLoading(false);
        }
      }
    })();
    supportThreadsLoadTaskRef.current = task;
    try {
      await task;
    } finally {
      if (supportThreadsLoadTaskRef.current === task) {
        supportThreadsLoadTaskRef.current = null;
      }
    }
  }
  loadSupportThreadsActionRef.current = loadSupportThreadsAction;

  const loadDataBackupsAction = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent === true;
    if (!silent) {
      setDataBackupsLoading(true);
    }
    setDataBackupsError("");
    try {
      const response = await requestDataBackupsWithSessionRecovery({
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            backups?: PlatformAdminDataBackupListItem[];
            error?: string;
          }
        | null;
      if (!response.ok) {
        setDataBackupsError(payload?.error === "unauthorized" ? "超级后台登录已失效，请重新登录" : "备份记录加载失败，请稍后重试");
        return;
      }
      setDataBackups(Array.isArray(payload?.backups) ? payload.backups : []);
      setDataBackupsError("");
    } catch {
      setDataBackupsError("备份记录加载失败，请稍后重试");
    } finally {
      if (!silent) {
        setDataBackupsLoading(false);
      }
    }
  }, [requestDataBackupsWithSessionRecovery]);

  const createDataBackupAction = useCallback(async (source: "manual" | "auto") => {
    if (dataBackupRestoreSyncGuardRef.current.isPaused()) return;
    if (!authed || !hydrated) return false;
    if (source === "manual") {
      setDataBackupCreating(true);
    }
    setDataBackupsError("");
    try {
      return await runDataBackupSnapshotWrite(async (isCurrent) => {
      const response = await fetchWithTimeout("/api/super-admin/data-backups", {
        method: "POST",
        credentials: "same-origin", mode: "same-origin", cache: "no-store", redirect: "error",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source,
          operator: operatorName,
          summary: source === "auto" ? "超级后台应用快照（访问时补建）" : "超级后台应用快照（手动）",
          platformState: state,
          merchantAccounts: backendMerchantAccounts,
        }),
      }, PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS);
      const payload = (await readPlatformAdminBackupRestoreJson(response, PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS)) as
        | {
            backups?: PlatformAdminDataBackupListItem[];
            created?: boolean;
            error?: string;
            message?: string;
          }
        | null;
      if (!isCurrent()) throw new Error("super_admin_backup_restore_sync_paused");
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) setAuthed(false);
        throw new Error("super_admin_backup_create_unconfirmed");
      }
      const acknowledgement = parsePlatformAdminBackupCreateAck(payload);
      if (!acknowledgement) throw new Error("super_admin_backup_create_unconfirmed");
      setDataBackups(acknowledgement.backups);
      setDataBackupsError("");
      if (acknowledgement.created) {
        recordAuditBestEffort(
          "data_backup_create",
          "data_backup",
          source,
          `来源:${formatPlatformAdminBackupSourceLabel(source)}；备份数量:${acknowledgement.backups.length}；商户账号:${backendMerchantAccounts.length}`,
        );
      }
      if (source === "manual") {
        setTip(!acknowledgement.created ? "当前还没到快照补建周期，无需重复创建" : "后台应用快照已创建；这不是数据库完整备份");
      }
      return acknowledgement.created;
      });
    } catch {
      dataBackupRestoreSyncGuardRef.current.block();
      setDataBackupSyncPaused(true);
      setDataBackupsError("快照创建结果未能可靠确认，已暂停本页配置同步和恢复。请先核对服务器及登录状态，不要立即重复创建。");
      return false;
    } finally {
      if (source === "manual") {
        setDataBackupCreating(false);
      }
    }
  }, [authed, backendMerchantAccounts, hydrated, operatorName, recordAuditBestEffort, runDataBackupSnapshotWrite, state]);

  async function viewDataBackupDetailAction(backupId: string) {
    if (!authed || !hydrated) return;
    if (dataBackupDetail?.id === backupId) {
      setDataBackupDetail(null);
      setDataBackupDetailError(null);
      return;
    }
    setDataBackupDetail(null);
    setDataBackupDetailError(null);
    setDataBackupDetailLoadingId(backupId);
    try {
      const response = await requestSuperAdminWithSessionRecovery(
        `/api/super-admin/data-backups?backupId=${encodeURIComponent(backupId)}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            ok?: boolean;
            backup?: PlatformAdminDataBackupEntry;
            error?: string;
            message?: string;
          }
        | null;
      if (!response.ok || payload?.ok !== true || !payload.backup) {
        setDataBackupDetailError({
          id: backupId,
          text: payload?.message || payload?.error || "备份内容加载失败，请稍后重试",
        });
        return;
      }
      setDataBackupDetail(payload.backup);
    } catch {
      setDataBackupDetailError({ id: backupId, text: "备份内容加载失败，请稍后重试" });
    } finally {
      setDataBackupDetailLoadingId("");
    }
  }

  const cancelDataBackupReceiptQuery = useCallback(() => {
    dataBackupReceiptQueryGuardRef.current.invalidate();
    dataBackupReceiptQueryRef.current?.abort();
    dataBackupReceiptQueryRef.current = null;
    setDataBackupReceiptQuerying(false);
    dataBackupInspectionGuardRef.current.invalidate();
    dataBackupInspectionRequestRef.current?.abort();
    dataBackupInspectionRequestRef.current = null;
    setDataBackupInspecting(false);
    setDataBackupInspection(null);
    setDataBackupInspectionError(false);
  }, []);

  const closeDataBackupRestorePreview = useCallback(() => {
    cancelDataBackupReceiptQuery();
    if (!dataBackupRestoreRequestRef.current && !dataBackupPreviewLocalStateRef.current &&
        !dataBackupRestoreSyncGuardRef.current.isPaused()) return;
    dataBackupRestoreRequestGuardRef.current.invalidate();
    dataBackupRestoreRequestRef.current?.abort();
    dataBackupRestoreRequestRef.current = null;
    dataBackupPreviewLocalStateRef.current = null;
    dataBackupPreviewDeviceRef.current = null;
    setDataBackupRestorePreview(null);
    setDataBackupConfirmEmpty(false);
    setDataBackupPreviewingKey("");
    setDataBackupRestoringKey("");
    dataBackupRestoreBusyRef.current = false;
    if (dataBackupRestoreAttemptedRef.current) {
      setDataBackupReceiptProgress((current) => current && current.status === "pending" ? { ...current, status: "unknown" } : current);
      dataBackupRestoreSyncGuardRef.current.block();
      setDataBackupSyncPaused(true);
      setDataBackupsError(platformAdminBackupRestoreFailureMessage(null));
    } else if (dataBackupJournalReadyRef.current && dataBackupRestoreSyncGuardRef.current.resume()) {
      setDataBackupSyncPaused(false);
    }
  }, [cancelDataBackupReceiptQuery]);

  useEffect(() => {
    if (!authed || !hydrated || activeMenu !== "stats") closeDataBackupRestorePreview();
  }, [activeMenu, authed, closeDataBackupRestorePreview, hydrated]);

  const invalidateDataBackupReceiptIdentity = useCallback(() => {
    closeDataBackupRestorePreview();
    // Hide prior-identity metadata, but NEVER reset attempted/unknown write protection.
    dataBackupReceiptAttemptRef.current = null;
    setDataBackupReceiptProgress(null);
    setDataBackupReceiptQueryError("");
  }, [closeDataBackupRestorePreview]);

  useEffect(() => { invalidateDataBackupReceiptIdentity(); }, [authed, currentSuperAdminDeviceId, invalidateDataBackupReceiptIdentity]);

  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    const journal = readRestoreJournal(getRestoreJournalStorage());
    dataBackupJournalReadyRef.current = true;
    setDataBackupJournalReady(true);
    if (journal.status === "empty") {
      // Empty storage is not evidence that a previously unknown write stopped.
      // Auth hydration/pageshow must not advance a live GET's generation or cancel an active preview.
      if (dataBackupRestoreSyncGuardRef.current.isPaused() && !dataBackupRestoreRequestRef.current &&
          !dataBackupPreviewLocalStateRef.current && !dataBackupRestoreAttemptedRef.current &&
          dataBackupRestoreSyncGuardRef.current.resume()) setDataBackupSyncPaused(false);
      return () => controller.abort();
    }
    dataBackupRestoreSyncGuardRef.current.block();
    dataBackupRestoreAttemptedRef.current = true;
    setDataBackupSyncPaused(true);
    setDataBackupReceiptRetained(true);
    setDataBackupJournalNotice(journal.status === "pending"
      ? "发现尚未核对的恢复操作，已暂停本页配置同步及新恢复。请使用原登录身份进入备份区，只读查询结果；不会自动重发。"
      : "恢复操作记录无法可靠读取，已暂停本页配置同步及新恢复。请保留浏览器数据并联系维护人员核对，不要清除记录后重试。");
    if (journal.status !== "pending" || !authed) return () => controller.abort();
    const attempt = journal.attempt;
    void readPlatformAdminBackupRestoreIdentityOnce(fetch, { expected: attempt.deviceId, signal: controller.signal })
      .then(() => {
        if (controller.signal.aborted) return;
        const latest = readRestoreJournal(getRestoreJournalStorage());
        if (latest.status !== "pending" || JSON.stringify(latest.attempt) !== JSON.stringify(attempt)) return;
        // Rebinding creates a new attempt object. Retire all old read-only requests
        // before changing its identity so their busy refs cannot be stranded.
        cancelDataBackupReceiptQuery();
        dataBackupReceiptAttemptRef.current = attempt;
        setDataBackupReceiptProgress({ attempt, status: "unknown", receipt: null, application: "unconfirmed" });
        // Storage carries no authoritative outcome. Reopening never queries or applies automatically.
      }).catch(() => {
        if (!controller.signal.aborted) setDataBackupJournalNotice("存在未核对恢复操作，但当前登录身份无法确认。操作详情已隐藏，配置同步保护保持；请用原身份重新登录后查询。");
      });
    return () => controller.abort();
  }, [authed, cancelDataBackupReceiptQuery, currentSuperAdminDeviceId, dataBackupJournalEpoch, hydrated]);

  useEffect(() => {
    const invalidate = () => invalidateDataBackupReceiptIdentity();
    const changed = (event: StorageEvent) => {
      if (event.key === null || event.key === RESTORE_JOURNAL_KEY) {
        // A foreign clear/update is NEVER permission to resume this tab's old state.
        dataBackupRestoreSyncGuardRef.current.block();
        dataBackupRestoreAttemptedRef.current = true;
        setDataBackupSyncPaused(true);
        setDataBackupJournalNotice("另一页面的恢复记录发生变化，已暂停本页配置同步。请核对恢复操作，不要重复提交。");
        invalidate();
        setDataBackupJournalEpoch((value) => value + 1);
        return;
      }
      if (event.key === null || event.key === "merchant-space:super-admin-session:v1" ||
          event.key === "merchant-space:super-admin-device-id:v1") {
        invalidate();
        setDataBackupJournalEpoch((value) => value + 1);
      }
    };
    const shown = () => setDataBackupJournalEpoch((value) => value + 1);
    window.addEventListener("pagehide", invalidate);
    window.addEventListener("pageshow", shown);
    window.addEventListener("storage", changed);
    return () => { window.removeEventListener("pagehide", invalidate); window.removeEventListener("pageshow", shown); window.removeEventListener("storage", changed); };
  }, [invalidateDataBackupReceiptIdentity]);

  useEffect(() => () => {
    dataBackupRestoreRequestGuardRef.current.invalidate();
    dataBackupRestoreRequestRef.current?.abort();
    dataBackupReceiptQueryGuardRef.current.invalidate();
    dataBackupReceiptQueryRef.current?.abort();
    dataBackupInspectionGuardRef.current.invalidate();
    dataBackupInspectionRequestRef.current?.abort();
  }, []);

  useEffect(() => {
    if (dataBackupPreviewLocalStateRef.current && dataBackupPreviewLocalStateRef.current !== state) {
      closeDataBackupRestorePreview();
      setDataBackupsError("本浏览器后台状态已变化，原确认已取消。请重新预览后再恢复。");
    }
  }, [closeDataBackupRestorePreview, state]);

  async function restoreDataBackupAction(backupId: string, scope: PlatformAdminDataBackupRestoreScope) {
    if (!authed || !hydrated || !dataBackupJournalReadyRef.current || dataBackupRestoreBusyRef.current) return;
    if (dataBackupRestoreAttemptedRef.current) {
      setDataBackupsError(platformAdminBackupRestoreFailureMessage(null));
      return;
    }
    if (!dataBackups.some((item) => item.id === backupId)) {
      setDataBackupsError("备份记录不存在，请刷新后重新预览。");
      return;
    }
    dataBackupRestoreRequestRef.current?.abort();
    cancelDataBackupReceiptQuery();
    dataBackupPreviewDeviceRef.current = null;
    const controller = new AbortController();
    dataBackupRestoreRequestRef.current = controller;
    const generation = dataBackupRestoreRequestGuardRef.current.begin();
    dataBackupRestoreBusyRef.current = true;
    dataBackupPreviewLocalStateRef.current = stateRef.current;
    setDataBackupRestorePreview(null);
    setDataBackupConfirmEmpty(false);
    setDataBackupPreviewingKey(`${backupId}:${scope}`);
    setDataBackupsError("");
    setDataBackupSyncPaused(true);
    try {
      // Wait for this page's already-sent writers; aborting a request is not proof that its DB write stopped.
      const known = await dataBackupRestoreSyncGuardRef.current.pause();
      if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
      if (!known) {
        setDataBackupsError("此前配置同步结果不明，恢复预览已阻止。请先核对服务器数据，本页不会继续写入配置。");
        return;
      }
      const response = await requestDataBackupsWithSessionRecovery({
        method: "PATCH", headers: { "Content-Type": "application/json" }, cache: "no-store",
        signal: controller.signal, body: JSON.stringify({ backupId, scope, action: "preview" }),
      });
      const payload = await readPlatformAdminBackupRestoreJson(response, PLATFORM_MERCHANT_SNAPSHOT_LOAD_TIMEOUT_MS, controller.signal);
      if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
      const preview = response.ok ? parsePlatformAdminBackupRestorePreview(payload, { backupId, scope }) : null;
      if (!preview) {
        const error = payload && typeof payload === "object" ? (payload as { error?: unknown }).error : null;
        setDataBackupsError(response.status === 401 || response.status === 403 || error === "super_admin_backup_read_unavailable"
          ? platformAdminBackupRestoreFailureMessage(error, response.status)
          : "恢复预览未能可靠读取，尚未开始恢复。请检查数据服务后重新预览。");
        return;
      }
      if (preview.receiptProtocol === 1) {
        const deviceId = await readPlatformAdminBackupRestoreIdentityOnce(fetch, { signal: controller.signal });
        if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
        dataBackupPreviewDeviceRef.current = deviceId;
      }
      setDataBackupRestorePreview(preview);
    } catch {
      if (dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) {
        setDataBackupsError("恢复预览读取失败，尚未开始恢复。请重新预览。");
      }
    } finally {
      if (dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) {
        setDataBackupPreviewingKey("");
        dataBackupRestoreBusyRef.current = false;
      }
    }
  }

  async function queryDataBackupRestoreReceiptAction() {
    const attempt = dataBackupReceiptAttemptRef.current;
    if (!authed || !hydrated || activeMenu !== "stats" || !attempt || dataBackupReceiptQueryRef.current ||
        dataBackupRestoreBusyRef.current || dataBackupInspectionRequestRef.current) return;
    const controller = new AbortController();
    const generation = dataBackupReceiptQueryGuardRef.current.begin();
    dataBackupReceiptQueryRef.current = controller;
    setDataBackupReceiptQuerying(true); setDataBackupReceiptQueryError("");
    const current = () => dataBackupReceiptQueryGuardRef.current.isCurrent(generation) && dataBackupReceiptAttemptRef.current === attempt;
    try {
      const result = await lookupPlatformAdminBackupRestoreReceiptForAttempt(fetch, attempt, controller.signal);
      if (!current()) return;
      setDataBackupReceiptProgress((progress) => {
        if (!progress || progress.attempt !== attempt) return progress;
        // A later missing row cannot erase an already observed historical commit.
        if (result.outcome === "unknown" && progress.status === "committed") return progress;
        return { ...progress, status: result.outcome, receipt: result.receipt };
      });
      if (result.outcome === "unknown") setDataBackupReceiptQueryError("本次未查到匹配凭据，不能据此断定未执行；请勿重复恢复，继续核对服务器。");
      // Deliberately no local state application, retry, attempted reset or sync resume here.
    } catch {
      if (current()) setDataBackupReceiptQueryError("查询未能确认，或登录身份已变化。原结果和安全保护保留；不会重新发送恢复。");
    } finally {
      if (current()) { dataBackupReceiptQueryRef.current = null; setDataBackupReceiptQuerying(false); }
    }
  }

  async function inspectDataBackupRestoreAction() {
    const attempt = dataBackupReceiptAttemptRef.current;
    if (!authed || !hydrated || activeMenu !== "stats" || !attempt || !dataBackupReceiptRetained ||
        dataBackupRestoreBusyRef.current || dataBackupReceiptQueryRef.current || dataBackupInspectionRequestRef.current) return;
    const controller = new AbortController();
    const generation = dataBackupInspectionGuardRef.current.begin();
    dataBackupInspectionRequestRef.current = controller;
    setDataBackupInspecting(true); setDataBackupInspection(null); setDataBackupInspectionError(false);
    const current = () => dataBackupInspectionGuardRef.current.isCurrent(generation) && dataBackupReceiptAttemptRef.current === attempt;
    try {
      const result = await inspectPlatformAdminBackupRestoreForAttempt(fetch, attempt, getRestoreJournalStorage(), controller.signal);
      if (!current()) return;
      setDataBackupInspection({ attempt, result });
      if (result.outcome === "committed") setDataBackupReceiptProgress((progress) => progress?.attempt === attempt
        ? { ...progress, status: "committed", receipt: result.receipt } : progress);
      // This observation never applies a snapshot, removes a journal or resumes any write guard.
    } catch {
      if (current()) setDataBackupInspectionError(true);
    } finally {
      if (current()) { dataBackupInspectionRequestRef.current = null; setDataBackupInspecting(false); }
    }
  }

  async function confirmDataBackupRestoreAction() {
    const preview = dataBackupRestorePreview;
    if (!authed || !hydrated || !preview || dataBackupRestoreBusyRef.current || dataBackupRestoreAttemptedRef.current ||
        (preview.requiresEmptyConfirmation && !dataBackupConfirmEmpty)) return;
    if (dataBackupPreviewLocalStateRef.current !== stateRef.current) {
      closeDataBackupRestorePreview();
      setDataBackupsError("本浏览器后台状态已变化，请重新预览。");
      return;
    }
    const controller = new AbortController();
    cancelDataBackupReceiptQuery();
    dataBackupRestoreRequestRef.current = controller;
    const generation = dataBackupRestoreRequestGuardRef.current.begin();
    dataBackupRestoreBusyRef.current = true;
    let sent = false;
    let journalTouched = false;
    let attempt: PlatformAdminBackupRestoreReceiptAttempt | null = null;
    setDataBackupRestoringKey(`${preview.backupId}:${preview.scope}`);
    setDataBackupsError("");
    const execute = async () => {
    try {
      if (preview.receiptProtocol === 1) {
        const expectedDevice = dataBackupPreviewDeviceRef.current;
        if (!expectedDevice) throw new Error("super_admin_backup_restore_identity_unconfirmed");
        const deviceId = await readPlatformAdminBackupRestoreIdentityOnce(fetch, { expected: expectedDevice, signal: controller.signal });
        if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
        attempt = createPlatformAdminBackupRestoreReceiptAttempt(preview, dataBackupConfirmEmpty, deviceId);
        // Write-ahead + verified readback under the same exclusive browser lock.
        // A failed store can still leave a record: preserve it and refuse the PATCH.
        journalTouched = true;
        attempt = writeRestoreJournalAhead(getRestoreJournalStorage(), attempt);
        setDataBackupReceiptRetained(true);
        dataBackupReceiptAttemptRef.current = attempt;
        setDataBackupReceiptProgress({ attempt, status: "pending", receipt: null, application: "unconfirmed" });
        setDataBackupReceiptQueryError("");
      }
      if (controller.signal.aborted || !dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
      dataBackupRestoreAttemptedRef.current = true;
      sent = true;
      const response = await requestPlatformAdminBackupRestoreOnce(
        (url, init) => fetchWithTimeout(url, init, PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS),
        preview, dataBackupConfirmEmpty, controller.signal, attempt?.binding.operationId,
      );
      const payload = await readPlatformAdminBackupRestoreJson(response, PLATFORM_MERCHANT_SNAPSHOT_SAVE_TIMEOUT_MS, controller.signal);
      if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
      if (attempt) {
        await readPlatformAdminBackupRestoreIdentityOnce(fetch, { expected: attempt.deviceId, signal: controller.signal });
        if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
        const committed = response.ok ? parsePlatformAdminBackupRestoreReceiptReply(payload, attempt) : null;
        if (committed) {
          setDataBackupReceiptProgress((progress) => progress?.attempt === attempt
            ? { ...progress, status: "committed", receipt: committed.receipt } : progress);
          if (committed.replayed) {
            dataBackupRestoreSyncGuardRef.current.block();
            setDataBackupsError("已确认该操作的服务器历史提交。此次只返回凭据，未重新恢复或应用旧快照；页面及其他同步结果仍需核对，保护保持。");
            return;
          }
        } else if (response.ok) {
          // A legacy/incorrect success body cannot silently downgrade a receipt-enabled confirmation.
          throw new Error("super_admin_backup_restore_receipt_reply_unconfirmed");
        }
      }
      const error = payload && typeof payload === "object" ? (payload as { error?: unknown }).error : null;
      const result = response.ok ? parsePlatformAdminBackupRestoreResult(payload, preview) : null;
      if (!result) {
        // Only explicitly pre-write failures allow a new preview; an unknown result never unlocks writes.
        const rejectedBeforeWrite = !response.ok && isPlatformAdminBackupRestoreRejectedBeforeWrite(response.status, payload);
        if (rejectedBeforeWrite && attempt) {
          clearRestoreJournalExact(getRestoreJournalStorage(), attempt);
          setDataBackupReceiptRetained(false);
          setDataBackupJournalNotice("");
        }
        dataBackupRestoreAttemptedRef.current = !rejectedBeforeWrite;
        setDataBackupReceiptProgress((progress) => progress?.attempt === attempt && progress.status !== "committed"
          ? { ...progress, status: rejectedBeforeWrite ? "rejected" : "unknown" } : progress);
        if (!rejectedBeforeWrite) dataBackupRestoreSyncGuardRef.current.block();
        if (response.status === 401 || response.status === 403) setAuthed(false);
        setDataBackupsError(platformAdminBackupRestoreFailureMessage(rejectedBeforeWrite ? error : null, response.status));
        return;
      }

      if (result.scope === "user_manage") {
        // Align local state AND its revision with the same authoritative post-restore response; no POST occurs here.
        const revisionResponse = await fetchWithTimeout("/api/super-admin/platform-merchant-snapshot", {
          method: "GET", credentials: "same-origin", cache: "no-store", signal: controller.signal,
        }, PLATFORM_MERCHANT_SNAPSHOT_LOAD_TIMEOUT_MS);
        const revisionRaw = await readPlatformAdminBackupRestoreJson(revisionResponse, PLATFORM_MERCHANT_SNAPSHOT_LOAD_TIMEOUT_MS, controller.signal);
        if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
        if (attempt) {
          await readPlatformAdminBackupRestoreIdentityOnce(fetch, { expected: attempt.deviceId, signal: controller.signal });
          if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
        }
        const authoritative = revisionResponse.ok ? parsePlatformAdminBackupRestoreAuthoritativeSnapshot(revisionRaw) : null;
        if (!authoritative) {
          dataBackupRestoreSyncGuardRef.current.block();
          setDataBackupsError("服务器已返回恢复成功，但当前配置版本未能可靠重读。已暂停本页同步，请先人工核对，不要重复恢复。");
          return;
        }
        const nextState = applyServerMerchantSnapshotPayloadToState(result.platformState, authoritative);
        dataBackupPreviewLocalStateRef.current = null;
        setDataBackupRestorePreview(null);
        if (!savePlatformState(nextState)) {
          dataBackupRestoreSyncGuardRef.current.block();
          setDataBackupsError("服务器已返回恢复成功，但本浏览器缓存写入失败，恢复未完整应用。已暂停同步，请检查存储空间并核对服务器，不要重复恢复。");
          return;
        }
        stateRef.current = nextState;
        setState(nextState);
        setPortalDraft(buildPortalDraft(nextState));
        setBackendMerchantAccounts(result.merchantAccounts as unknown as BackendMerchantAccount[]);
        platformSnapshotRevisionRef.current = authoritative.revision;
        const localSnapshot = buildPlatformMerchantSnapshotPayloadFromSites(nextState.sites, nextState.homeLayout.merchantDefaultSortRule);
        platformSnapshotBackgroundSyncBaselineRef.current = `${authoritative.revision}:${localSnapshot.snapshot.length}`;
        setPlatformSnapshotServerReady(true);
      } else {
        dataBackupPreviewLocalStateRef.current = null;
        setDataBackupRestorePreview(null);
        applySupportThreadsState(result.threads);
      }
      setDataBackupReceiptProgress((progress) => progress?.attempt === attempt ? { ...progress, application: "applied" } : progress);
      if (attempt) {
        clearRestoreJournalExact(getRestoreJournalStorage(), attempt);
        setDataBackupReceiptRetained(false);
        setDataBackupJournalNotice("");
      }
      dataBackupRestoreAttemptedRef.current = false;
      if (dataBackupRestoreSyncGuardRef.current.resume()) setDataBackupSyncPaused(false);
      const scopeLabel = PLATFORM_ADMIN_DATA_BACKUP_SCOPE.restoreScopes[preview.scope].label;
      recordAuditBestEffort("data_backup_restore", "data_backup", preview.backupId,
        `范围:${scopeLabel}；已确认预览；快照时间:${fmt(preview.backupAt)}`);
      setTip(`${scopeLabel}已按既有恢复规则处理；这不是全库原子恢复。`);
    } catch {
      if (dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) {
        if (sent || journalTouched) {
          dataBackupRestoreSyncGuardRef.current.block();
          dataBackupRestoreAttemptedRef.current = true;
          setDataBackupSyncPaused(true);
          setDataBackupJournalNotice("恢复操作尚未完整核对，已保留保护并暂停配置同步。请勿重复恢复；记录如可读取，可在备份区只读查询。");
          setDataBackupReceiptProgress((progress) => progress?.attempt === attempt && progress.status !== "committed"
            ? { ...progress, status: "unknown" } : progress);
        }
        setDataBackupsError(sent ? platformAdminBackupRestoreFailureMessage(null)
          : journalTouched ? "尚未发送恢复，但操作记录未能可靠保存或核对，保护保持。请保留浏览器数据并联系维护人员，不要清空记录重试。"
            : "登录身份或操作编号未能可靠确认，尚未发送恢复。请重新预览；不会自动重发。");
      }
    } finally {
      if (dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) {
        // Every attempt consumes the UI confirmation, including stale/failed/unknown responses.
        dataBackupPreviewLocalStateRef.current = null;
        dataBackupPreviewDeviceRef.current = null;
        setDataBackupRestorePreview(null);
        setDataBackupConfirmEmpty(false);
        setDataBackupRestoringKey("");
        dataBackupRestoreRequestRef.current = null;
        dataBackupRestoreBusyRef.current = false;
      }
    }
    };
    try {
      if (preview.receiptProtocol === 1) await withRestoreJournalExclusive(navigator.locks, execute);
      else await withRestoreJournalWriter(getRestoreJournalStorage(), navigator.locks, execute);
    } catch {
      if (!dataBackupRestoreRequestGuardRef.current.isCurrent(generation)) return;
      // Failure before the lock callback is a no-send result, never a reason to overwrite a journal.
      if (readRestoreJournal(getRestoreJournalStorage()).status !== "empty") {
        dataBackupRestoreSyncGuardRef.current.block();
        dataBackupRestoreAttemptedRef.current = true;
        setDataBackupJournalEpoch((value) => value + 1);
      }
      closeDataBackupRestorePreview();
      setDataBackupsError("未发送恢复：浏览器恢复保护不可用、被其他页面占用或存在未核对记录。请保留现有记录并核对，不会自动重试。");
    }
  }

  useEffect(() => {
    if (!hydrated || !authed) return;
    void loadDataBackupsAction({ silent: true });
  }, [authed, hydrated, loadDataBackupsAction]);

  useEffect(() => {
    if (!hydrated || !authed || !dataBackupJournalReady || dataBackupSyncPaused) return;
    if (backendMerchantAccountsLoading) return;
    if (dataBackupAutoChecked) return;
    setDataBackupAutoChecked(true);
    void createDataBackupAction("auto");
  }, [authed, backendMerchantAccountsLoading, createDataBackupAction, dataBackupAutoChecked, dataBackupJournalReady, dataBackupSyncPaused, hydrated]);

  async function sendSupportReplyAction() {
    if (!selectedSupportThread || supportSending) return;
    const text = supportReplyDraft.trim();
    if (!text) {
      setTip("请先填写回复内容");
      return;
    }
    setSupportSending(true);
    setSupportThreadsError("");
    try {
      const response = await requestSupportThreadsWithSessionRecovery({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          merchantId: selectedSupportThread.merchantId,
          siteId: selectedSupportThread.siteId,
          merchantName: selectedSupportMerchantRow?.merchantName || selectedSupportThread.merchantName,
          merchantEmail: selectedSupportMerchantRow?.userEmail || selectedSupportThread.merchantEmail,
          text,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            threads?: PlatformSupportThread[];
            error?: string;
            message?: string;
          }
        | null;
      if (!response.ok) {
        setSupportThreadsError(payload?.message || "回复发送失败，请稍后重试");
        return;
      }
      applySupportThreadsState(Array.isArray(payload?.threads) ? payload.threads : []);
      setSupportReplyDraft("");
      recordAuditBestEffort(
        "support_reply_send",
        "support_thread",
        selectedSupportThread.merchantId || selectedSupportThread.siteId,
        `商户:${selectedSupportThread.merchantName || selectedSupportThread.merchantId || "-"}；site:${selectedSupportThread.siteId || "-"}；内容长度:${text.length}`,
      );
      setTip("回复已发送");
    } catch {
      setSupportThreadsError("回复发送失败，请稍后重试");
    } finally {
      setSupportSending(false);
    }
  }

  const handleSupportMessageImageActivate = useCallback((payload: SupportMessageImageActivatePayload) => {
    setSupportImagePreview({
      rawText: payload.rawText,
      imageUrl: payload.imageUrl,
      linkUrl: payload.linkUrl,
      title: payload.linkUrl ? "名片预览" : "图片预览",
    });
  }, []);

  function buildSupportForwardTargetFromListEntry(entry: (typeof supportBaseRows)[number] | null | undefined) {
    if (!entry) return null;
    const merchantId =
      normalizeMerchantIdValue(entry.row.merchantId) ||
      normalizeMerchantIdValue(entry.thread?.merchantId) ||
      normalizeMerchantIdValue(entry.row.site.id) ||
      normalizeMerchantIdValue(entry.thread?.siteId);
    if (!merchantId) return null;
    return {
      merchantId,
      siteId: String(entry.row.site.id || entry.thread?.siteId || merchantId).trim() || merchantId,
      merchantName: pickPreferredText(entry.row.merchantName, entry.thread?.merchantName, merchantId),
      merchantEmail: normalizeEmailValue(
        pickPreferredText(entry.row.userEmail, entry.thread?.merchantEmail, entry.row.loginAccount),
      ),
    } satisfies SupportForwardTarget;
  }

  function resolveSupportForwardTargetByQuery(query: string) {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      throw new Error("请输入完整的商户ID或邮箱");
    }

    const merchantIdQuery = normalizeMerchantIdValue(normalizedQuery);
    if (merchantIdQuery) {
      const matchedEntry =
        supportBaseRows.find(
          (entry) =>
            normalizeMerchantIdValue(entry.row.merchantId) === merchantIdQuery ||
            normalizeMerchantIdValue(entry.thread?.merchantId) === merchantIdQuery ||
            normalizeMerchantIdValue(entry.row.site.id) === merchantIdQuery ||
            normalizeMerchantIdValue(entry.thread?.siteId) === merchantIdQuery,
        ) ?? null;
      const target = buildSupportForwardTargetFromListEntry(matchedEntry);
      if (!target) {
        throw new Error("没有找到匹配的商户");
      }
      return target;
    }

    const emailQuery = normalizeEmailValue(normalizedQuery);
    const matchedTargets = new Map<string, SupportForwardTarget>();
    supportBaseRows.forEach((entry) => {
      const lookupValues = [
        normalizeEmailValue(entry.row.userEmail),
        normalizeEmailValue(entry.row.loginAccount),
        normalizeEmailValue(entry.row.backendAccount?.loginId),
        normalizeEmailValue(entry.row.backendAccount?.username),
        normalizeEmailValue(entry.row.site.contactEmail),
        normalizeEmailValue(entry.thread?.merchantEmail),
      ].filter(Boolean);
      if (!lookupValues.includes(emailQuery)) return;
      const target = buildSupportForwardTargetFromListEntry(entry);
      if (!target) return;
      matchedTargets.set(`${target.merchantId}:${target.siteId}`, target);
    });

    const targets = [...matchedTargets.values()];
    if (targets.length === 0) {
      throw new Error("没有找到匹配的商户");
    }
    if (targets.length > 1) {
      throw new Error("这个邮箱对应多个商户，请改用商户ID");
    }
    return targets[0];
  }

  async function sendSupportAttachmentToMerchantTarget(rawText: string, target: SupportForwardTarget, recipientLabel?: string) {
    if (supportSending) {
      throw new Error("当前正在发送消息，请稍后重试");
    }

    const text = rawText.trim();
    if (!text || !target.merchantId) {
      throw new Error("当前图片消息内容不完整，暂时无法转发");
    }

    setSupportSending(true);
    setSupportThreadsError("");
    try {
      const response = await requestSupportThreadsWithSessionRecovery({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          merchantId: target.merchantId,
          siteId: target.siteId || target.merchantId,
          merchantName: target.merchantName,
          merchantEmail: target.merchantEmail,
          text,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            threads?: PlatformSupportThread[];
            error?: string;
            message?: string;
          }
        | null;
      if (!response.ok) {
        throw new Error(payload?.message || "转发失败，请稍后重试");
      }
      applySupportThreadsState(Array.isArray(payload?.threads) ? payload.threads : []);
      recordAuditBestEffort(
        "support_attachment_forward",
        "support_thread",
        target.merchantId || target.siteId,
        `转发给:${recipientLabel || target.merchantName || target.merchantId}；site:${target.siteId || "-"}；内容长度:${text.length}`,
      );
      setTip(`已转发给 ${recipientLabel || target.merchantName || target.merchantId}`);
    } finally {
      setSupportSending(false);
    }
  }

  async function forwardSupportAttachmentToSpecifiedMerchant(query: string, rawText: string) {
    const target = resolveSupportForwardTargetByQuery(query);
    await sendSupportAttachmentToMerchantTarget(rawText, target, target.merchantName || target.merchantId);
  }

  function ensureLocalMerchantSiteFromRow(row: MerchantUserRow) {
    const localExisting = stateRef.current.sites.find((site) => site.id === row.site.id) ?? null;
    if (localExisting) return localExisting;
    if (!row.hasSite) return null;
    const merchantId = normalizeMerchantIdValue(row.merchantId);
    if (!merchantId) {
      setTip("缺少商户 ID，无法初始化本地配置");
      return null;
    }

    const existedByMerchantId = stateRef.current.sites.find((site) => site.id === merchantId) ?? null;
    if (existedByMerchantId) return existedByMerchantId;

    const mainSite = stateRef.current.sites.find((site) => site.id === "site-main") ?? stateRef.current.sites[0] ?? null;
    const prefix = normalizePublishedSitePrefix(row.prefix !== "-" ? row.prefix : row.backendAccount?.siteSlug);
    const timestamp = nextIsoNow();
    const nextSite: Site = {
      id: merchantId,
      tenantId: mainSite?.tenantId ?? stateRef.current.tenants[0]?.id ?? "tenant-demo",
      merchantName: (row.site.merchantName ?? "").trim() || row.merchantName || "",
      domainPrefix: prefix,
      domainSuffix: prefix,
      contactAddress: (row.site.contactAddress ?? "").trim(),
      contactName: (row.site.contactName ?? "").trim(),
      contactPhone: (row.site.contactPhone ?? "").trim(),
      contactEmail: (row.site.contactEmail ?? "").trim() || row.userEmail || "",
      name: (row.site.name ?? "").trim() || row.merchantName || `商户 ${merchantId}`,
      domain: (row.site.domain ?? "").trim() || buildMerchantFrontendHref(merchantId, prefix),
      categoryId: mainSite?.categoryId ?? "",
      category: mainSite?.category ?? "商户",
      industry: row.site.industry,
      status: row.statusKey === "paused" ? "maintenance" : "online",
      publishedVersion: row.hasSite ? 1 : 0,
      lastPublishedAt: null,
      features: row.site.features ?? mainSite?.features ?? createFeaturePackage("basic"),
      location: row.site.location,
      serviceExpiresAt: row.site.serviceExpiresAt ?? row.expireAt,
      permissionConfig: row.site.permissionConfig ?? createDefaultMerchantPermissionConfig(),
      merchantCardImageUrl: (row.site.merchantCardImageUrl ?? "").trim(),
      merchantCardImageOpacity: normalizeUnitInterval(row.site.merchantCardImageOpacity, 1),
      sortConfig: row.site.sortConfig ?? createDefaultMerchantSortConfig(),
      configHistory: row.site.configHistory ?? [],
      createdAt: row.site.createdAt ?? timestamp,
      updatedAt: timestamp,
    };

    const persisted = commit((prev) =>
      withAudit(
        {
          ...prev,
          sites: [...prev.sites, nextSite],
        },
        "merchant_local_site_init",
        "site",
        merchantId,
        row.loginAccount || merchantId,
      ),
    );
    if (!persisted) {
      setTip("本地站点配置初始化失败，请重试");
      return null;
    }
    return nextSite;
  }

  function ensureOperableMerchantSiteFromRow(row: MerchantUserRow) {
    if (!row.hasSite) return null;
    return ensureLocalMerchantSiteFromRow(row) ?? row.site;
  }

  function openMerchantConfigPanel(site: Site) {
    setMerchantDetailSiteId(site.id);
    hydrateMerchantConfigDraft(site);
    setMerchantConfigSaveMessage(null);
    setUserPanelMode("config");
    setMerchantPanelOpen(true);
  }

  function closePlanTemplateDialog() {
    setPlanTemplateDialogOpen(false);
    setPlanTemplateApplyDialog(null);
    setPlanTemplateCoverPreview(null);
    setPlanTemplateNameDrafts({});
  }

  function openPlanTemplateDialogForSite(site: Site) {
    setPlanTemplateTargetSiteId(site.id);
    setPlanTemplateSearch("");
    setPlanTemplateFilter("全部");
    setPlanTemplateNameDrafts({});
    setPlanTemplateApplyDialog(null);
    setPlanTemplateCoverPreview(null);
    setPlanTemplateDialogOpen(true);
  }

  function needsPlanTemplatePreviewRefresh(template: PlanTemplate) {
    if ((template.previewVariant ?? "").trim() !== PLAN_TEMPLATE_PREVIEW_VARIANT) return true;
    const planPreviewKeys = Object.keys(template.planPreviewImageUrls ?? {}).filter((key) => key.trim());
    return planPreviewKeys.length === 0;
  }

  async function ensurePlanTemplatePreviewAssets(template: PlanTemplate) {
    if (!needsPlanTemplatePreviewRefresh(template)) return template;
    const blocks = Array.isArray(template.blocks) ? (template.blocks as Block[]) : [];
    if (blocks.length === 0) return template;
    const { capturePlanTemplatePreviewAssets } = await import("@/lib/planTemplatePreviewCapture");
    const previewAssets = await capturePlanTemplatePreviewAssets(blocks).catch(() => null);
    if (!previewAssets) return template;
    const nextTemplate: PlanTemplate = {
      ...template,
      previewImageUrl: previewAssets.previewImageUrl,
      planPreviewImageUrls: previewAssets.planPreviewImageUrls,
      previewVariant: previewAssets.previewVariant,
      updatedAt: nextIsoNow(),
    };
    commit((prev) => ({
      ...prev,
      planTemplates: sortPlanTemplatesByUpdatedAt(
        prev.planTemplates.map((item) => (item.id === template.id ? nextTemplate : item)),
      ),
    }));
    return nextTemplate;
  }

  async function openPlanTemplatePreview(template: PlanTemplate, planId?: string, planName?: string) {
    const refreshedTemplate = await ensurePlanTemplatePreviewAssets(template);
    const previewUrl = planId
      ? String((refreshedTemplate.planPreviewImageUrls ?? {})[planId] ?? "").trim()
      : (refreshedTemplate.previewImageUrl ?? "").trim();
    if (!previewUrl) return;
    setPlanTemplateCoverPreview({
      url: previewUrl,
      name: planId
        ? `${refreshedTemplate.name} · ${planName || "方案"} 整套页面预览`
        : `${refreshedTemplate.name} · 方案预览`,
    });
  }

  function getPlanTemplateCoverSurface(template: PlanTemplate) {
    const coverImageUrl = (template.coverImageUrl ?? "").trim();
    const coverBackground = extractPlanTemplateCoverBackground(template.blocks);
    return {
      coverImageUrl,
      coverBackgroundStyle: !coverImageUrl && coverBackground ? getBackgroundStyle(coverBackground) : null,
      hasCustomCoverBackground: !coverImageUrl && !!coverBackground,
    };
  }

  function openPlanTemplateApplyDialog(template: PlanTemplate) {
    setPlanTemplateApplyDialog({ templateId: template.id });
    setPlanTemplateApplyScope(createDefaultPlanTemplateApplyScope(template.blocks));
    setPlanTemplateReplaceOptions({ ...DEFAULT_PLAN_TEMPLATE_REPLACE_OPTIONS });
    void ensurePlanTemplatePreviewAssets(template);
  }

  function resolvePlanTemplateSelection(
    viewport: "desktop" | "mobile",
    planId?: string,
  ): { selectedPlanId: string; selectedPageKeys: string[] } {
    const viewportOption = planTemplateViewportOptions.find((option) => option.viewport === viewport);
    const selectedPlan =
      viewportOption?.plans.find((plan) => plan.planId === planId) ??
      viewportOption?.plans[0] ??
      null;
    return {
      selectedPlanId: selectedPlan?.planId ?? "",
      selectedPageKeys: selectedPlan ? selectedPlan.pages.map((page) => page.key) : [],
    };
  }

  function getPlanTemplateSingleSelectionId(scope: PlanTemplateApplyScope) {
    const viewports = ["desktop", "mobile"] as const;
    const enabledSelection = viewports
      .map((viewport) => scope[viewport])
      .find((viewScope) => viewScope.enabled && viewScope.selectedPlanId?.trim());
    if (enabledSelection?.selectedPlanId) return enabledSelection.selectedPlanId.trim();
    const storedSelection = viewports
      .map((viewport) => scope[viewport].selectedPlanId?.trim() ?? "")
      .find(Boolean);
    return storedSelection || planTemplateApplyPreviewPlans[0]?.planId || "";
  }

  function selectPlanTemplatePlanForAllViewports(planId: string) {
    setPlanTemplateApplyScope((prev) => {
      const next = { ...prev };
      (["desktop", "mobile"] as const).forEach((viewport) => {
        const selection = resolvePlanTemplateSelection(viewport, planId);
        if (!selection.selectedPlanId) return;
        next[viewport] = {
          ...next[viewport],
          ...selection,
        };
      });
      return next;
    });
  }

  function updatePlanTemplateViewportEnabled(viewport: "desktop" | "mobile", enabled: boolean) {
    setPlanTemplateApplyScope((prev) => {
      const selectedPlanId = getPlanTemplateSingleSelectionId(prev);
      const selection = enabled ? resolvePlanTemplateSelection(viewport, selectedPlanId || prev[viewport].selectedPlanId) : null;
      return {
        ...prev,
        [viewport]: {
          ...prev[viewport],
          enabled,
          ...(selection ?? {}),
        },
      };
    });
  }

  function updatePlanTemplateViewportBackground(viewport: "desktop" | "mobile", applyBackground: boolean) {
    setPlanTemplateApplyScope((prev) => ({
      ...prev,
      [viewport]: {
        ...prev[viewport],
        applyBackground,
      },
    }));
  }

  function togglePlanTemplatePageSelection(viewport: "desktop" | "mobile", pageKey: string) {
    setPlanTemplateApplyScope((prev) => {
      const current = prev[viewport];
      const selectedPageKeys = current.selectedPageKeys.includes(pageKey)
        ? current.selectedPageKeys.filter((item) => item !== pageKey)
        : [...current.selectedPageKeys, pageKey];
      return {
        ...prev,
        [viewport]: {
          ...current,
          selectedPageKeys,
        },
      };
    });
  }

  function updatePlanTemplateReplaceOption<K extends keyof PlanTemplateReplaceOptions>(key: K, value: boolean) {
    setPlanTemplateReplaceOptions((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  async function captureMerchantTemplate(site: Site) {
    const siteId = (site.id ?? "").trim();
    if (!siteId) {
      setTip("缺少站点 ID，无法收录方案");
      return;
    }
    setCapturingTemplateSiteId(siteId);
    try {
      const blocks = await fetchPublishedBlocksForTemplateCapture(siteId);
      if (!Array.isArray(blocks) || blocks.length === 0) {
        setTip("该站点暂无可收录的已发布方案，请先发布前台");
        return;
      }
      const { capturePlanTemplatePreviewAssets } = await import("@/lib/planTemplatePreviewCapture");
      const previewAssets =
        (await capturePlanTemplatePreviewAssets(blocks).catch(() => ({
          previewVariant: "",
          previewImageUrl: "",
          planPreviewImageUrls: {} as Record<string, string>,
        }))) ?? { previewVariant: "", previewImageUrl: "", planPreviewImageUrls: {} as Record<string, string> };
      const template = createPlanTemplate({
        name: (site.merchantName ?? "").trim() || (site.name ?? "").trim() || "未命名方案",
        sourceSiteId: siteId,
        sourceSiteName: (site.merchantName ?? "").trim() || (site.name ?? "").trim(),
        sourceSiteDomain: (site.domain ?? "").trim(),
        sourceIndustry: site.industry,
        previewImageUrl: previewAssets.previewImageUrl,
        planPreviewImageUrls: previewAssets.planPreviewImageUrls,
        previewVariant: previewAssets.previewVariant,
        blocks,
      });
      const saved = commit((prev) =>
        withAudit(
          {
            ...prev,
            planTemplates: [template, ...(prev.planTemplates ?? [])],
          },
          "plan_template_capture",
          "plan_template",
          template.id,
          `${template.name}${template.sourceSiteName ? ` <- ${template.sourceSiteName}` : ""}`,
        ),
      );
      if (!saved) {
        setTip("方案模板保存失败，请重试");
        return;
      }
      setTip(`已收录方案：${template.name}`);
    } catch (error) {
      setTip(error instanceof Error ? error.message : "方案收录失败，请重试");
    } finally {
      setCapturingTemplateSiteId("");
    }
  }

  function updatePlanTemplateNameDraft(templateId: string, value: string) {
    setPlanTemplateNameDrafts((prev) => ({
      ...prev,
      [templateId]: value,
    }));
  }

  function clearPlanTemplateNameDraft(templateId: string) {
    setPlanTemplateNameDrafts((prev) => {
      if (!(templateId in prev)) return prev;
      const next = { ...prev };
      delete next[templateId];
      return next;
    });
  }

  function persistPlanTemplateName(templateId: string) {
    const template = state.planTemplates.find((item) => item.id === templateId);
    if (!template) {
      clearPlanTemplateNameDraft(templateId);
      return;
    }
    const draft = planTemplateNameDrafts[templateId];
    if (draft === undefined) return;
    const nextName = draft.trim() || "未命名方案";
    if (nextName === template.name) {
      clearPlanTemplateNameDraft(templateId);
      return;
    }
    const updatedAt = nextIsoNow();
    const saved = commit((prev) =>
      withAudit(
        {
          ...prev,
          planTemplates: sortPlanTemplatesByUpdatedAt(
            prev.planTemplates.map((item) =>
              item.id === templateId ? { ...item, name: nextName, updatedAt } : item,
            ),
          ),
        },
        "plan_template_update",
        "plan_template",
        templateId,
        `名称：${template.name} -> ${nextName}`,
      ),
    );
    if (!saved) {
      setTip("方案模板名称保存失败，请重试");
      return;
    }
    clearPlanTemplateNameDraft(templateId);
  }

  function updatePlanTemplateCategory(templateId: string, category: PlanTemplateCategory) {
    const template = state.planTemplates.find((item) => item.id === templateId);
    if (!template || template.category === category) return;
    const updatedAt = nextIsoNow();
    const saved = commit((prev) =>
      withAudit(
        {
          ...prev,
          planTemplates: sortPlanTemplatesByUpdatedAt(
            prev.planTemplates.map((item) =>
              item.id === templateId ? { ...item, category, updatedAt } : item,
            ),
          ),
        },
        "plan_template_update",
        "plan_template",
        templateId,
        `分类：${template.category} -> ${category}`,
      ),
    );
    if (!saved) {
      setTip("方案模板分类保存失败，请重试");
    }
  }

  function deletePlanTemplateFromDialog(template: PlanTemplate) {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(`确定删除方案模板「${template.name}」吗？`);
      if (!confirmed) return;
    }
    const saved = commit((prev) =>
      withAudit(
        {
          ...prev,
          planTemplates: prev.planTemplates.filter((item) => item.id !== template.id),
        },
        "plan_template_delete",
        "plan_template",
        template.id,
        template.name,
      ),
    );
    if (!saved) {
      setTip("删除方案模板失败，请重试");
      return;
    }
    clearPlanTemplateNameDraft(template.id);
    setTip(`已删除方案模板：${template.name}`);
  }

  async function applyPlanTemplateToSite(
    template: PlanTemplate,
    site: Site,
    mode: "draft" | "publish",
    scope: PlanTemplateApplyScope,
    replaceOptions: PlanTemplateReplaceOptions,
  ) {
    if (!guard("publish.trigger", SUPER_ADMIN_MESSAGES.noPublishPermission)) return;
    const siteId = (site.id ?? "").trim();
    if (!siteId) {
      setTip("缺少站点 ID，无法应用方案模板");
      return;
    }
    if (!hasPlanTemplateApplySelection(scope)) {
      setTip("请至少选择一个端口，并勾选背景或页面范围");
      return;
    }
    const templateBlocks = Array.isArray(template.blocks) ? (JSON.parse(JSON.stringify(template.blocks)) as Block[]) : [];
    if (templateBlocks.length === 0) {
      setTip("该方案模板没有可发布的页面内容");
      return;
    }
    const siteLabel = getSiteDisplayName(site) || site.domain || siteId;
    const scopeKey = buildSiteStoreScope(siteId);
    const remotePublishedBlocks = await fetchPublishedBlocksForTemplateCapture(siteId);
    const localPublishedBlocks = loadPublishedBlocksFromStorage([], scopeKey);
    const publishedBaseline = remotePublishedBlocks.length > 0 ? remotePublishedBlocks : localPublishedBlocks;
    const draftBaseline = loadBlocksFromStorage(publishedBaseline, scopeKey);
    const baseBlocks = mode === "draft" ? draftBaseline : publishedBaseline.length > 0 ? publishedBaseline : draftBaseline;
    const blocks = applyPlanTemplateToBlocks(templateBlocks, baseBlocks, scope, replaceOptions);
    const actionLabel = mode === "draft" ? "应用到草稿" : "直接发布";
    if (mode === "publish" && typeof window !== "undefined") {
      const confirmed = window.confirm(`确定将方案「${template.name}」${actionLabel}到 ${siteLabel} 的前台吗？这会覆盖当前已发布内容。`);
      if (!confirmed) return;
    }

    const actionKey = `${template.id}:${mode}`;
    const requestId = `super-admin-plan-template-${siteId}-${mode}-${Date.now()}`;
    const publishedAt = nextIsoNow();
    const note = `应用方案模板：${template.name}`;
    const publishStatus: PublishStatus = "success";
    setApplyingPlanTemplateKey(actionKey);
    try {
      if (mode === "draft") {
        saveBlocksToStorage(blocks, scopeKey);
        const draftSync = await saveMerchantDraftViaApi(siteId, blocks, publishedAt);
        const saved = commit((prev) =>
          withAudit(
            { ...prev },
            "plan_template_apply_draft",
            "site",
            siteId,
            `${template.name} -> ${siteLabel}`,
          ),
        );
        if (!saved) {
          setTip("方案模板已写入草稿，但审计记录更新失败，请刷新后确认");
          return;
        }
        if (!draftSync.ok) {
          setTip(`方案模板已写入草稿，但商户后台同步失败：${draftSync.message}`);
          return;
        }
        setPlanTemplateApplyDialog(null);
        setPlanTemplateDialogOpen(false);
        setTip(`已将方案「${template.name}」应用到 ${siteLabel} 的草稿`);
        return;
      }

      const response = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          payload: {
            blocks,
            updated_at: publishedAt,
          },
          merchantIds: [siteId],
          merchantSlug: (site.domainPrefix ?? site.domainSuffix ?? "").trim(),
          isPlatformEditor: false,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setTip(payload?.message || "方案模板应用失败，请稍后重试");
        return;
      }

      saveBlocksToStorage(blocks, scopeKey);
      savePublishedBlocksToStorage(blocks, scopeKey);
      recordPublishedVersion(blocks, scopeKey);

      const saved = commit((prev) => {
        const target = prev.sites.find((item) => item.id === siteId);
        if (!target) return prev;
        const version = target.publishedVersion + 1;
        return withAudit(
          {
            ...prev,
            sites: prev.sites.map((item) =>
              item.id === siteId
                ? {
                    ...item,
                    publishedVersion: version,
                    lastPublishedAt: publishedAt,
                    updatedAt: publishedAt,
                  }
                : item,
            ),
            publishRecords: [
              {
                id: `publish-template-${Date.now()}`,
                tenantId: target.tenantId,
                siteId,
                version,
                status: publishStatus,
                operator: operatorName,
                notes: note,
                at: publishedAt,
              },
              ...prev.publishRecords,
            ].slice(0, 600),
          },
          "plan_template_apply_publish",
          "site",
          siteId,
          `${template.name} -> ${siteLabel}`,
        );
      });
      if (!saved) {
        setTip("方案模板已发布，但本地状态更新失败，请刷新后确认");
        return;
      }
      setPlanTemplateApplyDialog(null);
      setPlanTemplateDialogOpen(false);
      setTip(`已将方案「${template.name}」应用到 ${siteLabel}`);
    } catch (error) {
      setTip(error instanceof Error ? error.message : "方案模板应用失败，请稍后重试");
    } finally {
      setApplyingPlanTemplateKey("");
    }
  }

  function createSiteAction() {
    if (!guard("site.manage", "无站点管理权限")) return;
    if (!activeSiteTenantId || !siteName.trim() || !siteDomain.trim() || !activeSiteCategoryId) {
      setTip("请完整填写站点信息");
      return;
    }
    const categoryName = categoryMap.get(activeSiteCategoryId);
    if (!categoryName) {
      setTip("请选择有效行业分类");
      return;
    }

    const site = createSite({
      tenantId: activeSiteTenantId,
      name: siteName,
      domain: siteDomain,
      categoryId: activeSiteCategoryId,
      categoryName,
      featurePackage: "standard",
    });

    commit((prev) =>
      withAudit(
        { ...prev, sites: [site, ...prev.sites] },
        "site_create",
        "site",
        site.id,
        site.name,
      ),
    );

    setSiteName("");
    setSiteDomain("");
    setSiteCategoryId("");
  }

  function createCategoryAction() {
    if (!guard("site.manage", "无行业分类管理权限")) return;
    if (!categoryName.trim() || !categorySlug.trim()) {
      setTip("请填写分类名称和 slug");
      return;
    }
    const slug = categorySlug.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      setTip("slug 仅支持小写字母、数字和连字符");
      return;
    }
    if (state.industryCategories.some((item) => item.slug === slug)) {
      setTip("slug 已存在");
      return;
    }
    const category = createIndustryCategory({
      name: categoryName,
      slug,
      description: categoryDescription,
      sortOrder: state.industryCategories.length * 10 + 10,
    });
    commit((prev) =>
      withAudit(
        {
          ...prev,
          industryCategories: [...prev.industryCategories, category].sort((a, b) => a.sortOrder - b.sortOrder),
        },
        "industry_category_create",
        "industry_category",
        category.id,
        category.name,
      ),
    );
    setCategoryName("");
    setCategorySlug("");
    setCategoryDescription("");
  }

  function toggleCategoryStatusAction(categoryId: string, status: IndustryCategoryStatus) {
    if (!guard("site.manage", "无行业分类管理权限")) return;
    const target = state.industryCategories.find((item) => item.id === categoryId);
    if (!target) return;
    const nextStatus: IndustryCategoryStatus = status === "active" ? "inactive" : "active";
    commit((prev) =>
      withAudit(
        {
          ...prev,
          industryCategories: prev.industryCategories.map((item) =>
            item.id === categoryId ? { ...item, status: nextStatus, updatedAt: nextIsoNow() } : item,
          ),
        },
        "industry_category_status",
        "industry_category",
        categoryId,
        nextStatus,
      ),
    );
  }

  function updatePortalDraft(updater: (prev: PortalDraft) => PortalDraft) {
    setPortalDraft((prev) => updater(prev));
    setPortalDirty(true);
  }

  function addPortalSectionAction() {
    if (!activePortalCategoryId) {
      setTip("请先创建并启用行业分类");
      return;
    }
    const nextSection = createHomeLayoutSection({
      title: `新分区 ${portalDraft.sections.length + 1}`,
      description: "",
      categoryId: activePortalCategoryId,
      sortOrder: (portalDraft.sections.length + 1) * 10,
    });
    updatePortalDraft((prev) => ({
      ...prev,
      sections: [...prev.sections, nextSection],
    }));
    setSelectedPortalSectionId(nextSection.id);
  }

  function updatePortalSectionField<K extends keyof HomeLayoutSection>(
    sectionId: string,
    key: K,
    value: HomeLayoutSection[K],
  ) {
    updatePortalDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((item) =>
        item.id === sectionId ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function removePortalSectionAction(sectionId: string) {
    updatePortalDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((item) => item.id !== sectionId),
    }));
    if (selectedPortalSectionId === sectionId) {
      setSelectedPortalSectionId("");
    }
  }

  function movePortalSectionAction(sectionId: string, direction: -1 | 1) {
    updatePortalDraft((prev) => {
      const items = [...prev.sections];
      const from = items.findIndex((item) => item.id === sectionId);
      if (from < 0) return prev;
      const to = from + direction;
      if (to < 0 || to >= items.length) return prev;
      const [picked] = items.splice(from, 1);
      items.splice(to, 0, picked);
      return {
        ...prev,
        sections: items.map((item, idx) => ({ ...item, sortOrder: (idx + 1) * 10 })),
      };
    });
  }

  function resetPortalDraftAction() {
    setPortalDraft(buildPortalDraft(state));
    setSelectedPortalSectionId("");
    setPortalDirty(false);
  }

  function savePortalDraftAction() {
    if (!guard("site.manage", "无总站规划权限")) return;
    const heroTitle = portalDraft.heroTitle.trim();
    if (!heroTitle) {
      setTip("请填写总站首页主标题");
      return;
    }

    const validCategoryIds = new Set(state.industryCategories.map((item) => item.id));
    const fallbackCategoryId =
      state.industryCategories.find((item) => item.status === "active")?.id ||
      state.industryCategories[0]?.id ||
      "";

    if (!fallbackCategoryId && portalDraft.sections.length > 0) {
      setTip("请先创建行业分类后再保存总站分区");
      return;
    }

    const normalizedSections: HomeLayoutSection[] = portalDraft.sections.map((section, idx) => {
      const categoryId = validCategoryIds.has(section.categoryId) ? section.categoryId : fallbackCategoryId;
      return {
        ...section,
        title: section.title.trim() || `分区 ${idx + 1}`,
        description: section.description.trim(),
        categoryId,
        sortOrder: (idx + 1) * 10,
        visible: section.visible,
      };
    });

    commit((prev) =>
      withAudit(
        {
          ...prev,
          homeLayout: {
            ...prev.homeLayout,
            heroTitle,
            heroSubtitle: portalDraft.heroSubtitle.trim(),
            sections: normalizedSections,
          },
        },
        "home_layout_visual_update",
        "home_layout",
        "portal",
        `hero:${heroTitle};sections:${normalizedSections.length}`,
      ),
    );
    setPortalDirty(false);
    setTip("总站页面已保存");
  }

  function resetManualUserDialog(nextAccountType: PlatformAccountType = "merchant") {
    setManualUserAccountType(nextAccountType);
    setManualUserId("");
    setManualUserEmail("");
    setManualUserPassword("");
    setManualUserError("");
  }

  function openManualUserDialog() {
    if (!guard("user.manage", "无用户管理权限")) return;
    resetManualUserDialog(userManageAccountTypeFilter === "personal" ? "personal" : "merchant");
    setManualUserDialogOpen(true);
  }

  function closeManualUserDialog() {
    if (manualUserSubmitting) return;
    setManualUserDialogOpen(false);
    resetManualUserDialog();
  }

  async function createManualUserAction() {
    if (!guard("user.manage", "无用户管理权限")) return;

    const accountType = manualUserAccountType;
    const accountId = manualUserId.trim();
    const email = normalizeEmailValue(manualUserEmail);
    const passwordValue = manualUserPassword;

    if (!accountId) {
      setManualUserError(accountType === "personal" ? "请输入个人 ID" : "请输入商户 ID");
      return;
    }
    if (accountType === "merchant" && !/^\d{8}$/.test(accountId)) {
      setManualUserError("商户 ID 必须是 8 位数字");
      return;
    }
    if (!email) {
      setManualUserError("请输入邮箱");
      return;
    }
    if (!isValidEmailValue(email)) {
      setManualUserError("请输入有效邮箱");
      return;
    }
    if (passwordValue.length < 6) {
      setManualUserError("密码至少 6 位");
      return;
    }

    setManualUserSubmitting(true);
    setManualUserError("");

    try {
      const response = await fetch("/api/super-admin/merchant-accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          accountType,
          accountId,
          loginAccount: email,
          password: passwordValue,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { item?: BackendMerchantAccount; message?: string }
        | null;

      if (!response.ok) {
        setManualUserError(payload?.message || "新增账号失败，请稍后重试");
        return;
      }

      const createdItem = payload?.item;
      if (createdItem) {
        setBackendMerchantAccounts((prev) => {
          const next = prev.filter(
            (item) =>
              !(
                item.accountType === createdItem.accountType &&
                (item.accountId === createdItem.accountId ||
                  (item.authUserId && createdItem.authUserId && item.authUserId === createdItem.authUserId))
              ),
          );
          return [createdItem, ...next];
        });
        if (createdItem.accountType === "merchant") {
          setMerchantDetailSiteId(`backend-${createdItem.merchantId || createdItem.email || "merchant"}`);
          setSelectedPersonalAccountId("");
        } else {
          setMerchantDetailSiteId("");
          setSelectedPersonalAccountId(getBackendAccountSelectionKey(createdItem));
          hydratePersonalConfigDraft(createdItem);
        }
      } else {
        setMerchantDetailSiteId(accountType === "merchant" ? `backend-${accountId}` : "");
        if (accountType === "personal") {
          setSelectedPersonalAccountId(accountId);
        }
      }

      setUserPanelMode("detail");
      setMerchantPanelOpen(createdItem?.accountType === "merchant");
      setPersonalPanelMode("detail");
      setPersonalPanelOpen(createdItem?.accountType === "personal");
      setUserManageAccountTypeFilter(accountType);
      setManualUserDialogOpen(false);
      resetManualUserDialog();
      recordAuditBestEffort(
        "account_create",
        accountType,
        createdItem?.accountId || accountId,
        `账号类型:${accountType === "personal" ? "个人" : "商户"}；ID:${createdItem?.accountId || accountId}；邮箱:${email}；authUserId:${createdItem?.authUserId || "-"}；手动创建:true`,
      );
      setTip(`已创建${accountType === "personal" ? "个人" : "商户"}账号：${email}（ID ${accountId}）`);
    } catch (error) {
      setManualUserError(error instanceof Error ? error.message : "新增账号失败，请稍后重试");
    } finally {
      setManualUserSubmitting(false);
    }
  }

  async function createMerchantIdRuleAction() {
    if (!guard("user.manage", "无用户管理权限")) return;

    const parsed = parseMerchantIdRuleInput(merchantIdRuleInput);
    if (!parsed.ok) {
      setMerchantIdRulesError(parsed.message);
      return;
    }

    setMerchantIdRuleSubmitting(true);
    setMerchantIdRulesError("");
    try {
      const response = await fetch("/api/super-admin/merchant-id-rules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expression: merchantIdRuleInput,
          note: merchantIdRuleNote,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { rule?: MerchantIdRule; message?: string }
        | null;

      if (!response.ok) {
        setMerchantIdRulesError(payload?.message || "禁用 ID 规则保存失败，请稍后重试");
        return;
      }

      const createdRule = payload?.rule;
      if (createdRule) {
        setMerchantIdRules((prev) => sortMerchantIdRules([createdRule, ...prev.filter((item) => item.id !== createdRule.id)]));
      }
      setMerchantIdRuleInput("");
      setMerchantIdRuleNote("");
      recordAuditBestEffort(
        "merchant_id_rule_create",
        "merchant_id_rule",
        createdRule?.id || parsed.rule.expression,
        `规则:${parsed.rule.expression}；类型:${merchantIdRuleTypeLabel(parsed.rule.type)}；备注:${merchantIdRuleNote.trim() || "-"}`,
      );
      setTip(`已添加禁用 ID 规则：${parsed.rule.expression}`);
    } catch (error) {
      setMerchantIdRulesError(error instanceof Error ? error.message : "禁用 ID 规则保存失败，请稍后重试");
    } finally {
      setMerchantIdRuleSubmitting(false);
    }
  }

  async function deleteMerchantIdRuleAction(rule: MerchantIdRule) {
    if (!guard("user.manage", "无用户管理权限")) return;

    setMerchantIdRuleDeletingId(rule.id);
    setMerchantIdRulesError("");
    try {
      const response = await fetch("/api/super-admin/merchant-id-rules", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: rule.id }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setMerchantIdRulesError(payload?.message || "禁用 ID 规则删除失败，请稍后重试");
        return;
      }
      setMerchantIdRules((prev) => prev.filter((item) => item.id !== rule.id));
      recordAuditBestEffort(
        "merchant_id_rule_delete",
        "merchant_id_rule",
        rule.id,
        `规则:${rule.expression}；类型:${merchantIdRuleTypeLabel(rule.type)}；备注:${rule.note || "-"}`,
      );
      setTip(`已移除禁用 ID 规则：${rule.expression}`);
    } catch (error) {
      setMerchantIdRulesError(error instanceof Error ? error.message : "禁用 ID 规则删除失败，请稍后重试");
    } finally {
      setMerchantIdRuleDeletingId("");
    }
  }

  async function deleteTrustedDeviceAction(device: SuperAdminTrustedDeviceRecord) {
    if (!guard("user.manage", "无用户管理权限")) return;

    setTrustedDeviceDeletingId(device.deviceId);
    setTrustedDevicesError("");
    try {
      const response = await fetch("/api/super-admin/trusted-devices", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ deviceId: device.deviceId }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setTrustedDevicesError(payload?.message || "白名单设备移除失败，请稍后重试");
        return;
      }
      setTrustedDevices((prev) => prev.filter((item) => item.deviceId !== device.deviceId));
      recordAuditBestEffort(
        "trusted_device_delete",
        "trusted_device",
        device.deviceId,
        `设备:${device.deviceLabel || device.deviceId}；首次IP:${device.firstLoginIp || "-"}；最近IP:${device.lastLoginIp || "-"}；浏览器:${formatTrustedDeviceBrowserSummary(device)}；系统:${formatTrustedDevicePlatformSummary(device)}`,
      );
      setTip(`已移出白名单设备：${device.deviceLabel}`);
    } catch (error) {
      setTrustedDevicesError(error instanceof Error ? error.message : "白名单设备移除失败，请稍后重试");
    } finally {
      setTrustedDeviceDeletingId("");
    }
  }

  async function saveTrustedDeviceLimitAction() {
    if (!guard("user.manage", "无用户管理权限")) return;

    const nextLimit = Number.parseInt(trustedDeviceLimitInput.trim(), 10);
    if (!Number.isFinite(nextLimit) || nextLimit < 1 || nextLimit > 20) {
      setTrustedDevicesError("白名单上限只能设置为 1 到 20 台。");
      return;
    }

    setTrustedDeviceLimitSaving(true);
    setTrustedDevicesError("");
    try {
      const response = await fetch("/api/super-admin/trusted-devices", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ maxDevices: nextLimit }),
      });
      const payload = (await response.json().catch(() => null)) as { maxDevices?: number; message?: string } | null;
      if (!response.ok) {
        setTrustedDevicesError(payload?.message || "白名单设备上限保存失败，请稍后重试");
        return;
      }
      const savedLimit = typeof payload?.maxDevices === "number" ? payload.maxDevices : nextLimit;
      setTrustedDeviceLimit(savedLimit);
      setTrustedDeviceLimitInput(`${savedLimit}`);
      recordAuditBestEffort(
        "trusted_device_limit_update",
        "trusted_device_policy",
        "max_devices",
        `上限:${trustedDeviceLimit} -> ${savedLimit}`,
      );
      setTip(`白名单设备上限已更新为 ${savedLimit} 台`);
    } catch (error) {
      setTrustedDevicesError(error instanceof Error ? error.message : "白名单设备上限保存失败，请稍后重试");
    } finally {
      setTrustedDeviceLimitSaving(false);
    }
  }

  function toggleMerchantServiceAction(siteId: string) {
    if (!guard("user.manage", "无用户管理权限")) return;
    const target = state.sites.find((item) => item.id === siteId);
    if (!target) return;
    const serviceState = getMerchantServiceState(target.status, target.serviceExpiresAt, nowMs);
    if (serviceState.maintenance) {
      if (serviceState.expired) {
        setTip("商户已到期或未设置到期时间，请先在配置中设置有效到期时间");
        return;
      }
    }
    const status: SiteStatus = serviceState.maintenance ? "online" : "maintenance";
    commit((prev) =>
      withAudit(
        {
          ...prev,
          sites: prev.sites.map((item) =>
            item.id === siteId ? { ...item, status, updatedAt: nextIsoNow() } : item,
          ),
        },
        "merchant_service_toggle",
        "site",
        siteId,
        status,
      ),
    );
  }

  function updateMerchantDefaultSortRuleAction(rule: MerchantSortRule) {
    if (!guard("site.manage", "无总站配置权限")) return;
    commit((prev) =>
      withAudit(
        {
          ...prev,
          homeLayout: {
            ...prev.homeLayout,
            merchantDefaultSortRule: rule,
          },
        },
        "merchant_sort_rule_update",
        "home_layout",
        "portal",
        rule,
      ),
    );
    setTip("默认商户排序规则已更新");
  }

  async function handleMerchantCardImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setTip("仅支持上传图片文件");
      return;
    }
    try {
      const optimized = await optimizeMerchantCardImage(file);
      const bytes = estimateUtf8Size(optimized);
      if (bytes > MAX_MERCHANT_CARD_IMAGE_DATA_URL_BYTES) {
        setTip(`图片体积过大（${formatBytes(bytes)}），请使用更小图片`);
        return;
      }
      const uploadedUrl = await uploadMerchantCardImageDataUrlToSupabase(
        optimized,
        selectedMerchantSite?.id ?? "merchant-card",
      );
      if (!uploadedUrl) {
        setTip("商户框图片上传失败，请稍后重试");
        return;
      }
      setConfigMerchantCardImage(uploadedUrl);
      setTip(`图片已压缩并上传：${formatBytes(file.size)} -> ${formatBytes(bytes)}`);
    } catch (error) {
      setTip(error instanceof Error ? error.message : "读取图片失败，请重试");
    } finally {
      event.target.value = "";
    }
  }

  async function saveMerchantConfigAction() {
    if (merchantConfigSubmitting) return;
    setMerchantConfigSaveMessage(null);
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    if (!selectedMerchantSite) {
      setTip(SUPER_ADMIN_MESSAGES.selectMerchantFirst);
      return;
    }
    const planLimit = Math.max(1, Math.min(200, Math.round(Number(configPlanLimit) || 1)));
    const pageLimit = Math.max(1, Math.min(500, Math.round(Number(configPageLimit) || 1)));
    const businessCardLimit = Math.max(1, Math.min(100, Math.round(Number(configBusinessCardLimit) || 1)));
    const businessCardIntroVideoLimitMb = Math.max(
      1,
      Math.min(80, Math.round(Number(configBusinessCardIntroVideoLimitMb) || 3)),
    );
    const businessCardBackgroundImageLimitKb = Math.max(
      50,
      Math.min(5000, Math.round(Number(configBusinessCardBackgroundImageLimitKb) || 200)),
    );
    const businessCardContactImageLimitKb = Math.max(
      50,
      Math.min(5000, Math.round(Number(configBusinessCardContactImageLimitKb) || 200)),
    );
    const businessCardExportImageLimitKb = Math.max(
      50,
      Math.min(5000, Math.round(Number(configBusinessCardExportImageLimitKb) || 400)),
    );
    const commonBlockImageLimitKb = Math.max(
      50,
      Math.min(5000, Math.round(Number(configCommonBlockImageLimitKb) || 300)),
    );
    const galleryBlockImageLimitKb = Math.max(
      50,
      Math.min(5000, Math.round(Number(configGalleryBlockImageLimitKb) || 300)),
    );
    const publishSizeLimitMb = Math.max(1, Math.min(100, Math.round(Number(configPublishLimitMb) || 1)));
    const serviceExpiresAt = parseDateInputToIso(configExpireDate);
    if (configExpireDate.trim() && !serviceExpiresAt) {
      setTip(SUPER_ADMIN_MESSAGES.expireDateInvalid);
      setMerchantConfigSaveMessage({ kind: "error", text: SUPER_ADMIN_MESSAGES.expireDateInvalid });
      return;
    }
    const expired = getMerchantServiceState(selectedMerchantSite.status, serviceExpiresAt, nowMs).expired;
    const nextStatus: SiteStatus = expired ? "maintenance" : selectedMerchantSite.status;
    const sortConfig = {
      recommendedCountryRank: parseRankInput(configRecommendedCountryRank),
      recommendedProvinceRank: parseRankInput(configRecommendedProvinceRank),
      recommendedCityRank: parseRankInput(configRecommendedCityRank),
      industryCountryRank: parseRankInput(configIndustryCountryRank),
      industryProvinceRank: parseRankInput(configIndustryProvinceRank),
      industryCityRank: parseRankInput(configIndustryCityRank),
    };
    const merchantCardImageOpacity = normalizeUnitInterval(configMerchantCardImageOpacity, 1);
    let nextMerchantCardImage = configMerchantCardImage.trim();
    if (/^data:image\//i.test(nextMerchantCardImage)) {
      const uploadedUrl = await uploadMerchantCardImageDataUrlToSupabase(nextMerchantCardImage, selectedMerchantSite.id);
      if (!uploadedUrl) {
        const message = "商户框图片上传失败，请重新上传后再保存";
        setTip(message);
        setMerchantConfigSaveMessage({ kind: "error", text: message });
        return;
      }
      nextMerchantCardImage = uploadedUrl;
      setConfigMerchantCardImage(uploadedUrl);
    }
    const prevPermission = selectedMerchantSite.permissionConfig ?? createDefaultMerchantPermissionConfig();
    const prevSortConfig = selectedMerchantSite.sortConfig ?? createDefaultMerchantSortConfig();
    const prevMerchantCardImage = (selectedMerchantSite.merchantCardImageUrl ?? "").trim();
    const formatDateValue = (iso: string | null | undefined) => isoToDateInput(iso) || "未设置";
    const formatBool = (value: boolean) => (value ? "开启" : "关闭");
    const formatRank = (value: number | null | undefined) => (typeof value === "number" ? `${value}` : "留空");
    const pendingChanges: string[] = [];
    if ((selectedMerchantSite.serviceExpiresAt ?? null) !== serviceExpiresAt) {
      pendingChanges.push(`到期时间：${formatDateValue(selectedMerchantSite.serviceExpiresAt)} -> ${formatDateValue(serviceExpiresAt)}`);
    }
    if (prevPermission.planLimit !== planLimit) {
      pendingChanges.push(`方案数量上限：${prevPermission.planLimit} -> ${planLimit}`);
    }
    if (prevPermission.pageLimit !== pageLimit) {
      pendingChanges.push(`页面上限数量：${prevPermission.pageLimit} -> ${pageLimit}`);
    }
    if (prevPermission.businessCardLimit !== businessCardLimit) {
      pendingChanges.push(`名片夹数量上限：${prevPermission.businessCardLimit} -> ${businessCardLimit}`);
    }
    if (prevPermission.allowBusinessCardLinkMode !== configAllowBusinessCardLinkMode) {
      pendingChanges.push(
        `链接模式名片：${formatBool(prevPermission.allowBusinessCardLinkMode)} -> ${formatBool(configAllowBusinessCardLinkMode)}`,
      );
    }
    if (prevPermission.allowBusinessCardIntroVideo !== configAllowBusinessCardIntroVideo) {
      pendingChanges.push(
        `联系卡开场视频：${formatBool(prevPermission.allowBusinessCardIntroVideo)} -> ${formatBool(configAllowBusinessCardIntroVideo)}`,
      );
    }
    if (prevPermission.businessCardIntroVideoLimitMb !== businessCardIntroVideoLimitMb) {
      pendingChanges.push(
        `开场视频成品上限：${prevPermission.businessCardIntroVideoLimitMb}MB -> ${businessCardIntroVideoLimitMb}MB`,
      );
    }
    if (prevPermission.allowBookingEmailPrefill !== configAllowBookingEmailPrefill) {
      pendingChanges.push(
        `邮件自动带入预约信息：${formatBool(prevPermission.allowBookingEmailPrefill)} -> ${formatBool(configAllowBookingEmailPrefill)}`,
      );
    }
    if (prevPermission.allowBookingAutoEmail !== (configAllowBookingBlock && configAllowBookingAutoEmail)) {
      pendingChanges.push(
        `自动预约邮件：${formatBool(prevPermission.allowBookingAutoEmail)} -> ${formatBool(
          configAllowBookingBlock && configAllowBookingAutoEmail,
        )}`,
      );
    }
    if (prevPermission.businessCardBackgroundImageLimitKb !== businessCardBackgroundImageLimitKb) {
      pendingChanges.push(
        `名片背景图上限：${prevPermission.businessCardBackgroundImageLimitKb}KB -> ${businessCardBackgroundImageLimitKb}KB`,
      );
    }
    if (prevPermission.businessCardContactImageLimitKb !== businessCardContactImageLimitKb) {
      pendingChanges.push(
        `联系卡展示图上限：${prevPermission.businessCardContactImageLimitKb}KB -> ${businessCardContactImageLimitKb}KB`,
      );
    }
    if (prevPermission.businessCardExportImageLimitKb !== businessCardExportImageLimitKb) {
      pendingChanges.push(
        `导出名片图片上限：${prevPermission.businessCardExportImageLimitKb}KB -> ${businessCardExportImageLimitKb}KB`,
      );
    }
    if (prevPermission.commonBlockImageLimitKb !== commonBlockImageLimitKb) {
      pendingChanges.push(`通用区块图片上限：${prevPermission.commonBlockImageLimitKb}KB -> ${commonBlockImageLimitKb}KB`);
    }
    if (prevPermission.galleryBlockImageLimitKb !== galleryBlockImageLimitKb) {
      pendingChanges.push(`相册区块图片上限：${prevPermission.galleryBlockImageLimitKb}KB -> ${galleryBlockImageLimitKb}KB`);
    }
    if (prevPermission.publishSizeLimitMb !== publishSizeLimitMb) {
      pendingChanges.push(`发布体积限制：${prevPermission.publishSizeLimitMb}MB -> ${publishSizeLimitMb}MB`);
    }
    if (prevPermission.allowInsertBackground !== configAllowInsertBackground) {
      pendingChanges.push(`插入背景：${formatBool(prevPermission.allowInsertBackground)} -> ${formatBool(configAllowInsertBackground)}`);
    }
    if (prevPermission.allowThemeEffects !== configAllowThemeEffects) {
      pendingChanges.push(`主题效果：${formatBool(prevPermission.allowThemeEffects)} -> ${formatBool(configAllowThemeEffects)}`);
    }
    if (prevPermission.allowButtonBlock !== configAllowButtonBlock) {
      pendingChanges.push(`按钮区块：${formatBool(prevPermission.allowButtonBlock)} -> ${formatBool(configAllowButtonBlock)}`);
    }
    if (prevPermission.allowGalleryBlock !== configAllowGalleryBlock) {
      pendingChanges.push(`相册区块：${formatBool(prevPermission.allowGalleryBlock)} -> ${formatBool(configAllowGalleryBlock)}`);
    }
    if (prevPermission.allowMusicBlock !== configAllowMusicBlock) {
      pendingChanges.push(`音乐区块：${formatBool(prevPermission.allowMusicBlock)} -> ${formatBool(configAllowMusicBlock)}`);
    }
    if (prevPermission.allowProductBlock !== configAllowProductBlock) {
      pendingChanges.push(`产品区块：${formatBool(prevPermission.allowProductBlock)} -> ${formatBool(configAllowProductBlock)}`);
    }
    if (prevPermission.allowOrderManagement !== (configAllowProductBlock && configAllowOrderManagement)) {
      pendingChanges.push(
        `订单管理：${formatBool(prevPermission.allowOrderManagement)} -> ${formatBool(
          configAllowProductBlock && configAllowOrderManagement,
        )}`,
      );
    }
    if (prevPermission.allowEnterpriseManagement !== configAllowEnterpriseManagement) {
      pendingChanges.push(
        `企业管理：${formatBool(prevPermission.allowEnterpriseManagement)} -> ${formatBool(
          configAllowEnterpriseManagement,
        )}`,
      );
    }
    if (prevPermission.allowEmployeeAttendance !== (configAllowEnterpriseManagement && configAllowEmployeeAttendance)) {
      pendingChanges.push(`员工考勤：${formatBool(prevPermission.allowEmployeeAttendance)} -> ${formatBool(configAllowEnterpriseManagement && configAllowEmployeeAttendance)}`);
    }
    if (prevPermission.allowCouponModule !== configAllowCouponModule) {
      pendingChanges.push(`优惠券模块：${formatBool(prevPermission.allowCouponModule)} -> ${formatBool(configAllowCouponModule)}`);
    }
    if (prevPermission.allowCouponBlock !== (configAllowCouponModule && configAllowCouponBlock)) {
      pendingChanges.push(
        `优惠券区块：${formatBool(prevPermission.allowCouponBlock)} -> ${formatBool(
          configAllowCouponModule && configAllowCouponBlock,
        )}`,
      );
    }
    if (prevPermission.allowMembershipManagement !== configAllowMembershipManagement) {
      pendingChanges.push(
        `会员管理：${formatBool(prevPermission.allowMembershipManagement)} -> ${formatBool(
          configAllowMembershipManagement,
        )}`,
      );
    }
    if (prevPermission.allowPointsRedemption !== (configAllowMembershipManagement && configAllowPointsRedemption)) {
      pendingChanges.push(
        `积分兑换：${formatBool(prevPermission.allowPointsRedemption)} -> ${formatBool(
          configAllowMembershipManagement && configAllowPointsRedemption,
        )}`,
      );
    }
    if (prevPermission.allowBookingBlock !== configAllowBookingBlock) {
      pendingChanges.push(`预约区块：${formatBool(prevPermission.allowBookingBlock)} -> ${formatBool(configAllowBookingBlock)}`);
    }
    if (prevMerchantCardImage !== nextMerchantCardImage) {
      pendingChanges.push(`商户框图片：${prevMerchantCardImage ? "已上传" : "默认样式"} -> ${nextMerchantCardImage ? "已上传" : "默认样式"}`);
    }
    if (normalizeUnitInterval(selectedMerchantSite.merchantCardImageOpacity, 1) !== merchantCardImageOpacity) {
      pendingChanges.push(
        `商户框图片透明度：${Math.round(normalizeUnitInterval(selectedMerchantSite.merchantCardImageOpacity, 1) * 100)}% -> ${Math.round(merchantCardImageOpacity * 100)}%`,
      );
    }
    if (prevSortConfig.recommendedCountryRank !== sortConfig.recommendedCountryRank) {
      pendingChanges.push(`推荐-国家排序：${formatRank(prevSortConfig.recommendedCountryRank)} -> ${formatRank(sortConfig.recommendedCountryRank)}`);
    }
    if (prevSortConfig.recommendedProvinceRank !== sortConfig.recommendedProvinceRank) {
      pendingChanges.push(`推荐-省排序：${formatRank(prevSortConfig.recommendedProvinceRank)} -> ${formatRank(sortConfig.recommendedProvinceRank)}`);
    }
    if (prevSortConfig.recommendedCityRank !== sortConfig.recommendedCityRank) {
      pendingChanges.push(`推荐-城市排序：${formatRank(prevSortConfig.recommendedCityRank)} -> ${formatRank(sortConfig.recommendedCityRank)}`);
    }
    if (prevSortConfig.industryCountryRank !== sortConfig.industryCountryRank) {
      pendingChanges.push(`行业-国家排序：${formatRank(prevSortConfig.industryCountryRank)} -> ${formatRank(sortConfig.industryCountryRank)}`);
    }
    if (prevSortConfig.industryProvinceRank !== sortConfig.industryProvinceRank) {
      pendingChanges.push(`行业-省排序：${formatRank(prevSortConfig.industryProvinceRank)} -> ${formatRank(sortConfig.industryProvinceRank)}`);
    }
    if (prevSortConfig.industryCityRank !== sortConfig.industryCityRank) {
      pendingChanges.push(`行业-城市排序：${formatRank(prevSortConfig.industryCityRank)} -> ${formatRank(sortConfig.industryCityRank)}`);
    }
    if (pendingChanges.length === 0) {
      setTip(SUPER_ADMIN_MESSAGES.configNoChanges);
      setMerchantConfigSaveMessage({ kind: "info", text: SUPER_ADMIN_MESSAGES.configNoChanges });
      return;
    }
    const confirmMessage = [
      `即将保存 ${pendingChanges.length} 项变更：`,
      ...pendingChanges.map((item, index) => `${index + 1}. ${item}`),
      "",
      "确认保存吗？",
    ].join("\n");
    if (typeof window !== "undefined" && !window.confirm(confirmMessage)) {
      return;
    }
    setMerchantConfigSubmitting(true);
    setMerchantConfigSaveMessage({ kind: "info", text: "正在保存配置..." });
    const stopMerchantConfigSaveWithError = (message: string) => {
      setTip(message);
      setMerchantConfigSaveMessage({ kind: "error", text: message });
      setMerchantConfigSubmitting(false);
    };
    try {
    const beforeSnapshot = createMerchantConfigSnapshot(selectedMerchantSite);
    const afterSnapshot: MerchantConfigSnapshot = {
      serviceExpiresAt,
      permissionConfig: {
        planLimit,
        pageLimit,
        businessCardLimit,
        allowBusinessCardLinkMode: configAllowBusinessCardLinkMode,
        allowBusinessCardIntroVideo: configAllowBusinessCardIntroVideo,
        businessCardIntroVideoLimitMb,
        allowBookingEmailPrefill: configAllowBookingEmailPrefill,
        allowBookingAutoEmail: configAllowBookingBlock && configAllowBookingAutoEmail,
        businessCardBackgroundImageLimitKb,
        businessCardContactImageLimitKb,
        businessCardExportImageLimitKb,
        commonBlockImageLimitKb,
        galleryBlockImageLimitKb,
        publishSizeLimitMb,
        allowInsertBackground: configAllowInsertBackground,
        allowThemeEffects: configAllowThemeEffects,
        allowButtonBlock: configAllowButtonBlock,
        allowGalleryBlock: configAllowGalleryBlock,
        allowMusicBlock: configAllowMusicBlock,
        allowProductBlock: configAllowProductBlock,
        allowOrderManagement: configAllowProductBlock && configAllowOrderManagement,
        allowEnterpriseManagement: configAllowEnterpriseManagement,
        allowEmployeeAttendance: configAllowEnterpriseManagement && configAllowEmployeeAttendance,
        allowCouponModule: configAllowCouponModule,
        allowCouponBlock: configAllowCouponModule && configAllowCouponBlock,
        allowMembershipManagement: configAllowMembershipManagement,
        allowPointsRedemption: configAllowMembershipManagement && configAllowPointsRedemption,
        allowBookingBlock: configAllowBookingBlock,
      },
      merchantCardImageUrl: nextMerchantCardImage,
      chatAvatarImageUrl: (selectedMerchantSite.chatAvatarImageUrl ?? "").trim(),
      contactVisibility: selectedMerchantSite.contactVisibility ?? createDefaultMerchantContactVisibility(),
      merchantCardImageOpacity,
      sortConfig,
    };
    const historySummary = pendingChanges.length === 1 ? pendingChanges[0] : `配置调整（共 ${pendingChanges.length} 项）`;
    const historyEntry = buildMerchantConfigHistoryEntry({
      operator: operatorName,
      summary: historySummary,
      changes: pendingChanges,
      before: beforeSnapshot,
      after: afterSnapshot,
    });
    const buildConfigState = (baseState: PlatformState): PlatformState => {
      let replacedSite = false;
      const nextSites = baseState.sites.map((item) =>
        {
          if (item.id !== selectedMerchantSite.id) return item;
          replacedSite = true;
          return {
            ...item,
            status: nextStatus,
            serviceExpiresAt: afterSnapshot.serviceExpiresAt,
            permissionConfig: afterSnapshot.permissionConfig,
            merchantCardImageUrl: afterSnapshot.merchantCardImageUrl,
            merchantCardImageOpacity: afterSnapshot.merchantCardImageOpacity,
            sortConfig: afterSnapshot.sortConfig,
            configHistory: appendMerchantConfigHistory(item.configHistory, historyEntry),
            updatedAt: nextIsoNow(),
          };
        },
      );
      if (!replacedSite) {
        nextSites.push({
          ...selectedMerchantSite,
          status: nextStatus,
          serviceExpiresAt: afterSnapshot.serviceExpiresAt,
          permissionConfig: afterSnapshot.permissionConfig,
          merchantCardImageUrl: afterSnapshot.merchantCardImageUrl,
          merchantCardImageOpacity: afterSnapshot.merchantCardImageOpacity,
          sortConfig: afterSnapshot.sortConfig,
          configHistory: appendMerchantConfigHistory(selectedMerchantSite.configHistory, historyEntry),
          updatedAt: nextIsoNow(),
        });
      }
      return {
        ...baseState,
        sites: nextSites,
      };
    };
    const buildAuditedConfigState = (baseState: PlatformState, detail: string) =>
      withAudit(
        buildConfigState(baseState),
        "merchant_config_update",
        "site",
        selectedMerchantSite.id,
        `${detail}；商户:${getSiteDisplayName(selectedMerchantSite) || selectedMerchantSite.id}；状态:${siteStatusLabel(selectedMerchantSite.status)} -> ${siteStatusLabel(nextStatus)}；到期:${beforeSnapshot.serviceExpiresAt || "-"} -> ${afterSnapshot.serviceExpiresAt || "-"}；变更:${pendingChanges.join("；")}`,
      );
    const nextStatePreviewRaw = buildConfigState(stateRef.current);
    const nextStatePreview = compactPlatformStateForStorage(nextStatePreviewRaw);
    const nextStateBytes = estimateUtf8Size(JSON.stringify(nextStatePreview));
    if (nextStateBytes > MAX_PLATFORM_STATE_STORAGE_BYTES) {
      stopMerchantConfigSaveWithError(`${SUPER_ADMIN_MESSAGES.configTooLargePrefix}（${formatBytes(nextStateBytes)}），请压缩图片后重试`);
      return;
    }

    let stateToPersist = buildAuditedConfigState(stateRef.current, "配置已更新");
    let mergedAfterConflict = false;
    let confirmedAfterTimeout = false;
    const reconcileTimedOutConfigSave = async () => {
      const intendedState = stateToPersist;
      setMerchantConfigSaveMessage({ kind: "info", text: "服务器响应较慢，正在核对实际保存结果..." });
      try {
        await loadPlatformMerchantSnapshotFromServer();
      } catch {
        return false;
      }
      const latestSite = stateRef.current.sites.find((site) => site.id === selectedMerchantSite.id) ?? null;
      if (!latestSite || buildMerchantConfigDiffLines(createMerchantConfigSnapshot(latestSite), afterSnapshot).length > 0) {
        return false;
      }
      const intendedSite = intendedState.sites.find((site) => site.id === selectedMerchantSite.id) ?? null;
      stateToPersist = {
        ...stateRef.current,
        sites: stateRef.current.sites.map((site) =>
          site.id === selectedMerchantSite.id && intendedSite
            ? { ...site, configHistory: intendedSite.configHistory }
            : site,
        ),
        audits: intendedState.audits,
      };
      return true;
    };
    try {
      await syncPlatformMerchantSnapshotToServer(stateToPersist, { siteIds: [selectedMerchantSite.id] });
    } catch (error) {
      const message = describePlatformMerchantSnapshotRequestError(error, "unknown_error");
      if (error instanceof Error && error.message === "request_timeout") {
        if (await reconcileTimedOutConfigSave()) {
          confirmedAfterTimeout = true;
        } else {
          stopMerchantConfigSaveWithError("服务端响应超时，暂时无法确认保存结果；请刷新配置后核对，避免重复提交");
          return;
        }
      } else if (message === "platform_merchant_snapshot_conflict") {
        const retryPreviewRaw = buildConfigState(stateRef.current);
        const retryPreview = compactPlatformStateForStorage(retryPreviewRaw);
        const retryBytes = estimateUtf8Size(JSON.stringify(retryPreview));
        if (retryBytes > MAX_PLATFORM_STATE_STORAGE_BYTES) {
          stopMerchantConfigSaveWithError(`${SUPER_ADMIN_MESSAGES.configTooLargePrefix}（${formatBytes(retryBytes)}），请压缩图片后重试`);
          return;
        }
        stateToPersist = buildAuditedConfigState(stateRef.current, "配置已更新（合并服务端最新版本）");
        try {
          await syncPlatformMerchantSnapshotToServer(stateToPersist, { siteIds: [selectedMerchantSite.id] });
        } catch (retryError) {
          const retryMessage = describePlatformMerchantSnapshotRequestError(retryError, "unknown_error");
          if (retryError instanceof Error && retryError.message === "request_timeout") {
            if (await reconcileTimedOutConfigSave()) {
              confirmedAfterTimeout = true;
            } else {
              stopMerchantConfigSaveWithError("服务端响应超时，暂时无法确认保存结果；请刷新配置后核对，避免重复提交");
              return;
            }
          } else {
            stopMerchantConfigSaveWithError(
              retryMessage === "platform_merchant_snapshot_conflict"
                ? "服务端配置刚刚又被更新，请重新打开配置后再保存"
                : `服务端配置保存失败：${retryMessage}`,
            );
            return;
          }
        }
        mergedAfterConflict = true;
      } else {
        stopMerchantConfigSaveWithError(`服务端配置保存失败：${message}`);
        return;
      }
    }
    const persisted = applyLocalPlatformState(stateToPersist, { allowVolatile: true });
    if (!persisted) {
      stopMerchantConfigSaveWithError("配置已保存到服务端，但本地缓存写入失败，请稍后刷新确认");
      return;
    }
    const persistedSite = stateToPersist.sites.find((site) => site.id === selectedMerchantSite.id) ?? null;
    if (persistedSite) {
      updateBackendMerchantAccountProfileSnapshot(persistedSite);
    }
    const successMessage = confirmedAfterTimeout
      ? "服务器响应较慢，但已核对确认配置保存成功"
      : mergedAfterConflict
        ? "检测到服务端已有更新，已合并并保存本次配置"
        : SUPER_ADMIN_MESSAGES.configSaved;
    setTip(successMessage);
    setMerchantConfigSaveMessage({ kind: "success", text: successMessage });
    setMerchantConfigSubmitting(false);
    } catch (error) {
      stopMerchantConfigSaveWithError(error instanceof Error ? error.message : "配置保存失败，请稍后重试");
    }
  }

  async function rollbackMerchantConfigByHistoryAction(historyId: string) {
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    if (!selectedMerchantSite) {
      setTip(SUPER_ADMIN_MESSAGES.selectMerchantFirst);
      return;
    }
    const targetHistory = selectedMerchantConfigHistory.find((item) => item.id === historyId);
    if (!targetHistory) {
      setTip(SUPER_ADMIN_MESSAGES.configRollbackMissing);
      return;
    }
    const rollbackTarget = targetHistory.before;
    const rollbackImageUnavailableInHistory = isInlineImageHistoryPlaceholder(rollbackTarget.merchantCardImageUrl);
    const fallbackMerchantCardImage = (selectedMerchantSite.merchantCardImageUrl ?? "").trim();
    const rollbackMerchantCardImage = rollbackImageUnavailableInHistory
      ? fallbackMerchantCardImage
      : (rollbackTarget.merchantCardImageUrl ?? "").trim();
    const rollbackBeforeSnapshot = createMerchantConfigSnapshot(selectedMerchantSite);
    const rollbackAfterSnapshot: MerchantConfigSnapshot = {
      serviceExpiresAt: rollbackTarget.serviceExpiresAt ?? null,
      permissionConfig: rollbackTarget.permissionConfig ?? createDefaultMerchantPermissionConfig(),
      merchantCardImageUrl: rollbackMerchantCardImage,
      chatAvatarImageUrl: (selectedMerchantSite.chatAvatarImageUrl ?? "").trim(),
      contactVisibility: selectedMerchantSite.contactVisibility ?? createDefaultMerchantContactVisibility(),
      merchantCardImageOpacity: normalizeUnitInterval(rollbackTarget.merchantCardImageOpacity, 1),
      sortConfig: rollbackTarget.sortConfig ?? createDefaultMerchantSortConfig(),
    };
    const rollbackDiffLines = buildMerchantConfigDiffLines(rollbackBeforeSnapshot, rollbackAfterSnapshot);
    if (rollbackDiffLines.length === 0) {
      setTip(SUPER_ADMIN_MESSAGES.configNoChanges);
      return;
    }
    if (typeof window !== "undefined") {
      const previewLines = rollbackDiffLines.slice(0, 12);
      const ok = window.confirm(
        [
          `将回滚到 ${fmt(targetHistory.at)} 的配置版本：`,
          targetHistory.summary || "-",
          "",
          "以下内容将会变更：",
          ...previewLines.map((line, index) => `${index + 1}. ${line}`),
          rollbackDiffLines.length > previewLines.length
            ? `... 其余 ${rollbackDiffLines.length - previewLines.length} 项变更请在保存后查看历史`
            : "",
          "",
          "确认继续吗？",
        ]
          .filter(Boolean)
          .join("\n"),
      );
      if (!ok) {
        setTip(SUPER_ADMIN_MESSAGES.configRollbackCanceled);
        return;
      }
    }
    const rollbackExpired = getMerchantServiceState(
      selectedMerchantSite.status,
      rollbackAfterSnapshot.serviceExpiresAt,
      nowMs,
    ).expired;
    const rollbackHistoryEntry = buildMerchantConfigHistoryEntry({
      operator: operatorName,
      summary: `回滚到 ${fmt(targetHistory.at)} 配置`,
      changes: rollbackDiffLines,
      before: rollbackBeforeSnapshot,
      after: rollbackAfterSnapshot,
    });
    const nextSites = stateRef.current.sites.map((site) =>
      site.id === selectedMerchantSite.id
        ? {
            ...site,
            status: rollbackExpired ? "maintenance" : site.status,
            serviceExpiresAt: rollbackAfterSnapshot.serviceExpiresAt,
            permissionConfig: rollbackAfterSnapshot.permissionConfig,
            merchantCardImageUrl: rollbackAfterSnapshot.merchantCardImageUrl,
            merchantCardImageOpacity: rollbackAfterSnapshot.merchantCardImageOpacity,
            sortConfig: rollbackAfterSnapshot.sortConfig,
            configHistory: appendMerchantConfigHistory(site.configHistory, rollbackHistoryEntry),
            updatedAt: nextIsoNow(),
          }
        : site,
    );
    const nextStatePreviewRaw: PlatformState = {
      ...stateRef.current,
      sites: nextSites,
    };
    const nextStatePreview = compactPlatformStateForStorage(nextStatePreviewRaw);
    const nextStateBytes = estimateUtf8Size(JSON.stringify(nextStatePreview));
    if (nextStateBytes > MAX_PLATFORM_STATE_STORAGE_BYTES) {
      setTip(`${SUPER_ADMIN_MESSAGES.configRollbackFailedStorage}（${formatBytes(nextStateBytes)}）`);
      return;
    }
    const auditedNextState = withAudit(
      {
        ...nextStatePreviewRaw,
      },
      "merchant_config_rollback",
      "site",
      selectedMerchantSite.id,
      `商户:${getSiteDisplayName(selectedMerchantSite) || selectedMerchantSite.id}；回滚到:${fmt(targetHistory.at)}；historyId:${targetHistory.id}；变更:${rollbackDiffLines.join("；") || "无"}`,
    );
    try {
      await syncPlatformMerchantSnapshotToServer(auditedNextState, { siteIds: [selectedMerchantSite.id] });
    } catch (error) {
      const message = describePlatformMerchantSnapshotRequestError(error, "unknown_error");
      setTip(
        message === "platform_merchant_snapshot_conflict"
          ? "检测到其他超级后台已更新配置，当前页面已同步到最新版本"
          : `服务端配置回滚失败：${message}`,
      );
      return;
    }
    const persisted = applyLocalPlatformState(auditedNextState, { allowVolatile: true });
    if (!persisted) {
      setTip("配置已回滚到服务端，但本地缓存写入失败，请稍后刷新确认");
      return;
    }
    const latestSite = auditedNextState.sites.find((site) => site.id === selectedMerchantSite.id);
    if (latestSite) hydrateMerchantConfigDraft(latestSite);
    setTip(
      rollbackImageUnavailableInHistory
        ? `${SUPER_ADMIN_MESSAGES.configRollbackSaved}（历史图片已精简，本次保留当前商户图）`
        : SUPER_ADMIN_MESSAGES.configRollbackSaved,
    );
  }

  async function restoreMerchantConfigByBackupAction(backupId: string) {
    if (!guard("user.manage", SUPER_ADMIN_MESSAGES.noUserPermission)) return;
    const selectedSite = ensureSelectedMerchantConfigSite();
    if (!selectedSite) {
      setTip(SUPER_ADMIN_MESSAGES.selectMerchantFirst);
      return;
    }
    const targetBackup = selectedMerchantBackupEntries.find((item) => item.id === backupId);
    if (!targetBackup) {
      setTip("未找到可恢复的配置备份，请刷新后重试");
      return;
    }

    const restoreImageUnavailableInBackup = isInlineImageHistoryPlaceholder(targetBackup.snapshot.merchantCardImageUrl);
    const fallbackMerchantCardImage = (selectedSite.merchantCardImageUrl ?? "").trim();
    const restoreMerchantCardImage = restoreImageUnavailableInBackup
      ? fallbackMerchantCardImage
      : (targetBackup.snapshot.merchantCardImageUrl ?? "").trim();
    const restoreBeforeSnapshot = createMerchantConfigSnapshot(selectedSite);
    const restoreAfterSnapshot: MerchantConfigSnapshot = {
      serviceExpiresAt: targetBackup.snapshot.serviceExpiresAt ?? null,
      permissionConfig: targetBackup.snapshot.permissionConfig ?? createDefaultMerchantPermissionConfig(),
      merchantCardImageUrl: restoreMerchantCardImage,
      chatAvatarImageUrl: (selectedSite.chatAvatarImageUrl ?? "").trim(),
      contactVisibility: selectedSite.contactVisibility ?? createDefaultMerchantContactVisibility(),
      merchantCardImageOpacity: normalizeUnitInterval(targetBackup.snapshot.merchantCardImageOpacity, 1),
      sortConfig: targetBackup.snapshot.sortConfig ?? createDefaultMerchantSortConfig(),
    };
    const restoreDiffLines = buildMerchantConfigDiffLines(restoreBeforeSnapshot, restoreAfterSnapshot);
    if (restoreDiffLines.length === 0) {
      setTip(SUPER_ADMIN_MESSAGES.configNoChanges);
      return;
    }
    if (typeof window !== "undefined") {
      const previewLines = restoreDiffLines.slice(0, 12);
      const ok = window.confirm(
        [
          `将恢复到 ${fmt(targetBackup.at)} 的备份版本：`,
          targetBackup.summary || "-",
          "",
          "以下内容将会变更：",
          ...previewLines.map((line, index) => `${index + 1}. ${line}`),
          restoreDiffLines.length > previewLines.length
            ? `... 其余 ${restoreDiffLines.length - previewLines.length} 项变更请在恢复后查看历史`
            : "",
          "",
          "确认继续吗？",
        ]
          .filter(Boolean)
          .join("\n"),
      );
      if (!ok) {
        setTip("已取消配置备份恢复");
        return;
      }
    }

    const restoreExpired = getMerchantServiceState(
      selectedSite.status,
      restoreAfterSnapshot.serviceExpiresAt,
      nowMs,
    ).expired;
    const restoreHistoryEntry = buildMerchantConfigHistoryEntry({
      operator: operatorName,
      summary: `从备份恢复 ${fmt(targetBackup.at)} 配置`,
      changes: restoreDiffLines,
      before: restoreBeforeSnapshot,
      after: restoreAfterSnapshot,
    });
    const nextSites = stateRef.current.sites.map((site) =>
      site.id === selectedSite.id
        ? {
            ...site,
            status: restoreExpired ? "maintenance" : site.status,
            serviceExpiresAt: restoreAfterSnapshot.serviceExpiresAt,
            permissionConfig: restoreAfterSnapshot.permissionConfig,
            merchantCardImageUrl: restoreAfterSnapshot.merchantCardImageUrl,
            merchantCardImageOpacity: restoreAfterSnapshot.merchantCardImageOpacity,
            sortConfig: restoreAfterSnapshot.sortConfig,
            configHistory: appendMerchantConfigHistory(site.configHistory, restoreHistoryEntry),
            updatedAt: nextIsoNow(),
          }
        : site,
    );
    const nextStatePreviewRaw: PlatformState = {
      ...stateRef.current,
      sites: nextSites,
    };
    const nextStatePreview = compactPlatformStateForStorage(nextStatePreviewRaw);
    const nextStateBytes = estimateUtf8Size(JSON.stringify(nextStatePreview));
    if (nextStateBytes > MAX_PLATFORM_STATE_STORAGE_BYTES) {
      setTip(`配置备份恢复后的数据过大（${formatBytes(nextStateBytes)}）`);
      return;
    }

    setMerchantConfigRestoreSubmittingId(backupId);
    const auditedNextState = withAudit(
      {
        ...nextStatePreviewRaw,
      },
      "merchant_config_restore",
      "site",
      selectedSite.id,
      `商户:${getSiteDisplayName(selectedSite) || selectedSite.id}；恢复备份:${fmt(targetBackup.at)}；backupId:${targetBackup.id}；sourceHistory:${targetBackup.sourceHistoryEntryId || "-"}；变更:${restoreDiffLines.join("；") || "无"}`,
    );
    try {
      await syncPlatformMerchantSnapshotToServer(auditedNextState, { siteIds: [selectedSite.id] });
    } catch (error) {
      const message = describePlatformMerchantSnapshotRequestError(error, "unknown_error");
      setTip(
        message === "platform_merchant_snapshot_conflict"
          ? "检测到其他超级后台已更新配置，当前页面已同步到最新版本"
          : `服务端配置恢复失败：${message}`,
      );
      return;
    } finally {
      setMerchantConfigRestoreSubmittingId("");
    }

    const persisted = applyLocalPlatformState(auditedNextState, { allowVolatile: true });
    if (!persisted) {
      setTip("配置已恢复到服务端，但本地缓存写入失败，请稍后刷新确认");
      return;
    }
    const latestSite = auditedNextState.sites.find((site) => site.id === selectedSite.id);
    if (latestSite) {
      hydrateMerchantConfigDraft(latestSite);
    }
    void loadMerchantConfigArchiveAction(selectedSite.id, { silent: true }).catch(() => {});
    setTip(
      restoreImageUnavailableInBackup
        ? "配置已从备份恢复（备份图片已精简，本次保留当前商户图）"
        : "配置已从备份恢复",
    );
  }

  function toggleFeatureAction(siteId: string, key: FeatureKey) {
    if (!guard("feature.manage", "无功能开通权限")) return;
    commit((prev) =>
      withAudit(
        {
          ...prev,
          sites: prev.sites.map((item) =>
            item.id === siteId
              ? {
                  ...item,
                  features: { ...item.features, [key]: !item.features[key] },
                  updatedAt: nextIsoNow(),
                }
              : item,
          ),
        },
        "feature_toggle",
        "site",
        siteId,
        key,
      ),
    );
  }

  function requestApprovalAction(type: ApprovalType) {
    const permission = type === "rollback" ? "rollback.trigger" : "publish.trigger";
    if (!guard(permission, SUPER_ADMIN_MESSAGES.noPublishPermission)) return;
    if (!selectedPublishSite) {
      setTip("请先选择站点");
      return;
    }
    if (type === "publish" && !confirmPublishChecklistAction("发起发布审批")) return;

    const approval = createApprovalRecord({
      type,
      tenantId: selectedPublishSite.tenantId,
      siteId: selectedPublishSite.id,
      summary: publishNote.trim() || `${selectedPublishSite.name} ${type}`,
      requestedBy: operatorName,
    });

    commit((prev) =>
      withAudit(
        { ...prev, approvals: [approval, ...prev.approvals].slice(0, 500) },
        "approval_create",
        "approval",
        approval.id,
        approval.summary,
      ),
    );

    setPublishNote("");
  }

  function directPublishAction(failed: boolean) {
    if (!guard("publish.trigger", SUPER_ADMIN_MESSAGES.noPublishPermission)) return;
    if (!selectedPublishSite) {
      setTip("请先选择站点");
      return;
    }
    if (!failed && !confirmPublishChecklistAction("直接发布")) return;

    const status: PublishStatus = failed ? "failed" : "success";
    const note =
      publishNote.trim() ||
      (failed ? SUPER_ADMIN_MESSAGES.directPublishNoteFailed : SUPER_ADMIN_MESSAGES.directPublishNoteSuccess);

    commit((prev) => {
      const site = prev.sites.find((item) => item.id === selectedPublishSite.id);
      if (!site) return prev;

      const version = status === "success" ? site.publishedVersion + 1 : site.publishedVersion;

      let next: PlatformState = {
        ...prev,
        sites: prev.sites.map((item) =>
          item.id === site.id
            ? {
                ...item,
                publishedVersion: version,
                lastPublishedAt: status === "success" ? nextIsoNow() : item.lastPublishedAt,
                updatedAt: nextIsoNow(),
              }
            : item,
        ),
        publishRecords: [
          {
            id: `publish-${Date.now()}`,
            tenantId: site.tenantId,
            siteId: site.id,
            version,
            status,
            operator: operatorName,
            notes: note,
            at: nextIsoNow(),
          },
          ...prev.publishRecords,
        ].slice(0, 600),
      };

      if (failed) {
        next = applyAlert(
          next,
          createAlertRecord({
            level: "critical",
            title: "发布失败",
            message: `${site.name}: ${note}`,
          }),
        );
      }

      return withAudit(next, "publish_direct", "site", site.id, `${status}:${note}`);
    });

    void import("@/lib/analytics").then(({ trackPublishEvent }) => {
      trackPublishEvent({ success: !failed, bytes: note.length, changedBlocks: 0, reason: note });
    });
    setPublishNote("");
  }

  function applyMerchantTableSort(field: MerchantTableSortField, order: "asc" | "desc") {
    setMerchantTableSortField(field);
    setMerchantTableSortOrder(order);
    setMerchantTablePage(1);
  }

  function toggleMerchantTableSort(field: MerchantTableSortField) {
    if (merchantTableSortField !== field) {
      applyMerchantTableSort(field, "asc");
      return;
    }
    applyMerchantTableSort(field, merchantTableSortOrder === "asc" ? "desc" : "asc");
  }

  function merchantSortIconClass(field: MerchantTableSortField, order: "asc" | "desc") {
    const active = merchantTableSortField === field && merchantTableSortOrder === order;
    return active ? "text-black" : "text-slate-300";
  }

  function renderMerchantSortToggle(field: MerchantTableSortField) {
    const nextOrder = merchantTableSortField === field && merchantTableSortOrder === "asc" ? "desc" : "asc";
    return (
      <button
        type="button"
        className="inline-flex h-4 select-none flex-col items-center justify-between leading-none hover:text-slate-700"
        onClick={() => toggleMerchantTableSort(field)}
        title={`点击切换为${nextOrder === "asc" ? "正序" : "倒序"}`}
        aria-label={`切换排序：${nextOrder === "asc" ? "正序" : "倒序"}`}
      >
        <span className={`text-[9px] leading-[8px] ${merchantSortIconClass(field, "asc")}`}>▲</span>
        <span className={`text-[9px] leading-[8px] ${merchantSortIconClass(field, "desc")}`}>▼</span>
      </button>
    );
  }

  const sidebarMenus: Array<{ key: SuperAdminMenuKey; label: string; hint: string }> = [
    { key: "site_editor", label: "网站编辑", hint: "总站页面与站点配置" },
    { key: "template_library", label: "模板管理", hint: "行业模板收录、审核与上架" },
    { key: "user_manage", label: "用户管理", hint: "用户列表与权限服务" },
    { key: "support_messages", label: "信息处理", hint: "会话留言与回复" },
    { key: "merchant_id_rules", label: "禁用ID设置", hint: "注册跳号与规则管理" },
    { key: "trusted_devices", label: "白名单设备", hint: "超级后台登录设备管理" },
    { key: "online_payments", label: "线上支付", hint: "订阅与商户收款" },
    { key: "stats", label: "数据统计", hint: "平台关键指标" },
    { key: "logs", label: "日志", hint: "审计与告警记录" },
  ];
  const showMobileSupportThread = isMobileSupportOnlyMode && supportMobileView === "thread" && !!selectedSupportThread;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleMobileSwipeBack = (event: Event) => {
      if (!isMobileSupportOnlyMode) return;
      if (supportMerchantInfoSheetOpen) {
        event.preventDefault();
        setSupportMerchantInfoSheetOpen(false);
        return;
      }
      if (supportMobileView === "thread") {
        event.preventDefault();
        closeMobileSupportThread();
      }
    };
    window.addEventListener(MOBILE_SWIPE_BACK_EVENT, handleMobileSwipeBack);
    return () => {
      window.removeEventListener(MOBILE_SWIPE_BACK_EVENT, handleMobileSwipeBack);
    };
  }, [closeMobileSupportThread, isMobileSupportOnlyMode, supportMerchantInfoSheetOpen, supportMobileView]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const active = isMobileSupportOnlyMode && (supportMerchantInfoSheetOpen || supportMobileView === "thread");
    if (active) {
      document.documentElement.dataset.faollaMobileSwipeBackActive = "true";
      return () => {
        delete document.documentElement.dataset.faollaMobileSwipeBackActive;
      };
    }
    if (document.documentElement.dataset.faollaMobileSwipeBackActive === "true") {
      delete document.documentElement.dataset.faollaMobileSwipeBackActive;
    }
    return undefined;
  }, [isMobileSupportOnlyMode, supportMerchantInfoSheetOpen, supportMobileView]);
  function logoutSuperAdmin() {
    // Invalidate synchronously, before waiting for the logout response/navigation.
    invalidateDataBackupReceiptIdentity();
    clearSuperAdminAuthenticated();
    void fetch("/api/super-admin/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    }).finally(() => {
      setAuthed(false);
      setAuthChecked(true);
      window.location.href = `${buildSuperAdminLoginHref("/super-admin")}&loggedOut=1`;
    });
  }

  if (!hydrated || !authChecked || !authed) {
    return (
      <main className="min-h-screen bg-slate-100 p-6">
        <div className="mx-auto max-w-6xl rounded-lg border bg-white p-4 text-sm text-slate-600">
          正在验证总后台登录...
        </div>
      </main>
    );
  }

  return (
    <main
      className={
        isMobileSupportOnlyMode
          ? "fixed inset-0 z-[120] h-[100dvh] overflow-hidden bg-slate-100 overscroll-none"
          : "min-h-screen bg-slate-100"
      }
    >
      <div className={isMobileSupportOnlyMode ? "flex h-full min-h-0 flex-col overflow-hidden" : "flex min-h-screen"}>
        {!isMobileSupportOnlyMode ? (
        <aside className="w-64 border-r bg-white">
          <div className="border-b px-5 py-4">
            <h1 className="text-lg font-bold">Merchant 超级后台</h1>
          </div>
          <nav className="space-y-1 p-3">
            {sidebarMenus.map((menu) => (
              <button
                key={menu.key}
                className={`w-full rounded-md px-3 py-2 text-left text-sm ${
                  activeMenu === menu.key ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-100"
                }`}
                onClick={() => setActiveMenu(menu.key)}
              >
                <div className="flex items-center gap-2 font-medium">
                  <span>{menu.label}</span>
                  {menu.key === "support_messages" && supportHasUnreadThreads ? (
                    <span aria-label="有未读消息" className="inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                  ) : null}
                </div>
                <div className="text-xs text-slate-500">{menu.hint}</div>
              </button>
            ))}
            <Link
              href="/super-admin/personal-recovery"
              className="block w-full rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 hover:bg-amber-100"
            >
              <div className="font-medium">一次性账号恢复</div>
              <div className="text-xs text-amber-700">固定 case 的独立审批页</div>
            </Link>
          </nav>
        </aside>
        ) : null}

        <div className={isMobileSupportOnlyMode ? "flex min-h-0 flex-1 flex-col" : "flex-1 min-h-0"}>
          {!isMobileSupportOnlyMode ? (
          <header className="flex items-center justify-between border-b bg-white px-6 py-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-500">当前菜单</span>
              <span className="rounded border bg-slate-50 px-2 py-1 font-medium">{sidebarMenus.find((x) => x.key === activeMenu)?.label}</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-600">欢迎您，{operatorName}</span>
              <button
                className="rounded border px-3 py-2"
                onClick={logoutSuperAdmin}
              >
                退出超级后台登录
              </button>
            </div>
          </header>
          ) : null}

          <div className={isMobileSupportOnlyMode ? "flex-1 min-h-0 overflow-hidden p-0" : "space-y-4 p-4"}>
            {dataBackupJournalNotice ? <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              {dataBackupJournalNotice}
              {!isMobileSupportOnlyMode && activeMenu !== "stats" ? <button type="button" className="ml-3 rounded border border-amber-300 px-2 py-1 text-xs"
                onClick={() => setActiveMenu("stats")}>查看备份与恢复记录</button> : null}
            </div> : null}
            {activeMenu === "template_library" ? <WebsiteTemplateLibrary admin /> : null}
            {activeMenu === "site_editor" ? (
              <>
                <section className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Link
                      href="/super-admin/editor/latest"
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border bg-black px-3 py-2 text-white"
                    >
                      新窗口打开编辑器
                    </Link>
                    <Link
                      href={buildPlatformHomeHref()}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border px-3 py-2"
                    >
                      查看总站首页
                    </Link>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-slate-600">商户默认排序规则</span>
                    <select
                      className="rounded border px-3 py-2"
                      value={merchantDefaultSortRule}
                      onChange={(event) => updateMerchantDefaultSortRuleAction(event.target.value as MerchantSortRule)}
                    >
                      {MERCHANT_SORT_RULES.map((rule) => (
                        <option key={rule} value={rule}>
                          {rule === "created_desc"
                            ? "默认：最新注册优先"
                            : rule === "created_asc"
                              ? "最早注册优先"
                              : rule === "name_asc"
                                ? "名称升序"
                                : rule === "name_desc"
                                  ? "名称降序"
                                  : "30日访问量优先"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-3 rounded border bg-slate-50 p-3 text-xs">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-medium text-slate-700">发布前回归清单</span>
                      <span className="text-slate-500">
                        {releaseChecklistCheckedCount}/{RELEASE_REGRESSION_CHECKLIST.length}
                      </span>
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      {RELEASE_REGRESSION_CHECKLIST.map((item) => (
                        <label key={item.id} className="flex items-start gap-2 rounded border bg-white px-2 py-1.5">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={releaseChecklistState[item.id] === true}
                            onChange={(e) =>
                              setReleaseChecklistState((prev) => ({
                                ...prev,
                                [item.id]: e.target.checked,
                              }))
                            }
                          />
                          <span className="text-slate-700">{item.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        className="rounded border px-2 py-1"
                        onClick={() =>
                          setReleaseChecklistState(
                            RELEASE_REGRESSION_CHECKLIST.reduce<Record<string, boolean>>((acc, item) => {
                              acc[item.id] = true;
                              return acc;
                            }, {}),
                          )
                        }
                      >
                        全部勾选
                      </button>
                      <button
                        type="button"
                        className="rounded border px-2 py-1"
                        onClick={() =>
                          setReleaseChecklistState(
                            RELEASE_REGRESSION_CHECKLIST.reduce<Record<string, boolean>>((acc, item) => {
                              acc[item.id] = false;
                              return acc;
                            }, {}),
                          )
                        }
                      >
                        清空
                      </button>
                    </div>
                  </div>
                </section>

                {false ? (
                  <>
                <section className="hidden">
                  <div className="rounded-lg border bg-white p-4 space-y-2">
                    <h2 className="font-semibold">总站规划与行业分类</h2>
                    <div className="grid gap-2 md:grid-cols-2">
                      <input className="rounded border px-3 py-2 text-sm" placeholder="分类名称" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />
                      <input className="rounded border px-3 py-2 text-sm" placeholder="slug（brand-site）" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} />
                      <input className="rounded border px-3 py-2 text-sm md:col-span-2" placeholder="分类说明" value={categoryDescription} onChange={(e) => setCategoryDescription(e.target.value)} />
                    </div>
                    <button className="rounded border bg-black px-3 py-2 text-sm text-white" onClick={createCategoryAction}>新增行业分类</button>
                    <div className="space-y-1 border-t pt-2">
                      {sortedCategories.slice(0, 10).map((item) => (
                        <div key={item.id} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                          <span>{item.name} ({item.slug})</span>
                          <button className={`rounded border px-2 py-1 ${badgeClass(item.status)}`} onClick={() => toggleCategoryStatusAction(item.id, item.status)}>
                            {item.status === "active" ? "启用中" : "已停用"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-semibold">总站导航配置（数据面板）</h2>
                      <span
                        className={`rounded border px-2 py-1 text-xs ${
                          portalDirty
                            ? "border-amber-300 bg-amber-50 text-amber-700"
                            : "border-emerald-300 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {portalDirty ? "草稿未保存" : "已与总站同步"}
                      </span>
                    </div>

                    <div className="grid gap-4 2xl:grid-cols-[1.15fr_1fr]">
                      <div className="space-y-3">
                        <div className="rounded-lg border p-3">
                          <div className="mb-2 text-xs font-medium text-slate-500">Hero 区域</div>
                          <div className="grid gap-2">
                            <input
                              className="rounded border px-3 py-2 text-sm"
                              placeholder="总站主标题"
                              value={portalDraft.heroTitle}
                              onChange={(e) =>
                                updatePortalDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                              }
                            />
                            <textarea
                              className="min-h-[72px] rounded border px-3 py-2 text-sm"
                              placeholder="总站副标题"
                              value={portalDraft.heroSubtitle}
                              onChange={(e) =>
                                updatePortalDraft((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                              }
                            />
                          </div>
                        </div>

                        <div className="rounded-lg border p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <div className="text-xs font-medium text-slate-500">首页分区</div>
                            <button
                              className="rounded border px-2 py-1 text-xs"
                              onClick={addPortalSectionAction}
                              type="button"
                            >
                              新增分区
                            </button>
                          </div>

                          <div className="space-y-2">
                            {portalDraft.sections.length > 0 ? (
                              portalDraft.sections.map((section, idx) => {
                                const active = selectedPortalSection?.id === section.id;
                                return (
                                  <button
                                    key={section.id}
                                    type="button"
                                    className={`w-full rounded border px-3 py-2 text-left text-xs ${
                                      active ? "border-blue-300 bg-blue-50" : "hover:bg-slate-50"
                                    }`}
                                    onClick={() => setSelectedPortalSectionId(section.id)}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="truncate">
                                        #{idx + 1} {section.title || "未命名分区"}
                                      </span>
                                      <span className={`rounded border px-2 py-0.5 ${badgeClass(section.visible ? "active" : "disabled")}`}>
                                        {section.visible ? "显示" : "隐藏"}
                                      </span>
                                    </div>
                                    <div className="mt-1 truncate text-slate-500">
                                      {categoryMap.get(section.categoryId) ?? "未分类"} | {section.description || "暂无描述"}
                                    </div>
                                  </button>
                                );
                              })
                            ) : (
                              <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                                暂无首页分区，点击“新增分区”开始编辑。
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg border p-3">
                          <div className="mb-2 text-xs font-medium text-slate-500">当前分区属性</div>
                          {selectedPortalSection ? (
                            <div className="space-y-2">
                              <input
                                className="w-full rounded border px-3 py-2 text-sm"
                                placeholder="分区标题"
                                value={selectedPortalSection.title}
                                onChange={(e) =>
                                  updatePortalSectionField(selectedPortalSection.id, "title", e.target.value)
                                }
                              />
                              <textarea
                                className="min-h-[72px] w-full rounded border px-3 py-2 text-sm"
                                placeholder="分区说明"
                                value={selectedPortalSection.description}
                                onChange={(e) =>
                                  updatePortalSectionField(selectedPortalSection.id, "description", e.target.value)
                                }
                              />
                              <select
                                className="w-full rounded border px-3 py-2 text-sm"
                                value={selectedPortalSection.categoryId}
                                onChange={(e) =>
                                  updatePortalSectionField(selectedPortalSection.id, "categoryId", e.target.value)
                                }
                              >
                                {sortedCategories.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.name} ({item.status === "active" ? "启用" : "停用"})
                                  </option>
                                ))}
                              </select>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  className="rounded border px-3 py-2 text-xs"
                                  onClick={() =>
                                    updatePortalSectionField(
                                      selectedPortalSection.id,
                                      "visible",
                                      !selectedPortalSection.visible,
                                    )
                                  }
                                >
                                  {selectedPortalSection.visible ? "设为隐藏" : "设为显示"}
                                </button>
                                <button
                                  type="button"
                                  aria-label="上移"
                                  title="上移"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded border text-xs"
                                  onClick={() => movePortalSectionAction(selectedPortalSection.id, -1)}
                                  disabled={selectedPortalSectionIndex <= 0}
                                >
                                  <MoveArrowIcon direction="up" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="下移"
                                  title="下移"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded border text-xs"
                                  onClick={() => movePortalSectionAction(selectedPortalSection.id, 1)}
                                  disabled={
                                    selectedPortalSectionIndex < 0 ||
                                    selectedPortalSectionIndex >= portalDraft.sections.length - 1
                                  }
                                >
                                  <MoveArrowIcon direction="down" />
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                                  onClick={() => removePortalSectionAction(selectedPortalSection.id)}
                                >
                                  删除分区
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                              请选择一个分区后可编辑属性。
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            className="rounded border bg-black px-3 py-2 text-sm text-white"
                            onClick={savePortalDraftAction}
                            type="button"
                          >
                            保存总站页面
                          </button>
                          <button className="rounded border px-3 py-2 text-sm" onClick={resetPortalDraftAction} type="button">
                            重置为当前线上配置
                          </button>
                        </div>
                      </div>

                      <div className="rounded-xl border bg-slate-50 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <h3 className="text-sm font-semibold">实时预览（导航数据）</h3>
                          <span className="text-xs text-slate-500">对应 /</span>
                        </div>

                        <div className="space-y-3">
                          <div className="rounded-lg border bg-white p-4">
                            <div className="text-[11px] uppercase tracking-wide text-slate-500">总站 Hero</div>
                            <div className="mt-1 text-lg font-semibold text-slate-900">
                              {portalDraft.heroTitle || "请填写总站主标题"}
                            </div>
                            <p className="mt-1 text-sm text-slate-600">
                              {portalDraft.heroSubtitle || "请填写总站副标题"}
                            </p>
                          </div>

                          <div className="rounded-lg border bg-white p-4">
                            <div className="mb-2 flex items-center justify-between">
                              <div className="text-sm font-semibold text-slate-900">首页分区</div>
                              <div className="text-xs text-slate-500">{previewVisibleSections.length} 个显示中</div>
                            </div>
                            {previewVisibleSections.length > 0 ? (
                              <div className="space-y-2">
                                {previewVisibleSections.map((section) => {
                                  const sites = portalSitesByCategory.get(section.categoryId) ?? [];
                                  return (
                                    <div key={section.id} className="rounded border bg-slate-50 px-3 py-2">
                                      <div className="text-sm font-medium text-slate-900">{section.title || "未命名分区"}</div>
                                      <div className="text-xs text-slate-500">
                                        {categoryMap.get(section.categoryId) ?? "未分类"} | 站点 {sites.length}
                                      </div>
                                      <div className="mt-1 text-xs text-slate-600">{section.description || "暂无说明"}</div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                                当前没有显示中的分区。
                              </div>
                            )}
                          </div>

                          <div className="rounded-lg border bg-white p-4">
                            <div className="mb-2 text-sm font-semibold text-slate-900">最近入驻商家（示例）</div>
                            {portalNewestSites.length > 0 ? (
                              <div className="space-y-1">
                                {portalNewestSites.map((site) => (
                                  <div key={site.id} className="flex items-center justify-between rounded border bg-slate-50 px-2 py-1 text-xs">
                                    <span className="truncate">{site.name}</span>
                                    <span className="text-slate-500">v{site.publishedVersion}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                                暂无商家站点。
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
                  </>
                ) : null}

                <section className="grid gap-4 xl:grid-cols-2">
                  <div className="rounded-lg border bg-white p-4 space-y-2">
                    <h2 className="font-semibold">站点列表与开通</h2>
                    <div className="grid gap-2 md:grid-cols-2">
                      <select className="rounded border px-3 py-2 text-sm" value={activeSiteTenantId} onChange={(e) => setSiteTenantId(e.target.value)}>
                        {state.tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                      <input className="rounded border px-3 py-2 text-sm" placeholder="站点名称" value={siteName} onChange={(e) => setSiteName(e.target.value)} />
                      <input className="rounded border px-3 py-2 text-sm" placeholder="域名" value={siteDomain} onChange={(e) => setSiteDomain(e.target.value)} />
                      <select className="rounded border px-3 py-2 text-sm" value={activeSiteCategoryId} onChange={(e) => setSiteCategoryId(e.target.value)}>
                        {sortedCategories.filter((item) => item.status === "active").map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    </div>
                    <button className="rounded border bg-black px-3 py-2 text-sm text-white" onClick={createSiteAction}>新建站点</button>
                    <div className="space-y-1 border-t pt-2">
                      {state.sites.slice(0, 10).map((site) => (
                        <div key={site.id} className="rounded border p-2 text-xs">
                          <div className="flex justify-between">
                            <span>{site.name} ({tenantMap.get(site.tenantId)})</span>
                            <span className={`rounded border px-2 py-0.5 ${badgeClass(site.status)}`}>{siteStatusLabel(site.status)}</span>
                          </div>
                          <div className="mt-1 text-slate-500">{site.domain} | {site.category} | v{site.publishedVersion} | {fmt(site.lastPublishedAt)}</div>
                          <div className="mt-2">
                            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-slate-500">
                              站点页面由商户后台维护
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border bg-white p-4 space-y-2">
                    <h2 className="font-semibold">发布与功能</h2>
                    <select className="w-full rounded border px-3 py-2 text-sm" value={activePublishSiteId} onChange={(e) => setPublishSiteId(e.target.value)}>
                      {state.sites.map((site) => <option key={site.id} value={site.id}>{site.name} (v{site.publishedVersion})</option>)}
                    </select>
                    <input
                      className="w-full rounded border px-3 py-2 text-sm"
                      placeholder={SUPER_ADMIN_MESSAGES.publishNotePlaceholder}
                      value={publishNote}
                      onChange={(e) => setPublishNote(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button className="rounded border px-3 py-2 text-sm" onClick={() => requestApprovalAction("publish" as ApprovalType)}>发起发布审批</button>
                      <button className="rounded border px-3 py-2 text-sm" onClick={() => requestApprovalAction("rollback" as ApprovalType)}>发起回滚审批</button>
                      <button className="rounded border bg-black px-3 py-2 text-sm text-white" onClick={() => directPublishAction(false)}>直接发布</button>
                    </div>
                    <div className="flex gap-2 border-t pt-2">
                      <select className="rounded border px-3 py-2 text-sm" value={activeFeatureSiteId} onChange={(e) => setFeatureSiteId(e.target.value)}>
                        {state.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
                      </select>
                      <button
                        className="rounded border px-3 py-2 text-sm"
                        onClick={() => {
                          if (!guard("feature.manage", "无功能开通权限")) return;
                          commit((prev) =>
                            withAudit(
                              {
                                ...prev,
                                sites: prev.sites.map((item) =>
                                  item.id === activeFeatureSiteId
                                    ? { ...item, features: createFeaturePackage("enterprise"), updatedAt: nextIsoNow() }
                                    : item,
                                ),
                              },
                              "feature_pack",
                              "site",
                              activeFeatureSiteId,
                              "enterprise",
                            ),
                          );
                        }}
                      >
                        应用企业套餐
                      </button>
                    </div>
                    <div className="space-y-1">
                      {FEATURE_CATALOG.slice(0, 4).map((f) => (
                        <div key={f.key} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                          <span>{f.label}</span>
                          <button className="rounded border px-2 py-1" onClick={() => toggleFeatureAction(activeFeatureSiteId, f.key as FeatureKey)}>
                            {selectedFeatureSite?.features[f.key] ? "已开通" : "未开通"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              </>
            ) : null}

            {activeMenu === "user_manage" || merchantPanelOpen ? (
              <>
                {activeMenu === "user_manage" ? (
                  <section className="space-y-4">
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-6">
                      <input
                        className="rounded border px-3 py-2 text-sm md:col-span-2"
                        placeholder="搜索账号/邮箱/ID/名称/前缀/行业/城市/域名"
                        value={userKeyword}
                        onChange={(e) => {
                          setUserKeyword(e.target.value);
                          setMerchantTablePage(1);
                        }}
                      />
                      <div className="rounded border bg-slate-50 px-3 py-2 text-sm">账号总数：{filteredAccountCount}</div>
                      <div className="rounded border bg-slate-50 px-3 py-2 text-sm">商户账号：{filteredMerchantAccountCount}</div>
                      <div className="rounded border bg-slate-50 px-3 py-2 text-sm">个人账号：{filteredPersonalAccountCount}</div>
                      <div className="rounded border bg-slate-50 px-3 py-2 text-sm">正常商户：{merchantActiveCount}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex flex-wrap gap-2 rounded-full border border-slate-200 bg-slate-50 p-1">
                        {[
                          { key: "all", label: "全部" },
                          { key: "merchant", label: "商户" },
                          { key: "personal", label: "个人" },
                        ].map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            className={`rounded-full px-3 py-1.5 text-sm transition ${
                              userManageAccountTypeFilter === item.key
                                ? "bg-slate-950 text-white shadow-sm"
                                : "text-slate-600 hover:bg-white"
                            }`}
                            onClick={() => setUserManageAccountTypeFilter(item.key as "all" | "merchant" | "personal")}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800"
                        onClick={openManualUserDialog}
                      >
                        新增账号
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 text-xs">
                    {backendMerchantAccountsLoading ? (
                      <span className="text-slate-500">正在同步后端用户数据…</span>
                    ) : backendMerchantAccountsError ? (
                      <span className="text-rose-600">后端用户数据加载失败：{describeBackendMerchantAccountsError(backendMerchantAccountsError)}</span>
                    ) : backendMerchantAccountsWarning ? (
                      <span className="text-amber-700">{describeBackendMerchantAccountsWarning(backendMerchantAccountsWarning)}</span>
                    ) : (
                      <span className="text-slate-500">当前可在这里区分个人与商户账号；超级后台也可以直接新增个人或商户账号。</span>
                    )}
                  </div>
                </div>

                {manualUserDialogOpen
                  ? renderTopMostOverlay(
                      <>
                        <button
                          type="button"
                          className="fixed inset-0 z-[2147483400] bg-black/45"
                          onClick={closeManualUserDialog}
                          aria-label="关闭新增账号弹窗"
                        />
                        <div className="fixed inset-0 z-[2147483401] flex items-center justify-center p-4">
                          <div className="w-full max-w-md rounded-2xl border bg-white shadow-2xl">
                            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
                              <div>
                                <div className="text-base font-semibold text-slate-900">新增账号</div>
                                <div className="mt-1 text-xs text-slate-500">
                                  直接创建可登录账号，跳过注册。邮箱会直接标记为已验证，账号类型以这里的选择为准。
                                </div>
                              </div>
                              <button
                                type="button"
                                className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                                onClick={closeManualUserDialog}
                                disabled={manualUserSubmitting}
                              >
                                关闭
                              </button>
                            </div>
                            <div className="space-y-3 px-5 py-4">
                              <div className="space-y-1">
                                <div className="text-sm text-slate-600">账号类型</div>
                                <div className="flex gap-2">
                                  {[
                                    { key: "merchant", label: "商户" },
                                    { key: "personal", label: "个人" },
                                  ].map((item) => (
                                    <button
                                      key={item.key}
                                      type="button"
                                      className={`rounded-full border px-3 py-1.5 text-sm transition ${
                                        manualUserAccountType === item.key
                                          ? "border-slate-950 bg-slate-950 text-white"
                                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                      }`}
                                      onClick={() => {
                                        setManualUserAccountType(item.key as PlatformAccountType);
                                        setManualUserId("");
                                        setManualUserError("");
                                      }}
                                    >
                                      {item.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <label className="space-y-1">
                                <div className="text-sm text-slate-600">{manualUserAccountType === "personal" ? "个人 ID" : "商户 ID"}</div>
                                <input
                                  className="w-full rounded border px-3 py-2 text-sm"
                                  inputMode={manualUserAccountType === "merchant" ? "numeric" : "text"}
                                  maxLength={manualUserAccountType === "merchant" ? 8 : 64}
                                  placeholder={manualUserAccountType === "merchant" ? "8位数字" : "个人账号 ID"}
                                  value={manualUserId}
                                  onChange={(event) =>
                                    setManualUserId(
                                      manualUserAccountType === "merchant"
                                        ? event.target.value.replace(/\D+/g, "").slice(0, 8)
                                        : event.target.value.trim().replace(/\s+/g, "").slice(0, 64),
                                    )
                                  }
                                />
                              </label>
                              <label className="space-y-1">
                                <div className="text-sm text-slate-600">邮箱</div>
                                <input
                                  className="w-full rounded border px-3 py-2 text-sm"
                                  placeholder="用于登录的邮箱"
                                  value={manualUserEmail}
                                  onChange={(event) => setManualUserEmail(event.target.value)}
                                />
                              </label>
                              <label className="space-y-1">
                                <div className="text-sm text-slate-600">密码</div>
                                <input
                                  className="w-full rounded border px-3 py-2 text-sm"
                                  type="password"
                                  placeholder="至少 6 位"
                                  value={manualUserPassword}
                                  onChange={(event) => setManualUserPassword(event.target.value)}
                                />
                              </label>
                              <div className="rounded border border-dashed bg-slate-50 px-3 py-2 text-xs text-slate-500">
                                {manualUserAccountType === "personal"
                                  ? "名称无需填写；系统不会发送邮箱验证，账号类型以当前选择为准，创建后会登录到个人中心。"
                                  : "名称无需填写；系统不会发送邮箱验证，账号类型以当前选择为准，创建后会像普通商户一样登录后台。"}
                              </div>
                              {manualUserError ? <div className="text-sm text-rose-600">{manualUserError}</div> : null}
                            </div>
                            <div className="flex justify-end gap-2 border-t px-5 py-4">
                              <button
                                type="button"
                                className="rounded border bg-white px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                                onClick={closeManualUserDialog}
                                disabled={manualUserSubmitting}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
                                onClick={() => void createManualUserAction()}
                                disabled={manualUserSubmitting}
                              >
                                {manualUserSubmitting ? "创建中..." : "确认创建"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </>,
                    )
                  : null}

                {accountDeleteDialog
                  ? renderTopMostOverlay(
                      <>
                        <button
                          type="button"
                          className="fixed inset-0 z-[2147483400] bg-black/45"
                          onClick={closeAccountDeleteDialog}
                          aria-label="关闭删除账号确认弹窗"
                        />
                        <div className="fixed inset-0 z-[2147483401] flex items-center justify-center p-4">
                          <div className="w-full max-w-md rounded-2xl border bg-white shadow-2xl">
                            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
                              <div>
                                <div className="text-base font-semibold text-rose-700">删除账号</div>
                                <div className="mt-1 text-xs text-slate-500">
                                  验证码接收邮箱：{ACCOUNT_DELETE_VERIFICATION_EMAIL}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                                onClick={closeAccountDeleteDialog}
                                disabled={accountDeleting}
                              >
                                关闭
                              </button>
                            </div>
                            <div className="space-y-3 px-5 py-4 text-sm">
                              <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                                将删除{accountDeleteDialog.accountType === "personal" ? "个人" : "商户"}账号：
                                <span className="font-semibold">{accountDeleteDialog.label}</span>
                                {accountDeleteDialog.accountId ? `（ID ${accountDeleteDialog.accountId}）` : ""}
                              </div>
                              <label className="space-y-1">
                                <div className="text-sm text-slate-600">邮件验证码</div>
                                <input
                                  className="w-full rounded border px-3 py-2 text-sm"
                                  inputMode="numeric"
                                  placeholder="输入邮箱收到的验证码"
                                  value={accountDeleteCode}
                                  onChange={(event) => setAccountDeleteCode(event.target.value.trim())}
                                />
                              </label>
                              <button
                                type="button"
                                className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                                onClick={() => void requestAccountDeleteCodeAction()}
                                disabled={accountDeleteCodeSending || accountDeleting}
                              >
                                {accountDeleteCodeSending ? "发送中..." : "重新发送验证码"}
                              </button>
                              {accountDeleteError ? <div className="text-sm text-rose-600">{accountDeleteError}</div> : null}
                            </div>
                            <div className="flex justify-end gap-2 border-t px-5 py-4">
                              <button
                                type="button"
                                className="rounded border bg-white px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                                onClick={closeAccountDeleteDialog}
                                disabled={accountDeleting}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                className="rounded bg-rose-600 px-4 py-2 text-sm text-white hover:bg-rose-700 disabled:opacity-50"
                                onClick={() => void confirmAccountDeleteAction()}
                                disabled={accountDeleting || accountDeleteCodeSending}
                              >
                                {accountDeleting ? "删除中..." : "确认删除"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </>,
                    )
                  : null}

                <div className="space-y-4">
                  {userManageAccountTypeFilter !== "personal" ? (
                  <div className="rounded-lg border bg-white p-4">
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600">
                          <tr>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>序号</span>
                                {renderMerchantSortToggle("seq")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>账号</span>
                                {renderMerchantSortToggle("user")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>ID</span>
                                {renderMerchantSortToggle("id")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>名称</span>
                                {renderMerchantSortToggle("name")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>前缀</span>
                                {renderMerchantSortToggle("prefix")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>行业</span>
                                {renderMerchantSortToggle("industry")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>城市</span>
                                {renderMerchantSortToggle("city")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>体积</span>
                                {renderMerchantSortToggle("size")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>近 30 日访问</span>
                                {renderMerchantSortToggle("monthlyViews")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>注册时间</span>
                                {renderMerchantSortToggle("registerAt")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>到期时间</span>
                                {renderMerchantSortToggle("expireAt")}
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span>状态</span>
                                {renderMerchantSortToggle("status")}
                              </div>
                            </th>
                            <th className="px-3 py-2">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedMerchantRows.map(({ row, seq }) => {
                            return (
                              <tr
                                key={row.site.id}
                                className={`border-t transition-colors hover:bg-blue-50/70 ${
                                  selectedMerchantRow?.site.id === row.site.id ? "bg-blue-50/50" : ""
                                }`}
                              >
                                <td className="px-3 py-2 text-xs text-slate-500">{seq}</td>
                                <td className="px-3 py-2 text-xs">
                                  <div className="font-medium text-slate-900" data-no-translate="1" translate="no">{row.loginAccount || "-"}</div>
                                </td>
                                <td className="px-3 py-2 text-xs">{row.merchantId || "-"}</td>
                                <td className="px-3 py-2 text-xs" data-no-translate="1" translate="no">{row.merchantName}</td>
                                <td className="px-3 py-2 text-xs">{row.prefix || "-"}</td>
                                <td className="px-3 py-2 text-xs">{row.industry || "-"}</td>
                                <td className="px-3 py-2 text-xs">{row.city || "-"}</td>
                                <td className="px-3 py-2 text-xs">{formatOptionalBytes(row.sizeBytes, row.sizeKnown)}</td>
                                <td className="px-3 py-2 text-xs">{formatOptionalCount(row.visits.day30, row.visitsKnown)}</td>
                                <td className="px-3 py-2 text-xs text-slate-500">{fmt(row.registerAt)}</td>
                                <td className="px-3 py-2 text-xs text-slate-500">{fmt(row.expireAt)}</td>
                                <td className="px-3 py-2">
                                  <div className="flex flex-col items-start gap-1">
                                  <span
                                    className={`rounded border px-2 py-0.5 text-xs ${badgeClass(
                                      row.statusKey === "paused"
                                        ? "maintenance"
                                        : row.statusKey === "unlinked"
                                          ? "offline"
                                          : "online",
                                    )}`}
                                  >
                                    {row.statusLabel}
                                  </span>
                                  <AccountEmailVerificationStatus account={row.backendAccount}/>
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-xs">
                                  <div className="flex flex-wrap gap-1">
                                    <button
                                      className="rounded border px-2 py-1"
                                      onClick={() => openMerchantDetailPanelForRow(row)}
                                    >
                                      详情
                                    </button>
                                    <VerifyAccountEmailButton account={row.backendAccount} busy={Boolean(accountEmailVerificationSubmittingId)} pending={accountEmailVerificationSubmittingId === row.backendAccount?.authUserId}
                                      onVerify={() => void verifyAccountEmailAction(row.backendAccount)}/>
                                    {row.hasSite ? (
                                      <>
                                        <Link
                                          href={buildMerchantFrontendHref(row.merchantId, row.site.domainPrefix ?? row.site.domainSuffix)}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="rounded border px-2 py-1"
                                        >
                                          查看前台
                                        </Link>
                                        {row.hasLocalSite || !!normalizeMerchantIdValue(row.merchantId) ? (
                                          <>
                                            <button
                                              className="rounded border px-2 py-1"
                                              onClick={() => {
                                                const localSite = ensureOperableMerchantSiteFromRow(row);
                                                if (!localSite) return;
                                                toggleMerchantServiceAction(localSite.id);
                                              }}
                                            >
                                              {row.statusKey === "paused" ? "开启服务" : "暂停服务"}
                                            </button>
                                            <button
                                              className="rounded border bg-black px-2 py-1 text-white hover:bg-slate-800"
                                              onClick={() => {
                                                const localSite = ensureOperableMerchantSiteFromRow(row);
                                                if (!localSite) return;
                                                openMerchantConfigPanel(localSite);
                                              }}
                                            >
                                              配置
                                            </button>
                                          </>
                                        ) : null}
                                        <button
                                          className="rounded border px-2 py-1"
                                          onClick={() => {
                                            const targetSite = ensureOperableMerchantSiteFromRow(row) ?? row.site;
                                            openPlanTemplateDialogForSite(targetSite);
                                          }}
                                        >
                                          方案模板
                                        </button>
                                        <button
                                          className="rounded border px-2 py-1 disabled:opacity-50"
                                          onClick={() => {
                                            const targetSite = ensureOperableMerchantSiteFromRow(row) ?? row.site;
                                            void captureMerchantTemplate(targetSite);
                                          }}
                                          disabled={capturingTemplateSiteId === row.site.id}
                                        >
                                          {capturingTemplateSiteId === row.site.id ? "收录中.." : "收录方案"}
                                        </button>
                                      </>
                                    ) : (
                                      <span className="rounded border border-dashed px-2 py-1 text-slate-400">待建站</span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {filteredMerchantRows.length === 0 ? (
                            <tr>
                              <td colSpan={13} className="px-3 py-6 text-center text-xs text-slate-500">
                                暂无注册商户用户
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                      <span>每页 {MERCHANT_USER_PAGE_SIZE_DEFAULT} 条，共 {displayMerchantRows.length} 条</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="rounded border px-2 py-1 disabled:opacity-40"
                          disabled={clampedMerchantTablePage <= 1}
                          onClick={() => setMerchantTablePage(Math.max(1, clampedMerchantTablePage - 1))}
                        >
                          上一页
                        </button>
                        <span>
                          第 {clampedMerchantTablePage} / {merchantTableTotalPages} 页
                        </span>
                        <button
                          type="button"
                          className="rounded border px-2 py-1 disabled:opacity-40"
                          disabled={clampedMerchantTablePage >= merchantTableTotalPages}
                          onClick={() => setMerchantTablePage(Math.min(merchantTableTotalPages, clampedMerchantTablePage + 1))}
                        >
                          下一页
                        </button>
                      </div>
                    </div>
                  </div>
                  ) : null}

                  {userManageAccountTypeFilter !== "merchant" ? (
                    <div className="rounded-lg border bg-white p-4">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">个人账号</div>
                          <div className="mt-1 text-xs text-slate-500">个人账号注册即可使用，不需要配置有效期；这里可直接查看详情、启停服务并配置名片权限。</div>
                        </div>
                        <div className="text-xs text-slate-500">共 {filteredPersonalAccounts.length} 条</div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs text-slate-600">
                            <tr>
                              <th className="px-3 py-2">账号</th>
                              <th className="px-3 py-2">ID</th>
                              <th className="px-3 py-2">类型</th>
                              <th className="px-3 py-2">注册时间</th>
                              <th className="px-3 py-2">最近登录</th>
                              <th className="px-3 py-2">邮箱验证</th>
                              <th className="px-3 py-2">状态</th>
                              <th className="px-3 py-2">操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredPersonalAccounts.map((account) => (
                              <tr key={getBackendAccountSelectionKey(account)} className="border-t transition-colors hover:bg-blue-50/70">
                                <td className="px-3 py-2 text-xs">
                                  <div className="font-medium text-slate-900">{account.email || "-"}</div>
                                </td>
                                <td className="px-3 py-2 text-xs">{account.accountId || "-"}</td>
                                <td className="px-3 py-2 text-xs">
                                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">
                                    个人
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-xs text-slate-500">{fmt(account.createdAt)}</td>
                                <td className="px-3 py-2 text-xs text-slate-500">{fmt(account.lastSignInAt)}</td>
                                <td className="px-3 py-2 text-xs">
                                  <div className="flex flex-col items-start gap-1">
                                    <AccountEmailVerificationStatus account={account}/>
                                    <VerifyAccountEmailButton account={account} busy={Boolean(accountEmailVerificationSubmittingId)} pending={accountEmailVerificationSubmittingId === account.authUserId}
                                      onVerify={() => void verifyAccountEmailAction(account)}/>
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-xs">
                                  <div className="flex flex-col gap-1">
                                    <span
                                      className={`inline-flex w-fit rounded border px-2 py-0.5 ${
                                        badgeClass(account.personalServicePaused ? "disabled" : "active")
                                      }`}
                                    >
                                      {account.personalServicePaused ? "暂停服务" : "正常服务"}
                                    </span>
                                    <span className="text-[11px] text-slate-400">{formatBackendAccountSourceLabel(account)}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-xs">
                                  <div className="flex flex-wrap gap-1">
                                    <button className="rounded border px-2 py-1" onClick={() => openPersonalDetailPanel(account)}>
                                      详情
                                    </button>
                                    <button
                                      className="rounded border px-2 py-1"
                                      onClick={() => void togglePersonalServiceAction(account)}
                                      disabled={personalAccountActionSubmittingId === getBackendAccountSelectionKey(account)}
                                    >
                                      {personalAccountActionSubmittingId === getBackendAccountSelectionKey(account)
                                        ? "处理中..."
                                        : account.personalServicePaused
                                          ? "开启服务"
                                          : "暂停服务"}
                                    </button>
                                    <button
                                      className="rounded border bg-black px-2 py-1 text-white hover:bg-slate-800"
                                      onClick={() => openPersonalConfigPanel(account)}
                                    >
                                      配置
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                            {filteredPersonalAccounts.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="px-3 py-6 text-center text-xs text-slate-500">
                                  暂无个人用户
                                </td>
                              </tr>
                            ) : null}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {planTemplateDialogOpen ? (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-[122] bg-black/45"
                        onClick={closePlanTemplateDialog}
                        aria-label="关闭方案模板弹窗"
                      />
                      <div className="fixed inset-0 z-[123] flex items-center justify-center p-4">
                        <div className="flex h-full max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl">
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
                            <div className="space-y-1">
                              <div className="text-lg font-semibold text-slate-900">方案模板</div>
                              <div className="text-sm text-slate-500">
                                选择整套已收录方案，先配置应用范围，再应用到 {planTemplateTargetSite ? (getSiteDisplayName(planTemplateTargetSite) || planTemplateTargetSite.domain || planTemplateTargetSite.id) : "目标商户"} 的草稿或前台。
                              </div>
                            </div>
                            <button
                              type="button"
                              className="rounded border bg-white px-3 py-2 text-sm hover:bg-gray-50"
                              onClick={closePlanTemplateDialog}
                            >
                              关闭
                            </button>
                          </div>

                          <div className="space-y-3 border-b px-5 py-4">
                            <div className="flex flex-wrap items-center gap-3">
                              <input
                                className="min-w-[220px] flex-1 rounded border px-3 py-2 text-sm"
                                value={planTemplateSearch}
                                onChange={(event) => setPlanTemplateSearch(event.target.value)}
                                placeholder="搜索方案名称 / 来源网站 / 域名前缀 / 分类"
                              />
                              <div className="text-sm text-slate-500">共 {filteredPlanTemplates.length} 个方案</div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {PLAN_TEMPLATE_FILTER_OPTIONS.map((option) => (
                                <button
                                  key={option}
                                  type="button"
                                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                                    planTemplateFilter === option
                                      ? "border-black bg-black text-white"
                                      : "bg-white text-slate-700 hover:bg-slate-50"
                                  }`}
                                  onClick={() => setPlanTemplateFilter(option)}
                                >
                                  {option}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                            {planTemplateCards.length > 0 ? (
                              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                                {planTemplateCards.map(({ template, summary, previewPlans }) => {
                                  const siteLabel =
                                    planTemplateTargetSite
                                      ? getSiteDisplayName(planTemplateTargetSite) || planTemplateTargetSite.domain || planTemplateTargetSite.id
                                      : "目标商户";
                                  const sourceLabel =
                                    template.sourceSiteName || template.sourceSiteDomain || template.sourceSiteId || "未记录来源网站";
                                  const blockLabels = summary.labels.length > 0 ? summary.labels : ["未识别区块"];
                                  const nameDraft = planTemplateNameDrafts[template.id] ?? template.name;
                                  const { coverImageUrl, coverBackgroundStyle, hasCustomCoverBackground } =
                                    getPlanTemplateCoverSurface(template);
                                  const previewImageUrl = (template.previewImageUrl ?? "").trim();
                                  const canPreviewTemplate = !!previewImageUrl || needsPlanTemplatePreviewRefresh(template);
                                  return (
                                    <article key={template.id} className="overflow-hidden rounded-2xl border bg-slate-50 shadow-sm">
                                      <div className="space-y-4 p-4">
                                        <button
                                          type="button"
                                          className="group relative block aspect-[16/10] w-full overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-950 via-slate-800 to-slate-600 text-left text-white"
                                          onClick={() => void openPlanTemplatePreview(template)}
                                          disabled={!canPreviewTemplate}
                                          style={coverBackgroundStyle ?? undefined}
                                        >
                                          {coverImageUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                              src={coverImageUrl}
                                              alt={template.name}
                                              className="absolute inset-0 h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                                            />
                                          ) : null}
                                          <div
                                            className={`absolute inset-0 ${
                                              coverImageUrl
                                                ? "bg-slate-950/45"
                                                : hasCustomCoverBackground
                                                  ? "bg-slate-950/16"
                                                  : "bg-gradient-to-br from-slate-950 via-slate-800 to-slate-600"
                                            }`}
                                          />
                                          <div className="relative flex h-full flex-col justify-between p-4">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                              <div className="min-w-0 flex-1 space-y-1">
                                                <div className="text-xs uppercase tracking-[0.22em] text-white/70">模板封面</div>
                                                <div className="truncate text-base font-semibold" title={summary.previewTitle || template.name}>
                                                  {summary.previewTitle || template.name}
                                                </div>
                                              </div>
                                              <div className="flex items-center gap-2">
                                                <span className="rounded-full border border-white/20 bg-white/10 px-2 py-1 text-xs">
                                                  {summary.hasMobile ? "PC + 手机" : "仅 PC"}
                                                </span>
                                                {canPreviewTemplate ? (
                                                  <span className="rounded-full border border-white/20 bg-white/10 px-2 py-1 text-xs">点击预览方案</span>
                                                ) : coverImageUrl ? (
                                                  <span className="rounded-full border border-white/20 bg-white/10 px-2 py-1 text-xs">仅封面</span>
                                                ) : (
                                                  <span className="rounded-full border border-white/20 bg-white/10 px-2 py-1 text-xs">暂无封面</span>
                                                )}
                                              </div>
                                            </div>
                                            <div className="space-y-3">
                                              <div className="grid grid-cols-3 gap-2 text-xs">
                                                <div className="rounded-xl bg-white/10 px-3 py-2">
                                                  <div className="text-white/60">方案</div>
                                                  <div className="mt-1 text-sm font-semibold">{summary.planCount}</div>
                                                </div>
                                                <div className="rounded-xl bg-white/10 px-3 py-2">
                                                  <div className="text-white/60">页面</div>
                                                  <div className="mt-1 text-sm font-semibold">{summary.pageCount}</div>
                                                </div>
                                                <div className="rounded-xl bg-white/10 px-3 py-2">
                                                  <div className="text-white/60">区块</div>
                                                  <div className="mt-1 text-sm font-semibold">{summary.blockCount}</div>
                                                </div>
                                              </div>
                                              <div className="flex flex-wrap gap-2">
                                                {blockLabels.map((label) => (
                                                  <span key={`${template.id}-${label}`} className="rounded-full bg-white/10 px-2 py-1 text-xs">
                                                    {label}
                                                  </span>
                                                ))}
                                              </div>
                                            </div>
                                          </div>
                                        </button>

                                        <div className="space-y-3">
                                          <div className="flex items-start gap-3">
                                            <label className="min-w-0 flex-1 space-y-1">
                                              <div className="text-xs font-medium text-slate-500">方案名称</div>
                                              <input
                                                className="w-full rounded border bg-white px-3 py-2 text-sm"
                                                value={nameDraft}
                                                onChange={(event) => updatePlanTemplateNameDraft(template.id, event.target.value)}
                                                onBlur={() => persistPlanTemplateName(template.id)}
                                                onKeyDown={(event) => {
                                                  if (event.key === "Enter") {
                                                    event.preventDefault();
                                                    (event.currentTarget as HTMLInputElement).blur();
                                                  }
                                                }}
                                                placeholder="请输入方案名称"
                                              />
                                            </label>
                                            <button
                                              type="button"
                                              className="mt-6 rounded border border-rose-200 bg-white px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
                                              onClick={() => deletePlanTemplateFromDialog(template)}
                                            >
                                              删除
                                            </button>
                                          </div>

                                          <div className="grid gap-3 md:grid-cols-[150px_minmax(0,1fr)]">
                                            <label className="space-y-1">
                                              <div className="text-xs font-medium text-slate-500">方案分类</div>
                                              <select
                                                className="w-full rounded border bg-white px-3 py-2 text-sm"
                                                value={template.category}
                                                onChange={(event) => updatePlanTemplateCategory(template.id, event.target.value as PlanTemplateCategory)}
                                              >
                                                {PLAN_TEMPLATE_CATEGORY_OPTIONS.map((option) => (
                                                  <option key={option} value={option}>
                                                    {option}
                                                  </option>
                                                ))}
                                              </select>
                                            </label>
                                            <div className="space-y-1">
                                              <div className="text-xs font-medium text-slate-500">来源网站</div>
                                              <div className="rounded border bg-white px-3 py-2 text-sm text-slate-700" title={sourceLabel}>
                                                {sourceLabel}
                                              </div>
                                            </div>
                                          </div>

                                          {previewPlans.length > 0 ? (
                                            <div className="space-y-2 rounded-xl border bg-white px-3 py-3">
                                              <div className="text-xs font-medium text-slate-500">方案预览</div>
                                              <div className="flex flex-wrap gap-2">
                                                {previewPlans.map((plan) => (
                                                  <button
                                                    key={`${template.id}-${plan.planId}`}
                                                    type="button"
                                                    className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                                    onClick={() => void openPlanTemplatePreview(template, plan.planId, plan.planName)}
                                                  >
                                                    {plan.planName}
                                                  </button>
                                                ))}
                                              </div>
                                            </div>
                                          ) : null}

                                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-3 py-3">
                                            <div className="space-y-1 text-xs text-slate-500">
                                              <div>创建于 {new Date(template.createdAt).toLocaleString("zh-CN", { hour12: false })}</div>
                                              <div>应用对象：{siteLabel}</div>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                              {canPreviewTemplate ? (
                                                <button
                                                  type="button"
                                                  className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                                  onClick={() => void openPlanTemplatePreview(template)}
                                                >
                                                  预览方案
                                                </button>
                                              ) : null}
                                              <button
                                                type="button"
                                                className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                                                onClick={() => openPlanTemplateApplyDialog(template)}
                                                disabled={!planTemplateTargetSite}
                                              >
                                                配置应用
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    </article>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex h-full min-h-[260px] items-center justify-center rounded-2xl border border-dashed bg-slate-50 px-6 text-center text-sm text-slate-500">
                                当前没有匹配的方案模板。你可以先在用户列表点击“收录方案”。
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {planTemplateApplyDialog && planTemplateApplyTemplate ? (
                        <>
                          <button
                            type="button"
                            className="fixed inset-0 z-[124] bg-black/35"
                            onClick={() => setPlanTemplateApplyDialog(null)}
                            aria-label="关闭应用设置弹窗"
                          />
                          <div className="fixed inset-0 z-[125] flex items-center justify-center p-4">
                            <div className="flex h-full max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl">
                              <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
                                <div className="space-y-1">
                                  <div className="text-lg font-semibold text-slate-900">应用方案模板</div>
                                  <div className="text-sm text-slate-500">
                                    {planTemplateApplyTemplate.name} 将应用到 {planTemplateTargetSite ? (getSiteDisplayName(planTemplateTargetSite) || planTemplateTargetSite.domain || planTemplateTargetSite.id) : "目标商户"}。
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="rounded border bg-white px-3 py-2 text-sm hover:bg-gray-50"
                                  onClick={() => setPlanTemplateApplyDialog(null)}
                                >
                                  关闭
                                </button>
                              </div>

                              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                                <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
                                  <div className="space-y-4">
                                    <div className="overflow-hidden rounded-2xl border bg-slate-50">
                                      <div className="relative aspect-[4/3] w-full bg-slate-900">
                                        {(() => {
                                          const { coverImageUrl, coverBackgroundStyle } =
                                            getPlanTemplateCoverSurface(planTemplateApplyTemplate);
                                          if (coverImageUrl) {
                                            return (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img
                                                src={coverImageUrl}
                                                alt={planTemplateApplyTemplate.name}
                                                className="h-full w-full object-cover"
                                              />
                                            );
                                          }
                                          if (coverBackgroundStyle) {
                                            return <div className="h-full w-full" style={coverBackgroundStyle} />;
                                          }
                                          return (
                                            <div className="flex h-full items-center justify-center bg-gradient-to-br from-slate-900 via-slate-700 to-slate-500 text-sm text-white/80">
                                              暂无封面
                                            </div>
                                          );
                                        })()}
                                        {((planTemplateApplyTemplate.previewImageUrl ?? "").trim() ||
                                        (planTemplateApplyTemplate.coverImageUrl ?? "").trim() ||
                                        needsPlanTemplatePreviewRefresh(planTemplateApplyTemplate)) ? (
                                          <button
                                            type="button"
                                            className="absolute right-3 top-3 rounded-full bg-black/55 px-3 py-1 text-xs text-white hover:bg-black/70"
                                            onClick={() => void openPlanTemplatePreview(planTemplateApplyTemplate)}
                                            disabled={false}
                                          >
                                            预览
                                          </button>
                                        ) : null}
                                      </div>
                                      <div className="space-y-2 p-4 text-sm text-slate-600">
                                        <div className="text-base font-semibold text-slate-900">{planTemplateApplyTemplate.name}</div>
                                        <div>来源：{planTemplateApplyTemplate.sourceSiteName || planTemplateApplyTemplate.sourceSiteDomain || planTemplateApplyTemplate.sourceSiteId || "未记录来源网站"}</div>
                                        <div>分类：{planTemplateApplyTemplate.category}</div>
                                      </div>
                                    </div>

                                    {planTemplateApplyPreviewPlans.length > 0 ? (
                                      <div className="rounded-2xl border bg-slate-50 p-4">
                                        <div className="text-sm font-semibold text-slate-900">选择方案</div>
                                        <div className="mt-1 text-xs text-slate-500">一次只应用一套方案；选择哪套，草稿或前台就启用哪套。</div>
                                        <div className="mt-3 space-y-2">
                                          {planTemplateApplyPreviewPlans.map((plan) => {
                                            const selectedPlanId = getPlanTemplateSingleSelectionId(planTemplateApplyScope);
                                            const selectedForApply = selectedPlanId === plan.planId;
                                            return (
                                              <div key={`${planTemplateApplyTemplate.id}-${plan.planId}`} className="flex items-center gap-2">
                                                <button
                                                  type="button"
                                                  className={`flex-1 rounded border px-3 py-2 text-sm text-left transition-colors ${
                                                    selectedForApply
                                                      ? "border-black bg-black text-white"
                                                      : "bg-white text-slate-700 hover:bg-slate-50"
                                                  }`}
                                                  onClick={() => selectPlanTemplatePlanForAllViewports(plan.planId)}
                                                >
                                                  {plan.planName}
                                                </button>
                                                <button
                                                  type="button"
                                                  className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                                  onClick={() => void openPlanTemplatePreview(planTemplateApplyTemplate, plan.planId, plan.planName)}
                                                >
                                                  预览方案
                                                </button>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ) : null}

                                    <div className="rounded-2xl border bg-slate-50 p-4">
                                      <div className="text-sm font-semibold text-slate-900">替换选项</div>
                                      <div className="mt-3 grid gap-2 text-sm text-slate-700">
                                        {[
                                          ["typography", "替换字体样式"],
                                          ["buttonStyles", "替换按钮样式"],
                                          ["galleryImages", "替换相册图片"],
                                          ["productData", "替换产品数据"],
                                          ["contactInfo", "替换联系方式"],
                                        ].map(([key, label]) => (
                                          <label key={key} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2">
                                            <input
                                              type="checkbox"
                                              checked={planTemplateReplaceOptions[key as keyof PlanTemplateReplaceOptions]}
                                              onChange={(event) =>
                                                updatePlanTemplateReplaceOption(
                                                  key as keyof PlanTemplateReplaceOptions,
                                                  event.target.checked,
                                                )
                                              }
                                            />
                                            <span>{label}</span>
                                          </label>
                                        ))}
                                      </div>
                                      <div className="mt-3 text-xs text-slate-500">商户信息不会因为应用模板而改变。</div>
                                    </div>
                                  </div>

                                  <div className="space-y-4">
                                    <div className="rounded-2xl border bg-slate-50 p-4">
                                      <div className="text-sm font-semibold text-slate-900">应用范围</div>
                                      <div className="mt-4 space-y-4">
                                        {planTemplateViewportOptions.map((viewportOption) => {
                                          const viewScope = planTemplateApplyScope[viewportOption.viewport];
                                          const selectedPlanId =
                                            viewScope.selectedPlanId ||
                                            getPlanTemplateSingleSelectionId(planTemplateApplyScope) ||
                                            viewportOption.plans[0]?.planId ||
                                            "";
                                          const selectedPlan =
                                            viewportOption.plans.find((plan) => plan.planId === selectedPlanId) ??
                                            viewportOption.plans[0] ??
                                            null;
                                          return (
                                            <div key={viewportOption.viewport} className="rounded-2xl border bg-white p-4">
                                              <div className="flex flex-wrap items-center justify-between gap-3">
                                                <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
                                                  <input
                                                    type="checkbox"
                                                    checked={viewScope.enabled}
                                                    onChange={(event) =>
                                                      updatePlanTemplateViewportEnabled(viewportOption.viewport, event.target.checked)
                                                    }
                                                  />
                                                  <span>{viewportOption.label}</span>
                                                </label>
                                                <label className="flex items-center gap-2 text-sm text-slate-700">
                                                  <input
                                                    type="checkbox"
                                                    checked={viewScope.applyBackground}
                                                    disabled={!viewScope.enabled}
                                                    onChange={(event) =>
                                                      updatePlanTemplateViewportBackground(viewportOption.viewport, event.target.checked)
                                                    }
                                                  />
                                                  <span>背景</span>
                                                </label>
                                              </div>

                                              <div className="mt-4 space-y-3">
                                                {selectedPlan ? (
                                                  <div key={`${viewportOption.viewport}-${selectedPlan.planId}`} className="space-y-3">
                                                    <div className="flex items-center justify-between gap-3">
                                                      <div className="flex items-center gap-2 text-xs text-slate-500">
                                                        <span>当前方案</span>
                                                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-900">
                                                          {selectedPlan.planName}
                                                        </span>
                                                      </div>
                                                      {((planTemplateApplyTemplate.planPreviewImageUrls ?? {})[selectedPlan.planId] ?? "").trim() ||
                                                      needsPlanTemplatePreviewRefresh(planTemplateApplyTemplate) ? (
                                                        <button
                                                          type="button"
                                                          className="rounded border bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                                                          onClick={() =>
                                                            void openPlanTemplatePreview(
                                                              planTemplateApplyTemplate,
                                                              selectedPlan.planId,
                                                              selectedPlan.planName,
                                                            )
                                                          }
                                                        >
                                                          预览方案
                                                        </button>
                                                      ) : null}
                                                    </div>
                                                    <div className="space-y-2">
                                                      <div className="text-xs font-medium text-slate-500">页面范围</div>
                                                      <div className="flex flex-wrap gap-2">
                                                        {selectedPlan.pages.map((page) => {
                                                          const selected = viewScope.selectedPageKeys.includes(page.key);
                                                          return (
                                                            <button
                                                              key={page.key}
                                                              type="button"
                                                              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                                                                selected
                                                                  ? "border-black bg-black text-white"
                                                                  : "bg-white text-slate-700 hover:bg-slate-50"
                                                              } ${viewScope.enabled ? "" : "cursor-not-allowed opacity-50"}`}
                                                              onClick={() =>
                                                                viewScope.enabled && togglePlanTemplatePageSelection(viewportOption.viewport, page.key)
                                                              }
                                                              disabled={!viewScope.enabled}
                                                            >
                                                              {page.pageName}
                                                            </button>
                                                          );
                                                        })}
                                                      </div>
                                                    </div>
                                                  </div>
                                                ) : (
                                                  <div className="rounded border border-dashed bg-slate-50 px-3 py-4 text-sm text-slate-500">
                                                    该端口暂无可应用的方案。
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4">
                                <div className="text-xs text-slate-500">一次只应用当前选中的一套方案，可按端口、页面范围和替换项控制，不会改动商户信息。</div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    className="rounded border bg-white px-4 py-2 text-sm hover:bg-slate-50"
                                    onClick={() => setPlanTemplateApplyDialog(null)}
                                  >
                                    取消
                                  </button>
                                  <button
                                    type="button"
                                    className="rounded border border-slate-300 bg-white px-4 py-2 text-sm text-slate-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                                    onClick={() =>
                                      planTemplateTargetSite &&
                                      void applyPlanTemplateToSite(
                                        planTemplateApplyTemplate,
                                        planTemplateTargetSite,
                                        "draft",
                                        planTemplateApplyScope,
                                        planTemplateReplaceOptions,
                                      )
                                    }
                                    disabled={!planTemplateTargetSite || !hasPlanTemplateApplySelection(planTemplateApplyScope) || applyingPlanTemplateKey === `${planTemplateApplyTemplate.id}:draft`}
                                  >
                                    {applyingPlanTemplateKey === `${planTemplateApplyTemplate.id}:draft` ? "应用中..." : "应用到草稿"}
                                  </button>
                                  <button
                                    type="button"
                                    className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                                    onClick={() =>
                                      planTemplateTargetSite &&
                                      void applyPlanTemplateToSite(
                                        planTemplateApplyTemplate,
                                        planTemplateTargetSite,
                                        "publish",
                                        planTemplateApplyScope,
                                        planTemplateReplaceOptions,
                                      )
                                    }
                                    disabled={!planTemplateTargetSite || !hasPlanTemplateApplySelection(planTemplateApplyScope) || applyingPlanTemplateKey === `${planTemplateApplyTemplate.id}:publish`}
                                  >
                                    {applyingPlanTemplateKey === `${planTemplateApplyTemplate.id}:publish` ? "发布中..." : "直接发布"}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : null}

                      {planTemplateCoverPreview
                        ? renderTopMostOverlay(
                            <>
                              <button
                                type="button"
                                className="fixed inset-0 z-[2147483600] bg-black/65"
                                onClick={() => setPlanTemplateCoverPreview(null)}
                                aria-label="关闭模板封面预览"
                              />
                              <div className="fixed inset-0 z-[2147483601] flex items-center justify-center p-4">
                                <div className="max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-2xl border bg-white shadow-2xl">
                                  <div className="flex items-center justify-between border-b px-5 py-4">
                                    <div className="text-base font-semibold text-slate-900">{planTemplateCoverPreview.name}</div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                        onClick={() =>
                                          setPlanTemplateCoverPreviewScale((current) => Math.max(0.5, Number((current - 0.25).toFixed(2))))
                                        }
                                      >
                                        缩小
                                      </button>
                                      <button
                                        type="button"
                                        className="min-w-[72px] rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                        onClick={() => setPlanTemplateCoverPreviewScale(1)}
                                      >
                                        {Math.round(planTemplateCoverPreviewScale * 100)}%
                                      </button>
                                      <button
                                        type="button"
                                        className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                        onClick={() =>
                                          setPlanTemplateCoverPreviewScale((current) => Math.min(3, Number((current + 0.25).toFixed(2))))
                                        }
                                      >
                                        放大
                                      </button>
                                      <button
                                        type="button"
                                        className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                                        onClick={() => setPlanTemplateCoverPreview(null)}
                                      >
                                        关闭
                                      </button>
                                    </div>
                                  </div>
                                  <div className="max-h-[78vh] overflow-auto bg-black p-4">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={planTemplateCoverPreview.url}
                                      alt={planTemplateCoverPreview.name}
                                      className="mx-auto h-auto max-w-none rounded-xl object-contain"
                                      style={{ width: `${Math.round(planTemplateCoverPreviewScale * 100)}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            </>,
                          )
                        : null}
                    </>
                  ) : null}
                </div>
              </section>
            ) : null}

                {merchantPanelOpen ? (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-[120] bg-black/40"
                        onClick={() => setMerchantPanelOpen(false)}
                        aria-label="关闭弹窗"
                      />
                      <div className="fixed inset-0 z-[121] flex items-center justify-center p-4">
                        <div className="max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-lg border bg-white p-4 shadow-2xl">
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold">用户详情 / 配置</h2>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          className={`rounded border px-2 py-1 ${userPanelMode === "detail" ? "bg-black text-white" : "bg-white"}`}
                          onClick={() => setUserPanelMode("detail")}
                        >
                          详情
                        </button>
                        <button
                          className={`rounded border px-2 py-1 ${userPanelMode === "config" ? "bg-black text-white" : "bg-white"} ${selectedMerchantRow?.hasSite ? "" : "opacity-40"}`}
                          onClick={() => {
                            const localSite = ensureSelectedMerchantConfigSite();
                            if (!localSite) return;
                            hydrateMerchantConfigDraft(localSite);
                            setMerchantConfigSaveMessage(null);
                            setUserPanelMode("config");
                          }}
                          disabled={!selectedMerchantRow?.hasSite}
                        >
                          配置
                        </button>
                        <button
                          className={`rounded border px-2 py-1 ${userPanelMode === "history" ? "bg-black text-white" : "bg-white"} ${selectedMerchantRow?.hasSite ? "" : "opacity-40"}`}
                          onClick={() => {
                            const localSite = ensureSelectedMerchantConfigSite();
                            if (!localSite) return;
                            setUserPanelMode("history");
                          }}
                          disabled={!selectedMerchantRow?.hasSite}
                        >
                          配置历史
                        </button>
                        <button
                          className={`rounded border px-2 py-1 ${userPanelMode === "backup" ? "bg-black text-white" : "bg-white"} ${selectedMerchantRow?.hasSite ? "" : "opacity-40"}`}
                          onClick={() => {
                            if (!selectedMerchantRow?.hasSite) return;
                            setUserPanelMode("backup");
                          }}
                          disabled={!selectedMerchantRow?.hasSite}
                        >
                          备份恢复
                        </button>
                        <button
                          className="rounded border px-2 py-1"
                          onClick={() => setMerchantPanelOpen(false)}
                        >
                          关闭
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 max-h-[calc(92vh-80px)] overflow-y-auto pr-1">
                    {selectedMerchantRow ? (
                      <>
                        {userPanelMode === "detail" ? (
                          <div className="space-y-2 text-xs">
                            <div className="rounded border bg-slate-50 px-3 py-2">
                              <div className="text-slate-500">账号</div>
                              <div className="font-medium text-slate-900" data-no-translate="1" translate="no">{selectedMerchantRow.loginAccount || "-"}</div>
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                className="rounded border border-rose-200 bg-white px-3 py-2 text-rose-600 hover:bg-rose-50"
                                onClick={() => openAccountDeleteDialog(buildAccountDeleteTargetFromMerchantRow(selectedMerchantRow))}
                              >
                                删除账号
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span>注册邮箱验证</span><AccountEmailVerificationStatus account={selectedMerchantRow.backendAccount}/>
                              <VerifyAccountEmailButton account={selectedMerchantRow.backendAccount} busy={Boolean(accountEmailVerificationSubmittingId)} pending={accountEmailVerificationSubmittingId === selectedMerchantRow.backendAccount?.authUserId}
                                onVerify={() => void verifyAccountEmailAction(selectedMerchantRow.backendAccount)}/>
                            </div>
                            {!selectedMerchantRow.hasSite ? (
                              <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800">
                                该账号已注册并已进入后端商户数据，但还没有创建站点，所以不会出现在原有站点列表逻辑里。
                              </div>
                            ) : !selectedMerchantRow.hasLocalSite ? (
                              <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800">
                                该商户资料已经同步到超级后台，但当前浏览器里还没有本地配置镜像；点击配置、配置历史、暂停/开启服务或方案模板时会自动补建本地配置。
                              </div>
                            ) : null}
                            <div className="grid grid-cols-2 gap-2">
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">ID</div>
                                <div className="font-medium">{selectedMerchantRow.merchantId || "-"}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">名称</div>
                                <div className="font-medium" data-no-translate="1" translate="no">{selectedMerchantRow.merchantName}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">域名</div>
                                <div className="truncate font-medium">{selectedMerchantDisplaySite?.domain || "-"}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">行业</div>
                                <div>{selectedMerchantRow.industry}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">国家 / 省 / 城市</div>
                                <div>
                                  {(selectedMerchantDisplaySite?.location.country || "-")} / {(selectedMerchantDisplaySite?.location.province || "-")} / {(selectedMerchantDisplaySite?.location.city || "-")}
                                </div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">地址</div>
                                <div>{selectedMerchantDisplaySite?.contactAddress || "-"}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">联系人</div>
                                <div data-no-translate="1" translate="no">{selectedMerchantDisplaySite?.contactName || "-"}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">电话</div>
                                <div>{selectedMerchantDisplaySite?.contactPhone || "-"}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">邮箱</div>
                                <div>{selectedMerchantDisplaySite?.contactEmail || selectedMerchantRow.userEmail || "-"}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">体积</div>
                                <div>{formatOptionalBytes(selectedMerchantRow.sizeBytes, selectedMerchantRow.sizeKnown)}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">历史网站访问量（今日按马德里时区；7／30 日为滚动范围）</div>
                                <div>
                                  {selectedMerchantRow.visitsKnown
                                    ? `今日 ${selectedMerchantRow.visits.today} / 7日 ${selectedMerchantRow.visits.day7} / 30日 ${selectedMerchantRow.visits.day30} / 总 ${selectedMerchantRow.visits.total}`
                                    : "-"}
                                </div>
                                {/^\d{8}$/.test(selectedMerchantRow.merchantId) && <button type="button" className="mt-2 rounded border border-blue-200 bg-blue-50 px-3 py-1 text-blue-800" onClick={() => setTrafficPanelSiteId(trafficPanelSiteId === selectedMerchantRow.merchantId ? "" : selectedMerchantRow.merchantId)}>
                                  {trafficPanelSiteId === selectedMerchantRow.merchantId ? "收起访问分析" : "访问分析"}
                                </button>}
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">注册时间</div>
                                <div>{fmt(selectedMerchantRow.registerAt)}</div>
                              </div>
                              <div className="rounded border px-3 py-2">
                                <div className="text-slate-500">到期时间</div>
                                <div>{fmt(selectedMerchantRow.expireAt)}</div>
                              </div>
                            </div>
                            {trafficPanelSiteId === selectedMerchantRow.merchantId && <AccountTrafficPanel key={selectedMerchantRow.merchantId} siteId={selectedMerchantRow.merchantId} />}
                          </div>
                        ) : !selectedMerchantSite ? (
                          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            {selectedMerchantRow.hasSite
                              ? "正在初始化该商户的本地配置，请稍后再试一次；如果这是新商户，系统会自动把超级后台资料补成本地可编辑站点。"
                              : "该账号尚未创建站点，当前没有可配置的站点参数。先为它建站后，才能配置前台、域名、服务状态和发布内容。"}
                          </div>
                        ) : userPanelMode === "history" ? (
                          merchantConfigHistoryContent
                        ) : userPanelMode === "backup" ? (
                          merchantConfigBackupContent
                        ) : (
                          <div className="space-y-3 text-xs">
                              <div className="rounded border bg-slate-50 px-3 py-2 text-slate-600">
                                配置对象：<span data-no-translate="1" translate="no">{selectedMerchantRow.loginAccount || "-"}</span>
                              </div>
                              <div className="grid gap-2 md:grid-cols-2">
                              <label className="space-y-1">
                                <div className="text-slate-500">到期时间</div>
                                <input
                                  className="w-full rounded border px-2 py-1.5"
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="off"
                                  placeholder="YYYY-MM-DD"
                                  value={configExpireDate}
                                  onChange={(e) => setConfigExpireDate(e.target.value)}
                                />
                              </label>
                              <label className="space-y-1">
                                <div className="text-slate-500">发布体积限制(MB)</div>
                                <input className="w-full rounded border px-2 py-1.5" value={configPublishLimitMb} onChange={(e) => setConfigPublishLimitMb(e.target.value)} />
                              </label>
                              <label className="space-y-1">
                                <div className="text-slate-500">方案数量上限</div>
                                <input className="w-full rounded border px-2 py-1.5" value={configPlanLimit} onChange={(e) => setConfigPlanLimit(e.target.value)} />
                              </label>
                              <label className="space-y-1">
                                <div className="text-slate-500">页面上限数量</div>
                                <input className="w-full rounded border px-2 py-1.5" value={configPageLimit} onChange={(e) => setConfigPageLimit(e.target.value)} />
                              </label>
                            </div>
                            <div className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-3">
                              <div className="mb-3 text-sm font-semibold text-slate-900">名片权限</div>
                              <div className="grid gap-3 md:grid-cols-2">
                                <label className="space-y-1">
                                  <div className="text-slate-500">名片夹数量上限</div>
                                  <input className="w-full rounded border bg-white px-2 py-1.5" value={configBusinessCardLimit} onChange={(e) => setConfigBusinessCardLimit(e.target.value)} />
                                </label>
                                <label className="flex items-center gap-2 rounded border bg-white px-3 py-2">
                                  <input
                                    type="checkbox"
                                    checked={configAllowBusinessCardLinkMode}
                                    onChange={(e) => setConfigAllowBusinessCardLinkMode(e.target.checked)}
                                  />
                                  链接模式名片
                                </label>
                                <label className="flex items-center gap-2 rounded border bg-white px-3 py-2">
                                  <input
                                    type="checkbox"
                                    checked={configAllowBusinessCardIntroVideo}
                                    onChange={(e) => setConfigAllowBusinessCardIntroVideo(e.target.checked)}
                                  />
                                  开场视频
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">开场视频成品上限(MB)</div>
                                  <input
                                    className="w-full rounded border bg-white px-2 py-1.5"
                                    value={configBusinessCardIntroVideoLimitMb}
                                    onChange={(e) => setConfigBusinessCardIntroVideoLimitMb(e.target.value)}
                                  />
                                </label>
                                <label className="flex items-center gap-2 rounded border bg-white px-3 py-2">
                                  <input
                                    type="checkbox"
                                    checked={configAllowBookingEmailPrefill}
                                    onChange={(e) => setConfigAllowBookingEmailPrefill(e.target.checked)}
                                  />
                                  邮件自动带入预约信息
                                </label>
                                <label className={`flex items-center gap-2 rounded border bg-white px-3 py-2 ${configAllowBookingBlock ? "" : "opacity-50"}`}>
                                  <input
                                    type="checkbox"
                                    checked={configAllowBookingBlock && configAllowBookingAutoEmail}
                                    onChange={(e) => setConfigAllowBookingAutoEmail(e.target.checked)}
                                    disabled={!configAllowBookingBlock}
                                  />
                                  自动预约邮件
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">名片背景图上限(KB)</div>
                                  <input
                                    className="w-full rounded border bg-white px-2 py-1.5"
                                    value={configBusinessCardBackgroundImageLimitKb}
                                    onChange={(e) => setConfigBusinessCardBackgroundImageLimitKb(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">联系卡展示图上限(KB)</div>
                                  <input
                                    className="w-full rounded border bg-white px-2 py-1.5"
                                    value={configBusinessCardContactImageLimitKb}
                                    onChange={(e) => setConfigBusinessCardContactImageLimitKb(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">导出名片图片上限(KB)</div>
                                  <input
                                    className="w-full rounded border bg-white px-2 py-1.5"
                                    value={configBusinessCardExportImageLimitKb}
                                    onChange={(e) => setConfigBusinessCardExportImageLimitKb(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">通用区块图片上限(KB)</div>
                                  <input
                                    className="w-full rounded border bg-white px-2 py-1.5"
                                    value={configCommonBlockImageLimitKb}
                                    onChange={(e) => setConfigCommonBlockImageLimitKb(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">相册区块图片上限(KB)</div>
                                  <input
                                    className="w-full rounded border bg-white px-2 py-1.5"
                                    value={configGalleryBlockImageLimitKb}
                                    onChange={(e) => setConfigGalleryBlockImageLimitKb(e.target.value)}
                                  />
                                </label>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input type="checkbox" checked={configAllowInsertBackground} onChange={(e) => setConfigAllowInsertBackground(e.target.checked)} />
                                插入背景
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input type="checkbox" checked={configAllowThemeEffects} onChange={(e) => setConfigAllowThemeEffects(e.target.checked)} />
                                主题效果
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input type="checkbox" checked={configAllowButtonBlock} onChange={(e) => setConfigAllowButtonBlock(e.target.checked)} />
                                按钮区块
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input type="checkbox" checked={configAllowGalleryBlock} onChange={(e) => setConfigAllowGalleryBlock(e.target.checked)} />
                                相册区块
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input type="checkbox" checked={configAllowMusicBlock} onChange={(e) => setConfigAllowMusicBlock(e.target.checked)} />
                                音乐区块
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input
                                  type="checkbox"
                                  checked={configAllowProductBlock}
                                  onChange={(e) => {
                                    const nextChecked = e.target.checked;
                                    setConfigAllowProductBlock(nextChecked);
                                    if (!nextChecked) {
                                      setConfigAllowOrderManagement(false);
                                    }
                                  }}
                                />
                                产品区块
                              </label>
                              <label className={`flex items-center gap-2 rounded border px-2 py-1.5 ${configAllowProductBlock ? "" : "opacity-50"}`}>
                                <input
                                  type="checkbox"
                                  checked={configAllowProductBlock && configAllowOrderManagement}
                                  onChange={(e) => setConfigAllowOrderManagement(e.target.checked)}
                                  disabled={!configAllowProductBlock}
                                />
                                订单管理
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input
                                  type="checkbox"
                                  checked={configAllowEnterpriseManagement}
                                  onChange={(e) => { setConfigAllowEnterpriseManagement(e.target.checked); if (!e.target.checked) setConfigAllowEmployeeAttendance(false); }}
                                />
                                企业管理
                              </label>
                              <label className={`flex items-start gap-2 rounded border px-2 py-1.5 ${configAllowEnterpriseManagement ? "" : "opacity-50"}`}>
                                <input type="checkbox" className="mt-1" checked={configAllowEnterpriseManagement && configAllowEmployeeAttendance}
                                  disabled={!configAllowEnterpriseManagement} onChange={(e) => setConfigAllowEmployeeAttendance(e.target.checked)} />
                                <span>员工考勤<span className="mt-1 block text-xs leading-5 text-slate-500">默认关闭，需先启用企业管理。仅关闭本项时，停止新上班、开始休息和配置修改，保留读取及已有班次收尾；企业管理、账号和角色权限仍须有效。开通后还需配置地点、人员及员工权限。</span></span>
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input
                                  type="checkbox"
                                  checked={configAllowCouponModule}
                                  onChange={(e) => {
                                    const nextChecked = e.target.checked;
                                    setConfigAllowCouponModule(nextChecked);
                                    if (!nextChecked) {
                                      setConfigAllowCouponBlock(false);
                                    }
                                  }}
                                />
                                优惠券模块
                              </label>
                              <label className={`flex items-center gap-2 rounded border px-2 py-1.5 ${configAllowCouponModule ? "" : "opacity-50"}`}>
                                <input
                                  type="checkbox"
                                  checked={configAllowCouponModule && configAllowCouponBlock}
                                  onChange={(e) => setConfigAllowCouponBlock(e.target.checked)}
                                  disabled={!configAllowCouponModule}
                                />
                                优惠券区块
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input
                                  type="checkbox"
                                  checked={configAllowMembershipManagement}
                                  onChange={(e) => {
                                    const nextChecked = e.target.checked;
                                    setConfigAllowMembershipManagement(nextChecked);
                                    if (!nextChecked) {
                                      setConfigAllowPointsRedemption(false);
                                    }
                                  }}
                                />
                                会员管理
                              </label>
                              <label className={`flex items-center gap-2 rounded border px-2 py-1.5 ${configAllowMembershipManagement ? "" : "opacity-50"}`}>
                                <input
                                  type="checkbox"
                                  checked={configAllowMembershipManagement && configAllowPointsRedemption}
                                  onChange={(e) => setConfigAllowPointsRedemption(e.target.checked)}
                                  disabled={!configAllowMembershipManagement}
                                />
                                积分兑换
                              </label>
                              <label className="flex items-center gap-2 rounded border px-2 py-1.5">
                                <input
                                  type="checkbox"
                                  checked={configAllowBookingBlock}
                                  onChange={(e) => {
                                    const nextChecked = e.target.checked;
                                    setConfigAllowBookingBlock(nextChecked);
                                    if (!nextChecked) {
                                      setConfigAllowBookingAutoEmail(false);
                                    }
                                  }}
                                />
                                预约区块
                              </label>
                            </div>
                            <div className="rounded border p-2">
                              <div className="mb-2 text-slate-500">商户框图片上传</div>
                              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                                <div className="space-y-2">
                                  <input type="file" accept="image/*" onChange={handleMerchantCardImageUpload} />
                                  <div className="grid gap-2 md:grid-cols-2">
                                    <label className="space-y-1 md:col-span-2">
                                      <div className="flex items-center justify-between text-slate-500">
                                        <span>图片透明度</span>
                                        <span>{Math.round(configMerchantCardImageOpacity * 100)}%</span>
                                      </div>
                                      <input
                                        className="w-full"
                                        type="range"
                                        min={0}
                                        max={100}
                                        step={1}
                                        value={Math.round(configMerchantCardImageOpacity * 100)}
                                        onChange={(e) => setConfigMerchantCardImageOpacity(Math.max(0, Math.min(1, Number(e.target.value) / 100)))}
                                      />
                                    </label>
                                    <label className="space-y-1">
                                      <div className="text-slate-500">预览宽度</div>
                                      <input
                                        className="w-full rounded border px-2 py-1.5"
                                        value={configCardPreviewWidth}
                                        onChange={(e) => setConfigCardPreviewWidth(e.target.value)}
                                      />
                                    </label>
                                    <label className="space-y-1">
                                      <div className="text-slate-500">预览高度</div>
                                      <input
                                        className="w-full rounded border px-2 py-1.5"
                                        value={configCardPreviewHeight}
                                        onChange={(e) => setConfigCardPreviewHeight(e.target.value)}
                                      />
                                    </label>
                                  </div>
                                  <div className="text-[11px] text-slate-400">宽度范围 160-640，高度范围 30-420。</div>
                                  {configMerchantCardImage ? (
                                    <button className="rounded border px-2 py-1" onClick={() => setConfigMerchantCardImage("")}>
                                      恢复默认样式
                                    </button>
                                  ) : (
                                    <div className="text-slate-400">未上传时使用超级后台默认商户框样式</div>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <div className="text-xs text-slate-500">右侧预览</div>
                                  <div
                                    className="relative overflow-hidden rounded-lg border p-3"
                                    style={{
                                      width: `${previewCardWidth}px`,
                                      height: `${previewCardHeight}px`,
                                      color: "#0f172a",
                                      borderColor: "#334155",
                                      backgroundColor: "#f8fafc",
                                    }}
                                  >
                                    {configMerchantCardImage ? (
                                      <div
                                        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
                                        style={{
                                          backgroundImage: `url(${configMerchantCardImage})`,
                                          opacity: previewMerchantCardImageOpacity,
                                        }}
                                      />
                                    ) : null}
                                    <div className="relative h-full min-w-0">
                                      <div
                                        className={`${previewMerchantCardTextBoxClass} text-base font-semibold text-slate-900`}
                                        style={{
                                          left: `${previewMerchantNameTextPosition.x}px`,
                                          top: `${previewMerchantNameTextPosition.y}px`,
                                          position: "absolute",
                                          ...previewMerchantNameTextStyle,
                                        }}
                                      >
                                        <span className="truncate" data-no-translate="1" translate="no">{selectedMerchantRow.merchantName}</span>
                                      </div>
                                      <div
                                        className={`${previewMerchantCardTextBoxClass} text-xs text-slate-500`}
                                        style={{
                                          left: `${previewMerchantIndustryTextPosition.x}px`,
                                          top: `${previewMerchantIndustryTextPosition.y}px`,
                                          position: "absolute",
                                          ...previewMerchantIndustryTextStyle,
                                        }}
                                      >
                                        <span className="truncate">{selectedMerchantRow.industry || "行业"}</span>
                                      </div>
                                      <div
                                        className={`${previewMerchantCardTextBoxClass} text-xs text-slate-500`}
                                        style={{
                                          left: `${previewMerchantDomainTextPosition.x}px`,
                                          top: `${previewMerchantDomainTextPosition.y}px`,
                                          position: "absolute",
                                          ...previewMerchantDomainTextStyle,
                                        }}
                                      >
                                        <span className="truncate">{selectedMerchantSite?.domain || "域名"}</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="space-y-2 rounded border p-2">
                              <div className="text-slate-500">排序（留空即使用默认规则）</div>
                              <div className="grid gap-2 md:grid-cols-2">
                                <label className="space-y-1">
                                  <div>推荐-国家</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    type="number"
                                    min={1}
                                    step={1}
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    value={configRecommendedCountryRank}
                                    onChange={(e) => setConfigRecommendedCountryRank(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div>推荐-省</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    type="number"
                                    min={1}
                                    step={1}
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    value={configRecommendedProvinceRank}
                                    onChange={(e) => setConfigRecommendedProvinceRank(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div>推荐-城市</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    type="number"
                                    min={1}
                                    step={1}
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    value={configRecommendedCityRank}
                                    onChange={(e) => setConfigRecommendedCityRank(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div>行业-国家</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    type="number"
                                    min={1}
                                    step={1}
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    value={configIndustryCountryRank}
                                    onChange={(e) => setConfigIndustryCountryRank(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div>行业-省</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    type="number"
                                    min={1}
                                    step={1}
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    value={configIndustryProvinceRank}
                                    onChange={(e) => setConfigIndustryProvinceRank(e.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div>行业-城市</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    type="number"
                                    min={1}
                                    step={1}
                                    inputMode="numeric"
                                    autoComplete="new-password"
                                    autoCorrect="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    value={configIndustryCityRank}
                                    onChange={(e) => setConfigIndustryCityRank(e.target.value)}
                                  />
                                </label>
                              </div>
                              <div className="rounded border bg-slate-50 p-2 text-[11px] text-slate-600">
                                <div className="font-medium text-slate-700">
                                  排序预览（前10）
                                </div>
                                <div className="mt-1">
                                  当前按 <span className="font-medium">{selectedSortPreviewLevelLabel}</span> 层级生效，
                                  同排名回退到默认规则（{merchantDefaultSortRule}）。
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] text-slate-500">筛选范围</span>
                                  {(["all", "country", "province", "city"] as const).map((filter) => {
                                    const disabled =
                                      (filter === "country" && !canFilterByCountry) ||
                                      (filter === "province" && !canFilterByProvince) ||
                                      (filter === "city" && !canFilterByCity);
                                    const active = sortPreviewFilter === filter;
                                    return (
                                      <button
                                        key={`sort-filter-${filter}`}
                                        type="button"
                                        className={`rounded border px-2 py-0.5 text-[11px] transition ${
                                          active
                                            ? "border-slate-900 bg-slate-900 text-white"
                                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                                        } disabled:cursor-not-allowed disabled:opacity-40`}
                                        disabled={disabled}
                                        onClick={() => setSortPreviewFilter(filter)}
                                      >
                                        {SORT_PREVIEW_FILTER_LABELS[filter]}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="mt-1 text-[11px] text-slate-500">
                                  当前筛选：<span className="font-medium">{activeSortPreviewFilterLabel}</span> |
                                  商户位置：{selectedSortPreviewLocation.country}/{selectedSortPreviewLocation.province}/{selectedSortPreviewLocation.city}
                                </div>
                                <div className="mt-2 grid gap-2 md:grid-cols-2">
                                  <div className="rounded border bg-white p-2">
                                    <div className="mb-1 font-medium text-slate-700">
                                      推荐排序（当前商户名次：{recommendedSortPreview.selectedRank > 0 ? `#${recommendedSortPreview.selectedRank}` : "-"}）
                                    </div>
                                    <div className="mb-1 text-[11px] text-slate-500">候选商户：{recommendedSortPreview.totalCount}</div>
                                    <div className="space-y-1">
                                      {recommendedSortPreview.top10.map((site, idx) => {
                                        const selected = selectedMerchantSite?.id === site.id;
                                        return (
                                          <div key={`recommended-${site.id}`} className={`flex items-center justify-between rounded border px-2 py-1 ${selected ? "border-blue-300 bg-blue-50" : "border-slate-200"}`}>
                                            <span className="truncate">
                                              #{idx + 1} {getSiteDisplayName(site)}
                                            </span>
                                            {selected ? <span className="text-[10px] text-blue-600">当前商户</span> : null}
                                          </div>
                                        );
                                      })}
                                      {recommendedSortPreview.top10.length === 0 ? (
                                        <div className="text-slate-400">暂无可预览商户</div>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="rounded border bg-white p-2">
                                    <div className="mb-1 font-medium text-slate-700">
                                      行业排序（{industrySortPreview.industryLabel}，当前商户名次：{industrySortPreview.selectedRank > 0 ? `#${industrySortPreview.selectedRank}` : "-"}）
                                    </div>
                                    <div className="mb-1 text-[11px] text-slate-500">候选商户：{industrySortPreview.totalCount}</div>
                                    <div className="space-y-1">
                                      {industrySortPreview.top10.map((site, idx) => {
                                        const selected = selectedMerchantSite?.id === site.id;
                                        return (
                                          <div key={`industry-${site.id}`} className={`flex items-center justify-between rounded border px-2 py-1 ${selected ? "border-blue-300 bg-blue-50" : "border-slate-200"}`}>
                                            <span className="truncate">
                                              #{idx + 1} {getSiteDisplayName(site)}
                                            </span>
                                            {selected ? <span className="text-[10px] text-blue-600">当前商户</span> : null}
                                          </div>
                                        );
                                      })}
                                      {industrySortPreview.top10.length === 0 ? (
                                        <div className="text-slate-400">暂无可预览商户</div>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                            {merchantConfigSaveMessage ? (
                              <div
                                className={`rounded border px-3 py-2 text-xs ${
                                  merchantConfigSaveMessage.kind === "error"
                                    ? "border-rose-200 bg-rose-50 text-rose-700"
                                    : merchantConfigSaveMessage.kind === "success"
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "border-blue-200 bg-blue-50 text-blue-700"
                                }`}
                              >
                                {merchantConfigSaveMessage.text}
                              </div>
                            ) : null}
                            <button
                              type="button"
                              className="w-full rounded border bg-black px-3 py-2 text-sm text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                              onClick={saveMerchantConfigAction}
                              disabled={merchantConfigSubmitting}
                            >
                              {merchantConfigSubmitting ? "保存中..." : "保存配置"}
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-sm text-slate-500">暂无用户</div>
                    )}
                    </div>
                        </div>
                      </div>
                    </>
                  ) : null}
              </>
            ) : null}

            {activeMenu === "support_messages" ? (
              isMobileSupportOnlyMode ? (
                <section className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_48%,#f8fafc_100%)]">
                  {showMobileSupportThread ? (
                    <div
                      className="flex min-h-0 flex-1 flex-col overflow-hidden"
                      onTouchStart={handleSupportMobileThreadTouchStart}
                      onTouchEnd={handleSupportMobileThreadTouchEnd}
                      onTouchCancel={() => {
                        supportMobileSwipeStartRef.current = null;
                      }}
                    >
                      <div className="shrink-0 border-b border-slate-200/80 bg-white/90 px-3 pb-3 pt-[calc(env(safe-area-inset-top)+0.55rem)] shadow-[0_8px_30px_rgba(15,23,42,0.06)] backdrop-blur">
                        <div className="flex items-start gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <button
                              type="button"
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 hover:bg-slate-100"
                              onClick={closeMobileSupportThread}
                              aria-label="返回会话列表"
                            >
                              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
                                <path
                                  d="M19 12H7M12 7l-5 5 5 5"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="square"
                                  strokeLinejoin="miter"
                                />
                              </svg>
                            </button>
                            <button
                              type="button"
                              className="shrink-0 rounded-2xl shadow-sm transition hover:scale-[1.02]"
                              onClick={() => setSupportMerchantInfoSheetOpen(true)}
                              aria-label="查看账号信息"
                            >
                              <SupportAvatarBadge
                                label={getSupportAvatarLabel(selectedSupportDisplayLabel, selectedSupportAccountType === "personal" ? "个" : "商")}
                                imageUrl={selectedSupportAvatarImageUrl}
                                imageAlt={selectedSupportDisplayLabel}
                                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white"
                                labelClassName="text-sm font-semibold"
                              />
                            </button>
                            <div className="min-w-0">
                              <div className="truncate text-[15px] font-semibold text-slate-900" data-no-translate="1" translate="no">{selectedSupportDisplayLabel}</div>
                              <div className="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-500">
                                {selectedSupportMerchantMeta.length ? selectedSupportMerchantMeta.map((part, index) => (
                                  <span key={index}>{index ? " · " : null}{part}</span>
                                )) : "会话留言与回复"}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                      {supportThreadsError ? (
                        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-600">{supportThreadsError}</div>
                      ) : null}
                      <div ref={supportMessagesViewportRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
                        {selectedSupportThread && selectedSupportThread.messages.length > 0 ? (
                          <div className="space-y-3">
                            {selectedSupportThread.messages.map((message, index) => {
                              const previousMessage = index > 0 ? selectedSupportThread.messages[index - 1] : null;
                              const showDateDivider =
                                !previousMessage || !isSameSupportCalendarDay(previousMessage.createdAt, message.createdAt);
                              const isMerchantMessage = message.sender === "merchant";
                              const hasAttachment = Boolean(parseSupportMessageAttachmentPreview(message.text));
                              return (
                                <div key={message.id} className="space-y-3">
                                  {showDateDivider ? (
                                    <div className="flex justify-center">
                                      <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] text-slate-500 shadow-sm">
                                        {formatSupportThreadDateLabel(message.createdAt)}
                                      </span>
                                    </div>
                                  ) : null}
                                  <div className={`flex ${isMerchantMessage ? "justify-start" : "justify-end"}`}>
                                    <div
                                      className={`max-w-[84%] min-w-0 rounded-[24px] shadow-[0_10px_24px_rgba(15,23,42,0.08)] ${
                                        hasAttachment
                                          ? "border border-transparent bg-transparent px-0 py-0"
                                          : isMerchantMessage
                                            ? "border border-slate-200 bg-white px-4 py-3 text-slate-900"
                                            : "bg-slate-900 px-4 py-3 text-white"
                                      }`}
                                    >
                                      <SupportMessageContent
                                        value={message.text}
                                        isSelf={!isMerchantMessage}
                                        onImageActivate={handleSupportMessageImageActivate}
                                      />
                                      <div
                                        className={`mt-2 text-right text-[10px] ${
                                          isMerchantMessage ? "text-slate-400" : "text-white/70"
                                        }`}
                                      >
                                        {formatSupportClockTime(message.createdAt)}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="rounded-[28px] border border-dashed border-slate-300 bg-white/90 px-5 py-8 text-center shadow-sm">
                            <div className="text-sm font-medium text-slate-900">还没有留言记录</div>
                            <div className="mt-2 text-xs leading-6 text-slate-500">
                              你可以直接在下方发第一条消息，对方会在会话中看到。
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="border-t border-slate-200/80 bg-white/95 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 shadow-[0_-8px_30px_rgba(15,23,42,0.06)] backdrop-blur">
                        <div className="rounded-[28px] border border-slate-200 bg-white p-2 shadow-sm">
                          <textarea
                            ref={supportReplyInputRef}
                            className="h-24 w-full resize-none bg-transparent px-3 py-2 text-base outline-none transition placeholder:text-slate-400"
                            placeholder="输入回复内容，Enter 发送，Ctrl+Enter 换行"
                            value={supportReplyDraft}
                            onChange={(event) => setSupportReplyDraft(event.target.value)}
                            enterKeyHint="send"
                            onKeyDown={event=>handleChatComposerKeyDown(event,{value:supportReplyDraft,onChange:setSupportReplyDraft,onSend:sendSupportReplyAction,disabled:supportSending})}
                            disabled={supportSending}
                          />
                          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-2 pb-1 pt-2">
                            <div className="text-[11px] leading-5 text-slate-500">消息会同步到对方的会话窗口。</div>
                            <button
                              type="button"
                              className="shrink-0 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              onClick={() => void sendSupportReplyAction()}
                              disabled={supportSending || !supportReplyDraft.trim()}
                            >
                              {supportSending ? "发送中..." : "发送"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                      <div className="shrink-0 border-b border-slate-200/80 bg-white/90 px-4 pb-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] shadow-[0_8px_30px_rgba(15,23,42,0.06)] backdrop-blur">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white shadow-sm">
                            会话
                          </div>
                          <button
                            type="button"
                            className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm hover:bg-slate-50"
                            onClick={() => void loadSupportThreadsAction()}
                            disabled={supportThreadsLoading}
                          >
                            {supportThreadsLoading ? "刷新中" : "刷新"}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="text-[15px] font-semibold text-slate-900">聊天列表</div>
                            <div className="mt-1 text-xs text-slate-500">{mobileSupportListSummary}</div>
                          </div>
                        </div>
                        <label className="mt-4 block">
                          <div className="flex items-center gap-3 rounded-[24px] border border-slate-200 bg-white px-4 py-3 shadow-sm">
                            <span className="shrink-0 text-sm text-slate-400">搜索</span>
                            <input
                              type="text"
                              className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
                              placeholder="邮箱 / ID / 账号 / 名称"
                              value={supportMerchantKeyword}
                              onChange={(event) => setSupportMerchantKeyword(event.target.value)}
                            />
                          </div>
                        </label>
                        {supportThreadsError ? <div className="mt-3 text-sm text-rose-600">{supportThreadsError}</div> : null}
                        {backendMerchantAccountsError ? (
                          <div className="mt-3 text-sm text-amber-600">
                            账号列表加载失败，当前先展示已有会话。{describeBackendMerchantAccountsError(backendMerchantAccountsError)}
                          </div>
                        ) : null}
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
                        {supportListRows.length > 0 ? (
                          <div className="space-y-2.5">
                            {supportListRows.map(({ row, selectionKey, thread, lastMessage }) => {
                              const displayLabel = row.merchantName || thread?.merchantName || row.merchantId || thread?.merchantId || selectionKey;
                              const accountTypeLabel = row.backendAccount?.accountType === "personal" ? "个人用户" : "商户";
                              const avatarFallback = accountTypeLabel === "个人用户" ? "个" : "商";
                              const avatarImageUrl = resolveSupportRowAvatarImageUrl(row);
                              const accountIdentifiers = [
                                row.backendAccount?.loginId || row.backendAccount?.username || "",
                                row.userEmail || row.loginAccount || thread?.merchantEmail || "",
                              ]
                                .filter(Boolean)
                                .join(" | ");
                              const hasUnread = Boolean(thread && supportUnreadMerchantIds.has(thread.merchantId));
                              const active = selectedSupportListRow?.selectionKey === selectionKey;
                              return (
                                <button
                                  key={selectionKey}
                                  type="button"
                                  className={`w-full rounded-[26px] border px-3 py-3.5 text-left shadow-[0_10px_24px_rgba(15,23,42,0.06)] transition ${
                                    active
                                      ? "border-slate-900 bg-white"
                                      : "border-slate-200 bg-white/90 hover:bg-white"
                                  }`}
                                  onClick={() => {
                                    setSupportSelectedMerchantId(selectionKey);
                                    setSupportMobileView("thread");
                                  }}
                                >
                                  <div className="flex items-start gap-3">
                                    <SupportAvatarBadge
                                      label={getSupportAvatarLabel(displayLabel || row.merchantId || selectionKey, avatarFallback)}
                                      imageUrl={avatarImageUrl}
                                      imageAlt={displayLabel || row.merchantId || selectionKey}
                                      className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold ${
                                        hasUnread ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                                      }`}
                                      labelClassName="text-sm font-semibold"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-2">
                                            <div className="truncate text-sm font-semibold text-slate-900" data-no-translate="1" translate="no">{displayLabel}</div>
                                            {hasUnread ? (
                                              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-medium text-white">
                                                新消息
                                              </span>
                                            ) : null}
                                          </div>
                                          <div className="mt-1 truncate text-[11px] text-slate-500">
                                            {accountTypeLabel}{accountIdentifiers ? <> | <span data-no-translate="1" translate="no">{accountIdentifiers}</span></> : null}
                                          </div>
                                        </div>
                                        <div className="shrink-0 text-[11px] text-slate-400">
                                          {thread ? formatSupportConversationTime(thread.updatedAt) : "未开始"}
                                        </div>
                                      </div>
                                      <div className="mt-2 line-clamp-2 text-[13px] leading-5 text-slate-600">
                                        {formatSupportConversationPreview(lastMessage?.text) || "暂无留言记录，点进来可以直接开始回复。"}
                                      </div>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ) : backendMerchantAccountsLoading ? (
                          <div className="rounded-[28px] border border-dashed border-slate-300 bg-white/90 px-4 py-8 text-center text-sm text-slate-500 shadow-sm">
                            正在加载账号列表…
                          </div>
                        ) : supportMerchantKeyword.trim() ? (
                          <div className="rounded-[28px] border border-dashed border-slate-300 bg-white/90 px-4 py-8 text-center text-sm text-slate-500 shadow-sm">
                            没有匹配的账号，请换个关键词试试。
                          </div>
                        ) : (
                          <div className="rounded-[28px] border border-dashed border-slate-300 bg-white/90 px-4 py-8 text-center text-sm text-slate-500 shadow-sm">
                            当前还没有可联系账号。
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              ) : (
              <section className="flex h-[calc(100svh-7rem)] min-h-0 flex-col gap-4 overflow-hidden">
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900">信息处理</div>
                      <div className="text-xs text-slate-500">商户和个人用户的会话会集中在这里处理，右侧可以直接回复。</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="rounded border bg-slate-50 px-3 py-2 text-sm">
                        账号数：
                        {supportMerchantKeyword.trim()
                          ? `${supportMerchantListCount}/${supportMerchantTotalCount}`
                          : supportMerchantTotalCount}
                      </div>
                      <button
                        type="button"
                        className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                        onClick={() => void loadSupportThreadsAction()}
                        disabled={supportThreadsLoading}
                      >
                        {supportThreadsLoading ? "刷新中..." : "刷新"}
                      </button>
                    </div>
                  </div>
                  {supportThreadsError ? <div className="mt-3 text-sm text-rose-600">{supportThreadsError}</div> : null}
                  {backendMerchantAccountsError ? (
                    <div className="mt-3 text-sm text-amber-600">
                      账号列表加载失败，当前先展示已有会话。{describeBackendMerchantAccountsError(backendMerchantAccountsError)}
                    </div>
                  ) : null}
                </div>

                <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                  <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border bg-white">
                    <div className="border-b px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="shrink-0 text-sm font-semibold text-slate-900">账号</div>
                        <input
                          type="text"
                          className="min-w-0 flex-1 rounded border px-3 py-2 text-sm outline-none transition focus:border-slate-400"
                          placeholder="搜索邮箱 / ID / 账号 / 名称"
                          value={supportMerchantKeyword}
                          onChange={(event) => setSupportMerchantKeyword(event.target.value)}
                        />
                      </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto p-3">
                      {supportListRows.length > 0 ? (
                        <div className="space-y-2">
                          {supportListRows.map(({ row, selectionKey, thread, lastMessage }) => {
                            const displayLabel = row.merchantName || thread?.merchantName || row.merchantId || thread?.merchantId || selectionKey;
                            const accountTypeLabel = row.backendAccount?.accountType === "personal" ? "个人用户" : "商户";
                            const avatarFallback = accountTypeLabel === "个人用户" ? "个" : "商";
                            const avatarImageUrl = resolveSupportRowAvatarImageUrl(row);
                            const accountIdentifiers = [
                              row.backendAccount?.loginId || row.backendAccount?.username || "",
                              row.userEmail || row.loginAccount || thread?.merchantEmail || "",
                            ]
                              .filter(Boolean)
                              .join(" | ");
                            const active = selectedSupportListRow?.selectionKey === selectionKey;
                            const hasUnread = Boolean(thread && supportUnreadMerchantIds.has(thread.merchantId));
                            return (
                              <button
                                key={selectionKey}
                                type="button"
                              className={`w-full rounded-2xl border px-3 py-3 text-left transition ${
                                  active ? "border-blue-300 bg-blue-50" : "bg-white hover:bg-slate-50"
                                }`}
                                onClick={() => setSupportSelectedMerchantId(selectionKey)}
                              >
                                <div className="flex items-start gap-3">
                                  <SupportAvatarBadge
                                    label={getSupportAvatarLabel(displayLabel || row.merchantId || selectionKey, avatarFallback)}
                                    imageUrl={avatarImageUrl}
                                    imageAlt={displayLabel || row.merchantId || selectionKey}
                                    className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold ${
                                      hasUnread ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                                    }`}
                                    labelClassName="text-sm font-semibold"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <div className="truncate text-sm font-medium text-slate-900" data-no-translate="1" translate="no">{displayLabel}</div>
                                          {hasUnread ? (
                                            <span aria-label="有未读消息" className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />
                                          ) : null}
                                        </div>
                                        <div className="truncate text-[11px] text-slate-500">
                                          {accountTypeLabel}{accountIdentifiers ? <> | <span data-no-translate="1" translate="no">{accountIdentifiers}</span></> : null}
                                        </div>
                                      </div>
                                      <div className="shrink-0 text-[11px] text-slate-400">
                                        {thread ? formatSupportMessageTime(thread.updatedAt) : "未留言"}
                                      </div>
                                    </div>
                                    <div className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600">
                                      {formatSupportConversationPreview(lastMessage?.text) || "暂无留言记录"}
                                    </div>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : backendMerchantAccountsLoading ? (
                        <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">正在加载账号列表…</div>
                      ) : supportMerchantKeyword.trim() ? (
                        <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                          没有匹配的账号，请换个关键词试试。
                        </div>
                      ) : (
                        <div className="rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                          当前还没有可联系账号。
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="min-h-0 overflow-hidden rounded-lg border bg-white">
                    {selectedSupportThread ? (
                      <div className="flex h-full min-h-0 flex-col">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
                          <div className="flex min-w-0 items-start gap-3">
                            <SupportAvatarBadge
                              label={getSupportAvatarLabel(selectedSupportDisplayLabel, selectedSupportAccountType === "personal" ? "个" : "商")}
                              imageUrl={selectedSupportAvatarImageUrl}
                              imageAlt={selectedSupportDisplayLabel}
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white"
                              labelClassName="text-sm font-semibold"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="truncate text-base font-semibold text-slate-900" data-no-translate="1" translate="no">{selectedSupportDisplayLabel}</div>
                              <div className="text-xs text-slate-500">
                                ID：{selectedSupportThread.merchantId}
                                {selectedSupportMerchantRow?.loginAccount ? <> | 账号：<span data-no-translate="1" translate="no">{selectedSupportMerchantRow.loginAccount}</span></> : null}
                                {selectedSupportMerchantRow?.userEmail ? ` | 邮箱：${selectedSupportMerchantRow.userEmail}` : ""}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50"
                              onClick={() => setSupportBusinessCardDialogOpen(true)}
                            >
                              名片
                            </button>
                            <button
                              type="button"
                              className="rounded border bg-white px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                              onClick={() => openMerchantDetailPanelForRow(selectedSupportMerchantRow)}
                              disabled={!selectedSupportMerchantRow?.hasSite}
                            >
                              查看商户详情
                            </button>
                          </div>
                        </div>

                        <div ref={supportMessagesViewportRef} className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-5 py-5">
                          {selectedSupportThread.messages.length > 0 ? (
                            <div className="space-y-3">
                              {selectedSupportThread.messages.map((message) => {
                                const isMerchantMessage = message.sender === "merchant";
                                const hasAttachment = Boolean(parseSupportMessageAttachmentPreview(message.text));
                                return (
                                  <div key={message.id} className={`flex ${isMerchantMessage ? "justify-start" : "justify-end"}`}>
                                    <div
                                      className={`max-w-[82%] rounded-2xl shadow-sm ${
                                        hasAttachment
                                          ? "border border-transparent bg-transparent px-0 py-0"
                                          : isMerchantMessage
                                            ? "border bg-white px-4 py-3 text-slate-900"
                                            : "bg-slate-900 px-4 py-3 text-white"
                                      }`}
                                    >
                                      <div className="text-[11px] opacity-70">
                                        {isMerchantMessage ? selectedSupportAccountTypeLabel : "超级后台"} | {formatSupportMessageTime(message.createdAt)}
                                      </div>
                                      <div className="mt-1">
                                        <SupportMessageContent
                                          value={message.text}
                                          isSelf={!isMerchantMessage}
                                          onImageActivate={handleSupportMessageImageActivate}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="rounded border border-dashed bg-white px-4 py-6 text-center text-sm text-slate-500">
                              当前还没有留言记录，你可以直接在下方发第一条消息。
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 space-y-3 border-t px-5 py-4">
                          <textarea
                            ref={supportReplyInputRef}
                            className="h-32 w-full resize-none rounded-2xl border px-4 py-3 text-sm outline-none transition focus:border-slate-400"
                            placeholder="请输入要回复的内容"
                            value={supportReplyDraft}
                            onChange={(event) => setSupportReplyDraft(event.target.value)}
                            enterKeyHint="send"
                            onKeyDown={event=>handleChatComposerKeyDown(event,{value:supportReplyDraft,onChange:setSupportReplyDraft,onSend:sendSupportReplyAction,disabled:supportSending})}
                            disabled={supportSending}
                          />
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-xs text-slate-500">回复会直接出现在对方会话里。</div>
                            <button
                              type="button"
                              className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
                              onClick={() => void sendSupportReplyAction()}
                              disabled={supportSending || !supportReplyDraft.trim()}
                            >
                              {supportSending ? "发送中..." : "发送回复"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-full min-h-0 items-center justify-center px-6 text-center text-sm text-slate-500">
                        {supportMerchantKeyword.trim() ? "暂无匹配账号，请调整搜索条件。" : "暂无可处理账号，请先确认注册用户数据是否已加载。"}
                      </div>
                    )}
                  </div>
                </div>
              </section>
              )
            ) : null}

            {personalPanelOpen ? (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-[124] bg-black/40"
                  onClick={closePersonalPanel}
                  aria-label="关闭个人账号弹窗"
                />
                <div className="fixed inset-0 z-[125] flex items-center justify-center p-4">
                  <div className="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-lg border bg-white p-4 shadow-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                      <div>
                        <h2 className="font-semibold text-slate-900">个人账号详情 / 配置</h2>
                        <div className="mt-1 text-xs text-slate-500">个人账号注册即启用，不需要配置有效期。</div>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          className={`rounded border px-2 py-1 ${personalPanelMode === "detail" ? "bg-black text-white" : "bg-white"}`}
                          onClick={() => setPersonalPanelMode("detail")}
                        >
                          详情
                        </button>
                        <button
                          type="button"
                          className={`rounded border px-2 py-1 ${personalPanelMode === "config" ? "bg-black text-white" : "bg-white"}`}
                          onClick={() => {
                            if (!selectedPersonalAccount) return;
                            hydratePersonalConfigDraft(selectedPersonalAccount);
                            setPersonalPanelMode("config");
                          }}
                        >
                          配置
                        </button>
                        <button type="button" className="rounded border px-2 py-1" onClick={closePersonalPanel}>
                          关闭
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 max-h-[calc(92vh-88px)] space-y-3 overflow-y-auto pr-1 text-xs">
                      {selectedPersonalAccount ? (
                        <>
                          {personalConfigError ? (
                            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-rose-700">
                              {personalConfigError}
                            </div>
                          ) : null}
                          {personalPanelMode === "detail" ? (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-3 rounded border bg-slate-50 px-3 py-3">
                                <div className="space-y-1">
                                  <div className="text-[11px] text-slate-500">当前状态</div>
                                  <span
                                    className={`inline-flex rounded border px-2 py-0.5 ${
                                      badgeClass(selectedPersonalAccount.personalServicePaused ? "disabled" : "active")
                                    }`}
                                  >
                                    {selectedPersonalAccount.personalServicePaused ? "暂停服务" : "正常服务"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="rounded border px-3 py-2"
                                  onClick={() => void togglePersonalServiceAction(selectedPersonalAccount)}
                                  disabled={personalAccountActionSubmittingId === getBackendAccountSelectionKey(selectedPersonalAccount)}
                                >
                                  {personalAccountActionSubmittingId === getBackendAccountSelectionKey(selectedPersonalAccount)
                                    ? "处理中..."
                                    : selectedPersonalAccount.personalServicePaused
                                      ? "开启服务"
                                      : "暂停服务"}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-rose-200 bg-white px-3 py-2 text-rose-600 hover:bg-rose-50"
                                  onClick={() => openAccountDeleteDialog(buildAccountDeleteTargetFromPersonalAccount(selectedPersonalAccount))}
                                >
                                  删除账号
                                </button>
                              </div>
                              <div className="grid gap-2 md:grid-cols-2">
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">账号</div>
                                  <div className="mt-1 font-medium text-slate-900">
                                    {selectedPersonalAccount.email || "-"}
                                  </div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">个人 ID</div>
                                  <div className="mt-1 font-medium text-slate-900">{selectedPersonalAccount.accountId || "-"}</div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">类型</div>
                                  <div className="mt-1 font-medium text-slate-900">个人</div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">来源</div>
                                  <div className="mt-1 font-medium text-slate-900">{formatBackendAccountSourceLabel(selectedPersonalAccount)}</div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">注册时间</div>
                                  <div className="mt-1 font-medium text-slate-900">{fmt(selectedPersonalAccount.createdAt)}</div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">最近登录</div>
                                  <div className="mt-1 font-medium text-slate-900">{fmt(selectedPersonalAccount.lastSignInAt)}</div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">邮箱验证</div>
                                  <div className="mt-1 font-medium text-slate-900">
                                    <AccountEmailVerificationStatus account={selectedPersonalAccount}/>
                                    <VerifyAccountEmailButton account={selectedPersonalAccount} busy={Boolean(accountEmailVerificationSubmittingId)} pending={accountEmailVerificationSubmittingId === selectedPersonalAccount.authUserId}
                                      onVerify={() => void verifyAccountEmailAction(selectedPersonalAccount)}/>
                                  </div>
                                </div>
                                <div className="rounded border px-3 py-2">
                                  <div className="text-slate-500">Auth User ID</div>
                                  <div className="mt-1 break-all font-medium text-slate-900">
                                    {selectedPersonalAccount.authUserId || "-"}
                                  </div>
                                </div>
                              </div>
                              <div className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-3">
                                <div className="mb-3 text-sm font-semibold text-slate-900">当前配置</div>
                                <div className="grid gap-2 md:grid-cols-2">
                                  <div className="rounded border bg-white px-3 py-2">
                                    <div className="text-slate-500">名片数量</div>
                                    <div className="mt-1 font-medium text-slate-900">{selectedPersonalServiceConfig.businessCardLimit}</div>
                                  </div>
                                  <div className="rounded border bg-white px-3 py-2">
                                    <div className="text-slate-500">链接模式</div>
                                    <div className="mt-1 font-medium text-slate-900">
                                    {selectedPersonalServiceConfig.allowBusinessCardLinkMode ? "开启" : "关闭"}
                                    </div>
                                  </div>
                                  <div className="rounded border bg-white px-3 py-2">
                                    <div className="text-slate-500">名片背景图上限</div>
                                    <div className="mt-1 font-medium text-slate-900">
                                      {selectedPersonalServiceConfig.businessCardBackgroundImageLimitKb} KB
                                    </div>
                                  </div>
                                  <div className="rounded border bg-white px-3 py-2">
                                    <div className="text-slate-500">联系卡展示图上限</div>
                                    <div className="mt-1 font-medium text-slate-900">
                                      {selectedPersonalServiceConfig.businessCardContactImageLimitKb} KB
                                    </div>
                                  </div>
                                </div>
                              </div>
                              {selectedPersonalAccount.accountId && /^\d{8}$/.test(selectedPersonalAccount.accountId) && <>
                                <button type="button" className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-blue-800" onClick={() => setTrafficPanelSiteId(trafficPanelSiteId === selectedPersonalAccount.accountId ? "" : selectedPersonalAccount.accountId)}>个人名片访问分析</button>
                                {trafficPanelSiteId === selectedPersonalAccount.accountId && <AccountTrafficPanel key={selectedPersonalAccount.accountId} siteId={selectedPersonalAccount.accountId}/>}
                              </>}
                            </>
                          ) : (
                            <>
                              <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600">
                                配置对象：<span data-no-translate="1" translate="no">{selectedPersonalAccount.email || selectedPersonalAccount.username || selectedPersonalAccount.accountId}</span>
                              </div>
                              <div className="grid gap-3 md:grid-cols-2">
                                <label className="space-y-1">
                                  <div className="text-slate-500">名片数量</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    inputMode="numeric"
                                    value={personalConfigBusinessCardLimit}
                                    onChange={(event) => setPersonalConfigBusinessCardLimit(event.target.value)}
                                  />
                                </label>
                                <label className="flex items-center gap-2 rounded border bg-white px-3 py-2">
                                  <input
                                    type="checkbox"
                                    checked={personalConfigAllowBusinessCardLinkMode}
                                    onChange={(event) => setPersonalConfigAllowBusinessCardLinkMode(event.target.checked)}
                                  />
                                  链接模式开关
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">名片背景图上限(KB)</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    inputMode="numeric"
                                    value={personalConfigBusinessCardBackgroundImageLimitKb}
                                    onChange={(event) => setPersonalConfigBusinessCardBackgroundImageLimitKb(event.target.value)}
                                  />
                                </label>
                                <label className="space-y-1">
                                  <div className="text-slate-500">联系卡展示图上限(KB)</div>
                                  <input
                                    className="w-full rounded border px-2 py-1.5"
                                    inputMode="numeric"
                                    value={personalConfigBusinessCardContactImageLimitKb}
                                    onChange={(event) => setPersonalConfigBusinessCardContactImageLimitKb(event.target.value)}
                                  />
                                </label>
                              </div>
                              <div className="flex justify-end gap-2">
                                <button type="button" className="rounded border px-3 py-2" onClick={closePersonalPanel}>
                                  关闭
                                </button>
                                <button
                                  type="button"
                                  className="rounded border bg-black px-3 py-2 text-white hover:bg-slate-800"
                                  onClick={() => void savePersonalConfigAction()}
                                  disabled={personalConfigSubmitting}
                                >
                                  {personalConfigSubmitting ? "保存中..." : "保存配置"}
                                </button>
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800">
                          当前个人账号数据已变化，请关闭后重新选择。
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : null}

            {supportMerchantInfoSheetOpen && activeMenu === "support_messages" && showMobileSupportThread
              ? renderTopMostOverlay(
                  <>
                    <button
                      type="button"
                      className="fixed inset-0 z-[2147483400] bg-slate-950/40 backdrop-blur-[1px]"
                      onClick={() => setSupportMerchantInfoSheetOpen(false)}
                      aria-label="关闭账号信息"
                    />
                    <div className="fixed inset-x-0 bottom-0 z-[2147483401] px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
                      <div className="mx-auto w-full max-w-md rounded-[30px] bg-white px-4 pb-4 pt-3 shadow-[0_24px_80px_rgba(15,23,42,0.2)]">
                        <div className="mx-auto h-1.5 w-12 rounded-full bg-slate-200" />
                        <div className="mt-4 flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <SupportAvatarBadge
                              label={getSupportAvatarLabel(selectedSupportDisplayLabel, selectedSupportAccountType === "personal" ? "个" : "商")}
                              imageUrl={selectedSupportAvatarImageUrl}
                              imageAlt={selectedSupportDisplayLabel}
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white"
                              labelClassName="text-sm font-semibold"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-base font-semibold text-slate-900" data-no-translate="1" translate="no">{selectedSupportDisplayLabel}</div>
                              <div className="mt-1 text-xs text-slate-500">{selectedSupportMerchantHeaderIndustry}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="rounded-full border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                            onClick={() => setSupportMerchantInfoSheetOpen(false)}
                          >
                            关闭
                          </button>
                        </div>
                        <div className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-[24px] border border-slate-100 bg-slate-50/70">
                          {selectedSupportMerchantInfoItems.map((item) => (
                            <div key={item.label} className="px-4 py-3">
                              <div className="text-[11px] font-medium tracking-[0.08em] text-slate-400">{item.label}</div>
                              <div className="mt-1 text-sm leading-6 text-slate-900">
                                {item.href ? (
                                  <a
                                    href={item.href}
                                    target={item.openInNewTab ? "_blank" : undefined}
                                    rel={item.openInNewTab ? "noreferrer" : undefined}
                                    className="break-all text-slate-900 underline decoration-slate-300 underline-offset-4"
                                  >
                                    {item.value}
                                  </a>
                                ) : (
                                  <span>{item.value}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>,
                )
              : null}

            <ChatBusinessCardDialog
              open={supportBusinessCardDialogOpen && activeMenu === "support_messages"}
              merchantName={selectedSupportMerchantRow?.merchantName || selectedSupportDisplayLabel}
              subtitle={[
                selectedSupportMerchantRow?.merchantId || selectedSupportThread?.merchantId || "",
                selectedSupportMerchantRow?.userEmail || selectedSupportThread?.merchantEmail || "",
              ]
                .filter(Boolean)
                .join(" | ")}
              card={selectedSupportBusinessCard}
              onClose={() => setSupportBusinessCardDialogOpen(false)}
            />
            <SupportMessageImagePreviewOverlay
              open={activeMenu === "support_messages" && !!supportImagePreview}
              imageUrl={supportImagePreview?.imageUrl ?? ""}
              linkUrl={supportImagePreview?.linkUrl ?? ""}
              title={supportImagePreview?.title ?? "图片预览"}
              onClose={() => setSupportImagePreview(null)}
              onNotice={setTip}
              currentForwardAction={
                supportImagePreview && selectedSupportForwardTarget
                  ? {
                      label: <>转发给 <span data-no-translate="1" translate="no">{selectedSupportForwardTarget.merchantName || selectedSupportForwardTarget.merchantId}</span></>,
                      onForward: () =>
                        sendSupportAttachmentToMerchantTarget(
                          supportImagePreview.rawText,
                          selectedSupportForwardTarget,
                          selectedSupportForwardTarget.merchantName || selectedSupportForwardTarget.merchantId,
                        ),
                    }
                  : null
              }
              queryForwardAction={
                supportImagePreview
                  ? {
                      label: "转发给指定商户",
                      placeholder: "例如：10000000 或 owner@example.com",
                      onForward: (query) => forwardSupportAttachmentToSpecifiedMerchant(query, supportImagePreview.rawText),
                    }
                : null
              }
            />

            {activeMenu === "online_payments" ? (
              <section className="space-y-4">
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">线上支付</h2>
                      <div className="mt-1 text-xs text-slate-500">
                        最近加载：{onlinePaymentData.loadedAt ? fmt(onlinePaymentData.loadedAt) : "-"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="rounded border px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
                      onClick={() => void loadOnlinePaymentsAction()}
                      disabled={onlinePaymentLoading}
                    >
                      {onlinePaymentLoading ? "刷新中..." : "刷新"}
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={`rounded border px-3 py-2 text-sm ${
                        onlinePaymentTab === "subscriptions" ? "bg-black text-white" : "hover:bg-slate-50"
                      }`}
                      onClick={() => setOnlinePaymentTab("subscriptions")}
                    >
                      订阅管理
                    </button>
                    <button
                      type="button"
                      className={`rounded border px-3 py-2 text-sm ${
                        onlinePaymentTab === "merchant_collections" ? "bg-black text-white" : "hover:bg-slate-50"
                      }`}
                      onClick={() => setOnlinePaymentTab("merchant_collections")}
                    >
                      商户收款管理
                    </button>
                    <input
                      className="min-w-[280px] flex-1 rounded border px-3 py-2 text-sm"
                      value={onlinePaymentKeyword}
                      onChange={(event) => setOnlinePaymentKeyword(event.target.value)}
                      placeholder="搜索商户ID / 邮箱 / 域名前缀 / Stripe ID / 状态"
                    />
                  </div>
                  {onlinePaymentError ? (
                    <div className="mt-3 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                      {onlinePaymentError}
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-3 md:grid-cols-4">
                  <div className="rounded-lg border bg-white p-4 text-sm">
                    订阅记录：{onlinePaymentData.subscriptions.length}
                  </div>
                  <div className="rounded-lg border bg-white p-4 text-sm">
                    生效订阅：{onlinePaymentData.subscriptions.filter((row) => row.entitled).length}
                  </div>
                  <div className="rounded-lg border bg-white p-4 text-sm">
                    收款商户：{onlinePaymentData.merchantCollections.length}
                  </div>
                  <div className="rounded-lg border bg-white p-4 text-sm">
                    套餐规则：{onlinePaymentData.subscriptionRulesFinalized ? "已定稿" : "未定稿"}
                  </div>
                </div>

                {onlinePaymentTab === "subscriptions" ? (
                  <div className="rounded-lg border bg-white p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="font-semibold">订阅管理</h3>
                      <span className="text-xs text-slate-500">{filteredOnlinePaymentSubscriptions.length} 条</span>
                    </div>
                    <div className="overflow-x-auto rounded border">
                      <table className="w-full min-w-[1180px] text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2">商户</th>
                            <th className="px-3 py-2">套餐</th>
                            <th className="px-3 py-2">状态</th>
                            <th className="px-3 py-2">周期</th>
                            <th className="px-3 py-2">配置同步</th>
                            <th className="px-3 py-2">支付能力</th>
                            <th className="px-3 py-2">当前周期</th>
                            <th className="px-3 py-2">Stripe</th>
                            <th className="px-3 py-2">更新</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOnlinePaymentSubscriptions.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                                {onlinePaymentLoading ? "正在加载订阅记录..." : "暂无订阅记录"}
                              </td>
                            </tr>
                          ) : (
                            filteredOnlinePaymentSubscriptions.map((row) => (
                              <tr
                                key={`${row.merchantId}:${row.stripeSubscriptionId || row.stripeCheckoutSessionId}`}
                                className="border-t"
                              >
                                <td className="px-3 py-2">
                                  <div className="font-medium text-slate-900">{row.merchantName || row.merchantId}</div>
                                  <div className="break-all text-slate-500">
                                    {row.merchantId} | {row.merchantEmail || "-"} | {row.domainPrefix || "-"}
                                  </div>
                                </td>
                                <td className="px-3 py-2">
                                  <div>{row.planLabel || row.planKey || "-"}</div>
                                  <div className="text-slate-500">{row.planKey || "-"}</div>
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`rounded border px-2 py-0.5 ${
                                      row.entitled
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                        : "border-slate-200 bg-slate-50 text-slate-600"
                                    }`}
                                  >
                                    {formatFaollaSubscriptionStatusLabel(row.status)}
                                  </span>
                                  {row.cancelAtPeriodEnd ? <div className="mt-1 text-amber-600">周期结束取消</div> : null}
                                </td>
                                <td className="px-3 py-2">{formatFaollaBillingIntervalLabel(row.billingInterval)}</td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`rounded border px-2 py-0.5 ${
                                      row.rulesFinalized
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                        : "border-amber-200 bg-amber-50 text-amber-700"
                                    }`}
                                  >
                                    {row.rulesFinalized ? "规则已定" : "规则未定"}
                                  </span>
                                  <div className="mt-1 text-slate-500">写配置需记录历史</div>
                                </td>
                                <td className="px-3 py-2">
                                  <div>支付模块：{formatOnlinePaymentAvailability(row.paymentFeatures.allowPaymentModule)}</div>
                                  <div>商户分账：{formatOnlinePaymentAvailability(row.paymentFeatures.allowMerchantConnectPayments)}</div>
                                </td>
                                <td className="px-3 py-2">
                                  <div>{fmt(row.currentPeriodStart)}</div>
                                  <div className="text-slate-500">至 {fmt(row.currentPeriodEnd)}</div>
                                </td>
                                <td className="px-3 py-2">
                                  <div className="break-all">sub {row.stripeSubscriptionId || "-"}</div>
                                  <div className="break-all text-slate-500">cus {row.stripeCustomerId || "-"}</div>
                                  <div className="break-all text-slate-500">price {row.stripePriceId || "-"}</div>
                                </td>
                                <td className="px-3 py-2">{fmt(row.updatedAt)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border bg-white p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="font-semibold">商户收款管理</h3>
                      <span className="text-xs text-slate-500">{filteredOnlinePaymentCollections.length} 条</span>
                    </div>
                    <div className="overflow-x-auto rounded border">
                      <table className="w-full min-w-[980px] text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2">商户</th>
                            <th className="px-3 py-2">Connect</th>
                            <th className="px-3 py-2">分账</th>
                            <th className="px-3 py-2">收款项目</th>
                            <th className="px-3 py-2">更新</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOnlinePaymentCollections.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                                {onlinePaymentLoading ? "正在加载商户收款记录..." : "暂无商户收款记录"}
                              </td>
                            </tr>
                          ) : (
                            filteredOnlinePaymentCollections.map((row) => (
                              <tr key={row.merchantId} className="border-t">
                                <td className="px-3 py-2">
                                  <div className="font-medium text-slate-900">{row.merchantName || row.merchantId}</div>
                                  <div className="break-all text-slate-500">
                                    {row.merchantId} | {row.merchantEmail || "-"} | {row.domainPrefix || "-"}
                                  </div>
                                </td>
                                <td className="px-3 py-2">{formatMerchantCollectionStatusLabel(row.connectStatus)}</td>
                                <td className="px-3 py-2">{formatMerchantCollectionStatusLabel(row.splitStatus)}</td>
                                <td className="px-3 py-2">
                                  <div>预约金额：{row.collectionItems.booking ? "开启" : "未配置"}</div>
                                  <div>订单金额：{row.collectionItems.order ? "开启" : "未配置"}</div>
                                  <div>会员充值：{row.collectionItems.membershipRecharge ? "开启" : "未配置"}</div>
                                </td>
                                <td className="px-3 py-2">{fmt(row.updatedAt)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-semibold">最近支付事件</h3>
                    <span className="text-xs text-slate-500">{onlinePaymentData.billingEvents.length} 条</span>
                  </div>
                  <div className="space-y-1">
                    {onlinePaymentData.billingEvents.length === 0 ? (
                      <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-slate-500">
                        暂无支付事件。
                      </div>
                    ) : (
                      onlinePaymentData.billingEvents.slice(0, 20).map((event) => (
                        <div key={event.id} className="rounded border px-3 py-2 text-xs">
                          <div className="font-medium text-slate-900">{event.type || "-"}</div>
                          <div className="break-all text-slate-500">
                            {fmt(event.processedAt)} | merchant:{event.merchantId || "-"} | {event.id}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>
            ) : null}

            {activeMenu === "merchant_id_rules" ? (
              <section className="space-y-4">
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">禁用 ID 设置</div>
                      <div className="text-xs text-slate-500">
                        加入这里的号码不会再被自动注册分配。支持单个 ID、号段范围和任意位置通配。
                      </div>
                    </div>
                    <div className="rounded border bg-slate-50 px-3 py-2 text-sm">当前规则：{merchantIdRules.length}</div>
                  </div>
                </div>

                <div className="rounded-lg border bg-white p-4">
                  <div className="grid gap-3 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_auto]">
                    <input
                      className="rounded border px-3 py-2 text-sm"
                      placeholder="10000010 / 10000020-10000050 / ****1111 / 10**0010"
                      value={merchantIdRuleInput}
                      onChange={(event) => setMerchantIdRuleInput(event.target.value)}
                    />
                    <input
                      className="rounded border px-3 py-2 text-sm"
                      placeholder="备注（可选）"
                      value={merchantIdRuleNote}
                      onChange={(event) => setMerchantIdRuleNote(event.target.value)}
                    />
                    <button
                      type="button"
                      className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
                      onClick={() => void createMerchantIdRuleAction()}
                      disabled={merchantIdRuleSubmitting}
                    >
                      {merchantIdRuleSubmitting ? "添加中..." : "添加规则"}
                    </button>
                  </div>

                  <div className="mt-2 text-xs text-slate-500">
                    示例：`10000010` 表示禁用单个号码；`10000020-10000050` 表示禁用整个号段；`100000**`、`10**0010`、`****1111` 都表示 8 位中任意位置可用 `*` 通配。
                  </div>

                  {merchantIdRulesError ? (
                    <div className="mt-3 text-sm text-rose-600">
                      {merchantIdRulesError === "merchant_id_rule_timeout"
                        ? "禁用 ID 规则加载超时，请稍后重试"
                        : merchantIdRulesError}
                    </div>
                  ) : null}

                  {merchantIdRulesLoading ? (
                    <div className="mt-3 text-xs text-slate-500">正在加载禁用 ID 规则…</div>
                  ) : merchantIdRules.length === 0 ? (
                    <div className="mt-3 rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                      当前还没有禁用 ID 规则。
                    </div>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600">
                          <tr>
                            <th className="px-3 py-2">类型</th>
                            <th className="px-3 py-2">规则</th>
                            <th className="px-3 py-2">备注</th>
                            <th className="px-3 py-2">创建时间</th>
                            <th className="px-3 py-2">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {merchantIdRules.map((rule) => (
                            <tr key={rule.id} className="border-t">
                              <td className="px-3 py-2 text-xs">
                                <span className={`rounded border px-2 py-0.5 ${badgeClass(rule.type === "exact" ? "warning" : rule.type === "range" ? "maintenance" : "disabled")}`}>
                                  {merchantIdRuleTypeLabel(rule.type)}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-xs">{describeMerchantIdRuleExpression(rule)}</td>
                              <td className="px-3 py-2 text-xs text-slate-500">{rule.note || "-"}</td>
                              <td className="px-3 py-2 text-xs text-slate-500">{fmt(rule.createdAt)}</td>
                              <td className="px-3 py-2 text-xs">
                                <button
                                  type="button"
                                  className="rounded border px-2 py-1 disabled:opacity-50"
                                  onClick={() => void deleteMerchantIdRuleAction(rule)}
                                  disabled={merchantIdRuleDeletingId === rule.id}
                                >
                                  {merchantIdRuleDeletingId === rule.id ? "删除中..." : "删除"}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {activeMenu === "trusted_devices" ? (
              <section className="space-y-4">
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">白名单设备管理</div>
                      <div className="text-xs text-slate-500">
                        已受信设备可直接登录；陌生设备、换浏览器或清空站点数据后，才需要邮箱验证。这里会记录设备名称、设备编号、登录 IP 和最近登录状态，并可限制白名单设备总数。
                      </div>
                    </div>
                    <div className="rounded border bg-slate-50 px-3 py-2 text-sm">{`当前设备数：${trustedDevices.length} / ${trustedDeviceLimit}`}</div>
                  </div>
                </div>

                <div className="rounded-lg border bg-white p-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className={`rounded-xl border px-4 py-4 ${currentTrustedDevice ? "border-emerald-200 bg-emerald-50/70" : "border-amber-200 bg-amber-50/70"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900">当前设备状态</div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${currentTrustedDevice ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"}`}
                        >
                          {currentTrustedDevice ? "已受信" : "需验证码"}
                        </span>
                      </div>
                      <div className="mt-3 space-y-2 text-xs text-slate-700">
                        <div>{`设备名称：${currentSuperAdminDeviceLabel || "当前浏览器"}`}</div>
                        <div>{`设备编号：${currentSuperAdminDeviceId || "-"}`}</div>
                        <div>
                          {currentTrustedDevice
                            ? `最近验证：${fmt(currentTrustedDevice.lastVerifiedAt)}`
                            : "当前浏览器暂未在受信设备名单内，下次登录仍需要邮箱验证码。"}
                        </div>
                        {currentTrustedDevice ? (
                          <>
                            <div>{`系统/机型：${formatTrustedDevicePlatformSummary(currentTrustedDevice)}`}</div>
                            <div>{`浏览器：${formatTrustedDeviceBrowserSummary(currentTrustedDevice)}`}</div>
                            <div>{`语言/时区：${formatTrustedDeviceLocaleSummary(currentTrustedDevice)}`}</div>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="rounded-xl border bg-slate-50 px-4 py-4">
                      <div className="text-sm font-semibold text-slate-900">设备使用说明</div>
                      <div className="mt-3 space-y-2 text-xs text-slate-600">
                        <div>1. 同一台已受信设备再次登录时，可直接进入超级后台。</div>
                        <div>2. 新电脑、新手机、换浏览器或清空站点数据后，会被视为陌生设备。</div>
                        <div>3. 移出某台设备后，该设备下次登录将重新要求邮箱验证码。</div>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-[minmax(0,220px)_auto_1fr] md:items-end">
                    <label className="block text-xs text-slate-600">
                      白名单设备上限
                      <input
                        className="mt-1 w-full rounded border px-3 py-2 text-sm"
                        value={trustedDeviceLimitInput}
                        onChange={(event) => setTrustedDeviceLimitInput(event.target.value)}
                        inputMode="numeric"
                      />
                    </label>
                    <button
                      type="button"
                      className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
                      onClick={() => void saveTrustedDeviceLimitAction()}
                      disabled={trustedDeviceLimitSaving}
                    >
                      {trustedDeviceLimitSaving ? "保存中..." : "保存上限"}
                    </button>
                    <div className="rounded border bg-slate-50 px-3 py-3 text-xs text-slate-600">
                      新设备在完成邮箱验证后会自动加入白名单；当设备数达到上限后，系统会优先替换最久未验证的旧设备，你也可以在下方手动移除。
                    </div>
                  </div>

                  <div className="mt-3 rounded border bg-slate-50 px-3 py-3 text-xs text-slate-600">
                    当前设备会标记为“当前设备”；其他已登记设备会显示最近登录 IP、首次记录 IP 和最近验证时间，方便你排查异常登录来源。
                  </div>

                  {trustedDevicesError ? (
                    <div className="mt-3 text-sm text-rose-600">
                      {trustedDevicesError === "trusted_devices_timeout"
                        ? "白名单设备加载超时，请稍后重试"
                        : trustedDevicesError}
                    </div>
                  ) : null}

                  {trustedDevicesLoading ? (
                    <div className="mt-3 text-xs text-slate-500">正在加载白名单设备…</div>
                  ) : trustedDevices.length === 0 ? (
                    <div className="mt-3 rounded border border-dashed px-3 py-4 text-xs text-slate-500">
                      当前还没有白名单设备。下次完成超级后台邮箱验证后会自动出现。
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-3">
                      {trustedDevices.map((device) => {
                        const isCurrent = currentSuperAdminDeviceId === device.deviceId;
                        return (
                          <div key={device.deviceId} className="rounded-xl border bg-slate-50/60 px-4 py-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="text-sm font-medium text-slate-900">{device.deviceLabel}</div>
                                  {isCurrent ? (
                                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] text-white">当前设备</span>
                                  ) : (
                                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-700">已登记</span>
                                  )}
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${device.lastLoginStatus === "success" ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-700"}`}>
                                    {device.lastLoginStatus === "success" ? "最近登录成功" : device.lastLoginStatus}
                                  </span>
                                </div>
                                <div className="grid gap-2 text-xs text-slate-600 md:grid-cols-2">
                                  <div>{`设备编号：${device.deviceId}`}</div>
                                  <div>{`最近登录 IP：${device.lastLoginIp || "-"}`}</div>
                                  <div>{`首次记录 IP：${device.firstLoginIp || "-"}`}</div>
                                  <div>{`最近验证：${fmt(device.lastVerifiedAt)}`}</div>
                                  <div>{`首次登记：${fmt(device.addedAt)}`}</div>
                                  <div>{`登录状态：${isCurrent ? "当前设备" : "允许登录"}`}</div>
                                  <div>{`系统/机型：${formatTrustedDevicePlatformSummary(device)}`}</div>
                                  <div>{`浏览器：${formatTrustedDeviceBrowserSummary(device)}`}</div>
                                  <div>{`语言/时区：${formatTrustedDeviceLocaleSummary(device)}`}</div>
                                  <div>{`屏幕/视口：${formatTrustedDeviceDisplaySummary(device)}`}</div>
                                  <div className="md:col-span-2">{`浏览器标识：${(device.details?.brands ?? []).join(" / ") || "-"}`}</div>
                                  <div className="md:col-span-2 break-all text-[11px] text-slate-500">
                                    {`User-Agent：${(device.details?.userAgent ?? "").trim() || "-"}`}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                className="rounded border border-rose-200 bg-white px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                onClick={() => void deleteTrustedDeviceAction(device)}
                                disabled={trustedDeviceDeletingId === device.deviceId}
                              >
                                {trustedDeviceDeletingId === device.deviceId ? "移除中..." : "移出白名单"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {activeMenu === "stats" ? (
              <section className="space-y-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="rounded-lg border bg-white p-4 text-sm">租户数：{state.tenants.length}</div>
                  <div className="rounded-lg border bg-white p-4 text-sm">站点数：{state.sites.length}</div>
                  <div className="rounded-lg border bg-white p-4 text-sm">活跃用户：{state.users.filter((x) => x.status === "active").length}</div>
                  <div className="rounded-lg border bg-white p-4 text-sm">30天发布成功率：{publishSuccessRate}</div>
                </div>
                <div className="rounded-lg border bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{PLATFORM_ADMIN_DATA_BACKUP_SCOPE.title}（非数据库灾备）</h2>
                      <div className="mt-1 text-xs text-slate-500">
                        {PLATFORM_ADMIN_DATA_BACKUP_SCOPE.schedule.notice}
                      </div>
                      <div className="mt-2 text-xs text-slate-600">
                        {latestAutoDataBackup
                          ? `最近自动备份：${fmt(latestAutoDataBackup.at)}（${latestAutoDataBackup.scheduleDateKey || "-" }）`
                          : "最近自动备份：暂无"}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">{nextAutoBackupHint}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="rounded border px-3 py-2 text-sm hover:bg-slate-50"
                        onClick={() => void loadDataBackupsAction()}
                        disabled={dataBackupsLoading}
                      >
                        {dataBackupsLoading ? "刷新中..." : "刷新列表"}
                      </button>
                      <button
                        type="button"
                        className="rounded bg-black px-3 py-2 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
                        onClick={() => void createDataBackupAction("manual")}
                        disabled={dataBackupCreating || dataBackupSyncPaused}
                      >
                        {dataBackupCreating ? "创建中..." : "创建应用快照"}
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-slate-700" aria-label="应用快照范围说明">
                    <p className="font-semibold text-amber-900">{PLATFORM_ADMIN_DATA_BACKUP_SCOPE.storageNotice}</p>
                    <div className="mt-2 grid gap-3 md:grid-cols-2">
                      <div>
                        <div className="font-semibold">仅包含</div>
                        <ul className="mt-1 list-disc space-y-1 pl-4">{PLATFORM_ADMIN_DATA_BACKUP_SCOPE.included.map((item) => <li key={item}>{item}</li>)}</ul>
                      </div>
                      <div>
                        <div className="font-semibold">不包含 / 不能恢复</div>
                        <ul className="mt-1 list-disc space-y-1 pl-4">{PLATFORM_ADMIN_DATA_BACKUP_SCOPE.excluded.map((item) => <li key={item}>{item}</li>)}</ul>
                      </div>
                    </div>
                  </div>
                  {dataBackupsError ? <div className="mt-3 text-sm text-rose-600">{dataBackupsError}</div> : null}
                  {dataBackupReceiptProgress ? <PlatformAdminBackupRestoreReceiptPanel
                    operationId={dataBackupReceiptProgress.attempt.binding.operationId}
                    backupId={dataBackupReceiptProgress.attempt.binding.backupId}
                    scope={dataBackupReceiptProgress.attempt.binding.scope}
                    status={dataBackupReceiptProgress.status} committedAt={dataBackupReceiptProgress.receipt?.committedAt}
                    application={dataBackupReceiptProgress.application} querying={dataBackupReceiptQuerying}
                    retained={dataBackupReceiptRetained}
                    queryError={dataBackupReceiptQueryError} onQuery={() => void queryDataBackupRestoreReceiptAction()}
                  /> : null}
                  {dataBackupReceiptRetained && dataBackupReceiptProgress ? <PlatformAdminBackupRestoreInspectionPanel
                    result={dataBackupInspection?.attempt === dataBackupReceiptProgress.attempt ? dataBackupInspection.result : null}
                    inspecting={dataBackupInspecting} error={dataBackupInspectionError}
                    disabled={dataBackupReceiptQuerying || !!dataBackupRestoringKey || dataBackupReceiptProgress.status === "pending" || dataBackupReceiptProgress.status === "rejected"}
                    onInspect={() => void inspectDataBackupRestoreAction()}
                  /> : null}
                  {dataBackupSyncPaused ? <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950" role="status">
                    本页后台配置同步已暂停。未知或部分恢复结果需先人工核对，不能把关闭预览视为撤销服务器写入。
                    {!dataBackupRestorePreview && !dataBackupPreviewingKey && !dataBackupRestoringKey && !dataBackupRestoreAttemptedRef.current ?
                      <button type="button" className="ml-2 rounded border px-2 py-1" onClick={closeDataBackupRestorePreview}>取消尚未执行的预览</button> : null}
                  </div> : null}
                  {dataBackupRestorePreview ? renderTopMostOverlay(<PlatformAdminBackupRestoreDialog
                    preview={dataBackupRestorePreview} confirmEmpty={dataBackupConfirmEmpty}
                    submitting={!!dataBackupRestoringKey} onConfirmEmptyChange={setDataBackupConfirmEmpty}
                    onCancel={closeDataBackupRestorePreview} onConfirm={() => void confirmDataBackupRestoreAction()}
                  />) : null}
                  {dataBackupsLoading && dataBackups.length === 0 ? (
                    <div className="mt-3 text-xs text-slate-500">正在加载备份记录…</div>
                  ) : dataBackups.length === 0 ? (
                    <div className="mt-4 rounded border border-dashed px-3 py-6 text-center text-xs text-slate-500">
                      暂无备份记录。
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-3">
                      {dataBackups.map((backup) => {
                        const restoringUserManage = dataBackupRestoringKey === `${backup.id}:user_manage`;
                        const restoringSupport = dataBackupRestoringKey === `${backup.id}:support_messages`;
                        const previewingUserManage = dataBackupPreviewingKey === `${backup.id}:user_manage`;
                        const previewingSupport = dataBackupPreviewingKey === `${backup.id}:support_messages`;
                        const detailOpen = dataBackupDetail?.id === backup.id;
                        const detailLoading = dataBackupDetailLoadingId === backup.id;
                        const detailError = dataBackupDetailError?.id === backup.id ? dataBackupDetailError.text : "";
                        const detailSnapshot = detailOpen ? dataBackupDetail.snapshot : null;
                        const backupSites = detailSnapshot?.platformState.sites ?? [];
                        const backupUsers = detailSnapshot?.platformState.users ?? [];
                        const backupRoles = detailSnapshot?.platformState.roles ?? [];
                        const backupMerchantAccounts = detailSnapshot?.merchantAccounts ?? [];
                        const backupMerchantSnapshots = detailSnapshot?.merchantSnapshot?.snapshot ?? [];
                        const backupMerchantConfigBackups = detailSnapshot?.merchantConfigArchive.backups ?? [];
                        const backupSupportThreads = detailSnapshot?.supportInbox.threads ?? [];
                        const backupSupportMessagesCount = backupSupportThreads.reduce(
                          (total, thread) => total + thread.messages.length,
                          0,
                        );
                        return (
                          <div key={backup.id} className="rounded border px-3 py-3 text-xs">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-slate-900">{backup.summary || "超级后台备份"}</span>
                                  <span className={`rounded-full px-2 py-0.5 ${backup.source === "auto" ? "bg-sky-100 text-sky-700" : "bg-slate-200 text-slate-700"}`}>
                                    {formatPlatformAdminBackupSourceLabel(backup.source)}
                                  </span>
                                </div>
                                <div className="text-slate-500">
                                  {fmt(backup.at)} | {backup.operator} | 周期 {backup.scheduleDateKey || "-"}
                                </div>
                                <div className="text-slate-600">
                                  后台管理状态：站点 {backup.userManageCounts.siteCount} / 用户 {backup.userManageCounts.userCount} / 角色 {backup.userManageCounts.roleCount} / 商户账号摘要 {backup.userManageCounts.merchantAccountCount}
                                </div>
                                <div className="text-slate-600">
                                  平台客服：会话 {backup.supportCounts.threadCount} / 消息 {backup.supportCounts.messageCount}
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  className="rounded border px-3 py-2 text-xs hover:bg-slate-50 disabled:opacity-50"
                                  onClick={() => void viewDataBackupDetailAction(backup.id)}
                                  disabled={detailLoading}
                                >
                                  {detailLoading ? "加载中..." : detailOpen ? "收起内容" : "查看内容"}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border px-3 py-2 text-xs hover:bg-slate-50 disabled:opacity-50"
                                  onClick={() => void restoreDataBackupAction(backup.id, "user_manage")}
                                  disabled={!!dataBackupRestoringKey || !!dataBackupPreviewingKey}
                                >
                                  {restoringUserManage ? "恢复中..." : previewingUserManage ? "预览中..." : `预览恢复${PLATFORM_ADMIN_DATA_BACKUP_SCOPE.restoreScopes.user_manage.label}`}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border px-3 py-2 text-xs hover:bg-slate-50 disabled:opacity-50"
                                  onClick={() => void restoreDataBackupAction(backup.id, "support_messages")}
                                  disabled={!!dataBackupRestoringKey || !!dataBackupPreviewingKey}
                                >
                                  {restoringSupport ? "恢复中..." : previewingSupport ? "预览中..." : `预览恢复${PLATFORM_ADMIN_DATA_BACKUP_SCOPE.restoreScopes.support_messages.label}`}
                                </button>
                              </div>
                            </div>
                            {detailError ? <div className="mt-3 text-xs text-rose-600">{detailError}</div> : null}
                            {detailSnapshot ? (
                              <div className="mt-3 space-y-3 rounded border bg-slate-50 p-3">
                                <div className="grid gap-3 md:grid-cols-2">
                                  <div className="rounded border bg-white p-3">
                                    <div className="font-semibold text-slate-900">后台管理配置快照（账号摘要不代表登录身份备份）</div>
                                    <div className="mt-1 text-slate-600">
                                      站点 {backupSites.length} / 用户 {backupUsers.length} / 角色 {backupRoles.length} / 商户账号{" "}
                                      {backupMerchantAccounts.length}
                                    </div>
                                    <div className="mt-1 text-slate-600">
                                      发布快照 {backupMerchantSnapshots.length} / 商户配置备份 {backupMerchantConfigBackups.length}
                                    </div>
                                  </div>
                                  <div className="rounded border bg-white p-3">
                                    <div className="font-semibold text-slate-900">信息处理内容</div>
                                    <div className="mt-1 text-slate-600">
                                      会话 {backupSupportThreads.length} / 消息 {backupSupportMessagesCount}
                                    </div>
                                    <div className="mt-1 text-slate-600">
                                      备份ID：<span className="break-all font-mono">{backup.id}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="grid gap-3 md:grid-cols-2">
                                  <div className="rounded border bg-white p-3">
                                    <div className="mb-2 font-semibold text-slate-900">站点</div>
                                    <div className="max-h-56 overflow-auto rounded border">
                                      {backupSites.length === 0 ? (
                                        <div className="px-2 py-2 text-slate-500">无站点数据</div>
                                      ) : (
                                        backupSites.map((site) => (
                                          <div key={site.id} className="border-b px-2 py-2 last:border-b-0">
                                            <div className="font-medium text-slate-900">
                                              {site.name || site.merchantName || site.id}
                                            </div>
                                            <div className="text-slate-500">
                                              {site.id} | {siteStatusLabel(site.status)} | {site.domainPrefix || site.domain || "-"}
                                            </div>
                                            <div className="text-slate-500">更新：{fmt(site.updatedAt)}</div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>

                                  <div className="rounded border bg-white p-3">
                                    <div className="mb-2 font-semibold text-slate-900">平台用户</div>
                                    <div className="max-h-56 overflow-auto rounded border">
                                      {backupUsers.length === 0 ? (
                                        <div className="px-2 py-2 text-slate-500">无用户数据</div>
                                      ) : (
                                        backupUsers.map((user) => (
                                          <div key={user.id} className="border-b px-2 py-2 last:border-b-0">
                                            <div className="font-medium text-slate-900">{user.name || user.email || user.id}</div>
                                            <div className="break-all text-slate-500">
                                              {user.email || "-"} | {user.status} | 角色 {user.roleIds.join(",") || "-"}
                                            </div>
                                            <div className="break-all text-slate-500">站点 {user.siteIds.join(",") || "-"}</div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>

                                  <div className="rounded border bg-white p-3">
                                    <div className="mb-2 font-semibold text-slate-900">商户账号</div>
                                    <div className="max-h-56 overflow-auto rounded border">
                                      {backupMerchantAccounts.length === 0 ? (
                                        <div className="px-2 py-2 text-slate-500">无商户账号数据</div>
                                      ) : (
                                        backupMerchantAccounts.map((account, index) => (
                                          <div key={`${account.merchantId || account.email || account.loginId}-${index}`} className="border-b px-2 py-2 last:border-b-0">
                                            <div className="font-medium text-slate-900" data-no-translate="1" translate="no">
                                              {account.merchantName || account.merchantId || account.email || "-"}
                                            </div>
                                            <div className="break-all text-slate-500">
                                              ID {account.merchantId || "-"} | <span data-no-translate="1" translate="no">{account.email || account.username || "-"}</span>
                                            </div>
                                            <div className="break-all text-slate-500">
                                              auth {account.authUserId || "-"} | 站点 {account.siteSlug || "-"} | 创建 {fmt(account.createdAt)}
                                            </div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>

                                  <div className="rounded border bg-white p-3">
                                    <div className="mb-2 font-semibold text-slate-900">会话</div>
                                    <div className="max-h-56 overflow-auto rounded border">
                                      {backupSupportThreads.length === 0 ? (
                                        <div className="px-2 py-2 text-slate-500">无会话数据</div>
                                      ) : (
                                        backupSupportThreads.map((thread) => {
                                          const latestMessage = thread.messages[thread.messages.length - 1] ?? null;
                                          return (
                                            <div key={`${thread.merchantId}:${thread.siteId}`} className="border-b px-2 py-2 last:border-b-0">
                                              <div className="font-medium text-slate-900" data-no-translate="1" translate="no">
                                                {thread.merchantName || thread.merchantId}
                                              </div>
                                              <div className="break-all text-slate-500">
                                                {thread.merchantId} | {thread.merchantEmail || "-"} | 消息 {thread.messages.length}
                                              </div>
                                              <div className="line-clamp-2 break-all text-slate-500">
                                                最新：{latestMessage ? `${fmt(latestMessage.createdAt)} ${latestMessage.text}` : "-"}
                                              </div>
                                            </div>
                                          );
                                        })
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <details className="rounded border bg-white p-3">
                                  <summary className="cursor-pointer font-semibold text-slate-900">完整原始备份 JSON</summary>
                                  <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-950 p-3 text-[11px] leading-5 text-slate-100">
                                    {JSON.stringify(detailSnapshot, null, 2)}
                                  </pre>
                                </details>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="rounded-lg border bg-white p-4">
                  <h2 className="mb-2 font-semibold">最近发布记录</h2>
                  <div className="space-y-1">
                    {state.publishRecords.slice(0, 12).map((record) => (
                      <div key={record.id} className="flex items-center justify-between rounded border px-3 py-2 text-xs">
                        <span>{siteMap.get(record.siteId)} v{record.version}</span>
                        <span>{publishStatusLabel(record.status)}</span>
                        <span>{fmt(record.at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            ) : null}

            {activeMenu === "logs" ? (
              <section className="space-y-4">
                <div className="rounded-lg border bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">审计日志</h2>
                      <div className="text-xs text-slate-500">
                        {logFilterActive
                          ? `筛选结果：审计命中 ${filteredAuditRows.length} 条，告警命中 ${filteredAlertRows.length} 条`
                          : "支持按时间段、动作、操作人、目标、详情、告警标题和消息搜索。"}
                      </div>
                    </div>
                    <div className="grid min-w-[280px] flex-1 gap-2 md:max-w-5xl md:grid-cols-[1fr_190px_190px_auto]">
                      <input
                        className="w-full rounded border px-3 py-2 text-sm"
                        value={logKeyword}
                        onChange={(event) => setLogKeyword(event.target.value)}
                        placeholder="搜索动作 / 操作人 / 站点ID / 详情 / 告警内容"
                      />
                      <label className="grid gap-1 text-[11px] text-slate-500">
                        <span>开始时间</span>
                        <input
                          type="datetime-local"
                          className="rounded border px-3 py-2 text-sm text-slate-900"
                          value={logStartAt}
                          onChange={(event) => setLogStartAt(event.target.value)}
                        />
                      </label>
                      <label className="grid gap-1 text-[11px] text-slate-500">
                        <span>结束时间</span>
                        <input
                          type="datetime-local"
                          className="rounded border px-3 py-2 text-sm text-slate-900"
                          value={logEndAt}
                          onChange={(event) => setLogEndAt(event.target.value)}
                        />
                      </label>
                      {logFilterActive ? (
                        <button
                          type="button"
                          className="self-end rounded border px-3 py-2 text-sm hover:bg-slate-50"
                          onClick={() => {
                            setLogKeyword("");
                            setLogStartAt("");
                            setLogEndAt("");
                          }}
                        >
                          清空筛选
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="space-y-1">
                    {filteredAuditRows.length === 0 ? (
                      <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-slate-500">
                        没有匹配到审计日志。
                      </div>
                    ) : (
                      filteredAuditRows.map((item) => (
                        <div key={item.id} className="rounded border px-3 py-2 text-xs">
                          <div className="font-medium">{item.action}</div>
                          <div className="text-slate-500">{fmt(item.at)} | {item.operator} | {item.targetType}:{item.targetId}</div>
                          <div className="text-slate-500">{item.detail}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-lg border bg-white p-4">
                  <h2 className="mb-2 font-semibold">系统告警</h2>
                  <div className="space-y-1">
                    {filteredAlertRows.length === 0 ? (
                      <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-slate-500">
                        没有匹配到系统告警。
                      </div>
                    ) : (
                      filteredAlertRows.map((alert) => (
                        <div key={alert.id} className="rounded border px-3 py-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span>{alert.title}</span>
                            <span className={`rounded border px-2 py-0.5 ${badgeClass(alert.level)}`}>{alert.level}</span>
                          </div>
                          <div className="text-slate-500">
                            创建：{fmt(alert.createdAt)} | 处理：{alert.resolvedAt ? fmt(alert.resolvedAt) : "-"} | {alert.resolvedBy || "-"}
                          </div>
                          <div className="text-slate-500">{alert.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}
