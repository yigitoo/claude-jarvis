import { createStore } from "../lib/createStore";

export type ToastTone = "neutral" | "success" | "danger" | "info";
export interface ToastAction {
  label: string;
  onClick: () => void;
}
export interface ToastOptions {
  /** A quieter second line. */
  description?: string;
  /** One button on the toast (for example Undo). Running it dismisses the toast. */
  action?: ToastAction;
  /** Milliseconds before it leaves on its own; the timer pauses while hovered. */
  duration?: number;
}
export interface Toast extends ToastOptions {
  id: number;
  message: string;
  tone: ToastTone;
  duration: number;
  /** Set while the exit animation runs. */
  leaving?: boolean;
}

const TOAST_MS = 4000;
const LEAVE_MS = 200;
const MAX_KEPT = 5;
let nextId = 1;

export const toastStore = createStore<Toast[]>([]);

export function dismissToast(id: number): void {
  toastStore.set((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  setTimeout(() => toastStore.set((list) => list.filter((t) => t.id !== id)), LEAVE_MS);
}

export function toast(message: string, tone: ToastTone = "neutral", options: ToastOptions = {}): number {
  const id = nextId++;
  const duration = options.duration ?? (options.action ? TOAST_MS + 2000 : TOAST_MS);
  toastStore.set((list) => [...list, { ...options, id, message, tone, duration }].slice(-MAX_KEPT));
  return id;
}

/** A failure, written one way everywhere: "Couldn't …" as the title, the reason underneath. */
export function toastError(title: string, e: unknown): number {
  const description = e instanceof Error && e.message ? e.message : undefined;
  return toast(title, "danger", description ? { description } : {});
}
