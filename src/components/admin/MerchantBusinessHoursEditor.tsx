"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  MERCHANT_BUSINESS_HOURS_DAYS,
  MERCHANT_BUSINESS_HOURS_MAX_EXCEPTIONS,
  MERCHANT_BUSINESS_HOURS_MAX_INTERVALS,
  validateMerchantBusinessHours,
  type MerchantBusinessHours,
  type MerchantBusinessHourRange,
} from "@/lib/merchantBusinessHours";

const DAY_LABELS = {
  mon: "周一", tue: "周二", wed: "周三", thu: "周四", fri: "周五", sat: "周六", sun: "周日",
};
const FIELD_CLASS = "min-h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900";
const BUTTON_CLASS = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45";
const EMPTY_HOURS: MerchantBusinessHours = { weekly: {}, exceptions: [] };
const EMPTY_RANGE: MerchantBusinessHourRange = { opens: "", closes: "" };
const HOURS_API = "/api/merchant-domain-binding";
const READ_FAILURE = "暂时无法读取营业时间，请重试。";
const SAVE_FAILURE = "未能确认营业时间已保存。填写内容已保留，请重试。";
const PROFILE_NOT_READY = "请先保存商户基本资料，再设置营业时间。";
const REQUEST_TIMEOUT_MS = 15_000;

function validationMessage(reason: unknown) {
  switch (reason) {
    case "invalid_time": return "请填写每段的开始和结束时间。";
    case "invalid_range": return "结束时间必须晚于开始时间；跨午夜请分两天填写。";
    case "overlapping_intervals": return "同一天的营业时段不能重叠。";
    case "too_many_intervals": return "一天的营业时段数量已达上限。";
    case "invalid_date": return "请输入有效日期，格式为 YYYY-MM-DD。";
    case "duplicate_date": return "同一天只能设置一条节假日或特殊日期记录。";
    case "too_many_exceptions": return "特殊日期数量已达上限。";
    default: return "营业时间格式有误，请检查后重试。";
  }
}

function readHours(payload: unknown, merchantId: string) {
  if (!payload || typeof payload !== "object" || !("ok" in payload) || payload.ok !== true ||
    !("merchantId" in payload) || payload.merchantId !== merchantId || !("businessHours" in payload)) return null;
  const result = validateMerchantBusinessHours(payload.businessHours);
  return result.ok ? { hours: result.value ?? EMPTY_HOURS } : null;
}

function formatDateInput(value: string) {
  const digits = value.replace(/[^0-9]/g, "").slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)].filter(Boolean).join("-");
}

function HoursRanges({ ranges, onChange, canRemoveLast = true }: {
  ranges: MerchantBusinessHourRange[];
  onChange: (ranges: MerchantBusinessHourRange[]) => void;
  canRemoveLast?: boolean;
}) {
  const changeTime = (index: number, key: "opens" | "closes", value: string) => {
    onChange(ranges.map((range, row) => row === index ? { ...range, [key]: value } : range));
  };
  return (
    <div className="min-w-0 space-y-2">
      {ranges.map((range, index) => (
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <label className="min-w-0 space-y-1">
            <span className="text-xs text-slate-600">开始时间</span>
            <input type="time" step={60} className={FIELD_CLASS} value={range.opens}
              onChange={(event) => changeTime(index, "opens", event.target.value)} />
          </label>
          <label className="min-w-0 space-y-1">
            <span className="text-xs text-slate-600">结束时间</span>
            <input type="time" step={60} className={FIELD_CLASS} value={range.closes === "24:00" ? "00:00" : range.closes}
              onChange={(event) => changeTime(index, "closes", event.target.value === "00:00" ? "24:00" : event.target.value)} />
          </label>
          <button type="button" className={`${BUTTON_CLASS} col-span-2 justify-self-end sm:col-span-1`}
            disabled={!canRemoveLast && ranges.length === 1}
            onClick={() => onChange(ranges.filter((_, row) => row !== index))}>移除时段</button>
        </div>
      ))}
      <button type="button" className={BUTTON_CLASS} disabled={ranges.length >= MERCHANT_BUSINESS_HOURS_MAX_INTERVALS}
        onClick={() => onChange([...ranges, { ...EMPTY_RANGE }])}>添加时段</button>
    </div>
  );
}

