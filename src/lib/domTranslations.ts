import { resolveSupportedLocale } from "@/lib/i18n";

import { findUiGlossarySource, getUiGlossaryText } from "@/lib/uiGlossary";

export type DomLocale = string;

const CACHE_PREFIX = "merchant-space:dom-i18n-cache:v4:";
const REQUEST_TIMEOUT_MS = 10000;
const DEFAULT_CONCURRENCY = 6;

const localeCacheStore = new Map<string, Map<string, string>>();
const reverseLocaleCacheStore = new Map<string, Map<string, string>>();
const loadedLocaleCache = new Set<string>();
type TranslationRequest = {
  promise: Promise<string>;
  controller: AbortController;
  consumers: Set<symbol>;
  settled: boolean;
};
export type DomTranslationOptions = {
  signal?: AbortSignal;
  onProgress?: () => void;
};
const inFlightByLocale = new Map<string, Map<string, TranslationRequest>>();
const dirtyLocales = new Set<string>();
type PackagedTranslations = Record<string, Record<string, string>>;
let packagedTranslations: Promise<PackagedTranslations | null> | undefined;

let persistTimer: number | null = null;

const MANUAL_DOM_TRANSLATIONS: Record<string, Record<string, string>> = {
  商户信息: {
    "zh-cn": "商户信息",
    "zh-tw": "商戶資訊",
    en: "Profile",
    es: "Perfil",
    fr: "Profil",
    de: "Profil",
    it: "Profilo",
    pt: "Perfil",
    ru: "Профиль",
    uk: "Профіль",
    pl: "Profil",
    tr: "Profil",
    nl: "Profiel",
    ro: "Profil",
    cs: "Profil",
    sv: "Profil",
    hu: "Profil",
    da: "Profil",
    fi: "Profiili",
    no: "Profil",
    sk: "Profil",
    hr: "Profil",
    bs: "Profil",
    sr: "Profil",
    bg: "Профил",
    el: "Προφίλ",
    sq: "Profil",
    lt: "Profilis",
    sl: "Profil",
    lv: "Profils",
    et: "Profiil",
    mk: "Профил",
    ca: "Perfil",
    eu: "Profila",
    gl: "Perfil",
    cy: "Proffil",
    is: "Prófíll",
    ga: "Próifíl",
    mt: "Profil",
    lb: "Profil",
    ja: "店舗情報",
    ko: "상점정보",
  },
  名片夹: {
    es: "Tarjetero",
  },
  我的名片夹: {
    es: "Mi tarjetero",
  },
  开场图片特效: { "zh-tw": "開場圖片特效", en: "Opening image effect", es: "Efecto de imagen de apertura" },
  开场图片展示时长: { "zh-tw": "開場圖片展示時長", en: "Opening image display time", es: "Tiempo de visualización" },
  特效时长: { "zh-tw": "特效時長", en: "Effect duration", es: "Duración del efecto" },
  "原速度（约 0.5 秒）": { "zh-tw": "原速度（約 0.5 秒）", en: "Original speed (about 0.5 s)", es: "Velocidad original (aprox. 0,5 s)" },
  "默认速度（1 秒）": { "zh-tw": "預設速度（1 秒）", en: "Default speed (1 s)", es: "Velocidad predeterminada (1 s)" },
  "只调整动画速度。若展示时间太短，会等特效播完并短暂停留；访客仍可跳过。": {
    "zh-tw": "只調整動畫速度。若展示時間太短，會等特效播完並短暫停留；訪客仍可跳過。",
    en: "Changes animation speed only. If needed, the image stays on screen long enough for the effect to finish and stays briefly afterward. Visitors can still skip.",
    es: "Solo cambia la velocidad de la animación. Si hace falta, la imagen permanece hasta que termina el efecto y un poco más. El visitante puede omitirla.",
  },
  直接显示: { "zh-tw": "直接顯示", en: "Show immediately", es: "Mostrar sin animación" },
  淡入: { "zh-tw": "淡入", en: "Fade in", es: "Aparición gradual" },
  向上浮入: { "zh-tw": "向上浮入", en: "Rise in", es: "Entrada ascendente" },
  轻微推近: { "zh-tw": "輕微推近", en: "Gentle zoom in", es: "Acercamiento suave" },
  横向滑入: { "zh-tw": "橫向滑入", en: "Slide in", es: "Deslizamiento lateral" },
  幕布揭开: { "zh-tw": "幕布揭開", en: "Curtain reveal", es: "Revelado de cortina" },
  播放特效预览: { "zh-tw": "播放特效預覽", en: "Preview effect", es: "Previsualizar efecto" },
  会话: {
    es: "Chat",
  },
  "会话，有新消息": {
    es: "Chat, con mensajes nuevos",
  },
  数据统计: {
    es: "Estadísticas",
  },
};
const manualReverseByLocale = new Map<string, Map<string, string>>();

