"use client";

import { Gift, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Confirm, Empty, Field, IconButton, Modal, PageHeader, Progress, toast } from "@/components/ui";
import { money } from "@/lib/format";
import { removeCustomer, saveCustomer, uid, useData } from "@/lib/store";
import type { Customer } from "@/lib/types";

function Editor({ item, onClose }: { item: Customer | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [phone, setPhone] = useState(item?.phone ?? "");
  const [tried, setTried] = useState(false);
  return (
    <Modal title={item ? "Editar cliente" : "Novo cliente"} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!name.trim()) return;
          const saved = await saveCustomer({ id: item?.id ?? uid(), stamps: item?.stamps ?? 0, name: name.trim(), phone: phone.trim() });
          if (!saved) return;
          toast("Cliente salvo");
          onClose();
        }}
      >
        <Field label="Nome" error={tried && !name.trim() ? "Informe o nome." : undefined}>{(p) => <input {...p} autoComplete="off" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="WhatsApp (opcional)" hint="Guarde só o necessário e apague se o cliente pedir (LGPD).">{(p) => <input {...p} type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />}</Field>
        <Button type="submit">Salvar</Button>
      </form>
    </Modal>
  );
}

export default function Customers() {
  const data = useData();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Customer | "novo" | null>(null);
  const [removing, setRemoving] = useState<Customer | null>(null);
  const { loyaltyEnabled, loyaltyGoal, loyaltyGrams } = data.settings;
  const q = query.trim().toLowerCase();
  const list = data.customers.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader title="Clientes" subtitle={loyaltyEnabled ? `Fidelidade: a cada ${loyaltyGoal} açaís, o próximo sai grátis (até ${loyaltyGrams} g).` : "Programa de fidelidade desligado."}>
        <Button onClick={() => setEditing("novo")}><Plus className="size-4" aria-hidden /> Novo cliente</Button>
      </PageHeader>
      <label className="relative mb-4 block max-w-sm">
        <span className="sr-only">Buscar cliente</span>
        <Search className="pointer-events-none absolute top-4 left-4 size-4 text-muted" aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou telefone" className="min-h-12 w-full rounded-full border border-line bg-surface pr-3 pl-11" />
      </label>
      {list.length === 0 ? (
        <Card><Empty icon={<Users className="size-5" />} title={data.customers.length ? "Ninguém encontrado" : "Nenhum cliente ainda"}>{!data.customers.length && "Cadastre aqui ou na hora do pagamento."}</Empty></Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            return (
              <li key={c.id} className="min-w-0">
                <Card className="h-full">
                  <div className="flex items-start gap-3">
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft font-bold text-accent-text">{c.name.charAt(0).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-semibold">{c.name}</h2>
                      <p className="text-sm text-muted">{c.phone || "Sem telefone"}</p>
                    </div>
                    <IconButton label={`Editar ${c.name}`} onClick={() => setEditing(c)}><Pencil className="size-4" aria-hidden /></IconButton>
                    <IconButton label={`Excluir ${c.name}`} onClick={() => setRemoving(c)}><Trash2 className="size-4" aria-hidden /></IconButton>
                  </div>
                  {loyaltyEnabled && (
                    <div className="mt-3">
                      <Progress label={`Selos de ${c.name}`} value={c.stamps} max={loyaltyGoal} />
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="tabular-nums">{c.stamps}/{loyaltyGoal} selos</span>
                        {c.stamps >= loyaltyGoal && <Badge className="bg-good-soft text-good"><Gift className="size-3.5" aria-hidden /> Açaí grátis!</Badge>}
                      </div>
                    </div>
                  )}
                  <p className="mt-3 text-sm text-muted tabular-nums">{c.purchases ?? 0} compra(s) · {money(c.spent ?? 0)}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {removing && <Confirm title={`Excluir ${removing.name}?`} message="Os selos de fidelidade dessa pessoa são perdidos. As vendas continuam no histórico." action="Excluir" onConfirm={() => removeCustomer(removing.id)} onClose={() => setRemoving(null)} />}
      {editing && <Editor item={editing === "novo" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
