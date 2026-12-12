import "server-only";
import type { PoolClient } from "pg";
import type { Data } from "@/lib/types";

const json = JSON.stringify;
const at = (ms: number | null | undefined) => (ms == null ? null : new Date(ms));

/**
 * Substitui todos os dados do negócio (os usuários ficam). Usado para começar do zero,
 * carregar o exemplo e importar um backup.
 */
export async function replaceBusinessData(db: PoolClient, data: Data) {
  await db.query("truncate sale_items, sales, expenses, movements, register_sessions, customers, toppings, products, stock_items, settings restart identity");

  const s = data.settings;
  await db.query("insert into settings (shop_name, daily_goal, loyalty_enabled, loyalty_goal) values ($1, $2, $3, $4)", [s.shopName, s.dailyGoal, s.loyaltyEnabled, Math.max(2, s.loyaltyGoal)]);

  // Uma inserção por tabela (via JSON) para não fazer milhares de idas ao banco.
  const insert = async (table: string, columns: string, rows: object[]) => {
    if (rows.length) await db.query(`insert into ${table} (${columns}) select ${columns} from json_populate_recordset(null::${table}, $1)`, [json(rows)]);
  };

  await insert("stock_items", "id, name, unit, qty, min", data.stock);
  const stockIds = new Set(data.stock.map((x) => x.id));
  for (const p of data.products)
    await db.query("insert into products (id, name, category, price, free_toppings, stock_use, active) values ($1,$2,$3,$4,$5,$6,$7)", [p.id, p.name, p.category, p.price, p.freeToppings, json(p.stockUse), p.active]);
  for (const t of data.toppings)
    await db.query("insert into toppings (id, name, price, premium, stock_id, portion, active) values ($1,$2,$3,$4,$5,$6,$7)", [t.id, t.name, t.price, t.premium, t.stockId && stockIds.has(t.stockId) ? t.stockId : null, t.portion, t.active]);
  await insert("customers", "id, name, phone, stamps", data.customers);

  await insert("register_sessions", "id, opened_at, opened_by, opening_cash, closed_at, counted_cash, expected_cash", data.sessions.map((r) => ({
    id: r.id, opened_at: at(r.openedAt), opened_by: r.openedBy, opening_cash: r.openingCash, closed_at: at(r.closedAt), counted_cash: r.countedCash, expected_cash: r.expectedCash,
  })));
  await insert("movements", "id, session_id, type, amount, reason, at", data.sessions.flatMap((r) => r.movements.map((m) => ({ ...m, session_id: r.id, at: at(m.at) }))));

  const sessionIds = new Set(data.sessions.map((x) => x.id));
  const customerIds = new Set(data.customers.map((x) => x.id));
  const known = (ids: Set<string>, id: string | null) => (id && ids.has(id) ? id : null);

  await insert("sales", "id, number, created_at, subtotal, discount, total, payment, received, status, attendant, session_id, customer_id, customer_name, stamps_delta", data.sales.map((v) => ({
    id: v.id, number: v.number, created_at: at(v.createdAt), subtotal: v.subtotal, discount: v.discount, total: v.total, payment: v.payment, received: v.received,
    status: v.status === "cancelada" ? "cancelada" : "concluida", attendant: v.attendant, session_id: known(sessionIds, v.sessionId),
    customer_id: known(customerIds, v.customerId), customer_name: v.customerName, stamps_delta: v.stampsDelta,
  })));
  await insert("sale_items", "sale_id, position, key, product_id, name, category, qty, base_price, unit_price, toppings, note, stock_use", data.sales.flatMap((v) => v.items.map((i, position) => ({
    sale_id: v.id, position, key: i.key, product_id: i.productId, name: i.name, category: i.category, qty: i.qty, base_price: i.basePrice,
    unit_price: i.unitPrice, toppings: i.toppings, note: i.note, stock_use: i.stockUse,
  }))));
  await insert("expenses", "id, created_at, description, category, amount, from_drawer, session_id", data.expenses.map((e) => ({
    id: e.id, created_at: at(e.createdAt), description: e.description, category: e.category, amount: e.amount, from_drawer: e.fromDrawer, session_id: known(sessionIds, e.sessionId),
  })));

  // O próximo pedido continua a partir do maior número importado.
  await db.query("select setval(pg_get_serial_sequence('sales', 'number'), coalesce((select max(number) from sales), 0) + 1, false)");
}
