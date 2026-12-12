"use client";

import { ArrowUpDown, Printer, Receipt as ReceiptIcon, Search } from "lucide-react";
import { useState } from "react";
import { useIsAdmin } from "@/lib/auth";
import { PAYMENT, STATUS, dateTime, money } from "@/lib/format";
import { cancelSale, useData } from "@/lib/store";
import type { Sale, SaleStatus } from "@/lib/types";
import { itemName } from "@/lib/weight";
import { Button, Confirm, Empty, Modal, StatusBadge, cx, toast } from "./ui";

export const itemsLabel = (sale: Sale) => sale.items.map((i) => `${i.qty}× ${itemName(i)}`).join(", ");

export function Receipt({ sale }: { sale: Sale }) {
  const { settings } = useData();
  return (
    <div className="print-area rounded-2xl border border-dashed border-line p-4 text-sm tabular-nums">
      <p className="text-center font-bold">{settings.shopName}</p>
      <p className="text-center text-xs text-muted">
        Pedido #{sale.number} · {dateTime(sale.createdAt)} · {sale.attendant}
      </p>
      {sale.customerName && <p className="mt-1 text-center font-semibold">{sale.customerName}</p>}
      <ul className="my-3 border-y border-line py-2">
        {sale.items.map((i) => (
          <li key={i.key} className="py-1">
            <div className="flex justify-between gap-3 font-semibold">
              <span>
                {i.qty}× {itemName(i)}
              </span>
              <span>{money(i.unitPrice * i.qty)}</span>
            </div>
            {i.toppings.length > 0 && <p className="text-xs">+ {i.toppings.map((t) => t.name).join(", ")}</p>}
            {i.note && <p className="text-xs font-semibold">Obs.: {i.note}</p>}
          </li>
        ))}
      </ul>
      {sale.discount > 0 && (
        <p className="flex justify-between">
          <span>Desconto</span>
          <span>− {money(sale.discount)}</span>
        </p>
      )}
      <p className="flex justify-between text-base font-bold">
        <span>Total</span>
        <span>{money(sale.total)}</span>
      </p>
      <p className="flex justify-between gap-2 text-muted">
        <span>{PAYMENT[sale.payment]}</span>
        {sale.payment === "dinheiro" && (
          <span className="text-right">
            Recebido {money(sale.received)} · Troco {money(sale.received - sale.total)}
          </span>
        )}
      </p>
    </div>
  );
}

export function SaleModal({ id, onClose }: { id: string; onClose: () => void }) {
  const sale = useData().sales.find((s) => s.id === id);
  const [confirming, setConfirming] = useState(false);
  const admin = useIsAdmin();
  if (!sale) return null;
  if (confirming)
    return (
      <Confirm
        key="confirm"
        title={`Cancelar a venda #${sale.number}?`}
        message="O valor sai do faturamento, os insumos voltam ao estoque e os selos de fidelidade são revertidos. Se já recebeu o pagamento, devolva ao cliente."
        action="Cancelar venda"
        onConfirm={async () => {
          if (await cancelSale(sale.id)) toast(`Venda #${sale.number} cancelada`);
        }}
        onClose={() => setConfirming(false)}
      />
    );
  return (
    <Modal
      key="detail"
      title={`Venda #${sale.number}`}
      onClose={onClose}
      footer={
        <>
          {admin && sale.status !== "cancelada" && (
            <Button variant="danger" className="mr-auto" onClick={() => setConfirming(true)}>
              Cancelar venda
            </Button>
          )}
          <Button variant="dark" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> Imprimir
          </Button>
        </>
      }
    >
      <div>
        <StatusBadge status={sale.status} />
      </div>
      <Receipt sale={sale} />
    </Modal>
  );
}

type SortKey = "number" | "total";

