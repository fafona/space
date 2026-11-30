export const MERCHANT_BUSINESS_HOURS_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const MERCHANT_BUSINESS_HOURS_MAX_INTERVALS = 6;
export const MERCHANT_BUSINESS_HOURS_MAX_EXCEPTIONS = 60;

export type MerchantBusinessHoursDay = (typeof MERCHANT_BUSINESS_HOURS_DAYS)[number];

export type MerchantBusinessHourRange = { opens: string; closes: string };

export type MerchantBusinessHours = {
  weekly: Partial<Record<MerchantBusinessHoursDay, MerchantBusinessHourRange[]>>;
  // An explicit dated entry takes the place of that day's usual opening hours.
  // An empty interval list means closed that day, not "use weekly hours".
  exceptions: Array<{ date: string; intervals: MerchantBusinessHourRange[] }>;
};

type MerchantBusinessHoursError =
  | "invalid_shape"
  | "invalid_time"
  | "invalid_range"
  | "overlapping_intervals"
  | "too_many_intervals"
  | "invalid_date"
  | "duplicate_date"
  | "too_many_exceptions";

type Result<T> = { ok: true; value: T } | { ok: false; error: MerchantBusinessHoursError };

const DAYS = new Set<string>(MERCHANT_BUSINESS_HOURS_DAYS);
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function exactRecord(value: unknown, keys?: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  return !keys || Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function validCalendarDate(input: unknown): input is string {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input) || input.startsWith("0000-")) return false;
  const timestamp = Date.parse(`${input}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === input;
}

function validateIntervals(input: unknown): Result<MerchantBusinessHourRange[]> {
  if (!Array.isArray(input)) return { ok: false, error: "invalid_shape" };
  if (input.length > MERCHANT_BUSINESS_HOURS_MAX_INTERVALS) return { ok: false, error: "too_many_intervals" };
  const sorted: MerchantBusinessHourRange[] = [];
  for (const interval of input) {
    if (!exactRecord(interval, ["opens", "closes"])) return { ok: false, error: "invalid_shape" };
    const { opens, closes } = interval;
    if (typeof opens !== "string" || typeof closes !== "string" || !TIME.test(opens) || !(TIME.test(closes) || closes === "24:00")) {
      return { ok: false, error: "invalid_time" };
    }
    if (opens >= closes) return { ok: false, error: "invalid_range" };
    sorted.push({ opens, closes });
  }
  sorted.sort((left, right) => left.opens.localeCompare(right.opens, "en"));
  if (sorted.some((interval, index) => index > 0 && sorted[index - 1]!.closes > interval.opens)) {
    return { ok: false, error: "overlapping_intervals" };
  }
  return { ok: true, value: sorted };
}

/** Date and time values are merchant-local wall-clock labels, never appointment slots or UTC timestamps. */
export function validateMerchantBusinessHours(input: unknown): Result<MerchantBusinessHours | null> {
  if (input === null) return { ok: true, value: null };
  if (!exactRecord(input, ["weekly", "exceptions"]) || !exactRecord(input.weekly) || !Array.isArray(input.exceptions)) {
    return { ok: false, error: "invalid_shape" };
  }
  if (Object.keys(input.weekly).some((key) => !DAYS.has(key))) return { ok: false, error: "invalid_shape" };
  if (input.exceptions.length > MERCHANT_BUSINESS_HOURS_MAX_EXCEPTIONS) return { ok: false, error: "too_many_exceptions" };

  const weekly: MerchantBusinessHours["weekly"] = {};
  for (const day of MERCHANT_BUSINESS_HOURS_DAYS) {
    if (!Object.hasOwn(input.weekly, day)) continue;
    const validated = validateIntervals(input.weekly[day]);
    if (!validated.ok) return validated;
    if (validated.value.length) weekly[day] = validated.value;
  }
  const exceptions: MerchantBusinessHours["exceptions"] = [];
  const dates = new Set<string>();
  for (const exception of input.exceptions) {
    if (!exactRecord(exception, ["date", "intervals"])) return { ok: false, error: "invalid_shape" };
    if (!validCalendarDate(exception.date)) return { ok: false, error: "invalid_date" };
    if (dates.has(exception.date)) return { ok: false, error: "duplicate_date" };
    const validated = validateIntervals(exception.intervals);
    if (!validated.ok) return validated;
    dates.add(exception.date);
    exceptions.push({ date: exception.date, intervals: validated.value });
  }
  exceptions.sort((left, right) => left.date.localeCompare(right.date, "en"));
  return { ok: true, value: Object.keys(weekly).length || exceptions.length ? { weekly, exceptions } : null };
}
