'use client';
/**
 * Growl-style notifications: messages slide in at the top right, stack, and fade away on their own.
 * Hovering a message pauses its timer; the × closes it. Errors stay longer than other messages.
 * Server actions queue messages with flash(); client code can show one with toast().
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';
type Toast = { id: number; message: string; type: ToastType; leaving?: boolean };

const TITLES: Record<ToastType, string> = { success: 'Success', error: 'Error', warning: 'Warning', info: 'Notice' };
const ICONS: Record<ToastType, LucideIcon> = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert, info: Info };
/** How long each kind stays on screen, in ms. */
const DURATION: Record<ToastType, number> = { success: 5000, info: 5000, warning: 8000, error: 10000 };
const EXIT_MS = 300;
const EVENT = 'app-toast';

/** Show a notification from client code, e.g. toast('Copied to clipboard'). */
export function toast(message: string, type: ToastType = 'info'): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, type } }));
}

let nextId = 1;

export default function Toaster({ initial }: { initial: { message: string; type: ToastType }[] }) {
  const [toasts, setToasts] = useState<Toast[]>(() => initial.map((t) => ({ ...t, id: nextId++ })));

  // The messages are on screen now: clear the cookie so they show only once.
  useEffect(() => {
    if (initial.length) document.cookie = 'classsched_flash=; Max-Age=0; path=/; SameSite=Lax';
  }, [initial.length]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const { message, type } = (e as CustomEvent<{ message: string; type: ToastType }>).detail;
      setToasts((list) => [...list, { id: nextId++, message, type: TITLES[type] ? type : 'info' }]);
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), EXIT_MS);
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.length > 1 && (
        <button type="button" className="toast-clear" onClick={() => toasts.forEach((t) => dismiss(t.id))}>Close all</button>
      )}
      {toasts.map((t) => <ToastItem key={t.id} toast={t} onClose={dismiss} />)}
    </div>
  );
}

function ToastItem({ toast: t, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const Icon = ICONS[t.type];
  const [paused, setPaused] = useState(false);
  const left = useRef(DURATION[t.type]);
  const startedAt = useRef(0);

  // Count down only while the pointer is not over the message.
  useEffect(() => {
    if (paused || t.leaving) return;
    startedAt.current = Date.now();
    const timer = setTimeout(() => onClose(t.id), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (Date.now() - startedAt.current));
    };
  }, [paused, t.leaving, t.id, onClose]);

  return (
    <div
      className={`toast ${t.type}${t.leaving ? ' leaving' : ''}${paused ? ' paused' : ''}`}
      role={t.type === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon className="toast-icon" size={22} aria-hidden />
      <div className="toast-body">
        <b>{TITLES[t.type]}</b>
        <p>{t.message}</p>
      </div>
      <button type="button" className="toast-close" aria-label="Close notification" onClick={() => onClose(t.id)}>
        <X size={16} aria-hidden />
      </button>
      <i className="toast-timer" style={{ animationDuration: `${DURATION[t.type]}ms` }} />
    </div>
  );
}
