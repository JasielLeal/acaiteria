"use client";

import { Check, CupSoda, Gift, IceCreamBowl, LoaderCircle, Minus, Plus, Printer, Search, ShoppingBasket, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OpenRegisterModal } from "@/components/register";
import { Receipt } from "@/components/sales";
import { Button, Card, Empty, Field, IconButton, Modal, Money, MoneyInput, PageHeader, Segmented, buttonClass, cx, toast } from "@/components/ui";
import { useIsAdmin } from "@/lib/auth";
import { PAYMENT, money } from "@/lib/format";
import { createSale, openSession, rewardValue, uid, usePending, useData } from "@/lib/store";
import type { Category, PaymentMethod, Product, Sale, SaleItem } from "@/lib/types";

function Stepper({ value, onChange, label, min = 1 }: { value: number; onChange: (n: number) => void; label: string; min?: number }) {
  return (
    <div className="flex items-center rounded-full border border-line">
      <IconButton label={`Diminuir ${label}`} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} className="disabled:opacity-40">
        <Minus className="size-4" aria-hidden />
      </IconButton>
      <span aria-live="polite" className="w-7 text-center font-semibold tabular-nums">
        <span key={value} className="bump inline-block">{value}</span>
      </span>
      <IconButton label={`Aumentar ${label}`} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" aria-hidden />
      </IconButton>
    </div>
  );
}

