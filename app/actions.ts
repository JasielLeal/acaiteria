"use server";

// Toda função exportada aqui pode ser chamada por qualquer um na rede:
// cada uma confere quem é o usuário e valida o que recebeu.

import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { demoData, initialData } from "@/lib/seed";
import { UserError, currentUser, endSession, hashPassword, requireAdmin, requireUser, startSession, verifyPassword } from "@/lib/server/auth";
import { query, transaction } from "@/lib/server/db";
import { replaceBusinessData } from "@/lib/server/import";
import { loadData } from "@/lib/server/snapshot";
import type { Data, NewSale, Result, State } from "@/lib/types";
import { MAX_GRAMS, rewardValue, weighedPrice, weighedStockUse } from "@/lib/weight";

const DOWN = "Não foi possível falar com o banco de dados. Verifique a internet e tente de novo.";

async function readState(): Promise<State> {
  const [user, [info]] = await Promise.all([
    currentUser(),
    query<{ shop: string | null; hasAdmin: boolean }>(
      `select (select shop_name from settings) as shop, exists (select 1 from users where role = 'admin') as "hasAdmin"`,
    ),
  ]);
  return { needsSetup: !info.hasAdmin, shopName: info.shop ?? "Açaí da Casa", data: user ? await loadData(user) : null };
}

/** Executa a ação e devolve a tela já atualizada. */
async function run<T = undefined>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    const value = await work();
    return { ok: true, state: await readState(), value };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    const code = (error as { code?: string }).code;
    if (code === "23505") return { ok: false, error: "Esse registro já existe." };
    console.error(error);
    return { ok: false, error: DOWN };
  }
}

export async function getState() {
  return run(async () => undefined);
}

// ---------- validação ----------

function check(condition: unknown, message = "Dados inválidos."): asserts condition {
  if (!condition) throw new UserError(message);
}
const text = (v: unknown, max = 80) => {
  check(typeof v === "string");
  return v.trim().slice(0, max);
};
const name = (v: unknown, max = 40) => {
  const s = text(v, max);
  check(s, "Informe o nome.");
  return s;
};
const id = (v: unknown) => name(v, 60);
const int = (v: unknown, min = 0, max = 100_000_000) => {
  check(Number.isInteger(v) && (v as number) >= min && (v as number) <= max, "Valor inválido.");
  return v as number;
};
const decimal = (v: unknown, min = -1e9) => {
  check(typeof v === "number" && Number.isFinite(v) && v >= min && v <= 1e9, "Quantidade inválida.");
  return v;
};
const oneOf = <T extends string>(v: unknown, options: readonly T[]) => {
  check(options.includes(v as T));
  return v as T;
};

// ---------- acesso ----------

const PASSWORD_MIN = 6;
const username = (v: unknown) => {
  const s = text(v, 20).toLowerCase();
  check(/^[a-z0-9._-]+$/.test(s), "Usuário: use letras, números, ponto ou traço.");
  return s;
};
const password = (v: unknown) => {
  check(typeof v === "string" && v.length >= PASSWORD_MIN && v.length <= 64, `A senha precisa de pelo menos ${PASSWORD_MIN} caracteres.`);
  return v;
};

export async function createFirstAdmin(input: { name: string; username: string; password: string }) {
  return run(async () => {
    const userId = randomUUID();
    const values = [userId, name(input.name, 20), username(input.username), await hashPassword(password(input.password))];
    await transaction(async (db) => {
      // Trava para duas pessoas não criarem o "primeiro" administrador ao mesmo tempo.
      await db.query("select pg_advisory_xact_lock(1)");
      const { rowCount } = await db.query("select 1 from users where role = 'admin'");
      check(!rowCount, "O administrador já foi criado. Faça o login.");
      await db.query("insert into users values ($1, $2, $3, 'admin', $4)", values);
      const settings = await db.query("select 1 from settings");
      if (!settings.rowCount) await replaceBusinessData(db, initialData());
    });
    await startSession(userId);
  });
}

