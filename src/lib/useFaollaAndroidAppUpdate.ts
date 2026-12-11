"use client";

import { useCallback, useEffect, useState } from "react";

export const FAOLLA_DISPLAY_VERSION = "1.0";
export const FAOLLA_ANDROID_BUILD = 51;
export const FAOLLA_ANDROID_MANIFEST_URL = "/downloads/faolla-android-version.json";
export const FAOLLA_ANDROID_APK_URL = "/downloads/faolla-android.apk";
const FAOLLA_WEB_VERSION_URL = "/api/app-web-version";
const FAOLLA_GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.faolla.app";
const FAOLLA_NATIVE_WEB_BUILD_STORAGE_KEY = "faolla:native-web-build:v1";
const FAOLLA_NATIVE_WEB_CACHE_BUILD_STORAGE_KEY = "faolla:native-web-cache-build:v1";
const FAOLLA_NATIVE_WEB_RELOAD_STORAGE_KEY = "faolla:native-web-build-reload:v1";

export type FaollaAndroidUpdateDownloadStatus =
  | "idle"
  | "downloading"
  | "downloaded"
  | "installing"
  | "failed";

type FaollaNativeUpdateBridge = {
  getDistribution?: () => string;
  hideLaunchCover?: () => void;
  downloadUpdate?: (url: string) => void;
  installDownloadedUpdate?: () => void;
  downloadAndInstall?: (url: string) => void;
};

type FaollaNativeUpdateWindow = Window &
  typeof globalThis & {
    FaollaNativeUpdates?: FaollaNativeUpdateBridge;
  };

type NativeUpdateEventDetail = {
  status?: unknown;
  progress?: unknown;
  message?: unknown;
};

type FaollaUpdateKind = "none" | "web" | "android" | "store";
type AndroidUpdateChannel = "direct" | "play" | "unavailable";

type FaollaAndroidAppUpdateData = {
  checking: boolean;
  supported: boolean;
  platform: string;
  updateAvailable: boolean;
  updateKind: FaollaUpdateKind;
  currentVersion: string;
  currentBuild: number;
  latestVersion: string;
  latestBuild: number;
  latestWebBuildId: string;
  apkUrl: string;
  error: string;
  downloadStatus: FaollaAndroidUpdateDownloadStatus;
  downloadProgress: number;
  downloadMessage: string;
  stagedInstallSupported: boolean;
};

export type FaollaAndroidAppUpdateState = FaollaAndroidAppUpdateData & {
  downloadUpdate: () => void;
  installUpdate: () => void;
  resetDownloadState: () => void;
};

type FaollaAndroidAppUpdateOptions = {
  enabled?: boolean;
};

const DEFAULT_STATE: FaollaAndroidAppUpdateData = {
  checking: true,
  supported: false,
  platform: "web",
  updateAvailable: false,
  updateKind: "none",
  currentVersion: FAOLLA_DISPLAY_VERSION,
  currentBuild: 0,
  latestVersion: FAOLLA_DISPLAY_VERSION,
  latestBuild: FAOLLA_ANDROID_BUILD,
  latestWebBuildId: "",
  apkUrl: FAOLLA_ANDROID_APK_URL,
  error: "",
  downloadStatus: "idle",
  downloadProgress: 0,
  downloadMessage: "",
  stagedInstallSupported: false,
};
const DISABLED_STATE: FaollaAndroidAppUpdateData = {
  ...DEFAULT_STATE,
  checking: false,
};

function readInteger(value: unknown, fallback = 0) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readBoolean(value: unknown, fallback = false) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["1", "true", "yes", "required"].includes(normalized)) return true;
    if (["0", "false", "no", "none"].includes(normalized)) return false;
  }
  return fallback;
}