export default function MerchantBusinessHoursEditor({ merchantId }: { merchantId: string }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [draft, setDraft] = useState<MerchantBusinessHours>(EMPTY_HOURS);
  const [saved, setSaved] = useState<MerchantBusinessHours>(EMPTY_HOURS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const configured = Object.values(saved.weekly).some((ranges) => ranges.length > 0) || saved.exceptions.length > 0;

  async function load() {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoadState("loading");
    setError("");
    const timeout = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      setLoadState("failed");
      setError(READ_FAILURE);
    }, REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`${HOURS_API}?merchantId=${encodeURIComponent(merchantId)}`, {
        cache: "no-store", credentials: "same-origin", signal: controller.signal,
      });
      const payload = await response.json().catch(() => null);
      const result = response.ok ? readHours(payload, merchantId) : null;
      if (controller.signal.aborted) return;
      if (result) {
        setDraft(result.hours);
        setSaved(result.hours);
        setLoadState("ready");
      } else {
        setLoadState("failed");
        setError(payload?.error === "merchant_profile_not_ready" ? PROFILE_NOT_READY
          : response.status === 401 ? "登录状态已失效，请重新登录后读取营业时间。" : READ_FAILURE);
      }
    } catch {
      if (!controller.signal.aborted) {
        setLoadState("failed");
        setError(READ_FAILURE);
      }
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  async function save() {
    if (loadState !== "ready" || activeRequest.current || !dirty) return;
    setSuccess(false);
    setError("");
    const validated = validateMerchantBusinessHours(draft);
    if (!validated.ok) {
      setError(validationMessage(validated.error));
      return;
    }
    const controller = new AbortController();
    activeRequest.current = controller;
    setSaving(true);
    const timeout = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      setSaving(false);
      setError(SAVE_FAILURE);
    }, REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(HOURS_API, {
        method: "PATCH", credentials: "same-origin", signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ merchantId, businessHours: validated.value }),
      });
      const payload = await response.json().catch(() => null);
      const result = response.ok ? readHours(payload, merchantId) : null;
      if (controller.signal.aborted) return;
      if (result) {
        setDraft(result.hours);
        setSaved(result.hours);
        setSuccess(true);
      } else {
        setError(payload?.error === "invalid_business_hours" ? validationMessage(payload.reason)
          : payload?.error === "merchant_profile_not_ready" ? PROFILE_NOT_READY
          : payload?.error === "merchant_business_hours_conflict" ? "商户资料刚有更新。填写内容已保留，请重试。"
          : response.status === 401 ? "登录状态已失效。填写内容已保留，请重新登录后重试。" : SAVE_FAILURE);
      }
    } catch {
      if (!controller.signal.aborted) setError(SAVE_FAILURE);
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === controller) activeRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  function changeDraft(next: MerchantBusinessHours) {
    setDraft(next);
    setSuccess(false);
    setError("");
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
      <h3>
        <button type="button" className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-3 text-left text-sm font-semibold text-slate-900"
          aria-expanded={open} aria-controls={panelId} onClick={() => {
            setOpen(!open);
            if (!open && loadState === "idle") void load();
          }}>
          <span>营业时间</span>
          <span className="text-xs font-medium text-slate-600">
            {dirty ? "有未保存的修改" : loadState === "ready" ? (configured ? "已设置" : "未设置") : open ? "收起" : "选填 · 设置"}
          </span>
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="space-y-3 border-t border-slate-200 px-3 py-3">
        <p className="text-xs leading-5 text-slate-600">请按门店当地时间填写。此设置仅在后台管理，不会自动显示在官网，也不会改变预约开放时段。</p>
        {loadState === "loading" ? <p role="status" className="text-sm text-slate-600">正在读取营业时间…</p> : null}
        {loadState === "failed" ? <button type="button" className={BUTTON_CLASS} onClick={() => void load()}>重试读取</button> : null}
        {loadState === "ready" ? (
          <fieldset disabled={saving} className="min-w-0 space-y-4">
            <div>
              <h4 className="mb-1 text-sm font-semibold">每周营业时间</h4>
              <p className="mb-2 text-xs leading-5 text-slate-600">一天可设多段；跨午夜请分两天填，结束时间 00:00 表示营业到当天午夜。</p>
              <div className="grid gap-2 xl:grid-cols-2">
                {MERCHANT_BUSINESS_HOURS_DAYS.map((day) => (
                  <fieldset key={day} className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 pb-2.5">
                    <legend className="px-1 text-xs font-semibold text-slate-700">{DAY_LABELS[day]}</legend>
                    {!draft.weekly[day]?.length ? <p className="mb-1 text-xs text-slate-500">未设置</p> : null}
                    <HoursRanges ranges={draft.weekly[day] ?? []} onChange={(ranges) => {
                      const weekly = { ...draft.weekly };
                      if (ranges.length) weekly[day] = ranges;
                      else delete weekly[day];
                      changeDraft({ ...draft, weekly });
                    }} />
                  </fieldset>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">节假日与特殊日期</h4>
              <p className="text-xs leading-5 text-slate-600">选择日期后，可设全天休息或单独时段；该日期优先于每周营业时间。</p>
              {draft.exceptions.map((exception, index) => {
                const updateException = (next: typeof exception) => changeDraft({ ...draft, exceptions: draft.exceptions.map((item, row) => row === index ? next : item) });
                return (
                  <fieldset key={index} className="min-w-0 space-y-2 rounded-lg border border-slate-200 bg-white px-2.5 pb-2.5">
                    <legend className="px-1 text-xs font-semibold text-slate-700">特殊日期 {index + 1}</legend>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="min-w-0 flex-1 basis-28 space-y-1">
                        <span className="text-xs text-slate-600">日期</span>
                        <input type="text" inputMode="numeric" placeholder="YYYY-MM-DD" maxLength={10} autoComplete="off" translate="no" data-no-translate="1"
                          className={FIELD_CLASS} value={exception.date} onChange={(event) => updateException({ ...exception, date: formatDateInput(event.target.value) })} />
                      </label>
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 focus-within:ring-2 focus-within:ring-sky-600">
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 11h18"/>
                        </svg>
                        <input type="date" aria-label="从日历选择日期"
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full"
                          value={/^\d{4}-\d{2}-\d{2}$/.test(exception.date) ? exception.date : ""}
                          onChange={(event) => updateException({ ...exception, date: event.target.value })} />
                      </div>
                      <label className="min-w-0 flex-1 basis-28 space-y-1">
                        <span className="text-xs text-slate-600">安排</span>
                        <select className={FIELD_CLASS} value={exception.intervals.length ? "hours" : "closed"} onChange={(event) =>
                          updateException({ ...exception, intervals: event.target.value === "closed" ? [] : [{ ...EMPTY_RANGE }] })}>
                          <option value="closed">全天休息</option>
                          <option value="hours">自定义时段</option>
                        </select>
                      </label>
                      <button type="button" className={BUTTON_CLASS} onClick={() => changeDraft({ ...draft, exceptions: draft.exceptions.filter((_, row) => row !== index) })}>移除日期</button>
                    </div>
                    {exception.intervals.length ? <HoursRanges ranges={exception.intervals} canRemoveLast={false}
                      onChange={(intervals) => updateException({ ...exception, intervals })} /> : null}
                  </fieldset>
                );
              })}
              <button type="button" className={BUTTON_CLASS} disabled={draft.exceptions.length >= MERCHANT_BUSINESS_HOURS_MAX_EXCEPTIONS}
                onClick={() => changeDraft({ ...draft, exceptions: [...draft.exceptions, { date: "", intervals: [] }] })}>添加特殊日期</button>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button type="button" className={BUTTON_CLASS} disabled={!dirty} onClick={() => changeDraft(saved)}>恢复已保存内容</button>
              <button type="button" disabled={!dirty || saving} onClick={() => void save()}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-45">
                {saving ? "保存中…" : "保存营业时间"}
              </button>
            </div>
          </fieldset>
        ) : null}
        {error ? <p role="alert" className="text-xs text-rose-700">{error}</p> : null}
        {success ? <p role="status" className="text-xs text-emerald-700">营业时间已保存。</p> : null}
      </div>
    </section>
  );
}