function toApiTarget(locale: string) {
  const normalized = resolveSupportedLocale(locale).toLowerCase();
  if (normalized === "zh-cn") return "zh-CN";
  if (normalized === "zh-tw") return "zh-TW";
  return normalized.split("-")[0] || "en";
}

function getManualDomTranslation(source: string, locale: string) {
  const glossaryTranslation = getUiGlossaryText(source, locale);
  if (glossaryTranslation !== source) return glossaryTranslation;
  const entry = MANUAL_DOM_TRANSLATIONS[source];
  if (!entry) return null;
  const normalized = normalizeDomLocale(locale).toLowerCase();
  const language = normalized.split("-")[0] || normalized;
  return entry[normalized] ?? entry[language] ?? null;
}

function getManualDomReverseSource(translated: string, locale: string) {
  const glossarySource = findUiGlossarySource(translated, locale);
  if (glossarySource) return glossarySource;
  const normalized = normalizeDomLocale(locale).toLowerCase();
  let reverse = manualReverseByLocale.get(normalized);
  if (!reverse) {
    const language = normalized.split("-")[0] || normalized;
    reverse = new Map<string, string>();
    for (const [source, entry] of Object.entries(MANUAL_DOM_TRANSLATIONS)) {
      const candidate = entry[normalized] ?? entry[language];
      if (candidate !== undefined && !reverse.has(candidate)) reverse.set(candidate, source);
    }
    manualReverseByLocale.set(normalized, reverse);
  }
  return reverse.get(translated) ?? null;
}

export function normalizeDomLocale(locale: string | null | undefined): DomLocale {
  return resolveSupportedLocale(locale);
}

function splitOuterWhitespace(input: string) {
  const match = input.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) {
    return { leading: "", core: input, trailing: "" };
  }
  return {
    leading: match[1] ?? "",
    core: match[2] ?? "",
    trailing: match[3] ?? "",
  };
}

// Odd entries are exact authored brand tokens. Split before consulting old
// caches/glossaries or sending text to translation; a poisoned full-sentence
// cache must not rename the brand. Keep the original 320-character boundary.
function brandParts(input: string) {
  return input.length <= 320 && /faolla/i.test(input) ? input.split(/(faolla)/gi) : null;
}

function hasLetterLikeContent(input: string) {
  return /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u3040-\u30FF\uAC00-\uD7AF\u3400-\u9FFF]/.test(input);
}