function clampProgress(value: unknown) {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

function readString(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function resolveManifestApkUrl(rawValue: unknown) {
  const rawUrl = readString(rawValue, FAOLLA_ANDROID_APK_URL);
  if (typeof window === "undefined") return rawUrl;
  try {
    return new URL(rawUrl, window.location.origin).toString();
  } catch {
    return FAOLLA_ANDROID_APK_URL;
  }
}

function readNativeBridge() {
  if (typeof window === "undefined") return undefined;
  return (window as FaollaNativeUpdateWindow).FaollaNativeUpdates;
}

function readAndroidUpdateChannel(nativeBridge: FaollaNativeUpdateBridge | undefined): AndroidUpdateChannel {
  // Legacy direct builds predate distribution reporting.
  if (typeof nativeBridge?.getDistribution !== "function") return "direct";
  try {
    const channel = nativeBridge.getDistribution();
    if (channel === "play" || channel === "direct") return channel;
  } catch {
    // APK updates require a known direct build.
  }
  return "unavailable";
}

export function selectFaollaAndroidUpdate(input: {
  supported: boolean;
  channel: AndroidUpdateChannel;
  currentBuild: number;
  currentVersion: string;
  latestBuild: number;
  latestVersion: string;
  minimumNativeBuild: number;
  nativeBuildRequired: boolean;
  webUpdateAvailable: boolean;
}): { kind: FaollaUpdateKind; requiresNativeUpdate: boolean } {
  const { supported, channel, currentBuild, currentVersion, latestBuild, latestVersion, minimumNativeBuild,
    nativeBuildRequired, webUpdateAvailable } = input;
  if (!supported) return { kind: "none", requiresNativeUpdate: false };
  if (minimumNativeBuild > 0 && currentBuild <= 0) return { kind: "none", requiresNativeUpdate: true };
  const requiresNativeUpdate = (minimumNativeBuild > 0 && currentBuild < minimumNativeBuild) ||
    (nativeBuildRequired && (currentBuild > 0 && latestBuild > 0 ? latestBuild > currentBuild : latestVersion !== currentVersion));
  if (requiresNativeUpdate) {
    const kind = channel === "direct" ? "android" : channel === "play" ? "store" : "none";
    return { kind, requiresNativeUpdate: true };
  }
  return { kind: webUpdateAvailable ? "web" : "none", requiresNativeUpdate: false };
}

function hasStagedInstallBridge(nativeBridge: FaollaNativeUpdateBridge | undefined) {
  return (
    typeof nativeBridge?.downloadUpdate === "function" &&
    typeof nativeBridge.installDownloadedUpdate === "function"
  );
}

async function refreshFaollaServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const registrations = await navigator.serviceWorker.getRegistrations().catch(() => []);
  await Promise.all(
    registrations.map(async (registration) => {
      const target = registration.active ?? registration.waiting ?? registration.installing ?? navigator.serviceWorker.controller;
      target?.postMessage({ type: "CLEAR_RUNTIME_CACHES" });
      await registration.update().catch(() => undefined);
      registration.waiting?.postMessage({ type: "SKIP_WAITING" });
    }),
  );
}

async function clearFaollaRuntimeCaches() {
  await Promise.all([
    refreshFaollaServiceWorker(),
    typeof window !== "undefined" && "caches" in window
      ? window.caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((key) => key.startsWith("faolla-") && key !== "faolla-badge-state-v1")
                .map((key) => window.caches.delete(key)),
            ),
          )
          .catch(() => undefined)
      : Promise.resolve(),
  ]);
}

