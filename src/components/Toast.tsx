"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

type Toast = { id: number; text: string; action?: { label: string; run: () => void }; seconds: number };
let current: Toast | null = null;
const listeners = new Set<() => void>();
let next = 1;

/** Shows one toast at a time, replacing any earlier one. */
export function showToast(text: string, action?: Toast["action"], seconds = 10) {
  current = { id: next++, text, action, seconds };
  listeners.forEach((l) => l());
}
function dismiss(id: number) {
  if (current?.id !== id) return;
  current = null;
  listeners.forEach((l) => l());
}

export function Toaster() {
  const toast = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!toast) return;
    setLeft(toast.seconds);
    const tick = setInterval(() => setLeft((s) => s - 1), 1000);
    const end = setTimeout(() => dismiss(toast.id), toast.seconds * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(end);
    };
  }, [toast]);
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      <span>{toast.text}</span>
      {toast.action && (
        <>
          <small className="mono">{Math.max(left, 0)} s</small>
          <button
            type="button"
            className="linkButton"
            onClick={() => {
              toast.action?.run();
              dismiss(toast.id);
            }}
          >
            {toast.action.label}
          </button>
        </>
      )}
      <span className="timer" style={{ animationDuration: toast.seconds + "s" }} />
    </div>
  );
}
