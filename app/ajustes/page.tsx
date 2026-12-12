"use client";

import { Download, Trash2, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { UsersCard } from "@/components/users";
import { Button, Card, Confirm, Field, MoneyInput, PageHeader, Switch, buttonClass, toast } from "@/components/ui";
import { dayKey } from "@/lib/format";
import { downloadFile } from "@/lib/reports";
import { importData, isData, resetData, saveSettings, useData } from "@/lib/store";
import type { Data, Settings } from "@/lib/types";

export default function SettingsPage() {
  const data = useData();
  const [form, setForm] = useState<Settings>(data.settings);
  const [incoming, setIncoming] = useState<Data | null>(null);
  const [wiping, setWiping] = useState(false);
  const [fileError, setFileError] = useState("");
  const set = (patch: Partial<Settings>) => setForm({ ...form, ...patch });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const next = {
      ...form,
      shopName: form.shopName.trim() || "Minha açaiteria",
      loyaltyGoal: Math.max(2, form.loyaltyGoal),
      loyaltyGrams: Math.min(5000, form.loyaltyGrams || 500),
    };
    setForm(next);
    if (await saveSettings(next)) toast("Ajustes salvos");
  };

  const readFile = async (file: File) => {
    setFileError("");
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isData(parsed)) throw new Error();
      setIncoming(parsed);
    } catch {
      setFileError("Este arquivo não é um backup deste sistema. Escolha o arquivo .json baixado em “Baixar backup”.");
    }
  };

  return (
    <>
      <PageHeader title="Ajustes" subtitle="Loja, usuários, fidelidade e segurança dos dados." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <form onSubmit={save} className="flex flex-col gap-4">
            <h2 className="font-semibold">Loja</h2>
            <Field label="Nome da loja">{(p) => <input {...p} value={form.shopName} maxLength={30} onChange={(e) => set({ shopName: e.target.value })} />}</Field>
            <Field label="Meta diária de vendas">{(p) => <MoneyInput {...p} value={form.dailyGoal} onChange={(dailyGoal) => set({ dailyGoal })} />}</Field>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">Programa de fidelidade</span>
              <Switch label="Programa de fidelidade" checked={form.loyaltyEnabled} onChange={(loyaltyEnabled) => set({ loyaltyEnabled })} />
            </div>
            {form.loyaltyEnabled && (
              <Field label="Açaís para ganhar um grátis" hint="Mínimo 2.">{(p) => <input {...p} type="number" inputMode="numeric" min="2" max="50" value={form.loyaltyGoal || ""} onChange={(e) => set({ loyaltyGoal: Math.floor(Number(e.target.value)) })} />}</Field>
            )}
            {form.loyaltyEnabled && (
              <Field label="Peso máximo do açaí grátis (g)" hint="O que passar disso é cobrado.">{(p) => <input {...p} type="number" inputMode="numeric" min="1" max="5000" value={form.loyaltyGrams || ""} onChange={(e) => set({ loyaltyGrams: Math.floor(Number(e.target.value)) })} />}</Field>
            )}
            <Button type="submit">Salvar ajustes</Button>
          </form>
        </Card>

        <div className="flex flex-col gap-4">
          <UsersCard />
          <Card className="flex flex-col gap-3">
            <h2 className="font-semibold">Backup</h2>
            <p className="text-sm text-muted">Os dados ficam no banco de dados. O arquivo traz uma cópia dos últimos 120 dias de movimento; restaurar um arquivo substitui o que está no banco.</p>
            <Button variant="dark" onClick={() => downloadFile(`backup-acaiteria-${dayKey(Date.now())}.json`, JSON.stringify({ ...data, me: undefined, users: [] }), "application/json")}>
              <Download className="size-4" aria-hidden /> Baixar backup
            </Button>
            <label className={buttonClass("soft", "cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-accent-2")}>
              <Upload className="size-4" aria-hidden /> Restaurar backup
              <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) readFile(file); }} />
            </label>
            {fileError && <p role="alert" className="text-sm text-bad">{fileError}</p>}
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Atalhos do teclado</h2>
            <p className="text-sm text-muted">
              <kbd className="rounded-md border border-line bg-subtle px-2 py-0.5 font-semibold">N</kbd> nova venda ·{" "}
              <kbd className="rounded-md border border-line bg-subtle px-2 py-0.5 font-semibold">Esc</kbd> fecha janelas ·{" "}
              <kbd className="rounded-md border border-line bg-subtle px-2 py-0.5 font-semibold">Tab</kbd> navega
            </p>
          </Card>
          <Card className="flex flex-col gap-3">
            <h2 className="font-semibold">Zona de perigo</h2>
            <p className="text-sm text-muted">Apaga vendas, caixa, clientes e cadastros e volta ao cardápio inicial. Os usuários são mantidos.</p>
            <Button variant="danger" onClick={() => setWiping(true)}><Trash2 className="size-4" aria-hidden /> Apagar tudo</Button>
          </Card>
        </div>
      </div>

      {incoming && (
        <Confirm title="Restaurar este backup?" message={`Os dados atuais serão substituídos por um backup com ${incoming.sales.length} venda(s) e ${incoming.products.length} produto(s).`} action="Substituir dados" onConfirm={async () => { if (await importData(incoming)) { setForm({ ...incoming.settings, loyaltyGrams: incoming.settings.loyaltyGrams ?? 500 }); toast("Backup restaurado"); } }} onClose={() => setIncoming(null)} />
      )}
      {wiping && (
        <Confirm title="Apagar todos os dados?" message="Não dá para desfazer. Se tiver dúvida, volte e baixe um backup antes." action="Apagar tudo" onConfirm={async () => { const fresh = await resetData("inicial"); if (fresh) { setForm(fresh.settings); toast("Dados apagados"); } }} onClose={() => setWiping(false)} />
      )}
    </>
  );
}
