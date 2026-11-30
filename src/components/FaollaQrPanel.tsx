"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { normalizePublicAssetUrl } from "@/lib/publicAssetUrl";

type FaollaQrPanelProps = {
  contained?: boolean;
  profileName: string;
  profileSubtitle: string;
  avatarUrl?: string;
  avatarFallback?: string;
  qrUrl: string;
  note: string;
  onBack: () => void;
  onScanResult: (value: string) => void;
  onResetQr?: () => Promise<void> | void;
};

function trimText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function getAvatarFallback(value: string) {
  const normalized = value.trim();
  return normalized ? normalized.slice(0, 2).toUpperCase() : "FA";
}

async function readQrImage(file: File, signal: AbortSignal) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error("请选择不超过 10 MB 的 JPG、PNG 或 WebP 二维码图片。");
  }
  const url = URL.createObjectURL(file), image = new Image();
  let abort = () => {};
  try {
    await new Promise<void>((resolve, reject) => {
      abort = () => { image.src = ""; reject(new Error("图片识别已取消。")); };
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("图片无法读取，请重新选择。"));
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort(); else image.src = url;
    });
    if (signal.aborted) throw new Error("图片识别已取消。");
    const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("浏览器暂不支持图片识别。");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const value = trimText(jsQR(pixels.data, canvas.width, canvas.height, { inversionAttempts: "attemptBoth" })?.data);
    if (!value) throw new Error("未识别到二维码，请选择清晰完整的二维码图片。");
    return value;
  } finally {
    signal.removeEventListener("abort", abort);
    URL.revokeObjectURL(url);
  }
}

