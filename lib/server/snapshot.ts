import "server-only";
import type { Data, User } from "@/lib/types";
import { query } from "./db";

const ms = (column: string) => `(extract(epoch from ${column}) * 1000)::bigint`;
const list = (select: string) => `(select coalesce(json_agg(t), '[]') from (${select}) t)`;

/** Meia-noite de hoje no horário de Brasília (o servidor pode estar em outro fuso). */
const TODAY = "(date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')";
/** Quanto de histórico vai para a tela do administrador. O banco guarda tudo. */
const HISTORY = "now() - interval '120 days'";

const salesQuery = (where: string) => `
  select s.id, s.number, ${ms("s.created_at")} as "createdAt", s.subtotal, s.discount, s.total, s.payment, s.received,
         s.status, s.attendant, s.session_id as "sessionId", s.customer_id as "customerId", s.customer_name as "customerName",
         s.stamps_delta as "stampsDelta",
         (select coalesce(json_agg(json_build_object(
             'key', i.key, 'productId', i.product_id, 'name', i.name, 'category', i.category, 'qty', i.qty, 'grams', i.grams,
             'basePrice', i.base_price, 'unitPrice', i.unit_price, 'toppings', i.toppings, 'note', i.note,
             'stockUse', i.stock_use) order by i.position), '[]')
            from sale_items i where i.sale_id = s.id) as items
    from sales s where ${where} order by s.created_at, s.number`;

const SETTINGS = `(select row_to_json(t) from (select shop_name as "shopName", daily_goal as "dailyGoal",
  loyalty_enabled as "loyaltyEnabled", loyalty_goal as "loyaltyGoal", loyalty_grams as "loyaltyGrams" from settings) t)`;
const PRODUCTS = `select id, name, category, price, stock_use as "stockUse", active from products`;
const TOPPINGS = `select id, name, stock_id as "stockId", portion, active from toppings`;
const SESSION = `id, ${ms("r.opened_at")} as "openedAt", r.opened_by as "openedBy"`;

const adminQuery = `select json_build_object(
  'settings', ${SETTINGS},
  'users', ${list("select id, name, username, role from users order by role, name")},
  'products', ${list(`${PRODUCTS} order by position`)},
  'toppings', ${list(`${TOPPINGS} order by position`)},
  'stock', ${list("select id, name, unit, qty, min from stock_items order by name")},
  'customers', ${list(`select c.id, c.name, c.phone, c.stamps, count(s.id)::int as purchases, coalesce(sum(s.total), 0)::int as spent
                        from customers c left join sales s on s.customer_id = c.id and s.status = 'concluida'
                       group by c.id order by c.name`)},
  'sales', ${list(salesQuery(`s.created_at >= ${HISTORY}`))},
  'sessions', ${list(`select ${SESSION}, r.opening_cash as "openingCash", ${ms("r.closed_at")} as "closedAt",
        r.counted_cash as "countedCash", r.expected_cash as "expectedCash",
        (select coalesce(json_agg(json_build_object('id', m.id, 'type', m.type, 'amount', m.amount, 'reason', m.reason,
                 'at', ${ms("m.at")}) order by m.at), '[]') from movements m where m.session_id = r.id) as movements
      from register_sessions r where r.closed_at is null or r.opened_at >= ${HISTORY} order by r.opened_at`)},
  'expenses', ${list(`select id, ${ms("created_at")} as "createdAt", description, category, amount,
        from_drawer as "fromDrawer", session_id as "sessionId" from expenses
      where created_at >= ${HISTORY} order by created_at`)}
) as data`;

/** A atendente recebe só o necessário para vender: nada de estoque, despesas, valores do caixa ou telefones. */
const attendantQuery = `select json_build_object(
  'settings', ${SETTINGS},
  'users', '[]'::json,
  'products', ${list(`${PRODUCTS} where active order by position`)},
  'toppings', ${list(`${TOPPINGS} where active order by position`)},
  'stock', '[]'::json,
  'customers', ${list("select id, name, '' as phone, stamps, 0 as purchases, 0 as spent from customers order by name")},
  'sales', ${list(salesQuery(`s.created_at >= ${TODAY}`))},
  'sessions', ${list(`select ${SESSION}, 0 as "openingCash", null::bigint as "closedAt", null::int as "countedCash",
        null::int as "expectedCash", '[]'::json as movements from register_sessions r where r.closed_at is null`)},
  'expenses', '[]'::json
) as data`;

export async function loadData(user: User): Promise<Data> {
  const [row] = await query<{ data: Omit<Data, "me" | "version"> }>(user.role === "admin" ? adminQuery : attendantQuery);
  return { version: 1, me: user, ...row.data };
}
