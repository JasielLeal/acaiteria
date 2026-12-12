import { dayKey, daysAgo, dateShort } from "./format";
import type { Data, Sale } from "./types";

export const validSales = (data: Data) => data.sales.filter((s) => s.status !== "cancelada");
export const sum = <T,>(list: T[], value: (item: T) => number) => list.reduce((t, i) => t + value(i), 0);
export const inRange = <T extends { createdAt: number }>(list: T[], from: number, to: number) => list.filter((i) => i.createdAt >= from && i.createdAt < to);

export type DayPoint = { key: string; label: string; weekday: string; sales: number; expenses: number; count: number };

export function dailySeries(data: Data, from: number, days: number): DayPoint[] {
  const sales = validSales(data);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(from);
    date.setDate(date.getDate() + i);
    const key = dayKey(date.getTime());
    const daySales = sales.filter((s) => dayKey(s.createdAt) === key);
    return {
      key,
      label: dateShort(date.getTime()),
      weekday: date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
      sales: sum(daySales, (s) => s.total),
      expenses: sum(data.expenses.filter((e) => dayKey(e.createdAt) === key), (e) => e.amount),
      count: daySales.length,
    };
  });
}

export function ranking(sales: Sale[], kind: "produtos" | "complementos") {
  const map = new Map<string, number>();
  for (const sale of sales)
    for (const item of sale.items) {
      const names = kind === "produtos" ? [item.name] : item.toppings.map((t) => t.name);
      for (const name of names) map.set(name, (map.get(name) ?? 0) + item.qty);
    }
  return [...map].map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty);
}

export const todayRange = () => [daysAgo(0), daysAgo(-1)] as const;

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}