export default function FaollaQrPanel({
  contained = false,
  profileName,
  profileSubtitle,
  avatarUrl,
  avatarFallback,
  qrUrl,
  note,
  onBack,
  onScanResult,
  onResetQr,
}: FaollaQrPanelProps) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerMessage, setScannerMessage] = useState("");
  const [resettingQr, setResettingQr] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [readingImage, setReadingImage] = useState(false);
  const imageReadRef = useRef<AbortController | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanFrameRef = useRef<number | null>(null);

  useEffect(() => () => imageReadRef.current?.abort(), []);

  useEffect(() => {
    let cancelled = false;
    setQrDataUrl("");
    if (!qrUrl) return;
    void QRCode.toDataURL(qrUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 720,
      color: {
        dark: "#020617",
        light: "#ffffff",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setShareMessage("二维码生成失败，请稍后重试");
      });
    return () => {
      cancelled = true;
    };
  }, [qrUrl]);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [avatarUrl]);

  const stopScanner = useCallback(() => {
    if (scanFrameRef.current !== null) {
      window.cancelAnimationFrame(scanFrameRef.current);
      scanFrameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!scannerActive) return;
    let cancelled = false;

    const scan = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        scanFrameRef.current = window.requestAnimationFrame(scan);
        return;
      }

      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width <= 0 || height <= 0) {
        scanFrameRef.current = window.requestAnimationFrame(scan);
        return;
      }

      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        scanFrameRef.current = window.requestAnimationFrame(scan);
        return;
      }
      context.drawImage(video, 0, 0, width, height);
      const imageData = context.getImageData(0, 0, width, height);
      const code = jsQR(imageData.data, width, height, { inversionAttempts: "attemptBoth" });
      const value = trimText(code?.data);
      if (value) {
        cancelled = true;
        stopScanner();
        setScannerActive(false);
        setScannerMessage("");
        onScanResult(value);
        return;
      }
      scanFrameRef.current = window.requestAnimationFrame(scan);
    };

    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("camera_unavailable");
        }
        setScannerMessage("正在打开摄像头...");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        await video.play();
        setScannerMessage("将二维码放入取景框");
        scan();
      } catch {
        if (!cancelled) {
          stopScanner();
          setScannerActive(false);
          setScannerMessage("无法打开摄像头，请检查浏览器权限");
        }
      }
    })();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [onScanResult, scannerActive, stopScanner]);

  async function shareQr() {
    setShareMessage("");
    try {
      if (navigator.share) {
        await navigator.share({
          title: profileName || "Faolla 二维码",
          text: profileSubtitle || "Faolla 二维码",
          url: qrUrl,
        });
        return;
      }
      await navigator.clipboard?.writeText(qrUrl);
      setShareMessage("链接已复制");
    } catch {
      setShareMessage("分享失败，请稍后重试");
    }
  }

  async function resetQr() {
    if (!qrUrl || resettingQr) return;
    setShareMessage("");
    try {
      setResettingQr(true);
      if (onResetQr) {
        setQrDataUrl("");
        await onResetQr();
        setShareMessage("二维码已重置");
        return;
      }
      setQrDataUrl("");
      const nextDataUrl = await QRCode.toDataURL(qrUrl, { errorCorrectionLevel: "M", margin: 1, width: 720 });
      setQrDataUrl(nextDataUrl);
      setShareMessage("二维码已刷新");
    } catch {
      setShareMessage("二维码重置失败，请稍后重试");
    } finally {
      setResettingQr(false);
    }
  }

  const fallback = getAvatarFallback(avatarFallback || profileName);
  const normalizedAvatarUrl = normalizePublicAssetUrl(avatarUrl || "");
  const showAvatarImage = Boolean(normalizedAvatarUrl && !avatarLoadFailed);

  return (
    <div className={contained ? "relative flex min-h-0 flex-col rounded-2xl bg-slate-50 px-3 py-4 text-slate-950" : "relative flex h-full min-h-0 flex-col overflow-hidden bg-slate-50 px-4 pb-[calc(var(--faolla-mobile-safe-bottom)+6.75rem)] pt-[calc(var(--faolla-mobile-safe-top)+0.75rem)] text-slate-950"}>
      <div className="flex shrink-0 items-center justify-between">
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-950 shadow-[0_12px_26px_rgba(15,23,42,0.08)]"
          onClick={onBack}
          aria-label="返回"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
            <path d="M19 12H7M12 7l-5 5 5 5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="square" strokeLinejoin="miter" />
          </svg>
        </button>
        <div className="text-lg font-semibold">二维码</div>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-950 shadow-[0_12px_26px_rgba(15,23,42,0.08)] disabled:opacity-45"
          onClick={() => {
            void shareQr();
          }}
          disabled={!qrUrl}
          aria-label="分享二维码"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
            <path d="M12 16V4m0 0 4 4m-4-4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M5 14v3.5A2.5 2.5 0 0 0 7.5 20h9A2.5 2.5 0 0 0 19 17.5V14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="mx-auto flex min-h-0 w-full max-w-[360px] flex-1 flex-col items-center justify-center pt-10">
        <section className="relative w-full rounded-[30px] bg-white px-5 pb-5 pt-12 text-center shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <div data-no-translate="1" translate="no" className="absolute left-1/2 top-0 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border-4 border-slate-50 bg-slate-900 text-base font-semibold text-white">
            {showAvatarImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={normalizedAvatarUrl}
                alt={profileName}
                className="h-full w-full rounded-full object-cover"
                onError={() => setAvatarLoadFailed(true)}
              />
            ) : (
              fallback
            )}
          </div>
          <div data-no-translate="1" translate="no" className="truncate text-[22px] font-semibold leading-tight">{profileName || "Faolla"}</div>
          <div className="mt-1 truncate text-sm text-slate-500">{profileSubtitle}</div>
          <div
            className="mx-auto mt-5 flex aspect-square items-center justify-center rounded-[22px] bg-white p-1.5"
            style={{ width: "min(72vw, 296px, 36dvh)" }}
          >
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt="Faolla 二维码" className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-[22px] bg-slate-50 text-sm text-slate-400">
                {qrUrl ? "正在生成二维码..." : "二维码暂不可用"}
              </div>
            )}
          </div>
          <button
            type="button"
            className="mt-2 h-9 w-full rounded-full text-sm font-semibold text-emerald-700 disabled:text-slate-300"
            onClick={() => {
              void resetQr();
            }}
            disabled={!qrUrl || resettingQr}
          >
            {resettingQr ? "正在重置..." : "重置二维码"}
          </button>
        </section>
        <p className="mx-auto mt-3 max-w-[330px] text-center text-xs leading-5 text-slate-500">{note}</p>
        {shareMessage || scannerMessage ? (
          <div className="mt-3 text-center text-xs font-medium text-emerald-700">{shareMessage || scannerMessage}</div>
        ) : null}
      </div>

      <div className={contained ? "mx-auto mt-5 w-full max-w-[360px]" : "fixed inset-x-4 bottom-[calc(var(--faolla-mobile-safe-bottom)+5.5rem)] z-30 mx-auto max-w-[360px]"}>
        <button
          type="button"
          className={`${contained ? "min-h-12 rounded-2xl text-base" : "h-[5.6rem] rounded-full text-xl"} w-full bg-emerald-600 py-3 font-semibold text-white shadow-[0_16px_36px_rgba(16,185,129,0.24)] active:scale-[0.99]`}
          onClick={() => {
            const policy = (document as Document & { permissionsPolicy?: { allowsFeature: (feature: string) => boolean }; featurePolicy?: { allowsFeature: (feature: string) => boolean } });
            if (contained && (policy.permissionsPolicy ?? policy.featurePolicy)?.allowsFeature("camera") === false) {
              setScannerMessage("当前网页未开放摄像头，请选择二维码图片识别。");
              return;
            }
            setScannerActive(true);
          }}
        >
          扫描
        </button>
        {contained ? <label className="mt-3 flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-800">
          {readingImage ? "正在识别图片…" : "识别二维码图片"}
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="选择二维码图片" className="sr-only" disabled={readingImage} onChange={event => {
            const file = event.target.files?.[0]; event.target.value = "";
            if (!file) return;
            imageReadRef.current?.abort();
            const controller = new AbortController(); imageReadRef.current = controller;
            setReadingImage(true); setScannerMessage(""); setShareMessage("");
            void readQrImage(file, controller.signal).then(value => { if (!controller.signal.aborted) onScanResult(value); })
              .catch(error => { if (!controller.signal.aborted) setScannerMessage(error instanceof Error ? error.message : "图片识别失败，请重试。"); })
              .finally(() => { if (!controller.signal.aborted) setReadingImage(false); });
          }} />
        </label> : null}
        {contained ? <p className="mt-2 text-center text-xs leading-5 text-slate-500">图片仅在本设备识别，不上传服务器。</p> : null}
      </div>

      {scannerActive ? (
        <div className="fixed inset-0 z-[2147483600] flex flex-col bg-slate-950 text-white">
          <div className="flex items-center justify-between px-5 pt-[calc(var(--faolla-mobile-safe-top)+1rem)]">
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10"
              onClick={() => setScannerActive(false)}
              aria-label="关闭扫描"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
            <div className="text-sm font-medium text-white/80">{scannerMessage || "扫描二维码"}</div>
            <div className="h-11 w-11" />
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-6">
            <video ref={videoRef} className="h-full max-h-[70vh] w-full rounded-[28px] object-cover" muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-x-12 top-1/2 aspect-square -translate-y-1/2 rounded-[30px] border-2 border-white/80 shadow-[0_0_0_999px_rgba(2,6,23,0.38)]" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
