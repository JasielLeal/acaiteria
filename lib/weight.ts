import type { SaleItem, StockUse } from "./types";

/* Regras da venda no peso, usadas na tela e conferidas no servidor. */

export const MAX_GRAMS = 5000;

export const weighedPrice = (pricePerKg: number, grams: number) => Math.round((pricePerKg * grams) / 1000);

/** Insumo contado em unidade (copo, colher) sai uma vez por venda; os demais saem na proporção do peso. */
export const weighedStockUse = (use: StockUse[], grams: number, unitOf: (stockId: string) => string | undefined): StockUse[] =>
  use.map((u) => (unitOf(u.stockId) === "un" ? u : { stockId: u.stockId, qty: Math.round(u.qty * grams) / 1000 }));

/** Prêmio da fidelidade: o açaí mais barato do pedido, limitado a `maxGrams`. */
export function rewardValue(items: SaleItem[], maxGrams: number) {
  const values = items
    .filter((i) => i.category === "acai")
    .map((i) => (i.grams > maxGrams ? Math.round((i.basePrice * maxGrams) / i.grams) : i.basePrice));
  return values.length ? Math.min(...values) : 0;
}

export const itemName = (i: SaleItem) => (i.grams ? `${i.name} (${i.grams} g)` : i.name);