export async function signIn(rawUser: string, rawPassword: string) {
  return run(async () => {
    const login = text(rawUser, 20).toLowerCase();
    check(typeof rawPassword === "string" && rawPassword.length <= 64);
    const [attempt] = await query<{ locked: boolean }>("select locked_until > now() as locked from login_attempts where username = $1", [login]);
    check(!attempt?.locked, "Muitas tentativas. Aguarde 30 segundos.");
    const [user] = await query<{ id: string; password_hash: string }>("select id, password_hash from users where username = $1", [login]);
    if (!user || !(await verifyPassword(rawPassword, user.password_hash))) {
      // A cada 5 erros, pausa de 30 segundos.
      await query(
        `insert into login_attempts as a (username, fails) values ($1, 1)
         on conflict (username) do update set fails = a.fails + 1,
           locked_until = case when (a.fails + 1) % 5 = 0 then now() + interval '30 seconds' end`,
        [login],
      );
      throw new UserError("Usuário ou senha incorretos.");
    }
    await query("delete from login_attempts where username = $1", [login]);
    await startSession(user.id);
  });
}

export async function signOut() {
  return run(endSession);
}

export async function saveUser(input: { id: string | null; name: string; username: string; role: string; password: string }) {
  return run(async () => {
    const me = await requireAdmin();
    const fields = { name: name(input.name, 20), username: username(input.username), role: oneOf(input.role, ["admin", "atendente"]) };
    const hash = input.password ? await hashPassword(password(input.password)) : null;
    if (!input.id) {
      check(hash, "Informe a senha.");
      await query("insert into users values ($1, $2, $3, $4, $5)", [randomUUID(), fields.name, fields.username, fields.role, hash]);
      return;
    }
    // Quem está logado é administrador, então basta impedir que mude o próprio perfil.
    check(input.id !== me.id || fields.role === "admin", "Você não pode tirar o seu próprio acesso de administrador.");
    await query("update users set name = $2, username = $3, role = $4, password_hash = coalesce($5, password_hash) where id = $1", [id(input.id), fields.name, fields.username, fields.role, hash]);
    // Trocou a senha ou o perfil de outra pessoa: ela precisa entrar de novo.
    if (input.id !== me.id) await query("delete from auth_sessions where user_id = $1", [input.id]);
  });
}

export async function removeUser(userId: string) {
  return run(async () => {
    const me = await requireAdmin();
    check(userId !== me.id, "Você não pode excluir a si mesmo.");
    await query("delete from users where id = $1", [id(userId)]);
  });
}

// ---------- vendas ----------

type ProductRow = { id: string; name: string; category: "acai" | "bebida" | "outro"; price: number; stock_use: { stockId: string; qty: number }[] };
type ToppingRow = { id: string; name: string; stock_id: string | null; portion: number };

/** Preço e baixa de estoque são calculados aqui, a partir do cardápio do banco. */
async function buildItems(db: PoolClient, input: NewSale["items"]) {
  check(Array.isArray(input) && input.length > 0 && input.length <= 50, "O pedido está vazio.");
  const products = (await db.query<ProductRow>("select * from products where active")).rows;
  const toppings = (await db.query<ToppingRow>("select * from toppings where active")).rows;
  const units = new Map((await db.query<{ id: string; unit: string }>("select id, unit from stock_items")).rows.map((s) => [s.id, s.unit]));
  return input.map((line, position) => {
    const product = products.find((p) => p.id === line.productId);
    check(product, "Um produto do pedido não está mais disponível.");
    check(product.price > 0, `Defina o preço de ${product.name} no cardápio.`);
    check(Array.isArray(line.toppingIds) && line.toppingIds.length <= 30 && new Set(line.toppingIds).size === line.toppingIds.length);
    const weighed = product.category === "acai";
    const grams = weighed ? int(line.grams, 1, MAX_GRAMS) : 0;
    // Complementos entram no peso: servem só para estoque e relatório.
    const chosen = (weighed ? line.toppingIds : []).map((toppingId) => {
      const t = toppings.find((x) => x.id === toppingId);
      check(t, "Um complemento do pedido não está mais disponível.");
      return t;
    });
    const price = weighed ? weighedPrice(product.price, grams) : product.price;
    const productUse = weighed ? weighedStockUse(product.stock_use, grams, (stockId) => units.get(stockId)) : product.stock_use;
    return {
      position,
      key: randomUUID(),
      productId: product.id,
      name: product.name,
      category: product.category,
      qty: weighed ? 1 : int(line.qty, 1, 99),
      grams,
      basePrice: price,
      unitPrice: price,
      toppings: chosen.map((t) => ({ id: t.id, name: t.name })),
      note: text(line.note, 80),
      stockUse: [...productUse, ...chosen.flatMap((t) => (t.stock_id ? [{ stockId: t.stock_id, qty: t.portion }] : []))],
    };
  });
}

