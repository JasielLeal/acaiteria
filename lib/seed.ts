import type { Data, Product, Sale, SaleItem, PaymentMethod } from "./types";
import { daysAgo } from "./format";

const acai = (id: string, name: string, price: number, liters: number, cup: string, free: number): Product => ({
  id,
  name,
  category: "acai",
  price,
  freeToppings: free,
  active: true,
  stockUse: [
    { stockId: "s-acai", qty: liters },
    { stockId: cup, qty: 1 },
  ],
});

/** Cardápio inicial de exemplo. Tudo pode ser editado no próprio sistema. */
export function initialData(): Data {
  return {
    version: 1,
    settings: {
      shopName: "Açaí da Casa",
      dailyGoal: 60000,
      loyaltyEnabled: true,
      loyaltyGoal: 10,
    },
    users: [],
    products: [
      acai("p-300", "Açaí 300 ml", 1400, 0.3, "s-copo300", 3),
      acai("p-500", "Açaí 500 ml", 1900, 0.5, "s-copo500", 3),
      acai("p-700", "Açaí 700 ml", 2500, 0.7, "s-copo700", 4),
      { id: "p-agua", name: "Água 500 ml", category: "bebida", price: 300, freeToppings: 0, active: true, stockUse: [{ stockId: "s-agua", qty: 1 }] },
      { id: "p-refri", name: "Refrigerante lata", category: "bebida", price: 600, freeToppings: 0, active: true, stockUse: [{ stockId: "s-refri", qty: 1 }] },
    ],
    toppings: [
      { id: "t-granola", name: "Granola", price: 200, premium: false, stockId: "s-granola", portion: 30, active: true },
      { id: "t-banana", name: "Banana", price: 200, premium: false, stockId: "s-banana", portion: 0.5, active: true },
      { id: "t-morango", name: "Morango", price: 300, premium: false, stockId: "s-morango", portion: 40, active: true },
      { id: "t-leitepo", name: "Leite em pó", price: 200, premium: false, stockId: "s-leitepo", portion: 20, active: true },
      { id: "t-pacoca", name: "Paçoca", price: 200, premium: false, stockId: "s-pacoca", portion: 1, active: true },
      { id: "t-condensado", name: "Leite condensado", price: 200, premium: false, stockId: "s-condensado", portion: 30, active: true },
      { id: "t-nutella", name: "Nutella", price: 500, premium: true, stockId: "s-nutella", portion: 30, active: true },
      { id: "t-ninho", name: "Creme de ninho", price: 400, premium: true, stockId: "s-ninho", portion: 30, active: true },
    ],
    stock: [
      { id: "s-acai", name: "Açaí (polpa batida)", unit: "L", qty: 40, min: 10 },
      { id: "s-copo300", name: "Copo 300 ml", unit: "un", qty: 200, min: 50 },
      { id: "s-copo500", name: "Copo 500 ml", unit: "un", qty: 200, min: 50 },
      { id: "s-copo700", name: "Copo 700 ml", unit: "un", qty: 100, min: 30 },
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
      const product = rand() < 0.85 ? pick(data.products.slice(0, 3)) : pick(data.products.slice(3));
      const chosen = product.category === "acai" ? data.toppings.filter(() => rand() < 0.3) : [];
      let free = product.freeToppings;
      const toppings = chosen.map((t) => ({ id: t.id, name: t.name, price: !t.premium && free-- > 0 ? 0 : t.price }));
      const unitPrice = product.price + toppings.reduce((s, t) => s + t.price, 0);
      const item: SaleItem = {
        key: `i-${number}`,
        productId: product.id,
        name: product.name,
        category: product.category,
        qty: rand() < 0.85 ? 1 : 2,
        basePrice: product.price,
        unitPrice,
        toppings,
        note: "",
        stockUse: product.stockUse,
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
