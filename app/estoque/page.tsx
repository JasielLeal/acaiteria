"use client";

import { AlertTriangle, Check, CircleX, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Confirm, Empty, Field, IconButton, Modal, MoneyInput, PageHeader, Progress, Segmented, toast } from "@/components/ui";
import { num } from "@/lib/format";
import { removeStock, saveStock, stockEntry, uid, useData } from "@/lib/store";
import type { StockItem } from "@/lib/types";

function Entry({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState(0);
  const [tried, setTried] = useState(false);
  const value = Number(qty);
  return (
    <Modal title={`Entrada: ${item.name}`} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!(value > 0)) return;
          if (!(await stockEntry(item.id, value, cost))) return;
          toast("Estoque atualizado");
          onClose();
        }}
      >
        <Field label={`Quantidade comprada (${item.unit})`} hint={`Saldo depois: ${num(item.qty + (value > 0 ? value : 0))} ${item.unit}`} error={tried && !(value > 0) ? "Informe uma quantidade maior que zero." : undefined}>
          {(p) => <input {...p} autoFocus type="number" inputMode="decimal" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />}
        </Field>
        <Field label="Valor pago (opcional)" hint="Se preencher, já entra nas despesas.">{(p) => <MoneyInput {...p} value={cost} onChange={setCost} />}</Field>
        <Button type="submit">Dar entrada</Button>
      </form>
    </Modal>
  );
}

function Editor({ item, onClose }: { item: StockItem | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "un");
  const [qty, setQty] = useState(String(item?.qty ?? 0));
  const [min, setMin] = useState(String(item?.min ?? 0));
  const [tried, setTried] = useState(false);
  return (
    <Modal title={item ? "Editar insumo" : "Novo insumo"} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!name.trim()) return;
          const saved = await saveStock({ id: item?.id ?? uid(), name: name.trim(), unit, qty: Number(qty) || 0, min: Math.max(0, Number(min) || 0) });
          if (!saved) return;
          toast("Insumo salvo");
          onClose();
        }}
      >
        <Field label="Nome" error={tried && !name.trim() ? "Informe o nome." : undefined}>{(p) => <input {...p} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Unidade">
          {(p) => (
            <select {...p} value={unit} onChange={(e) => setUnit(e.target.value)}>
              {["un", "g", "kg", "ml", "L"].map((u) => <option key={u}>{u}</option>)}
            </select>
          )}
        </Field>
        <Field label="Quantidade atual" hint="Use para corrigir após contar.">{(p) => <input {...p} type="number" inputMode="decimal" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />}</Field>
        <Field label="Estoque mínimo" hint="Abaixo disso o sistema avisa.">{(p) => <input {...p} type="number" inputMode="decimal" min="0" step="any" value={min} onChange={(e) => setMin(e.target.value)} />}</Field>
        <Button type="submit">Salvar</Button>
      </form>
    </Modal>
  );
}

export default function Stock() {
  const { stock } = useData();
  const [filter, setFilter] = useState<"todos" | "baixo">("todos");
  const [entry, setEntry] = useState<StockItem | null>(null);
  const [editing, setEditing] = useState<StockItem | "novo" | null>(null);
  const [removing, setRemoving] = useState<StockItem | null>(null);
  const low = stock.filter((s) => s.qty <= s.min);
  const list = [...(filter === "baixo" ? low : stock)].sort((a, b) => Number(b.qty <= b.min) - Number(a.qty <= a.min) || a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader title="Estoque" subtitle="A baixa é automática a cada venda.">
        <Button onClick={() => setEditing("novo")}><Plus className="size-4" aria-hidden /> Novo insumo</Button>
      </PageHeader>
      <div className="mb-4 max-w-xs">
        <Segmented label="Filtro" value={filter} onChange={setFilter} options={[{ value: "todos", label: `Todos (${stock.length})` }, { value: "baixo", label: `Comprar (${low.length})` }]} />
      </div>
      {list.length === 0 ? (
        <Card><Empty icon={<Package className="size-5" />} title={filter === "baixo" ? "Nada para comprar agora" : "Nenhum insumo cadastrado"} /></Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((item) => {
            const state = item.qty <= 0 ? "zero" : item.qty <= item.min ? "low" : "ok";
            return (
              <li key={item.id} className="min-w-0">
                <Card className="h-full">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold">{item.name}</h2>
                    {state === "ok" ? (
                      <Badge className="bg-good-soft text-good"><Check className="size-3.5" aria-hidden /> Ok</Badge>
                    ) : state === "low" ? (
                      <Badge className="bg-warn-soft text-warn"><AlertTriangle className="size-3.5" aria-hidden /> Baixo</Badge>
                    ) : (
                      <Badge className="bg-bad-soft text-bad"><CircleX className="size-3.5" aria-hidden /> Acabou</Badge>
                    )}
                  </div>
                  <p className="my-2 text-2xl font-semibold tabular-nums">
                    {num(item.qty)} <span className="text-sm font-normal text-muted">{item.unit} · mín. {num(item.min)}</span>
                  </p>
                  <Progress label={`Nível de ${item.name}`} value={item.qty} max={Math.max(item.min * 4, 1)} tone={state === "ok" ? "bg-accent" : "bg-series-2"} />
                  <div className="mt-3 flex items-center gap-1">
                    <Button variant="soft" className="mr-auto" onClick={() => setEntry(item)}><Plus className="size-4" aria-hidden /> Entrada</Button>
                    <IconButton label={`Editar ${item.name}`} onClick={() => setEditing(item)}><Pencil className="size-4" aria-hidden /></IconButton>
                    <IconButton label={`Excluir ${item.name}`} onClick={() => setRemoving(item)}><Trash2 className="size-4" aria-hidden /></IconButton>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {entry && <Entry item={entry} onClose={() => setEntry(null)} />}
      {editing && <Editor item={editing === "novo" ? null : editing} onClose={() => setEditing(null)} />}
      {removing && <Confirm title={`Excluir ${removing.name}?`} message="Os produtos e complementos que usam este insumo deixam de dar baixa nele." action="Excluir" onConfirm={() => removeStock(removing.id)} onClose={() => setRemoving(null)} />}
    </>
  );
}