async function moveStock(db: PoolClient, saleId: string, sign: 1 | -1) {
  await db.query(
    `update stock_items s set qty = s.qty + $2 * u.total
       from (select x->>'stockId' as id, sum((x->>'qty')::numeric * i.qty) as total
               from sale_items i, jsonb_array_elements(i.stock_use) x where i.sale_id = $1 group by 1) u
      where s.id = u.id`,
    [saleId, sign],
  );
}

/** Devolve o código da venda; os detalhes vêm junto nos dados atualizados. */
export async function createSale(input: NewSale) {
  return run(async () => {
    const user = await requireUser();
    const saleId = id(input.id);
    await transaction(async (db) => {
      const session = (await db.query<{ id: string }>("select id from register_sessions where closed_at is null for share")).rows[0];
      check(session, "O caixa está fechado. Abra o caixa para vender.");
      // Repetir o mesmo envio (internet instável) não duplica a venda.
      const repeated = await db.query("select 1 from sales where id = $1", [saleId]);
      if (repeated.rowCount) return;

      const items = await buildItems(db, input.items);
      const settings = (await db.query<{ loyalty_enabled: boolean; loyalty_goal: number; loyalty_grams: number }>("select * from settings")).rows[0];
      const payment = oneOf(input.payment, ["pix", "dinheiro", "debito", "credito"]);

      let customerId: string | null = null;
      let customerName = text(input.customerName, 40);
      let stamps = 0;
      if (input.newCustomer) {
        customerId = randomUUID();
        customerName = name(input.newCustomer.name);
        await db.query("insert into customers (id, name, phone) values ($1, $2, $3)", [customerId, customerName, text(input.newCustomer.phone, 20)]);
      } else if (input.customerId) {
        const found = (await db.query<{ id: string; name: string; stamps: number }>("select * from customers where id = $1 for update", [id(input.customerId)])).rows[0];
        check(found, "Cliente não encontrado.");
        ({ id: customerId, name: customerName, stamps } = found);
      }

      const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
      const cups = items.filter((i) => i.category === "acai");
      let reward = 0;
      if (input.redeem) {
        check(settings.loyalty_enabled && customerId && stamps >= settings.loyalty_goal && cups.length, "Este cliente ainda não pode resgatar.");
        reward = rewardValue(items, settings.loyalty_grams);
      }
      const manual = int(input.discount);
      check(!manual || user.role === "admin", "Só o administrador pode dar desconto.");
      const discount = Math.min(subtotal, manual + reward);
      const total = subtotal - discount;
      // Em branco (zero) significa que o cliente pagou o valor exato.
      const received = payment === "dinheiro" ? int(input.received) || total : total;
      check(received >= total, "O valor recebido é menor que o total.");

      const bought = cups.reduce((sum, i) => sum + i.qty, 0);
      // O copo resgatado não gera selo.
      const stampsDelta = customerId && settings.loyalty_enabled ? (input.redeem ? bought - 1 - settings.loyalty_goal : bought) : 0;

      await db.query(
        `insert into sales (id, subtotal, discount, total, payment, received, attendant, session_id, customer_id, customer_name, stamps_delta)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [saleId, subtotal, discount, total, payment, received, user.name, session.id, customerId, customerName, stampsDelta],
      );
      for (const i of items)
        await db.query(
          "insert into sale_items (sale_id, position, key, product_id, name, category, qty, grams, base_price, unit_price, toppings, note, stock_use) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
          [saleId, i.position, i.key, i.productId, i.name, i.category, i.qty, i.grams, i.basePrice, i.unitPrice, JSON.stringify(i.toppings), i.note, JSON.stringify(i.stockUse)],
        );
      await moveStock(db, saleId, -1);
      if (customerId) await db.query("update customers set stamps = greatest(0, stamps + $2) where id = $1", [customerId, stampsDelta]);
    });
    return saleId;
  });
}

export async function cancelSale(saleId: string) {
  return run(async () => {
    await requireAdmin();
    await transaction(async (db) => {
      const sale = (await db.query<{ customer_id: string | null; stamps_delta: number }>("update sales set status = 'cancelada' where id = $1 and status = 'concluida' returning customer_id, stamps_delta", [id(saleId)])).rows[0];
      if (!sale) return;
      await moveStock(db, saleId, 1);
      if (sale.customer_id) await db.query("update customers set stamps = greatest(0, stamps - $2) where id = $1", [sale.customer_id, sale.stamps_delta]);
    });
  });
}

// ---------- caixa e despesas ----------

export async function openRegister(openingCash: number) {
  return run(async () => {
    const user = await requireUser();
    // Se outro aparelho já abriu, não faz nada.
    await query("insert into register_sessions (id, opened_by, opening_cash) values ($1, $2, $3) on conflict do nothing", [randomUUID(), user.name, int(openingCash)]);
  });
}

const EXPECTED = `opening_cash
  + coalesce((select sum(total) from sales where session_id = r.id and payment = 'dinheiro' and status = 'concluida'), 0)
  + coalesce((select sum(case type when 'suprimento' then amount else -amount end) from movements where session_id = r.id), 0)
  - coalesce((select sum(amount) from expenses where session_id = r.id and from_drawer), 0)`;

export async function addMovement(input: { type: string; amount: number; reason: string }) {
  return run(async () => {
    await requireAdmin();
    const type = oneOf(input.type, ["sangria", "suprimento"]);
    const amount = int(input.amount, 1);
    await transaction(async (db) => {
      const session = (await db.query<{ id: string }>("select id from register_sessions where closed_at is null for update")).rows[0];
      check(session, "O caixa está fechado.");
      if (type === "sangria") {
        const { expected } = (await db.query<{ expected: number }>(`select ${EXPECTED} as expected from register_sessions r where id = $1`, [session.id])).rows[0];
        check(amount <= expected, "A gaveta não tem esse valor.");
      }
      await db.query("insert into movements (id, session_id, type, amount, reason) values ($1,$2,$3,$4,$5)", [randomUUID(), session.id, type, amount, name(input.reason, 60)]);
    });
  });
}

export async function closeRegister(countedCash: number) {
  return run(async () => {
    await requireAdmin();
    await transaction(async (db) => {
      // A trava espera vendas em andamento terminarem antes de somar.
      const session = (await db.query<{ id: string }>("select id from register_sessions where closed_at is null for update")).rows[0];
      check(session, "O caixa já está fechado.");
      await db.query(`update register_sessions r set closed_at = now(), counted_cash = $2, expected_cash = ${EXPECTED} where id = $1`, [session.id, int(countedCash)]);
    });
  });
}

type ExpenseInput = { id?: string; createdAt?: number; description: string; amount: number; category: string; fromDrawer: boolean; sessionId?: string | null };

/** Com `id` e `createdAt`, recoloca uma despesa excluída (desfazer). */
export async function addExpense(input: ExpenseInput) {
  return run(async () => {
    await requireAdmin();
    const restoring = !!input.id;
    await query(
      `insert into expenses (id, created_at, description, category, amount, from_drawer, session_id)
       values ($1, coalesce($2, now()), $3, $4, $5, $6,
               case when $7::boolean then $8 when $6 then (select id from register_sessions where closed_at is null) end)
       on conflict (id) do nothing`,
      [restoring ? id(input.id) : randomUUID(), restoring ? new Date(int(input.createdAt, 0, 1e14)) : null, name(input.description, 60), name(input.category), int(input.amount, 1), !!input.fromDrawer, restoring, input.sessionId ?? null],
    );
  });
}

export async function removeExpense(expenseId: string) {
  return run(async () => {
    await requireAdmin();
    await query("delete from expenses where id = $1", [id(expenseId)]);
  });
}

// ---------- cadastros ----------

export async function saveProduct(p: Data["products"][number]) {
  return run(async () => {
    await requireAdmin();
    check(Array.isArray(p.stockUse) && p.stockUse.length <= 20);
    const stockUse = p.stockUse.map((u) => ({ stockId: id(u.stockId), qty: decimal(u.qty, 0) }));
    await query(
      `insert into products (id, name, category, price, stock_use, active) values ($1,$2,$3,$4,$5,$6)
       on conflict (id) do update set name = $2, category = $3, price = $4, stock_use = $5, active = $6`,
      [id(p.id), name(p.name), oneOf(p.category, ["acai", "bebida", "outro"]), int(p.price), JSON.stringify(stockUse), !!p.active],
    );
  });
}

export async function saveTopping(t: Data["toppings"][number]) {
  return run(async () => {
    await requireAdmin();
    await query(
      `insert into toppings (id, name, stock_id, portion, active) values ($1,$2,$3,$4,$5)
       on conflict (id) do update set name = $2, stock_id = $3, portion = $4, active = $5`,
      [id(t.id), name(t.name), t.stockId ? id(t.stockId) : null, decimal(t.portion, 0), !!t.active],
    );
  });
}

export async function saveStock(s: Data["stock"][number]) {
  return run(async () => {
    await requireAdmin();
    await query(
      "insert into stock_items values ($1,$2,$3,$4,$5) on conflict (id) do update set name = $2, unit = $3, qty = $4, min = $5",
      [id(s.id), name(s.name), oneOf(s.unit, ["un", "g", "kg", "ml", "L"]), decimal(s.qty), decimal(s.min, 0)],
    );
  });
}

/** Entrada de compra: soma no banco, para não apagar vendas feitas enquanto a janela estava aberta. */
export async function stockEntry(stockId: string, qty: number, cost: number) {
  return run(async () => {
    await requireAdmin();
    check(decimal(qty) > 0, "Informe uma quantidade maior que zero.");
    await transaction(async (db) => {
      const item = (await db.query<{ name: string }>("update stock_items set qty = qty + $2 where id = $1 returning name", [id(stockId), qty])).rows[0];
      check(item, "Insumo não encontrado.");
      if (int(cost))
        await db.query("insert into expenses (id, description, category, amount) values ($1, $2, 'Insumos', $3)", [randomUUID(), `Compra: ${item.name}`, cost]);
    });
  });
}

export async function saveCustomer(c: { id: string; name: string; phone: string }) {
  return run(async () => {
    await requireAdmin();
    await query("insert into customers (id, name, phone) values ($1,$2,$3) on conflict (id) do update set name = $2, phone = $3", [id(c.id), name(c.name), text(c.phone, 20)]);
  });
}

const TABLES = { product: "products", topping: "toppings", stock: "stock_items", customer: "customers" } as const;

export async function remove(kind: keyof typeof TABLES, itemId: string) {
  return run(async () => {
    await requireAdmin();
    check(Object.hasOwn(TABLES, kind));
    await transaction(async (db) => {
      await db.query(`delete from ${TABLES[kind]} where id = $1`, [id(itemId)]);
      // Produtos guardam a lista de insumos em JSON: tira o que foi excluído.
      if (kind === "stock")
        await db.query("update products set stock_use = coalesce((select jsonb_agg(x) from jsonb_array_elements(stock_use) x where x->>'stockId' <> $1), '[]')", [itemId]);
    });
  });
}

export async function saveSettings(s: Data["settings"]) {
  return run(async () => {
    await requireAdmin();
    await query("update settings set shop_name = $1, daily_goal = $2, loyalty_enabled = $3, loyalty_goal = $4, loyalty_grams = $5", [name(s.shopName, 30), int(s.dailyGoal), !!s.loyaltyEnabled, int(s.loyaltyGoal, 2, 50), int(s.loyaltyGrams, 1, MAX_GRAMS)]);
  });
}

// ---------- dados em bloco ----------

export async function resetData(kind: "inicial" | "exemplo") {
  return run(async () => {
    await requireAdmin();
    await transaction((db) => replaceBusinessData(db, kind === "exemplo" ? demoData() : initialData()));
  });
}

export async function importData(data: Data) {
  return run(async () => {
    await requireAdmin();
    try {
      await transaction((db) => replaceBusinessData(db, data));
    } catch (error) {
      console.error(error);
      throw new UserError("Não foi possível importar este arquivo. Nada foi alterado.");
    }
  });
}
