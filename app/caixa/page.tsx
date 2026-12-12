"use client";

import { ArrowDownCircle, ArrowUpCircle, Lock, Plus, Receipt, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { OpenRegisterModal } from "@/components/register";
import { Button, Card, Empty, Field, IconButton, Modal, Money, MoneyInput, PageHeader, Segmented, cx, toast } from "@/components/ui";
import { PAYMENT, dateTime, money, time } from "@/lib/format";
import { sum } from "@/lib/reports";
import { addExpense, addMovement, closeRegister, expectedCash, openSession, removeExpense, useData } from "@/lib/store";
import type { PaymentMethod } from "@/lib/types";

function MovementModal({ type, max, onClose }: { type: "sangria" | "suprimento"; max: number; onClose: () => void }) {
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const tooMuch = type === "sangria" && amount > max;
  const amountError = tooMuch ? `A gaveta tem só ${money(max)}.` : tried && !amount ? "Informe o valor." : undefined;
  return (
    <Modal title={type === "sangria" ? "Retirar dinheiro (sangria)" : "Colocar dinheiro (suprimento)"} onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!amount || !reason.trim() || tooMuch) return;
          if (!(await addMovement({ type, amount, reason: reason.trim() }))) return;
          toast("Movimentação registrada");
          onClose();
        }}
      >
        <Field label="Valor" error={amountError}>{(p) => <MoneyInput {...p} autoFocus value={amount} onChange={setAmount} />}</Field>
        <Field label="Motivo" error={tried && !reason.trim() ? "Escreva o motivo para conferir depois." : undefined}>
          {(p) => <input {...p} value={reason} maxLength={60} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        <Button type="submit">Registrar</Button>
      </form>
    </Modal>
  );
}

function ExpenseModal({ hasRegister, onClose }: { hasRegister: boolean; onClose: () => void }) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState("Insumos");
  const [fromDrawer, setFromDrawer] = useState(false);
  const [tried, setTried] = useState(false);
  return (
    <Modal title="Nova despesa" onClose={onClose}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setTried(true);
          if (!amount || !description.trim()) return;
          if (!(await addExpense({ description: description.trim(), amount, category, fromDrawer }))) return;
          toast("Despesa registrada");
          onClose();
        }}
      >
        <Field label="Descrição" error={tried && !description.trim() ? "Diga com o que foi gasto." : undefined}>
          {(p) => <input {...p} autoFocus value={description} maxLength={60} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <Field label="Valor" error={tried && !amount ? "Informe o valor." : undefined}>{(p) => <MoneyInput {...p} value={amount} onChange={setAmount} />}</Field>
        <Field label="Categoria">
          {(p) => (
            <select {...p} value={category} onChange={(e) => setCategory(e.target.value)}>
              {["Insumos", "Embalagens", "Aluguel", "Energia e água", "Salários", "Outros"].map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
        </Field>
        {hasRegister && (
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-accent" checked={fromDrawer} onChange={(e) => setFromDrawer(e.target.checked)} />
            Paguei com dinheiro da gaveta
          </label>
        )}
        <Button type="submit">Salvar despesa</Button>
      </form>
    </Modal>
  );
}

function CloseModal({ expected, onClose }: { expected: number; onClose: () => void }) {
  const [counted, setCounted] = useState(0);
  const diff = counted - expected;
  return (
    <Modal title="Fechar caixa" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!(await closeRegister(counted))) return;
          toast("Caixa fechado");
          onClose();
        }}
      >
        <Field label="Quanto há na gaveta?" hint="Conte as notas e moedas antes de digitar.">{(p) => <MoneyInput {...p} autoFocus value={counted} onChange={setCounted} />}</Field>
        <dl className="rounded-2xl bg-subtle p-4 text-sm tabular-nums">
          <div className="flex justify-between"><dt>Esperado</dt><dd>{money(expected)}</dd></div>
          <div className={cx("mt-1 flex justify-between font-bold", diff === 0 ? "text-good" : "text-bad")}>
            <dt>{diff === 0 ? "Conferido" : diff > 0 ? "Sobra" : "Falta"}</dt><dd>{money(Math.abs(diff))}</dd>
          </div>
        </dl>
        <Button type="submit" variant="dark">Confirmar fechamento</Button>
      </form>
    </Modal>
  );
}

