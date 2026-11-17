type ChatKey = {
  key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean;
  repeat?: boolean; isComposing?: boolean; keyCode?: number;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
};

export function chatComposerKeyAction(event: ChatKey): "send" | "newline" | "none" {
  if (event.key !== "Enter" || event.isComposing || event.nativeEvent?.isComposing ||
      event.keyCode === 229 || event.nativeEvent?.keyCode === 229) return "none";
  if (event.ctrlKey) return "newline";
  // Preserve native Shift+Enter and platform/assistive modifier shortcuts.
  if (event.metaKey || event.altKey || event.shiftKey || event.repeat) return "none";
  return "send";
}

export function handleChatComposerKeyDown(event: ChatKey & {
  currentTarget: HTMLTextAreaElement; preventDefault: () => void;
}, { value, onChange, onSend, disabled = false }: {
  value: string; onChange: (value: string) => void; onSend: () => unknown; disabled?: boolean;
}) {
  const action = chatComposerKeyAction(event);
  if (action === "none") return;
  event.preventDefault();
  const element = event.currentTarget;
  if (disabled || element.disabled) return;
  if (action === "send") { void onSend(); return; }
  const start = Math.max(0, Math.min(element.selectionStart, value.length));
  const end = Math.max(start, Math.min(element.selectionEnd, value.length));
  const next = value.slice(0, start) + "\n" + value.slice(end);
  if (element.maxLength >= 0 && next.length > element.maxLength) return;
  onChange(next);
  element.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (element.isConnected && !element.disabled && element.ownerDocument.activeElement === element) {
      element.setSelectionRange(start + 1, start + 1);
    }
  });
}