function isLikelyCodeOrToken(input: string) {
  if (/^(https?:\/\/|www\.)/i.test(input)) return true;
  if (/\S+@\S+/.test(input)) return true;
  if (/^[\w-./:@#%?=&]+$/.test(input) && !input.includes(" ") && /[\d_./:@#%?=&]/.test(input)) return true;
  return false;
}

function shouldTranslateCoreText(input: string, locale: string) {
  // Merchant-authored content need not be Chinese. Only restore Chinese source text unchanged.
  if (toApiTarget(locale) === "zh-CN" && /[\u3400-\u9FFF]/.test(input)) return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (trimmed.length > 320) return false;
  if (!hasLetterLikeContent(trimmed)) return false;
  if (isLikelyCodeOrToken(trimmed)) return false;
  if (/^[0-9\s.,:;!?%+\-_/()[\]{}|]+$/.test(trimmed)) return false;
  return true;
}

function getLocaleCache(locale: string) {
  const normalized = normalizeDomLocale(locale);
  let map = localeCacheStore.get(normalized);
  if (!map) {
    map = new Map<string, string>();
    localeCacheStore.set(normalized, map);
  }
  if (!loadedLocaleCache.has(normalized) && typeof window !== "undefined") {
    loadedLocaleCache.add(normalized);
    try {
      const raw = window.localStorage.getItem(`${CACHE_PREFIX}${normalized}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        Object.entries(parsed).forEach(([source, translated]) => {
          if (!source || typeof source !== "string") return;
          if (!translated || typeof translated !== "string") return;
          if (/faolla/i.test(source)) return; // Retire only obsolete brand-bearing cache entries, including reverse mappings.
          map.set(source, translated);
        });
      }
    } catch {
      // Ignore cache parse failures.
    }
  }
  return map;
}

function getReverseLocaleCache(locale: string) {
  const normalized = normalizeDomLocale(locale);
  const cache = getLocaleCache(normalized);
  const existing = reverseLocaleCacheStore.get(normalized);
  if (existing && existing.size >= cache.size) return existing;

  const reverse = new Map<string, string>();
  cache.forEach((translated, source) => {
    if (!reverse.has(translated)) reverse.set(translated, source);
  });
  reverseLocaleCacheStore.set(normalized, reverse);
  return reverse;
}

function schedulePersist() {
  if (persistTimer !== null || typeof window === "undefined") return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    const locales = [...dirtyLocales];
    dirtyLocales.clear();
    locales.forEach((locale) => {
      const cache = localeCacheStore.get(locale);
      if (!cache) return;
      try {
        const payload = Object.fromEntries(cache.entries());
        window.localStorage.setItem(`${CACHE_PREFIX}${locale}`, JSON.stringify(payload));
      } catch {
        // Ignore storage write failures.
      }
    });
  }, 320);
}

function setCachedTranslation(locale: string, source: string, translated: string) {
  const normalized = normalizeDomLocale(locale);
  const cache = getLocaleCache(normalized);
  cache.set(source, translated);
  const reverse = getReverseLocaleCache(normalized);
  if (!reverse.has(translated)) reverse.set(translated, source);
  dirtyLocales.add(normalized);
  schedulePersist();
}

function loadPackagedTranslations() {
  packagedTranslations ??= import("@/lib/domTranslations.generated.json")
    .then(({ default: translations }) => translations as PackagedTranslations)
    .catch(() => {
      packagedTranslations = undefined;
      return null;
    });
  return packagedTranslations;
}

function parseTranslateResponse(json: unknown) {
  if (!Array.isArray(json) || !Array.isArray(json[0])) return null;
  const segments = json[0] as unknown[];
  const translated = segments
    .map((segment) => (Array.isArray(segment) ? segment[0] : ""))
    .filter((item): item is string => typeof item === "string")
    .join("")
    .trim();
  return translated || null;
}

async function requestTranslation(source: string, locale: string, signal?: AbortSignal) {
  if (signal?.aborted) return null;
  const target = toApiTarget(locale);

  const query = new URLSearchParams({
    client: "gtx",
    sl: "auto",
    tl: target,
    dt: "t",
    q: source,
  });

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`https://translate.googleapis.com/translate_a/single?${query.toString()}`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    });
    if (!response.ok) return null;
    const json = await response.json();
    if (controller.signal.aborted) return null;
    return parseTranslateResponse(json);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

async function getOrRequestTranslation(source: string, locale: string, signal?: AbortSignal) {
  if (signal?.aborted) return source;
  const normalized = normalizeDomLocale(locale);
  const cache = getLocaleCache(normalized);
  const cached = cache.get(source);
  if (cached) return cached;

  let localeInflight = inFlightByLocale.get(normalized);
  if (!localeInflight) {
    localeInflight = new Map<string, TranslationRequest>();
    inFlightByLocale.set(normalized, localeInflight);
  }

  let request = localeInflight.get(source);
  if (!request) {
    const created: TranslationRequest = { promise: Promise.resolve(source), controller: new AbortController(), consumers: new Set(), settled: false };
    request = created;
    localeInflight.set(source, created);
    created.promise = requestTranslation(source, normalized, created.controller.signal)
      .then((translated) => {
        // Failed, timed-out or abandoned requests are never successful cache entries.
        if (translated !== null && !created.controller.signal.aborted) setCachedTranslation(normalized, source, translated || source);
        return translated || source;
      })
      .finally(() => {
        created.settled = true;
        if (localeInflight?.get(source) === created) localeInflight.delete(source);
      });
  }

  // A locale change releases only this caller. Another live consumer (for
  // example editor defaults) can still share the original HTTP request.
  const selected = request, consumer = Symbol();
  selected.consumers.add(consumer);
  return new Promise<string>((resolve) => {
    let released = false;
    const release = (translated: string) => {
      if (released) return;
      released = true;
      signal?.removeEventListener("abort", abort);
      selected.consumers.delete(consumer);
      if (!selected.settled && selected.consumers.size === 0) {
        if (localeInflight?.get(source) === selected) localeInflight.delete(source);
        selected.controller.abort();
      }
      resolve(translated);
    };
    const abort = () => release(source);
    signal?.addEventListener("abort", abort, { once: true });
    void selected.promise.then(release, () => release(source));
    if (signal?.aborted) abort();
  });
}

export function hasTranslatableText(input: string, locale: string): boolean {
  const parts = brandParts(input);
  if (parts) return parts.some((part, index) => index % 2 === 0 && hasTranslatableText(part, locale));
  const { core } = splitOuterWhitespace(input);
  return shouldTranslateCoreText(core, locale);
}

export function isDomTranslationCached(input: string, locale: string): boolean {
  const parts = brandParts(input);
  if (parts) return parts.every((part, index) => index % 2 === 1 || isDomTranslationCached(part, locale));
  const normalized = normalizeDomLocale(locale);
  const { core } = splitOuterWhitespace(input);
  if (!shouldTranslateCoreText(core, normalized)) return true;
  if (getManualDomTranslation(core, normalized)) return true;
  return getLocaleCache(normalized).has(core);
}

export function translateDomText(input: string, locale: string): string {
  const parts = brandParts(input);
  if (parts) return parts.map((part, index) => index % 2 === 1 ? part : translateDomText(part, locale)).join("");
  const normalized = normalizeDomLocale(locale);

  const { leading, core, trailing } = splitOuterWhitespace(input);
  if (!shouldTranslateCoreText(core, normalized)) return input;

  const manual = getManualDomTranslation(core, normalized);
  if (manual) {
    return `${leading}${manual}${trailing}`;
  }

  const cache = getLocaleCache(normalized);
  const translated = cache.get(core);
  if (!translated) return input;
  return `${leading}${translated}${trailing}`;
}

export function reverseTranslateDomText(input: string, locale: string): string | null {
  const parts = brandParts(input);
  if (parts) { const recovered = parts.map((part, index) => index % 2 === 1 ? part : reverseTranslateDomText(part, locale) ?? part).join(""); return recovered === input ? null : recovered; }
  const normalized = normalizeDomLocale(locale);
  if (toApiTarget(normalized) === "zh-CN") return input;

  const { leading, core, trailing } = splitOuterWhitespace(input);
  if (!core) return null;

  const reverse = getReverseLocaleCache(normalized);
  const source = reverse.get(core);
  if (source) return `${leading}${source}${trailing}`;

  const manualSource = getManualDomReverseSource(core, normalized);
  if (!manualSource) return null;
  return `${leading}${manualSource}${trailing}`;
}

export async function ensureDomTranslations(texts: Iterable<string>, locale: string, concurrency = DEFAULT_CONCURRENCY, options: DomTranslationOptions = {}) {
  if (options.signal?.aborted) return;
  const normalized = normalizeDomLocale(locale);

  const unique = new Set<string>();
  const segments = function* () { for (const text of texts) { const parts = brandParts(text); if (parts) { for (let index = 0; index < parts.length; index += 2) yield parts[index]; } else yield text; } };
  for (const sourceText of segments()) {
    const { core } = splitOuterWhitespace(sourceText);
    if (!core) continue;
    if (!shouldTranslateCoreText(core, normalized)) continue;
    if (getManualDomTranslation(core, normalized)) continue;
    if (getLocaleCache(normalized).has(core)) continue;
    unique.add(core);
  }

  if (unique.size === 0) return;

  const packaged = await loadPackagedTranslations();
  if (options.signal?.aborted) return;
  const queue: string[] = [];
  const language = toApiTarget(normalized);
  for (const source of unique) {
    if (options.signal?.aborted) return;
    // Keep an existing translation if another batch resolved it while loading.
    if (getLocaleCache(normalized).has(source)) continue;
    const row = packaged && Object.prototype.hasOwnProperty.call(packaged, source) ? packaged[source] : undefined;
    const translation = row?.[normalized] ?? row?.[language];
    if (!translation) {
      queue.push(source);
      continue;
    }
    setCachedTranslation(normalized, source, translation);
    options.onProgress?.();
  }
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));

  await Promise.all(
    Array.from({ length: workerCount }).map(async () => {
      while (!options.signal?.aborted && queue.length > 0) {
        const next = queue.shift();
        if (!next) break;
        await getOrRequestTranslation(next, normalized, options.signal);
        if (!options.signal?.aborted && getLocaleCache(normalized).has(next)) options.onProgress?.();
      }
    }),
  );
}
