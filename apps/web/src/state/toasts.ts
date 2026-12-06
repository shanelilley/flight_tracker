import { create } from 'zustand';

export type ToastTone = 'info' | 'success' | 'warn' | 'danger' | 'overhead';

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  body?: string;
  /** Aircraft to select when the toast is clicked. */
  hex?: string;
  ttlMs: number;
}

interface ToastStore {
  toasts: Toast[];
  push(t: Omit<Toast, 'id' | 'ttlMs'> & { ttlMs?: number }): number;
  dismiss(id: number): void;
}

let nextId = 1;

export const useToasts = create<ToastStore>((set, get) => ({
  toasts: [],
  push(t) {
    const id = nextId++;
    const toast: Toast = { ttlMs: 6000, ...t, id };
    set({ toasts: [...get().toasts.slice(-3), toast] });
    if (toast.ttlMs > 0) setTimeout(() => get().dismiss(id), toast.ttlMs);
    return id;
  },
  dismiss(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
}));

export const toast = (t: Parameters<ToastStore['push']>[0]): number => useToasts.getState().push(t);
