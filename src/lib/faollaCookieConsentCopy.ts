export function cookieConsentCopy(locale: string) {
  if (locale.toLowerCase().startsWith("zh")) return {
    title: "Cookie 与存储设置",
    description: "登录和安全所需的技术始终启用。你可以选择是否保存自动偏好，以及是否允许使用统计与性能分析。",
    necessary: "必要功能", necessaryDetail: "登录、安全、防滥用、手动选择的语言以及保存本次隐私选择。",
    preferences: "自动偏好", preferencesDetail: "保存自动语言或地区建议、最近访问页面。允许地区建议时，浏览器可能向 ipwho.is 请求所在国家或地区。手动选择语言不需要开启此项。",
    analytics: "使用统计与性能", analyticsDetail: "允许页面访问、联系点击和性能事件，以及公开页面、名片和投票的使用统计。撤回后停止新的收集，并清除本机的相关统计缓存。",
    accept: "接受全部可选项", reject: "拒绝非必要", manage: "Cookie 设置", save: "保存选择", close: "关闭", details: "了解存储用途", always: "始终启用",
    local: "选择保存在本机 Cookie 或浏览器存储中，有效期为180天。不同浏览器、设备或自定义域名可能需要重新选择。你可以随时通过“Cookie 设置”修改或撤回。",
    limits: "本页说明这些设置的技术用途，不要求你接受新合同，也不代表营销订阅。撤回不会删除服务器已经保存的历史记录；删除或访问数据的请求请通过现有支持入口提出。",
    future: "此版本不提供营销授权。新增用途或供应商需要另行说明和选择。",
    noChoice: "尚未作出选择：可选项保持关闭。",
  };
  if (locale.toLowerCase().startsWith("es")) return {
    title: "Cookies y almacenamiento",
    description: "Las funciones necesarias para iniciar sesión y proteger el servicio siguen activas. Tú eliges si guardar preferencias automáticas y permitir estadísticas y análisis de rendimiento.",
    necessary: "Funciones necesarias", necessaryDetail: "Inicio de sesión, seguridad, prevención de abusos, idioma elegido manualmente y conservación de esta elección.",
    preferences: "Preferencias automáticas", preferencesDetail: "Guarda sugerencias automáticas de idioma o región y páginas recientes. Si permites sugerencias regionales, el navegador puede consultar el país o región a ipwho.is. La elección manual del idioma no depende de esta opción.",
    analytics: "Estadísticas y rendimiento", analyticsDetail: "Permite estadísticas de visitas, contactos, rendimiento, páginas públicas, tarjetas y encuestas. Al retirar el permiso se detiene la nueva recogida y se borran las cachés estadísticas locales relacionadas.",
    accept: "Aceptar opciones", reject: "Rechazar no necesarias", manage: "Configurar cookies", save: "Guardar selección", close: "Cerrar", details: "Usos del almacenamiento", always: "Siempre activas",
    local: "La elección se conserva en una cookie o en el almacenamiento de este navegador durante 180 días. Otro navegador, dispositivo o dominio personalizado puede pedir una nueva elección. Puedes cambiarla o retirarla desde Configurar cookies.",
    limits: "Esta página describe los usos técnicos de los ajustes. No exige aceptar un nuevo contrato ni suscribirse a marketing. Retirar el permiso no borra los registros históricos del servidor; utiliza el canal de soporte existente para solicitar acceso o supresión.",
    future: "Esta versión no solicita autorización de marketing. Los nuevos fines o proveedores requieren información y una elección aparte.",
    noChoice: "Sin elección todavía: las opciones siguen desactivadas.",
  };
  return {
    title: "Cookies and storage",
    description: "Sign-in and security functions remain active. You choose whether to save automatic preferences and allow usage statistics and performance analytics.",
    necessary: "Necessary functions", necessaryDetail: "Sign-in, security, abuse prevention, a manually selected language, and saving this privacy choice.",
    preferences: "Automatic preferences", preferencesDetail: "Saves automatic language or region suggestions and recent pages. If region suggestions are allowed, your browser may ask ipwho.is for your country or region. Manually choosing a language does not require this option.",
    analytics: "Usage and performance", analyticsDetail: "Allows page views, contact clicks, performance events, and usage statistics for public pages, cards and polls. Withdrawal stops new collection and clears the related local analytics caches.",
    accept: "Accept optional uses", reject: "Reject non-essential", manage: "Cookie settings", save: "Save choices", close: "Close", details: "Storage uses", always: "Always on",
    local: "Your choice is saved in a cookie or this browser's storage for 180 days. Another browser, device or custom domain may ask again. You can change or withdraw it at any time using Cookie settings.",
    limits: "This page describes the technical uses of these settings. It does not require accepting a new contract or subscribing to marketing. Withdrawal does not delete existing server records; use the existing support channel to request access or deletion.",
    future: "This version does not request marketing permission. New purposes or providers require separate information and choices.",
    noChoice: "No choice yet: optional uses remain off.",
  };
}