function Customize({ product, onAdd, onClose }: { product: Product; onAdd: (item: SaleItem) => void; onClose: () => void }) {
  const { toppings } = useData();
  const [selected, setSelected] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");

  // A ordem de escolha define quais entram na cota grátis.
  const chosen: { id: string; name: string; price: number; stockId: string | null; portion: number }[] = [];
  let free = product.freeToppings;
  for (const id of selected) {
    const t = toppings.find((x) => x.id === id);
    if (!t) continue;
    const isFree = !t.premium && free > 0;
    if (isFree) free--;
    chosen.push({ id: t.id, name: t.name, price: isFree ? 0 : t.price, stockId: t.stockId, portion: t.portion });
  }
  const unit = product.price + chosen.reduce((s, c) => s + c.price, 0);

  const add = () =>
    onAdd({
      key: uid(),
      productId: product.id,
      name: product.name,
      category: product.category,
      qty,
      basePrice: product.price,
      unitPrice: unit,
      toppings: chosen.map((c) => ({ id: c.id, name: c.name, price: c.price })),
      note: note.trim(),
      stockUse: [...product.stockUse, ...chosen.flatMap((c) => (c.stockId ? [{ stockId: c.stockId, qty: c.portion }] : []))],
    });

  return (
    <Modal
      title={product.name}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto">
            <Stepper label="quantidade" value={qty} onChange={setQty} />
          </span>
          <Button onClick={add}>Adicionar · {money(unit * qty)}</Button>
        </>
      }
    >
      {[false, true].map((premium) => {
        const list = toppings.filter((t) => t.active && t.premium === premium);
        if (!list.length) return null;
        return (
          <fieldset key={String(premium)}>
            <legend className="mb-2 text-sm font-semibold">
              {premium ? "Adicionais premium" : "Complementos"}
              <span className="ml-2 font-normal text-muted" aria-live="polite">
                {premium ? "sempre cobrados" : free > 0 ? `${free} grátis restante(s)` : "cota grátis usada"}
              </span>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {list.map((t) => {
                const picked = chosen.find((c) => c.id === t.id);
                const price = picked ? picked.price : !premium && free > 0 ? 0 : t.price;
                return (
                  <label key={t.id} className={cx("flex min-h-14 items-center gap-2 rounded-2xl border px-3 text-sm transition has-focus-visible:outline-3 has-focus-visible:outline-accent-2", picked ? "border-accent bg-accent-soft" : "border-line")}>
                    <input type="checkbox" className="sr-only" checked={!!picked} onChange={() => setSelected(picked ? selected.filter((i) => i !== t.id) : [...selected, t.id])} />
                    <span aria-hidden className={cx("grid size-5 shrink-0 place-items-center rounded-md border", picked ? "border-accent bg-accent text-white" : "border-muted")}>
                      {picked && <Check className="size-3.5" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{t.name}</span>
                      <span className="block text-xs text-muted">{price ? `+ ${money(price)}` : "Grátis"}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <Field label="Observação (opcional)" hint="Ex.: sem banana, bem cremoso">
        {(p) => <input {...p} value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} />}
      </Field>
    </Modal>
  );
}

function Checkout({ items, onDone, onClose }: { items: SaleItem[]; onDone: (sale: Sale) => void; onClose: () => void }) {
  const { customers, settings } = useData();
  const admin = useIsAdmin();
  const [payment, setPayment] = useState<PaymentMethod>("pix");
  const [received, setReceived] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [redeem, setRedeem] = useState(false);
  const [tried, setTried] = useState(false);
  // O mesmo código em um reenvio evita venda duplicada se a internet falhar.
  const [saleId] = useState(uid);
  const pending = usePending();

  const isNew = customerId === "novo";
  const customer = customers.find((c) => c.id === customerId) ?? null;
  const subtotal = items.reduce((t, i) => t + i.unitPrice * i.qty, 0);
  const canRedeem = settings.loyaltyEnabled && !!customer && customer.stamps >= settings.loyaltyGoal && rewardValue(items) > 0;
  const total = Math.max(0, subtotal - discount - (redeem && canRedeem ? rewardValue(items) : 0));
  const short = payment === "dinheiro" && received > 0 && received < total;
  const nameError = tried && isNew && !name.trim() ? "Informe o nome para cadastrar." : undefined;

  const confirm = async () => {
    setTried(true);
    if (short || (isNew && !name.trim())) return;
    const sale = await createSale({
      id: saleId,
      items: items.map((i) => ({ productId: i.productId, qty: i.qty, toppingIds: i.toppings.map((t) => t.id), note: i.note })),
      discount,
      payment,
      received,
      customerId: isNew ? null : (customer?.id ?? null),
      newCustomer: isNew ? { name: name.trim(), phone: phone.trim() } : null,
      customerName: isNew || customer ? "" : name.trim(),
      redeem: redeem && canRedeem,
    });
    if (sale) onDone(sale);
  };

  return (
    <Modal
      title="Pagamento"
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto">
            <span className="block text-xs text-muted">Total</span>
            <strong className="text-2xl tabular-nums"><Money value={total} /></strong>
          </p>
          <Button onClick={confirm} disabled={short || pending}>
            {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} {pending ? "Salvando…" : "Confirmar venda"}
          </Button>
        </>
      }
    >
      <Segmented label="Forma de pagamento" value={payment} onChange={setPayment} options={Object.entries(PAYMENT).map(([value, label]) => ({ value: value as PaymentMethod, label }))} />

      {payment === "dinheiro" && (
        <div>
          <Field label="Valor recebido" hint={received ? `Troco: ${money(Math.max(0, received - total))}` : "Deixe zerado se for o valor exato."} error={short ? `Faltam ${money(total - received)}.` : undefined}>
            {(p) => <MoneyInput {...p} value={received} onChange={setReceived} />}
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="soft" onClick={() => setReceived(total)}>Exato</Button>
            {[2000, 5000, 10000].filter((v) => v > total).map((v) => (
              <Button key={v} variant="soft" onClick={() => setReceived(v)}>{money(v)}</Button>
            ))}
          </div>
        </div>
      )}

      <Field label="Cliente (opcional)">
        {(p) => (
          <select {...p} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setRedeem(false); }}>
            <option value="">Sem cadastro</option>
            <option value="novo">+ Cadastrar novo cliente</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {settings.loyaltyEnabled ? `(${c.stamps}/${settings.loyaltyGoal} selos)` : ""}
              </option>
            ))}
          </select>
        )}
      </Field>
      {!customer && (
        <Field label={isNew ? "Nome do cliente" : "Nome para chamar o pedido (opcional)"} error={nameError}>
          {(p) => <input {...p} value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} />}
        </Field>
      )}
      {isNew && (
        <Field label="WhatsApp (opcional)" hint="Com DDD.">
          {(p) => <input {...p} type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />}
        </Field>
      )}
      {canRedeem && (
        <label className="flex min-h-14 items-center gap-3 rounded-2xl bg-good-soft px-4 text-sm font-semibold text-good">
          <input type="checkbox" className="size-5 accent-accent" checked={redeem} onChange={(e) => setRedeem(e.target.checked)} />
          <Gift className="size-5" aria-hidden />
          Resgatar açaí grátis ({money(rewardValue(items))})
        </label>
      )}
      {admin && (
        <Field label="Desconto em reais (opcional)">
          {(p) => <MoneyInput {...p} value={discount} onChange={(v) => setDiscount(Math.min(v, subtotal))} />}
        </Field>
      )}
    </Modal>
  );
}

