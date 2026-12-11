"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/I18nProvider";
import { cookieConsentCopy } from "@/lib/faollaCookieConsentCopy";
import { FAOLLA_COOKIE_SETTINGS_EVENT, openFaollaCookieSettings, readFaollaCookieConsent, writeFaollaCookieConsent } from "@/lib/faollaCookieConsent";
import { useFaollaCookieConsent } from "@/lib/useFaollaCookieConsent";
import { useHydrated } from "@/lib/useHydrated";

const button = "rounded-xl border border-slate-400 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

// Only public, document-scrolling surfaces mount the automatic notice. The
// global manager below never occupies space in a full-screen business shell.
export function FaollaCookieConsentNotice() {
  const { locale } = useI18n();
  const copy = cookieConsentCopy(locale);
  const consent = useFaollaCookieConsent();
  const hydrated = useHydrated();
  if (!hydrated || window.parent !== window || document.documentElement.dataset.faollaAppShell === "true"
    || window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true) return null;
  if (consent === undefined) return null;
  if (consent) return <div translate="no" data-no-translate="1" className="flex justify-end border-b border-slate-200 bg-white px-4 py-2"><button type="button" onClick={openFaollaCookieSettings} className={button} aria-haspopup="dialog">{copy.manage}</button></div>;
  return <section translate="no" data-no-translate="1" aria-label={copy.title} data-faolla-cookie-banner className="border-b border-slate-300 bg-white p-4 text-slate-900">
    <div className="mx-auto flex max-w-6xl flex-col gap-3 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1"><h2 className="font-semibold">{copy.title}</h2><p className="mt-1 text-sm leading-6">{copy.description} <Link className="underline" href="/legal/cookies">{copy.details}</Link></p></div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button type="button" className={button} onClick={() => writeFaollaCookieConsent({ preferences: false, analytics: false })}>{copy.reject}</button>
        <button type="button" className={button} onClick={openFaollaCookieSettings}>{copy.manage}</button>
        <button type="button" className={button} onClick={() => writeFaollaCookieConsent({ preferences: true, analytics: true })}>{copy.accept}</button>
      </div>
    </div>
  </section>;
}

export default function FaollaCookieConsentBanner() {
  const { locale } = useI18n();
  const copy = cookieConsentCopy(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const [preferences, setPreferences] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    const open = () => {
      const current = readFaollaCookieConsent();
      setPreferences(current?.preferences === true);
      setAnalytics(current?.analytics === true);
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    window.addEventListener(FAOLLA_COOKIE_SETTINGS_EVENT, open);
    return () => window.removeEventListener(FAOLLA_COOKIE_SETTINGS_EVENT, open);
  }, []);

  function decide(nextPreferences: boolean, nextAnalytics: boolean) {
    writeFaollaCookieConsent({ preferences: nextPreferences, analytics: nextAnalytics });
    dialog.current?.close();
  }
  return <dialog ref={dialog} translate="no" data-no-translate="1" aria-labelledby="faolla-cookie-settings-title" className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-2xl backdrop:bg-slate-950/60" onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="flex items-start justify-between gap-4"><h2 id="faolla-cookie-settings-title" className="text-lg font-bold">{copy.title}</h2><button type="button" className={button} onClick={() => dialog.current?.close()}>{copy.close}</button></div>
      <div className="mt-4 space-y-3">
        <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-semibold">{copy.necessary} · {copy.always}</h3><p className="mt-1 text-sm leading-6">{copy.necessaryDetail}</p></section>
        <label className="block rounded-xl border border-slate-200 p-4"><span className="flex items-center justify-between gap-4"><span className="font-semibold">{copy.preferences}</span><input type="checkbox" className="h-5 w-5 shrink-0" checked={preferences} onChange={(event) => setPreferences(event.target.checked)} /></span><span className="mt-1 block text-sm leading-6">{copy.preferencesDetail}</span></label>
        <label className="block rounded-xl border border-slate-200 p-4"><span className="flex items-center justify-between gap-4"><span className="font-semibold">{copy.analytics}</span><input type="checkbox" className="h-5 w-5 shrink-0" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} /></span><span className="mt-1 block text-sm leading-6">{copy.analyticsDetail}</span></label>
        <p className="text-sm leading-6">{copy.local}</p><p className="text-sm leading-6">{copy.future}</p>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className={button} onClick={() => decide(false, false)}>{copy.reject}</button><button type="button" className={button} onClick={() => decide(preferences, analytics)}>{copy.save}</button></div>
    </dialog>;
}
