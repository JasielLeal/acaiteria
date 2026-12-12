import type { Data, Sale, SaleItem, PaymentMethod } from "./types";
import { daysAgo } from "./format";
import { weighedPrice, weighedStockUse } from "./weight";

/** Cardápio inicial de exemplo. Tudo pode ser editado no próprio sistema. */
export function initialData(): Data {
  return {
    version: 1,
    settings: {
      shopName: "Açaí da Casa",
      dailyGoal: 60000,
      loyaltyEnabled: true,
      loyaltyGoal: 10,
      loyaltyGrams: 500,
    },
    users: [],
    products: [
      {
        id: "p-peso",
        name: "Açaí no peso",
        category: "acai",
        price: 4500,
        active: true,
        stockUse: [
          { stockId: "s-acai", qty: 0.7 },
          { stockId: "s-copo", qty: 1 },
        ],
      },
      { id: "p-agua", name: "Água 500 ml", category: "bebida", price: 300, active: true, stockUse: [{ stockId: "s-agua", qty: 1 }] },
      { id: "p-refri", name: "Refrigerante lata", category: "bebida", price: 600, active: true, stockUse: [{ stockId: "s-refri", qty: 1 }] },
    ],
    toppings: [
      { id: "t-granola", name: "Granola", stockId: "s-granola", portion: 30, active: true },
      { id: "t-banana", name: "Banana", stockId: "s-banana", portion: 0.5, active: true },
      { id: "t-morango", name: "Morango", stockId: "s-morango", portion: 40, active: true },
      { id: "t-leitepo", name: "Leite em pó", stockId: "s-leitepo", portion: 20, active: true },
      { id: "t-pacoca", name: "Paçoca", stockId: "s-pacoca", portion: 1, active: true },
      { id: "t-condensado", name: "Leite condensado", stockId: "s-condensado", portion: 30, active: true },
      { id: "t-nutella", name: "Nutella", stockId: "s-nutella", portion: 30, active: true },
      { id: "t-ninho", name: "Creme de ninho", stockId: "s-ninho", portion: 30, active: true },
    ],
    stock: [
      { id: "s-acai", name: "Açaí (polpa batida)", unit: "L", qty: 40, min: 10 },
      { id: "s-copo", name: "Copo", unit: "un", qty: 500, min: 130 },
      { id: "s-granola", name: "Granola", unit: "g", qty: 4000, min: 1000 },
      { id: "s-banana", name: "Banana", unit: "un", qty: 60, min: 15 },
      { id: "s-morango", name: "Morango", unit: "g", qty: 2000, min: 500 },
      { id: "s-leitepo", name: "Leite em pó", unit: "g", qty: 2000, min: 500 },
      { id: "s-pacoca", name: "Paçoca", unit: "un", qty: 100, min: 30 },
      { id: "s-condensado", name: "Leite condensado", unit: "g", qty: 3000, min: 800 },
      { id: "s-nutella", name: "Nutella", unit: "g", qty: 1300, min: 400 },
      { id: "s-ninho", name: "Creme de ninho", unit: "g", qty: 1300, min: 400 },
      { id: "s-agua", name: "Água 500 ml", unit: "un", qty: 48, min: 12 },
      { id: "s-refri", name: "Refrigerante lata", unit: "un", qty: 36, min: 12 },
    ],
    sales: [],
    sessions: [],
    expenses: [],
    customers: [],
  };
}

/** Duas semanas de movimento fictício, para conhecer o sistema antes de usar de verdade. */
export function demoData(): Data {
  const data = initialData();
  let seed = 7;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const now = Date.now();

  data.customers = [
    { id: "c-1", name: "Cliente Exemplo A", phone: "", stamps: 8 },
    { id: "c-2", name: "Cliente Exemplo B", phone: "", stamps: 3 },
    { id: "c-3", name: "Cliente Exemplo C", phone: "", stamps: 10 },
  ];

  let number = 1;
  for (let day = 13; day >= 0; day--) {
    const start = daysAgo(day, now);
    const open = day === 0 ? Math.max(start, now - 5 * 3600000) : start + 11 * 3600000;
    const end = day === 0 ? now : start + 21 * 3600000;
    const sessionId = `cx-${day}`;
    const count = day === 0 ? 14 : 14 + Math.floor(rand() * 18);
    const sales: Sale[] = [];
    for (let i = 0; i < count; i++) {
      const product = rand() < 0.85 ? data.products[0] : pick(data.products.slice(1));
      const weighed = product.category === "acai";
      const grams = weighed ? 250 + Math.floor(rand() * 500) : 0;
      const toppings = weighed ? data.toppings.filter(() => rand() < 0.3).map((t) => ({ id: t.id, name: t.name })) : [];
      const unitPrice = weighed ? weighedPrice(product.price, grams) : product.price;
      const item: SaleItem = {
        key: `i-${number}`,
        productId: product.id,
        name: product.name,
        category: product.category,
        qty: weighed || rand() < 0.85 ? 1 : 2,
        grams,
        basePrice: unitPrice,
        unitPrice,
        toppings,
        note: "",
        stockUse: weighed ? weighedStockUse(product.stockUse, grams, (id) => data.stock.find((s) => s.id === id)?.unit) : product.stockUse,
      };
      const total = unitPrice * item.qty;
      const payment = pick<PaymentMethod>(["pix", "pix", "pix", "dinheiro", "debito", "credito"]);
      sales.push({
        id: `v-${number}`,
        number,
        createdAt: Math.round(open + ((end - open) * (i + 0.5)) / count),
        items: [item],
        subtotal: total,
        discount: 0,
        total,
        payment,
        received: total,
        status: "concluida",
        attendant: "Atendente",
        sessionId,
        customerId: null,
        customerName: "",
        stampsDelta: 0,
      });
      number++;
    }
    data.sales.push(...sales);

    const amount = 6000 + Math.floor(rand() * 14000);
    data.expenses.push({ id: `d-${day}`, createdAt: open + 3600000, description: "Reposição de insumos", category: "Insumos", amount, fromDrawer: false, sessionId: null });

    const cash = sales.filter((s) => s.payment === "dinheiro").reduce((s, v) => s + v.total, 0);
    data.sessions.push({
      id: sessionId,
      openedAt: open,
      openedBy: "Atendente",
      openingCash: 10000,
      movements: [],
      closedAt: day === 0 ? null : end,
      countedCash: day === 0 ? null : 10000 + cash,
      expectedCash: day === 0 ? null : 10000 + cash,
    });
  }
  data.stock = data.stock.map((s) => (s.id === "s-morango" ? { ...s, qty: 320 } : s.id === "s-acai" ? { ...s, qty: 8.5 } : s));
  return data;
}
