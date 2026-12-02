(() => {
  const selector = "[data-contact-copy]";
  let press = null;
  let touchValue = null;
  let suppressClick = null;
  let toastTimer;

  const valueFrom = (event) => event.target instanceof Element ? event.target.closest(selector) : null;
  const isTouch = (event) => event.pointerType === "touch" || event.pointerType === "pen";
  const moved = (event) => Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12;

  function showCopied(message) {
    let status = document.getElementById("contact-value-copy-status");
    if (!status) {
      status = document.createElement("div");
      status.id = "contact-value-copy-status";
      status.setAttribute("role", "status");
      status.setAttribute("data-no-translate", "1");
      Object.assign(status.style, {
        position: "fixed", bottom: "max(24px, env(safe-area-inset-bottom))", left: "50%",
        transform: "translateX(-50%)", padding: "8px 14px", borderRadius: "999px",
        background: "#0f172a", color: "#fff", fontSize: "14px", zIndex: "10010", pointerEvents: "none",
      });
      document.body.appendChild(status);
    }
    status.hidden = false;
    status.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { status.hidden = true; }, 2200);
  }

  function copyWithSelection(value) {
    const active = document.activeElement;
    const field = document.createElement("textarea");
    field.value = value;
    field.readOnly = true;
    Object.assign(field.style, { position: "fixed", top: "0", left: "0", opacity: "0", pointerEvents: "none" });
    document.body.appendChild(field);
    try {
      field.focus({ preventScroll: true });
      field.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      if (active instanceof HTMLElement) active.focus({ preventScroll: true });
    }
  }

  async function copyFullValue(button) {
    const value = button.getAttribute("data-contact-copy");
    if (!value) return;
    const locale = (document.documentElement.lang || navigator.language || "zh").toLowerCase();
    const [copied, manual] = locale.startsWith("zh") ? ["已复制", "请手动复制"]
      : locale.startsWith("es") ? ["Copiado", "Copia el texto manualmente"] : ["Copied", "Copy the text manually"];
    try {
      if (typeof navigator.clipboard?.writeText === "function") {
        await navigator.clipboard.writeText(value);
        showCopied(copied);
        return;
      }
    } catch {
      // Some in-app browsers deny the modern clipboard API.
    }
    if (copyWithSelection(value)) showCopied(copied);
    else window.prompt(manual, value);
  }

  document.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    const target = valueFrom(event);
    const touch = isTouch(event);
    suppressClick = null;
    touchValue = touch ? target : null;
    press = touch && target ? { target, id: event.pointerId, x: event.clientX, y: event.clientY, start: event.timeStamp } : null;
  }, true);

  document.addEventListener("pointermove", (event) => {
    if (press?.id === event.pointerId && moved(event)) press = null;
  }, true);

  document.addEventListener("pointercancel", (event) => {
    if (press?.id === event.pointerId) press = null;
  }, true);

  document.addEventListener("pointerup", (event) => {
    if (press?.id !== event.pointerId) return;
    const held = !moved(event) && event.timeStamp - press.start >= 500;
    const { target } = press;
    press = null;
    if (!held || !target.isConnected) return;
    suppressClick = target;
    // Start the clipboard write within the user's release event (no timer).
    void copyFullValue(target);
  }, true);

  document.addEventListener("contextmenu", (event) => {
    const target = valueFrom(event);
    if (target && (isTouch(event) || target === press?.target)) event.preventDefault();
  }, true);

  document.addEventListener("click", (event) => {
    const target = valueFrom(event);
    if (!target) return;
    const touchClick = isTouch(event) || event.sourceCapabilities?.firesTouchEvents === true;
    if (target === suppressClick && (event.detail !== 0 || touchClick)) {
      suppressClick = null;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (target.hasAttribute("data-full-address")) return; // Normal tap still shows the address.
    if (!touchClick && (event.detail === 0 || target !== touchValue)) void copyFullValue(target);
  }, true);
})();
