"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { BarChart } from "@/components/chart";
import { SalesTable, itemsLabel } from "@/components/sales";
import { Button, Card, PageHeader, Segmented, cx, useNow } from "@/components/ui";
import { PAYMENT, STATUS, dateTime, dayKey, daysAgo, money } from "@/lib/format";
import { dailySeries, downloadFile, inRange, ranking, sum, validSales } from "@/lib/reports";
import { useData } from "@/lib/store";
import type { PaymentMethod } from "@/lib/types";

type Period = "1" | "7" | "30" | "mes";

function Ranking({ title, rows, format }: { title: string; rows: { name: string; qty: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.qty));
  return (
    <Card>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 && <p className="text-sm text-muted">Sem dados no período.</p>}
      <ol className="flex flex-col gap-3">
        {rows.slice(0, 6).map((r) => (
          <li key={r.name}>
            <div className="flex justify-between gap-2 text-sm">
              <span>{r.name}</span>
              <strong className="tabular-nums">{format ? format(r.qty) : r.qty}</strong>
            </div>
            <div aria-hidden className="mt-1 h-2 rounded-r bg-series-1" style={{ width: `${(r.qty / max) * 100}%` }} />
          </li>
        ))}
      </ol>
    </Card>
  );
}

export default function Reports() {
  const data = useData();
  const now = useNow();
  const [period, setPeriod] = useState<Period>("7");
  const days = period === "mes" ? new Date(now).getDate() : Number(period);
  const from = daysAgo(days - 1, now);
  const to = daysAgo(-1, now);

  const all = inRange(data.sales, from, to);
  const sales = inRange(validSales(data), from, to);
  const revenue = sum(sales, (s) => s.total);
  const spent = sum(inRange(data.expenses, from, to), (e) => e.amount);
  const result = revenue - spent;
  const kpis = [
    { label: "Faturamento", value: money(revenue) },
    { label: "Despesas", value: money(spent) },
    { label: "Resultado", value: money(result), tone: result >= 0 ? "text-good" : "text-bad", note: result >= 0 ? "lucro (vendas − despesas)" : "prejuízo (vendas − despesas)" },
    { label: "Vendas", value: String(sales.length) },
    { label: "Ticket médio", value: money(sales.length ? Math.round(revenue / sales.length) : 0) },
  ];

  const exportCsv = () => {
    // Aspas duplicadas e apóstrofo inicial evitam que um texto vire fórmula na planilha.
    const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const decimal = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
    const rows = [
      ["Pedido", "Data", "Itens", "Cliente", "Pagamento", "Situação", "Desconto", "Total", "Atendente"],
      ...all.map((s) => [s.number, dateTime(s.createdAt), itemsLabel(s), s.customerName, PAYMENT[s.payment], STATUS[s.status], decimal(s.discount), decimal(s.total), s.attendant]),
    ];
    downloadFile(`vendas-${dayKey(from)}_${dayKey(now)}.csv`, "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n"), "text/csv;charset=utf-8");
  };

  return (
    <>
      <PageHeader title="Relatórios" subtitle="Quanto entrou, quanto saiu e o que mais vende.">
        <Button variant="soft" onClick={exportCsv} disabled={!all.length}><Download className="size-4" aria-hidden /> Exportar CSV</Button>
      </PageHeader>
      <div className="mb-4 max-w-md">
        <Segmented label="Período" value={period} onChange={setPeriod} options={[{ value: "1", label: "Hoje" }, { value: "7", label: "7 dias" }, { value: "30", label: "30 dias" }, { value: "mes", label: "Este mês" }]} />
      </div>
      <dl className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-line bg-surface p-4 last:max-xl:col-span-2">
            <dt className="text-sm text-muted">{k.label}</dt>
            <dd className={cx("mt-1 text-xl font-semibold tabular-nums", k.tone)}>{k.value}</dd>
            {k.note && <dd className="text-xs text-muted">{k.note}</dd>}
          </div>
        ))}
      </dl>
      <Card className="mb-4">
        <h2 className="mb-1 font-semibold">Por dia (R$)</h2>
        <BarChart key={period} points={dailySeries(data, from, days)} height={220} />
      </Card>
      <div className="mb-4 grid gap-4 md:grid-cols-3">
        <Ranking title="Formas de pagamento" format={money} rows={(Object.keys(PAYMENT) as PaymentMethod[]).map((m) => ({ name: PAYMENT[m], qty: sum(sales.filter((s) => s.payment === m), (s) => s.total) })).filter((r) => r.qty > 0).sort((a, b) => b.qty - a.qty)} />
        <Ranking title="Produtos mais vendidos" rows={ranking(sales, "produtos")} />
        <Ranking title="Complementos preferidos" rows={ranking(sales, "complementos")} />
      </div>
      <Card>
        <SalesTable key={period} title="Vendas do período" sales={all} limit={10} />
      </Card>
    </>
  );
}
