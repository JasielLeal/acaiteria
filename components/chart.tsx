"use client";

import { useState } from "react";
import { money, num } from "@/lib/format";
import type { DayPoint } from "@/lib/reports";
import { cx } from "./ui";

/** Teto "redondo" do eixo, em centavos. */
function niceMax(value: number) {
  const reais = Math.max(value / 100, 10);
  const pow = 10 ** Math.floor(Math.log10(reais));
  return [1, 2, 4, 5, 10].map((m) => m * pow).find((m) => m >= reais)! * 100;
}

/** Vendas x despesas por dia: mesma escala, legenda, textura na 2ª série e tabela alternativa. */
export function BarChart({ points, height = 180 }: { points: DayPoint[]; height?: number }) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...points.flatMap((p) => [p.sales, p.expenses])));
  const step = Math.ceil(points.length / 7);
  const point = points[active ?? points.length - 1] ?? points[points.length - 1];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex gap-3 font-medium">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-series-1" aria-hidden /> Vendas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="hatched size-2.5 rounded-sm bg-series-2" aria-hidden /> Despesas
          </span>
        </div>
        <button type="button" onClick={() => setTable(!table)} className="min-h-11 rounded-full px-2 font-semibold text-accent-text underline">
          {table ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>

      {table ? (
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1">Dia</th>
                <th className="text-right">Vendas</th>
                <th className="text-right">Despesas</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.key} className="border-t border-line">
                  <td className="py-1.5">{p.label}</td>
                  <td className="text-right">{money(p.sales)}</td>
                  <td className="text-right">{money(p.expenses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <p className="mb-3 rounded-2xl bg-subtle px-3 py-2 text-xs tabular-nums">
            <strong>
              {point.weekday}, {point.label}
            </strong>{" "}
            · Vendas {money(point.sales)} · Despesas {money(point.expenses)}
          </p>
          <div className="flex gap-2">
            <div aria-hidden className="flex flex-col justify-between text-right text-[11px] text-muted tabular-nums" style={{ height }}>
              {[1, 0.5, 0].map((f) => (
                <span key={f} className="leading-none">
                  {num((max * f) / 100)}
                </span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div className="relative flex items-end gap-px" style={{ height }} onMouseLeave={() => setActive(null)}>
                <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
                <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
                <div aria-hidden className="absolute inset-x-0 bottom-0 border-t border-line" />
                {points.map((p, i) => (
                  <button
                    key={p.key}
                    type="button"
                    aria-label={`${p.label}: vendas ${money(p.sales)}, despesas ${money(p.expenses)}`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onClick={() => setActive(i)}
                    className={cx("relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded-md", active === i && "bg-subtle")}
                  >
                    <span className="bar w-full max-w-3 rounded-t bg-series-1" style={{ height: `${(p.sales / max) * 100}%` }} />
                    <span className="bar hatched w-full max-w-3 rounded-t bg-series-2" style={{ height: `${(p.expenses / max) * 100}%` }} />
                  </button>
                ))}
              </div>
              <div aria-hidden className="mt-1.5 flex gap-px text-[11px] text-muted">
                {points.map((p, i) => (
                  <span key={p.key} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
                    {(points.length - 1 - i) % step === 0 ? (points.length <= 7 ? p.weekday : p.label) : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