export default function Register() {
  const data = useData();
  const session = openSession(data);
  const [tab, setTab] = useState<"caixa" | "despesas" | "historico">("caixa");
  const [modal, setModal] = useState<"abrir" | "fechar" | "sangria" | "suprimento" | "despesa" | null>(null);
  const close = () => setModal(null);

  const expected = session ? expectedCash(data, session) : 0;
  const sales = session ? data.sales.filter((s) => s.sessionId === session.id && s.status !== "cancelada") : [];
  const expenses = [...data.expenses].reverse();
  const closed = data.sessions.filter((s) => s.closedAt !== null).reverse();

  return (
    <>
      <PageHeader title="Caixa e despesas" subtitle="Abra no começo do dia, feche no final e confira a gaveta.">
        <Button variant="soft" onClick={() => setModal("despesa")}><Plus className="size-4" aria-hidden /> Despesa</Button>
      </PageHeader>
      <div className="mb-4 max-w-md">
        <Segmented label="Seção" value={tab} onChange={setTab} options={[{ value: "caixa", label: "Caixa atual" }, { value: "despesas", label: "Despesas" }, { value: "historico", label: "Histórico" }]} />
      </div>

      {tab === "caixa" && !session && (
        <Card>
          <Empty icon={<Wallet className="size-5" />} title="Caixa fechado">
            <p>Informe o troco inicial para começar a vender.</p>
            <Button onClick={() => setModal("abrir")}>Abrir caixa</Button>
          </Empty>
        </Card>
      )}

      {tab === "caixa" && session && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <p className="text-sm text-muted">Dinheiro esperado na gaveta</p>
            <p className="text-4xl font-semibold tabular-nums"><Money value={expected} /></p>
            <p className="mt-1 text-sm text-muted">Aberto em {dateTime(session.openedAt)} por {session.openedBy} · troco inicial {money(session.openingCash)}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="soft" onClick={() => setModal("suprimento")}><ArrowUpCircle className="size-4" aria-hidden /> Suprimento</Button>
              <Button variant="soft" onClick={() => setModal("sangria")}><ArrowDownCircle className="size-4" aria-hidden /> Sangria</Button>
              <Button variant="dark" className="col-span-2" onClick={() => setModal("fechar")}><Lock className="size-4" aria-hidden /> Fechar caixa</Button>
            </div>
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Vendas neste caixa</h2>
            <dl className="divide-y divide-line text-sm tabular-nums">
              {(Object.keys(PAYMENT) as PaymentMethod[]).map((m) => (
                <div key={m} className="flex justify-between py-2.5"><dt>{PAYMENT[m]}</dt><dd className="font-semibold"><Money value={sum(sales.filter((s) => s.payment === m), (s) => s.total)} /></dd></div>
              ))}
              <div className="flex justify-between py-2.5 text-base font-bold"><dt>Total ({sales.length})</dt><dd><Money value={sum(sales, (s) => s.total)} /></dd></div>
            </dl>
            {session.movements.length > 0 && (
              <>
                <h3 className="mt-3 mb-1 text-sm font-semibold">Movimentações</h3>
                <ul className="text-sm">
                  {session.movements.map((m) => (
                    <li key={m.id} className="enter-item flex justify-between gap-3 py-1">
                      <span>{time(m.at)} · {m.type === "sangria" ? "Sangria" : "Suprimento"}: {m.reason}</span>
                      <span className="whitespace-nowrap tabular-nums">{m.type === "sangria" ? "−" : "+"} {money(m.amount)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </div>
      )}

      {tab === "despesas" && (
        <Card>
          {expenses.length === 0 ? (
            <Empty icon={<Receipt className="size-5" />} title="Nenhuma despesa">
              <p>Registre compras e contas para saber o lucro real.</p>
            </Empty>
          ) : (
            <ul className="divide-y divide-line">
              {expenses.slice(0, 50).map((e) => (
                <li key={e.id} className="enter-item flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{e.description}</p>
                    <p className="text-xs text-muted">{e.category} · {dateTime(e.createdAt)}{e.fromDrawer && " · da gaveta"}</p>
                  </div>
                  <span className="font-semibold whitespace-nowrap tabular-nums">{money(e.amount)}</span>
                  <IconButton label={`Excluir despesa ${e.description}`} onClick={async () => { if (await removeExpense(e.id)) toast("Despesa excluída", () => addExpense(e)); }}>
                    <Trash2 className="size-4" aria-hidden />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "historico" && (
        <Card>
          {closed.length === 0 ? (
            <Empty icon={<Lock className="size-5" />} title="Nenhum fechamento ainda" />
          ) : (
            <ul className="divide-y divide-line">
              {closed.slice(0, 60).map((s) => {
                const diff = (s.countedCash ?? 0) - (s.expectedCash ?? 0);
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span><strong>{dateTime(s.openedAt)}</strong> até {dateTime(s.closedAt!)} · {s.openedBy}</span>
                    <span className="tabular-nums">
                      Contado {money(s.countedCash ?? 0)} ·{" "}
                      <strong className={diff === 0 ? "text-good" : "text-bad"}>{diff === 0 ? "✓ conferido" : `${diff > 0 ? "sobra" : "falta"} ${money(Math.abs(diff))}`}</strong>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {modal === "abrir" && <OpenRegisterModal onClose={close} />}
      {modal === "fechar" && <CloseModal expected={expected} onClose={close} />}
      {(modal === "sangria" || modal === "suprimento") && <MovementModal type={modal} max={expected} onClose={close} />}
      {modal === "despesa" && <ExpenseModal hasRegister={!!session} onClose={close} />}
    </>
  );
}