function readStoredNativeWebBuildId() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(FAOLLA_NATIVE_WEB_BUILD_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

async function fetchLatestWebBuildId() {
  if (typeof window === "undefined") return "";
  const url = new URL(FAOLLA_WEB_VERSION_URL, window.location.origin);
  url.searchParams.set("t", String(Date.now()));
  const response = await fetch(url.toString(), {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) return "";
  return readString(readRecord(await response.json().catch(() => null))?.buildId);
}

function markNativeWebBuildApplied(buildId: string) {
  if (typeof window === "undefined" || !buildId) return;
  try {
    window.localStorage.setItem(FAOLLA_NATIVE_WEB_BUILD_STORAGE_KEY, buildId);
    window.localStorage.setItem(FAOLLA_NATIVE_WEB_CACHE_BUILD_STORAGE_KEY, buildId);
    window.localStorage.setItem(FAOLLA_NATIVE_WEB_RELOAD_STORAGE_KEY, buildId);
  } catch {
    // Ignore storage failures; the reload still applies the latest web code.
  }
}

async function applyFaollaWebUpdate(buildId: string) {
  if (typeof window === "undefined") return;
  await clearFaollaRuntimeCaches();
  markNativeWebBuildApplied(buildId);
  const url = new URL(window.location.href);
  url.searchParams.set("appShell", "faolla");
  if (buildId) url.searchParams.set("__faollaWebBuild", buildId.slice(0, 12));
  window.location.replace(`${url.pathname}${url.search}${url.hash}`);
}

export function openFaollaAndroidUpdate(apkUrl: string) {
  if (typeof window === "undefined") return;
  const targetUrl = resolveManifestApkUrl(apkUrl);
  const nativeBridge = readNativeBridge();
  if (readAndroidUpdateChannel(nativeBridge) !== "direct") return;
  if (typeof nativeBridge?.downloadUpdate === "function") {
    nativeBridge.downloadUpdate(targetUrl);
    return;
  }
  if (typeof nativeBridge?.downloadAndInstall === "function") {
    nativeBridge.downloadAndInstall(targetUrl);
    return;
  }
  window.location.assign(targetUrl);
}

export function useFaollaAndroidAppUpdate(options?: FaollaAndroidAppUpdateOptions): FaollaAndroidAppUpdateState {
  const enabled = options?.enabled !== false;
  const [state, setState] = useState<FaollaAndroidAppUpdateData>(() => (enabled ? DEFAULT_STATE : DISABLED_STATE));

  useEffect(() => {
    if (!enabled) return;
    const handleNativeUpdateEvent = (event: Event) => {
      const detail = (event as CustomEvent<NativeUpdateEventDetail>).detail ?? {};
      const status = readString(detail.status);
      const progress = clampProgress(detail.progress);
      const message = readString(detail.message);

      if (status === "download-started" || status === "downloading") {
        setState((current) => ({
          ...current,
          downloadStatus: "downloading",
          downloadProgress: status === "download-started" ? 0 : progress,
          downloadMessage: message,
        }));
        return;
      }

      if (status === "downloaded") {
        setState((current) => ({
          ...current,
          downloadStatus: "downloaded",
          downloadProgress: 100,
          downloadMessage: message,
        }));
        return;
      }

      if (status === "installing") {
        setState((current) => ({
          ...current,
          downloadStatus: "installing",
          downloadProgress: 100,
          downloadMessage: message,
        }));
        return;
      }

      if (status === "failed") {
        setState((current) => ({
          ...current,
          downloadStatus: "failed",
          downloadProgress: 0,
          downloadMessage: message || "下载失败，请重试。",
        }));
      }
    };

    window.addEventListener("faolla-native-update", handleNativeUpdateEvent);
    return () => {
      window.removeEventListener("faolla-native-update", handleNativeUpdateEvent);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const sync = async () => {
      let platform = "web";
      let supported = false;
      let currentVersion = FAOLLA_DISPLAY_VERSION;
      let currentBuild = 0;
      const nativeBridge = readNativeBridge();
      const channel = readAndroidUpdateChannel(nativeBridge);
      const stagedInstallSupported = channel === "direct" && hasStagedInstallBridge(nativeBridge);

      try {
        const [{ Capacitor }, { App }] = await Promise.all([import("@capacitor/core"), import("@capacitor/app")]);
        if (Capacitor.isNativePlatform()) {
          platform = Capacitor.getPlatform();
          if (platform === "android") {
            supported = true;
            const info = await App.getInfo();
            currentVersion = readString(info.version, FAOLLA_DISPLAY_VERSION);
            currentBuild = readInteger(info.build, 0);
          }
        }
      } catch {
        // Keep the detected platform. An unknown build cannot satisfy a known minimum.
      }

      try {
        const latestWebBuildIdTask = fetchLatestWebBuildId().catch(() => "");
        const manifestUrl = `${FAOLLA_ANDROID_MANIFEST_URL}?t=${Date.now()}`;
        const response = await fetch(manifestUrl, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const manifest = (await response.json()) as Record<string, unknown>;
        const latestVersion = readString(manifest.version, FAOLLA_DISPLAY_VERSION);
        const latestBuild = readInteger(manifest.build, FAOLLA_ANDROID_BUILD);
        const apkUrl = resolveManifestApkUrl(manifest.apkUrl);
        const nativeBuildRequired =
          readBoolean(manifest.nativeBuildRequired) || readBoolean(manifest.requiresNativeInstall);
        const minimumNativeBuild = readInteger(manifest.minimumNativeBuild, 0);
        const latestWebBuildId = await latestWebBuildIdTask;
        const storedWebBuildId = readStoredNativeWebBuildId();
        const webUpdateAvailable = Boolean(
          supported &&
            latestWebBuildId &&
            storedWebBuildId &&
            latestWebBuildId !== storedWebBuildId,
        );
        const { kind: updateKind, requiresNativeUpdate } = selectFaollaAndroidUpdate({
          supported, channel, currentBuild, currentVersion, latestBuild, latestVersion, minimumNativeBuild,
          nativeBuildRequired, webUpdateAvailable,
        });
        if (cancelled) return;
        if (!requiresNativeUpdate && supported && latestWebBuildId && !storedWebBuildId) {
          markNativeWebBuildApplied(latestWebBuildId);
        }
        if (updateKind === "web") {
          if (!cancelled) {
            setState((current) => ({
              ...current,
              checking: false,
              supported,
              platform,
              updateAvailable: false,
              updateKind: "none",
              currentVersion,
              currentBuild,
              latestVersion,
              latestBuild,
              latestWebBuildId,
              apkUrl,
              error: "",
              downloadStatus: "installing",
              downloadProgress: 100,
              downloadMessage: "",
              stagedInstallSupported,
            }));
          }
          await applyFaollaWebUpdate(latestWebBuildId).catch(() => {
            if (!cancelled) {
              setState((current) => ({
                ...current,
                checking: false,
                supported,
                platform,
                updateAvailable: false,
                updateKind: "none",
                currentVersion,
                currentBuild,
                latestVersion,
                latestBuild,
                latestWebBuildId,
                apkUrl,
                error: "",
                downloadStatus: "failed",
                downloadProgress: 0,
                downloadMessage: "",
                stagedInstallSupported,
              }));
            }
          });
          return;
        }
        const updateAvailable = updateKind !== "none";
        const retainDownload = updateKind === "android";
        if (!cancelled) {
          setState((current) => ({
            ...current,
            checking: false,
            supported,
            platform,
            updateAvailable,
            updateKind,
            currentVersion,
            currentBuild,
            latestVersion,
            latestBuild,
            latestWebBuildId,
            apkUrl,
            error: requiresNativeUpdate && !updateAvailable
              ? currentBuild <= 0 ? "暂时无法确认当前 App 版本。" : "请通过原安装渠道更新 Faolla。"
              : "",
            downloadStatus: retainDownload ? current.downloadStatus : "idle",
            downloadProgress: retainDownload ? current.downloadProgress : 0,
            downloadMessage: retainDownload ? current.downloadMessage : "",
            stagedInstallSupported,
          }));
        }
      } catch {
        if (!cancelled) {
          setState({
            ...DEFAULT_STATE,
            checking: false,
            supported,
            platform,
            currentVersion,
            currentBuild,
            updateKind: "none",
            error: "暂时无法检查更新。",
            stagedInstallSupported,
          });
        }
      }
    };

    void sync();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const downloadUpdate = useCallback(() => {
    if (!state.updateAvailable || state.downloadStatus === "downloading" || state.downloadStatus === "installing") {
      return;
    }
    if (state.updateKind === "web") {
      setState((current) => ({
        ...current,
        downloadStatus: "installing",
        downloadProgress: 100,
        downloadMessage: "正在热更新。",
      }));
      void applyFaollaWebUpdate(state.latestWebBuildId).catch(() => {
        setState((current) => ({
          ...current,
          downloadStatus: "failed",
          downloadProgress: 0,
          downloadMessage: "热更新失败，请重试。",
        }));
      });
      return;
    }
    if (state.updateKind === "store") {
      window.location.assign(FAOLLA_GOOGLE_PLAY_URL);
      return;
    }
    const targetUrl = resolveManifestApkUrl(state.apkUrl);
    const nativeBridge = readNativeBridge();
    if (readAndroidUpdateChannel(nativeBridge) !== "direct") return;
    if (typeof nativeBridge?.downloadUpdate === "function") {
      setState((current) => ({
        ...current,
        downloadStatus: "downloading",
        downloadProgress: 0,
        downloadMessage: "",
        stagedInstallSupported: true,
      }));
      nativeBridge.downloadUpdate(targetUrl);
      return;
    }
    if (typeof nativeBridge?.downloadAndInstall === "function") {
      setState((current) => ({
        ...current,
        downloadStatus: "installing",
        downloadProgress: 100,
        downloadMessage: "当前 App 需要先完成这次更新，之后将支持进度和手动安装。",
      }));
      nativeBridge.downloadAndInstall(targetUrl);
      return;
    }
    window.location.assign(targetUrl);
  }, [state.apkUrl, state.downloadStatus, state.latestWebBuildId, state.updateAvailable, state.updateKind]);

  const installUpdate = useCallback(() => {
    if (state.downloadStatus !== "downloaded") return;
    const nativeBridge = readNativeBridge();
    if (readAndroidUpdateChannel(nativeBridge) !== "direct" || typeof nativeBridge?.installDownloadedUpdate !== "function") {
      return;
    }
    setState((current) => ({
      ...current,
      downloadStatus: "installing",
      downloadProgress: 100,
      downloadMessage: "",
    }));
    nativeBridge.installDownloadedUpdate();
  }, [state.downloadStatus]);

  const resetDownloadState = useCallback(() => {
    setState((current) => ({
      ...current,
      downloadStatus: "idle",
      downloadProgress: 0,
      downloadMessage: "",
    }));
  }, []);

  return {
    ...state,
    downloadUpdate,
    installUpdate,
    resetDownloadState,
  };
}