export function SalesTable({ sales, limit = 8, title }: { sales: Sale[]; limit?: number; title: string }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SaleStatus | "">("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "number", dir: -1 });
  const [shown, setShown] = useState(limit);
  const [open, setOpen] = useState<string | null>(null);
  // Vendas que chegaram depois que a tabela apareceu piscam uma vez.
  const [seen] = useState(() => new Set(sales.map((s) => s.id)));
  const fresh = (id: string) => !seen.has(id) && "flash";

  const q = query.trim().toLowerCase();
  const filtered = sales
    .filter((s) => (!status || s.status === status) && (!q || `#${s.number} ${s.customerName} ${itemsLabel(s)} ${PAYMENT[s.payment]}`.toLowerCase().includes(q)))
    .sort((a, b) => (a[sort.key] - b[sort.key]) * sort.dir);

  const header = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className="px-3">
      <button type="button" className="flex min-h-11 items-center gap-1 font-medium" onClick={() => setSort({ key, dir: sort.key === key && sort.dir === -1 ? 1 : -1 })}>
        {label} <ArrowUpDown className="size-3" aria-hidden />
      </button>
    </th>
  );

  return (
    <div className="@container">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">{title}</h2>
        <label className="relative flex-1 sm:flex-none">
          <span className="sr-only">Buscar venda</span>
          <Search className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" className="min-h-11 w-full rounded-full border border-line bg-surface pr-3 pl-10 text-base sm:w-52" />
        </label>
        <select aria-label="Filtrar por situação" value={status} onChange={(e) => setStatus(e.target.value as SaleStatus | "")} className="min-h-11 rounded-full border border-line bg-surface px-3 text-sm">
          <option value="">Todas</option>
          {Object.entries(STATUS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <Empty icon={<ReceiptIcon className="size-5" />} title={sales.length ? "Nada encontrado" : "Nenhuma venda ainda"}>
          {sales.length ? "Tente outro termo ou limpe o filtro." : "As vendas registradas aparecem aqui."}
        </Empty>
      ) : (
        <>
          {/* Tabela quando há largura para ela; cartões quando não há. */}
          <table className="hidden w-full text-left text-sm tabular-nums @2xl:table">
            <thead className="bg-subtle text-muted">
              <tr>
                {header("number", "Pedido")}
                <th scope="col" className="px-3 font-medium">Itens</th>
                {header("total", "Valor")}
                <th scope="col" className="px-3 font-medium">Pagamento</th>
                <th scope="col" className="px-3 font-medium">Situação</th>
                <th scope="col" className="px-3 font-medium">Data</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, shown).map((s) => (
                <tr key={s.id} onClick={() => setOpen(s.id)} className={cx("cursor-pointer border-t border-line transition hover:bg-subtle", fresh(s.id))}>
                  <td className="px-3">
                    <button type="button" className="min-h-12 font-semibold underline-offset-4 hover:underline" aria-label={`Abrir venda ${s.number}`}>
                      #{s.number}
                    </button>
                  </td>
                  <td className="w-full max-w-0 truncate px-3" title={itemsLabel(s)}>{itemsLabel(s)}</td>
                  <td className={cx("px-3 font-semibold whitespace-nowrap", s.status === "cancelada" && "line-through")}>{money(s.total)}</td>
                  <td className="px-3">{PAYMENT[s.payment]}</td>
                  <td className="px-3">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="px-3 whitespace-nowrap text-muted">{dateTime(s.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="flex flex-col gap-2 @2xl:hidden">
            {filtered.slice(0, shown).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setOpen(s.id)} className={cx("w-full rounded-2xl border border-line p-3 text-left transition active:scale-[0.99]", fresh(s.id))}>
                  <span className="flex justify-between gap-2 font-semibold">
                    <span>#{s.number}</span>
                    <span className={cx("tabular-nums", s.status === "cancelada" && "line-through")}>{money(s.total)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm">{itemsLabel(s)}</span>
                  <span className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <StatusBadge status={s.status} />
                    <span>
                      {PAYMENT[s.payment]} · {dateTime(s.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {filtered.length > shown && (
            <Button variant="ghost" className="mt-2 w-full" onClick={() => setShown(shown + 20)}>
              Mostrar mais ({filtered.length - shown})
            </Button>
          )}
        </>
      )}
      {open && <SaleModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
