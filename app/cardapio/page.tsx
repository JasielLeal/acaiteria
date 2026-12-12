"use client";

import { IceCreamBowl, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, Field, IconButton, Modal, MoneyInput, PageHeader, Segmented, Switch, cx, toast } from "@/components/ui";
import { money, num } from "@/lib/format";
import { removeProduct, removeTopping, saveProduct, saveTopping, uid, useData } from "@/lib/store";
import type { Category, Product, Topping } from "@/lib/types";

const categories: Record<Category, string> = { acai: "Açaí", bebida: "Bebida", outro: "Outro" };

function ProductEditor({ item, onClose }: { item: Product | null; onClose: () => void }) {
  const { stock } = useData();
  const [p, setP] = useState<Product>(() => item ?? { id: uid(), name: "", category: "acai", price: 0, freeToppings: 3, stockUse: [], active: true });
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Product>) => setP({ ...p, ...patch });
  return (
    <Modal title={item ? "Editar produto" : "Novo produto"} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!p.name.trim() || !p.price) return;
          if (!(await saveProduct({ ...p, name: p.name.trim(), stockUse: p.stockUse.filter((u) => u.qty > 0) }))) return;
          toast("Produto salvo");
          onClose();
        }}
      >
        <Field label="Nome" error={tried && !p.name.trim() ? "Informe o nome." : undefined}>{(f) => <input {...f} value={p.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />}</Field>
        <Field label="Categoria">
          {(f) => (
            <select {...f} value={p.category} onChange={(e) => set({ category: e.target.value as Category })}>
              {Object.entries(categories).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </Field>
        <Field label="Preço" error={tried && !p.price ? "Informe o preço." : undefined}>{(f) => <MoneyInput {...f} value={p.price} onChange={(price) => set({ price })} />}</Field>
        {p.category === "acai" && (
          <Field label="Complementos grátis">{(f) => <input {...f} type="number" inputMode="numeric" min="0" max="20" value={p.freeToppings} onChange={(e) => set({ freeToppings: Math.max(0, Math.floor(Number(e.target.value))) })} />}</Field>
        )}
        <fieldset>
          <legend className="text-sm font-semibold">Baixa no estoque</legend>
          <p className="mb-2 text-xs text-muted">O que sai do estoque a cada unidade vendida.</p>
          {p.stockUse.map((use, i) => (
            <div key={i} className="mb-2 flex items-center gap-2">
              <select aria-label="Insumo" value={use.stockId} onChange={(e) => set({ stockUse: p.stockUse.map((u, j) => (j === i ? { ...u, stockId: e.target.value } : u)) })} className="min-h-11 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-3">
                {stock.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}
              </select>
              <input aria-label="Quantidade" type="number" inputMode="decimal" min="0" step="any" value={use.qty} onChange={(e) => set({ stockUse: p.stockUse.map((u, j) => (j === i ? { ...u, qty: Number(e.target.value) } : u)) })} className="min-h-11 w-24 rounded-2xl border border-line bg-surface px-3" />
              <IconButton label="Remover insumo" onClick={() => set({ stockUse: p.stockUse.filter((_, j) => j !== i) })}><X className="size-4" aria-hidden /></IconButton>
            </div>
          ))}
          {stock.length > 0 && (
            <Button variant="soft" onClick={() => set({ stockUse: [...p.stockUse, { stockId: stock[0].id, qty: 1 }] })}><Plus className="size-4" aria-hidden /> Adicionar insumo</Button>
          )}
        </fieldset>
        <Button type="submit">Salvar produto</Button>
      </form>
    </Modal>
  );
}

function ToppingEditor({ item, onClose }: { item: Topping | null; onClose: () => void }) {
  const { stock } = useData();
  const [t, setT] = useState<Topping>(() => item ?? { id: uid(), name: "", price: 200, premium: false, stockId: null, portion: 30, active: true });
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Topping>) => setT({ ...t, ...patch });
  const unit = stock.find((s) => s.id === t.stockId)?.unit;
  return (
    <Modal title={item ? "Editar complemento" : "Novo complemento"} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!t.name.trim()) return;
          if (!(await saveTopping({ ...t, name: t.name.trim() }))) return;
          toast("Complemento salvo");
          onClose();
        }}
      >
        <Field label="Nome" error={tried && !t.name.trim() ? "Informe o nome." : undefined}>{(f) => <input {...f} value={t.name} maxLength={30} onChange={(e) => set({ name: e.target.value })} />}</Field>
        <Field label="Preço quando cobrado">{(f) => <MoneyInput {...f} value={t.price} onChange={(price) => set({ price })} />}</Field>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" className="size-5 accent-accent" checked={t.premium} onChange={(e) => set({ premium: e.target.checked })} />
          Premium (sempre cobrado)
        </label>
        <Field label="Insumo do estoque">
          {(f) => (
            <select {...f} value={t.stockId ?? ""} onChange={(e) => set({ stockId: e.target.value || null })}>
              <option value="">Não controlar</option>
              {stock.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
        </Field>
        {t.stockId && (
          <Field label={`Porção por pedido (${unit})`}>{(f) => <input {...f} type="number" inputMode="decimal" min="0" step="any" value={t.portion} onChange={(e) => set({ portion: Math.max(0, Number(e.target.value)) })} />}</Field>
        )}
        <Button type="submit">Salvar complemento</Button>
      </form>
    </Modal>
  );
}

export default function MenuPage() {
  const data = useData();
  const [tab, setTab] = useState<"produtos" | "complementos">("produtos");
  const [product, setProduct] = useState<Product | "novo" | null>(null);
  const [topping, setTopping] = useState<Topping | "novo" | null>(null);
  const isProducts = tab === "produtos";
  const list: (Product | Topping)[] = isProducts ? data.products : data.toppings;

  const toggle = (item: Product | Topping, active: boolean) => ("category" in item ? saveProduct({ ...item, active }) : saveTopping({ ...item, active }));
  const remove = async (item: Product | Topping) => {
    if ("category" in item) {
      if (await removeProduct(item.id)) toast("Produto excluído", () => saveProduct(item));
    } else if (await removeTopping(item.id)) toast("Complemento excluído", () => saveTopping(item));
  };
  const describe = (item: Product | Topping) => {
    if ("category" in item) return `${categories[item.category]}${item.category === "acai" ? ` · ${item.freeToppings} complementos grátis` : ""}`;
    const stock = data.stock.find((s) => s.id === item.stockId);
    return stock ? `Usa ${num(item.portion)} ${stock.unit} de ${stock.name}` : "Sem controle de estoque";
  };

  return (
    <>
      <PageHeader title="Cardápio" subtitle="Desligue o que acabou para sumir da tela de venda.">
        <Button onClick={() => (isProducts ? setProduct("novo") : setTopping("novo"))}><Plus className="size-4" aria-hidden /> {isProducts ? "Novo produto" : "Novo complemento"}</Button>
      </PageHeader>
      <div className="mb-4 max-w-sm">
        <Segmented label="Tipo" value={tab} onChange={setTab} options={[{ value: "produtos", label: "Produtos" }, { value: "complementos", label: "Complementos" }]} />
      </div>
      {list.length === 0 ? (
        <Card><Empty icon={<IceCreamBowl className="size-5" />} title="Nada cadastrado ainda" /></Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((item) => (
            <li key={item.id} className="min-w-0">
              <Card className="flex h-full flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className={cx(!item.active && "line-through")}>
                    <h2 className="font-semibold">{item.name}</h2>
                    <p className="text-xl font-bold tabular-nums">{money(item.price)}</p>
                  </div>
                  <Switch label={`${item.name} disponível para venda`} checked={item.active} onChange={(v) => toggle(item, v)} />
                </div>
                <p className="flex-1 text-sm text-muted">{describe(item)}</p>
                <div className="flex items-center gap-1">
                  <span className="mr-auto flex gap-1">
                    {!item.active && <Badge className="bg-warn-soft text-warn">Indisponível</Badge>}
                    {"premium" in item && item.premium && <Badge className="bg-accent-soft text-accent-text">Premium</Badge>}
                  </span>
                  <IconButton label={`Editar ${item.name}`} onClick={() => ("category" in item ? setProduct(item) : setTopping(item))}><Pencil className="size-4" aria-hidden /></IconButton>
                  <IconButton label={`Excluir ${item.name}`} onClick={() => remove(item)}><Trash2 className="size-4" aria-hidden /></IconButton>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {product && <ProductEditor item={product === "novo" ? null : product} onClose={() => setProduct(null)} />}
      {topping && <ToppingEditor item={topping === "novo" ? null : topping} onClose={() => setTopping(null)} />}
    </>
  );
}