export default function NewSalePage() {
  const data = useData();
  const admin = useIsAdmin();
  const [category, setCategory] = useState<Category | "todos">("todos");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [custom, setCustom] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState<Sale | null>(null);
  const [opening, setOpening] = useState(false);

  const session = openSession(data);
  const total = cart.reduce((t, i) => t + i.unitPrice * i.qty, 0);
  const count = cart.reduce((t, i) => t + i.qty, 0);
  const products = data.products.filter((p) => p.active && (category === "todos" || p.category === category) && p.name.toLowerCase().includes(query.trim().toLowerCase()));

  const addSimple = (p: Product) => {
    setCart((current) => {
      const existing = current.find((i) => i.productId === p.id && !i.toppings.length && !i.note);
      return existing
        ? current.map((i) => (i === existing ? { ...i, qty: i.qty + 1 } : i))
        : [...current, { key: uid(), productId: p.id, name: p.name, category: p.category, qty: 1, basePrice: p.price, unitPrice: p.price, toppings: [], note: "", stockUse: p.stockUse }];
    });
    toast(`${p.name} adicionado`);
  };

  const [leaving, setLeaving] = useState<string[]>([]);
  const remove = (item: SaleItem) => {
    setLeaving((l) => [...l, item.key]);
    // Sai da tela deslizando e só então some do pedido.
    setTimeout(() => {
      setCart((c) => c.filter((i) => i.key !== item.key));
      setLeaving((l) => l.filter((k) => k !== item.key));
      toast("Item removido", () => setCart((c) => [...c, item]));
    }, 180);
  };

  const cartList =
    cart.length === 0 ? (
      <Empty icon={<ShoppingBasket className="size-5" />} title="Pedido vazio">Toque em um produto para começar.</Empty>
    ) : (
      <ul className="flex flex-col divide-y divide-line">
        {cart.map((i) => (
          <li key={i.key} className={cx("py-3", leaving.includes(i.key) ? "leave" : "enter-item")}>
            <div className="flex justify-between gap-2 font-semibold">
              <span>{i.name}</span>
              <span className="tabular-nums">{money(i.unitPrice * i.qty)}</span>
            </div>
            {i.toppings.length > 0 && <p className="text-sm text-muted">{i.toppings.map((t) => t.name).join(", ")}</p>}
            {i.note && <p className="text-sm text-muted">Obs.: {i.note}</p>}
            <div className="mt-2 flex items-center justify-between">
              <Stepper label={i.name} value={i.qty} onChange={(qty) => setCart(cart.map((x) => (x.key === i.key ? { ...x, qty } : x)))} />
              <IconButton label={`Remover ${i.name}`} onClick={() => remove(i)}>
                <Trash2 className="size-4" aria-hidden />
              </IconButton>
            </div>
          </li>
        ))}
      </ul>
    );

  const pay = () => {
    setCartOpen(false);
    if (session) setPaying(true);
    else setOpening(true);
  };
  const payButton = (
    <Button className="w-full" disabled={!cart.length} onClick={pay}>
      {session ? <span>Cobrar <Money value={total} /></span> : "Abrir caixa para cobrar"}
    </Button>
  );

  return (
    <>
      <PageHeader title="Nova venda" subtitle="Escolha o tamanho, monte os complementos e cobre." />
      {!session && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-warn-soft p-4 text-sm font-semibold text-warn">
          <Wallet className="size-5" aria-hidden />
          <p className="mr-auto">O caixa está fechado. Abra para registrar vendas.</p>
          <Button variant="dark" onClick={() => setOpening(true)}>Abrir caixa</Button>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap gap-2">
            <Segmented label="Categoria" value={category} onChange={setCategory} options={[{ value: "todos", label: "Todos" }, { value: "acai", label: "Açaí" }, { value: "bebida", label: "Bebidas" }, { value: "outro", label: "Outros" }]} />
            <label className="relative min-w-40 flex-1">
              <span className="sr-only">Buscar produto</span>
              <Search className="pointer-events-none absolute top-4 left-4 size-4 text-muted" aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar produto" className="min-h-12 w-full rounded-full border border-line bg-surface pr-3 pl-11" />
            </label>
          </div>
          {products.length === 0 ? (
            <Card>
              <Empty icon={<IceCreamBowl className="size-5" />} title="Nenhum produto aqui">
                {admin && <Link href="/cardapio" className={buttonClass("soft")}>Gerenciar cardápio</Link>}
              </Empty>
            </Card>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((p, index) => {
                const Icon = p.category === "bebida" ? CupSoda : IceCreamBowl;
                return (
                  <li key={p.id} className="enter-item" style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}>
                    <button type="button" onClick={() => (p.category === "acai" ? setCustom(p) : addSimple(p))} className="flex h-full min-h-36 w-full flex-col items-start justify-between gap-3 rounded-3xl border border-line bg-surface p-4 text-left transition hover:border-accent active:scale-[0.97]">
                      <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent-text" aria-hidden>
                        <Icon className="size-6" />
                      </span>
                      <span>
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block text-lg font-bold tabular-nums">{money(p.price)}</span>
                        {p.category === "acai" && <span className="block text-xs text-muted">{p.freeToppings} complementos grátis</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <Card className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] flex-col lg:flex">
          <h2 className="text-lg font-semibold">Pedido atual {count > 0 && <span className="text-muted">({count})</span>}</h2>
          <div className="min-h-0 flex-1 overflow-y-auto">{cartList}</div>
          <div className="border-t border-line pt-3">{payButton}</div>
        </Card>
      </div>

      {count > 0 && (
        <div className="enter fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 lg:hidden">
          <Button className="w-full !justify-between shadow-lg" onClick={() => setCartOpen(true)}>
            <span className="flex items-center gap-2">
              <ShoppingBasket className="size-4" aria-hidden /> Ver pedido ({count})
            </span>
            <span className="tabular-nums"><Money value={total} /></span>
          </Button>
        </div>
      )}
      {cartOpen && (
        <Modal title="Pedido atual" onClose={() => setCartOpen(false)} footer={payButton}>
          {cartList}
        </Modal>
      )}
      {custom && (
        <Customize
          product={custom}
          onClose={() => setCustom(null)}
          onAdd={(item) => {
            setCart((c) => [...c, item]);
            setCustom(null);
            toast(`${item.name} adicionado`);
          }}
        />
      )}
      {paying && cart.length > 0 && (
        <Checkout
          items={cart}
          onClose={() => setPaying(false)}
          onDone={(sale) => {
            setPaying(false);
            setCart([]);
            setDone(sale);
          }}
        />
      )}
      {done && (
        <Modal
          title={`Pedido #${done.number} registrado`}
          onClose={() => setDone(null)}
          footer={
            <>
              <Button variant="soft" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden /> Imprimir comanda
              </Button>
              <Button onClick={() => setDone(null)} autoFocus>Próxima venda</Button>
            </>
          }
        >
          {done.payment === "dinheiro" && done.received > done.total && (
            <p className="rounded-2xl bg-good-soft p-4 text-center text-good">
              Troco<strong className="block text-4xl tabular-nums">{money(done.received - done.total)}</strong>
            </p>
          )}
          <Receipt sale={done} />
        </Modal>
      )}
      {opening && <OpenRegisterModal onClose={() => setOpening(false)} />}
    </>
  );
}
