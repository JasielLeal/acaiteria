"use client";

import { AlertTriangle, ArrowDown, ArrowUp, Banknote, CreditCard, Plus, QrCode, Receipt, ShoppingBag, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BarChart } from "@/components/chart";
import { OpenRegisterModal } from "@/components/register";
import { SalesTable } from "@/components/sales";
import { useUser } from "@/lib/auth";
import { Button, Card, Confirm, Count, Money, PageHeader, Progress, buttonClass, cx, toast, useNow } from "@/components/ui";
import { daysAgo, money, num } from "@/lib/format";
import { dailySeries, inRange, sum, validSales } from "@/lib/reports";
import { expectedCash, openSession, resetData, useData } from "@/lib/store";

function Stat({ label, value, now, before, icon, featured, goodWhenDown }: { label: string; value: ReactNode; now: number; before: number; icon: ReactNode; featured?: boolean; goodWhenDown?: boolean }) {
  const change = before ? Math.round(((now - before) / before) * 100) : null;
  const good = change !== null && (goodWhenDown ? change <= 0 : change >= 0);
  return (
    <div className={cx("flex min-w-0 flex-col justify-between gap-3 rounded-2xl p-3 sm:p-4", featured ? "bg-linear-to-br from-accent-2 to-accent text-white" : "border border-line bg-subtle")}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium">{label}</h3>
        <span aria-hidden className={cx("grid size-8 shrink-0 place-items-center rounded-full", featured ? "bg-white/20" : "bg-surface")}>
          {icon}
        </span>
      </div>
      <div>
        <p className="truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
        <p className={cx("mt-1 flex flex-wrap items-center gap-1 text-xs", featured ? "text-white" : "text-muted")}>
          {change === null ? (
            "sem dados de ontem"
          ) : (
            <>
              <span className={cx("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold", featured ? "bg-black/25" : good ? "bg-good-soft text-good" : "bg-bad-soft text-bad")}>
                {change >= 0 ? <ArrowUp className="size-3" aria-label="subiu" /> : <ArrowDown className="size-3" aria-label="caiu" />}
                {Math.abs(change)}%
              </span>
              vs. ontem
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/** Tela inicial da atendente: só o que foi vendido hoje, sem caixa, despesas ou estoque. */
function TodaySales() {
  const data = useData();
  const now = useNow();
  const sales = inRange(data.sales, daysAgo(0, now), daysAgo(-1, now));
  const valid = sales.filter((s) => s.status !== "cancelada");
  return (
    <>
      <PageHeader title="Vendas de hoje" subtitle={`${valid.length} venda(s) · ${money(sum(valid, (s) => s.total))}`}>
        <Link href="/venda" className={buttonClass("primary")}>
          <Plus className="size-4" aria-hidden /> Nova venda
        </Link>
      </PageHeader>
      <Card>
        <SalesTable title="O que foi vendido" sales={sales} limit={15} />
      </Card>
    </>
  );
}

export default function Home() {
  return useUser().role === "admin" ? <Dashboard /> : <TodaySales />;
}

function Dashboard() {
  const data = useData();
  const user = useUser();
  const now = useNow();
  const [opening, setOpening] = useState(false);
  const [demo, setDemo] = useState(false);

  const from = daysAgo(0, now);
  const to = daysAgo(-1, now);
  const valid = validSales(data);
  const today = inRange(valid, from, to);
  // Comparação justa: ontem até o mesmo horário.
  const yFrom = daysAgo(1, now);
  const yTo = yFrom + (Math.max(now, data.sales.at(-1)?.createdAt ?? 0) - from);
  const yesterday = inRange(valid, yFrom, yTo);
  const revenue = sum(today, (s) => s.total);
  const yRevenue = sum(yesterday, (s) => s.total);
  const spent = sum(inRange(data.expenses, from, to), (e) => e.amount);
  const ySpent = sum(inRange(data.expenses, yFrom, yTo), (e) => e.amount);
  const ticket = today.length ? Math.round(revenue / today.length) : 0;
  const yTicket = yesterday.length ? Math.round(yRevenue / yesterday.length) : 0;

  const session = openSession(data);
  const low = data.stock.filter((s) => s.qty <= s.min);
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const goal = data.settings.dailyGoal;

  const methods = [
    { label: "Pix", icon: QrCode, types: ["pix"] },
    { label: "Dinheiro", icon: Banknote, types: ["dinheiro"] },
    { label: "Cartão", icon: CreditCard, types: ["debito", "credito"] },
  ].map((m) => ({ ...m, total: sum(today.filter((s) => m.types.includes(s.payment)), (s) => s.total) }));

  return (
    <>
      <PageHeader title={`${greeting}, ${user.name}`} subtitle="Acompanhe as vendas, o caixa e o estoque de hoje." />

      {data.sales.length === 0 && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Primeira vez por aqui?</h2>
            <p className="text-sm text-muted">Ajuste o cardápio, abra o caixa e venda. Ou veja o sistema preenchido com dados fictícios.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/cardapio" className={buttonClass("soft")}>Ajustar cardápio</Link>
            <Button variant="dark" onClick={() => setDemo(true)}>Carregar exemplo</Button>
          </div>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm text-muted">Dinheiro na gaveta</h2>
            <span className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", session ? "bg-good-soft text-good" : "bg-warn-soft text-warn")}>{session ? "● Caixa aberto" : "○ Caixa fechado"}</span>
          </div>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums"><Money value={session ? expectedCash(data, session) : 0} /></p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/venda" className={buttonClass("dark", "!px-3")}>
              <Plus className="size-4" aria-hidden /> Nova venda
            </Link>
            {session ? (
              <Link href="/caixa" className={buttonClass("soft", "!px-3")}>
                <Wallet className="size-4" aria-hidden /> Ver caixa
              </Link>
            ) : (
              <Button variant="soft" className="!px-3" onClick={() => setOpening(true)}>
                <Wallet className="size-4" aria-hidden /> Abrir caixa
              </Button>
            )}
          </div>
          <div className="mt-4 rounded-2xl border border-line bg-subtle p-3">
            <h3 className="mb-2 text-xs font-semibold">Recebido hoje</h3>
            <dl className="grid grid-cols-3 gap-2">
              {methods.map(({ label, icon: Icon, total }) => (
                <div key={label} className="min-w-0 rounded-xl border border-line bg-surface p-2">
                  <dt className="flex items-center gap-1 text-xs text-muted">
                    <Icon className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{label}</span>
                  </dt>
                  <dd className="mt-1 text-xs font-semibold break-words tabular-nums sm:text-sm"><Money value={total} /></dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>

        <Card className="grid grid-cols-2 gap-3 !p-3">
          <h2 className="sr-only">Indicadores de hoje</h2>
          <Stat featured label="Vendas hoje" value={<Money value={revenue} />} now={revenue} before={yRevenue} icon={<TrendingUp className="size-4" />} />
          <Stat goodWhenDown label="Despesas" value={<Money value={spent} />} now={spent} before={ySpent} icon={<Receipt className="size-4" />} />
          <Stat label="Nº de vendas" value={<Count value={today.length} />} now={today.length} before={yesterday.length} icon={<ShoppingBag className="size-4" />} />
          <Stat label="Ticket médio" value={<Money value={ticket} />} now={ticket} before={yTicket} icon={<CreditCard className="size-4" />} />
        </Card>

        <Card className="md:col-span-2 xl:col-span-1">
          <h2 className="text-lg font-semibold">Últimos 7 dias</h2>
          <p className="mb-1 text-sm text-muted">Valores em reais</p>
          <BarChart points={dailySeries(data, daysAgo(6, now), 7)} height={150} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
        <div className="grid content-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <h2 className="mb-3 font-semibold">Meta do dia</h2>
            <Progress label="Meta diária de vendas" value={revenue} max={goal} />
            <p className="mt-2 flex justify-between text-xs tabular-nums">
              <span>
                <strong><Money value={revenue} /></strong> <span className="text-muted">vendidos</span>
              </span>
              <span>{money(goal)}</span>
            </p>
            <p className="mt-2 text-sm text-muted">{goal === 0 ? "Defina uma meta em Ajustes." : revenue >= goal ? "Meta batida!" : `Faltam ${money(goal - revenue)}.`}</p>
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Estoque em alerta</h2>
              <Link href="/estoque" className="flex min-h-11 items-center text-sm font-semibold text-accent-text underline">Ver estoque</Link>
            </div>
            {low.length === 0 ? (
              <p className="text-sm text-muted">Nenhum item abaixo do mínimo.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {low.slice(0, 5).map((s) => (
                  <li key={s.id} className="flex items-center gap-2 rounded-2xl bg-warn-soft px-3 py-2 text-sm text-warn">
                    <AlertTriangle className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
                    <span className="tabular-nums">{num(s.qty)} {s.unit}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <SalesTable title="Vendas recentes" sales={data.sales} limit={6} />
        </Card>
      </div>

      {opening && <OpenRegisterModal onClose={() => setOpening(false)} />}
      {demo && (
        <Confirm
          title="Carregar dados de exemplo?"
          message="Isso substitui cardápio, estoque, vendas e clientes por dados fictícios. Os usuários continuam os mesmos. Para voltar ao zero, use Ajustes → Apagar tudo."
          action="Carregar exemplo"
          onConfirm={async () => {
            if (await resetData("exemplo")) toast("Dados de exemplo carregados");
          }}
          onClose={() => setDemo(false)}
        />
      )}
    </>
  );
}
