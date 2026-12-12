type Toast = { id: number; message: string; undo?: () => void; leaving?: boolean };

let toasts: Toast[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const set = (next: Toast[]) => {
  toasts = next;
  listeners.forEach((l) => l());
};

export const subscribeToasts = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getToasts = () => toasts;
export function dismissToast(id: number) {
  set(toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
  // Espera a animação de saída.
  setTimeout(() => set(toasts.filter((t) => t.id !== id)), 180);
}

export function toast(message: string, undo?: () => void) {
  const id = ++nextId;
  set([...toasts.slice(-1), { id, message, undo }]);
  setTimeout(() => dismissToast(id), undo ? 6000 : 3500);
}
