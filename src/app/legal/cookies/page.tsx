"use client";
import { useI18n } from "@/components/I18nProvider";
import { cookieConsentCopy } from "@/lib/faollaCookieConsentCopy";
import { openFaollaCookieSettings } from "@/lib/faollaCookieConsent";

export default function CookieSettingsPage() {
  const { locale } = useI18n();
  const copy = cookieConsentCopy(locale);
  return <main className="mx-auto min-h-screen max-w-3xl px-5 py-12 pb-64 text-slate-900">
    <h1 className="text-3xl font-bold">{copy.title}</h1><p className="mt-4 leading-7">{copy.description}</p>
    {[[copy.necessary, copy.necessaryDetail], [copy.preferences, copy.preferencesDetail], [copy.analytics, copy.analyticsDetail]].map(([title, detail]) => <section key={title} className="mt-6 rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 leading-7">{detail}</p></section>)}
    <p className="mt-6 leading-7">{copy.local}</p><p className="mt-4 leading-7">{copy.future}</p><p className="mt-4 leading-7">{copy.limits}</p>
    <button type="button" className="mt-6 rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white" onClick={openFaollaCookieSettings}>{copy.manage}</button>
  </main>;
}
