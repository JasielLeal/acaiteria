"use client";

import { useSyncExternalStore } from "react";
import * as api from "@/app/actions";
import { toast } from "./toast";
import type { Data, NewSale, Result, Sale, SaleItem, Session, State } from "./types";

/* Cópia na tela do que está no banco. Toda alteração passa pelo servidor, que devolve os dados novos. */

type AppState = { state: State | null; error: string; pending: number };

const initial: AppState = { state: null, error: "", pending: 0 };
let current = initial;
const listeners = new Set<() => void>();
const set = (patch: Partial<AppState>) => {
  current = { ...current, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useAppState = () => useSyncExternalStore(subscribe, () => current, () => initial);
export const usePending = () => useAppState().pending > 0;
export const useMaybeData = () => useAppState().state?.data ?? null;

export function useData(): Data {
  const data = useMaybeData();
  if (!data) throw new Error("useData precisa estar dentro do AppShell");
  return data;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const OFFLINE = "Sem conexão. Verifique a internet e tente de novo.";
let version = 0;

export async function refresh() {
  if (current.pending) return;
  const started = version;
  const result = await api.getState().catch((): Result => ({ ok: false, error: OFFLINE }));
  // Uma alteração feita no meio do caminho é mais nova que esta leitura.
  if (started !== version) return;
  if (result.ok) set({ state: result.state, error: "" });
  else set({ error: result.error });
}

async function send<T>(call: () => Promise<Result<T>>): Promise<Result<T>> {
  version++;
  set({ pending: current.pending + 1 });
  const result = await call().catch((): Result<T> => ({ ok: false, error: OFFLINE }));
  version++;
  set({ pending: current.pending - 1, ...(result.ok ? { state: result.state, error: "" } : {}) });
  return result;
}

/** Devolve `true` se salvou; se não, mostra o motivo. */
async function save(call: () => Promise<Result<unknown>>) {
  const result = await send(call);
  if (!result.ok) toast(result.error);
  return result.ok;
}

// Login: o erro volta como texto, para aparecer junto do formulário.
export const signIn = async (user: string, password: string) => {
  const result = await send(() => api.signIn(user, password));
  return result.ok ? "" : result.error;
};
export const createFirstAdmin = async (input: Parameters<typeof api.createFirstAdmin>[0]) => {
  const result = await send(() => api.createFirstAdmin(input));
  return result.ok ? "" : result.error;
};
export const logout = () => save(() => api.signOut());

export async function createSale(input: NewSale): Promise<Sale | null> {
  const result = await send(() => api.createSale(input));
  if (result.ok) return result.state.data?.sales.find((s) => s.id === result.value) ?? null;
  toast(result.error);
  return null;
}

export const cancelSale = (id: string) => save(() => api.cancelSale(id));
export const openRegister = (cash: number) => save(() => api.openRegister(cash));
export const closeRegister = (counted: number) => save(() => api.closeRegister(counted));
export const addMovement = (m: Parameters<typeof api.addMovement>[0]) => save(() => api.addMovement(m));
export const addExpense = (e: Parameters<typeof api.addExpense>[0]) => save(() => api.addExpense(e));
export const removeExpense = (id: string) => save(() => api.removeExpense(id));
export const saveProduct = (p: Data["products"][number]) => save(() => api.saveProduct(p));
export const removeProduct = (id: string) => save(() => api.remove("product", id));
export const saveTopping = (t: Data["toppings"][number]) => save(() => api.saveTopping(t));
export const removeTopping = (id: string) => save(() => api.remove("topping", id));
export const saveStock = (s: Data["stock"][number]) => save(() => api.saveStock(s));
export const stockEntry = (id: string, qty: number, cost: number) => save(() => api.stockEntry(id, qty, cost));
export const removeStock = (id: string) => save(() => api.remove("stock", id));
export const saveCustomer = (c: Data["customers"][number]) => save(() => api.saveCustomer(c));
export const removeCustomer = (id: string) => save(() => api.remove("customer", id));
export const saveUser = (u: Parameters<typeof api.saveUser>[0]) => save(() => api.saveUser(u));
export const removeUser = (id: string) => save(() => api.removeUser(id));
export const saveSettings = (s: Data["settings"]) => save(() => api.saveSettings(s));
export const importData = (data: Data) => save(() => api.importData(data));
/** Devolve os dados novos, para a tela de ajustes atualizar o formulário. */
export const resetData = async (kind: "inicial" | "exemplo") => ((await save(() => api.resetData(kind))) ? current.state!.data : null);

export function isData(value: unknown): value is Data {
  const d = value as Data | null;
  return !!d && d.version === 1 && !!d.settings && [d.products, d.toppings, d.stock, d.sales, d.sessions, d.expenses, d.customers].every(Array.isArray);
}

export const openSession = (data: Data) => data.sessions.find((s) => s.closedAt === null) ?? null;

export function expectedCash(data: Data, session: Session) {
  const sales = data.sales.filter((s) => s.sessionId === session.id && s.payment === "dinheiro" && s.status !== "cancelada").reduce((t, s) => t + s.total, 0);
  const moves = session.movements.reduce((t, m) => t + (m.type === "suprimento" ? m.amount : -m.amount), 0);
  const spent = data.expenses.filter((e) => e.sessionId === session.id && e.fromDrawer).reduce((t, e) => t + e.amount, 0);
  return session.openingCash + sales + moves - spent;
}

/** Desconto da recompensa de fidelidade: o açaí mais barato do pedido (só o valor base). */
export function rewardValue(items: SaleItem[]) {
  const prices = items.filter((i) => i.category === "acai").map((i) => i.basePrice);
  return prices.length ? Math.min(...prices) : 0;
}
