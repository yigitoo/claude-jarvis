import { createStore } from "../lib/createStore";

export type ToastTone = "neutral" | "success" | "danger";
export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

const TOAST_MS = 3500;
const MAX_VISIBLE = 3;
let nextId = 1;

export const toastStore = createStore<Toast[]>([]);

export function dismissToast(id: number): void {
  toastStore.set((list) => list.filter((t) => t.id !== id));
}

export function toast(message: string, tone: ToastTone = "neutral"): void {
  const id = nextId++;
  toastStore.set((list) => [...list, { id, message, tone }].slice(-MAX_VISIBLE));
  setTimeout(() => dismissToast(id), TOAST_MS);
}
