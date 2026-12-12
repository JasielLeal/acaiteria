"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { MIN_PASSWORD, USERNAME_HINT, cleanUsername } from "@/lib/auth";
import { createFirstAdmin, signIn, useAppState } from "@/lib/store";
import { PasswordField } from "./password";
import { Button, Card, Field, toast } from "./ui";

function Frame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="flex w-full max-w-sm flex-col gap-4 !p-6">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={56} height={56} className="mx-auto mb-3 rounded-2xl" />
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        {children}
      </Card>
    </main>
  );
}

function UsernameField({ value, onChange, hint, error }: { value: string; onChange: (v: string) => void; hint?: string; error?: string }) {
  return (
    <Field label="Usuário" hint={hint} error={error}>
      {(p) => <input {...p} value={value} maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(cleanUsername(e.target.value))} />}
    </Field>
  );
}

function Setup() {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const short = password.length < MIN_PASSWORD;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!name.trim() || !username || short || password !== again) return;
    setBusy(true);
    const failure = await createFirstAdmin({ name: name.trim(), username, password });
    setBusy(false);
    if (failure) toast(failure);
  };

  return (
    <Frame title="Crie o administrador" subtitle="Quem administra vê tudo e cadastra as atendentes.">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Seu nome" error={tried && !name.trim() ? "Informe o nome." : undefined}>
          {(p) => <input {...p} value={name} maxLength={20} autoComplete="name" onChange={(e) => setName(e.target.value)} />}
        </Field>
        <UsernameField value={username} onChange={setUsername} hint={USERNAME_HINT} error={tried && !username ? "Informe o usuário." : undefined} />
        <PasswordField isNew label="Senha" value={password} onChange={setPassword} hint={`Pelo menos ${MIN_PASSWORD} caracteres. Anote em lugar seguro.`} error={tried && short ? `Use pelo menos ${MIN_PASSWORD} caracteres.` : undefined} />
        <PasswordField isNew label="Repita a senha" value={again} onChange={setAgain} error={tried && password !== again ? "As senhas estão diferentes." : undefined} />
        <Button type="submit" disabled={busy}>{busy ? "Criando…" : "Criar e entrar"}</Button>
      </form>
    </Frame>
  );
}

function SignIn() {
  const router = useRouter();
  const shopName = useAppState().state?.shopName ?? "";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!username || !password) return setError("Informe o usuário e a senha.");
    setBusy(true);
    router.push("/");
    const failure = await signIn(username, password);
    setBusy(false);
    if (!failure) return;
    setPassword("");
    setError(failure);
  };

  return (
    <Frame title={shopName} subtitle="Entre com seu usuário e senha.">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <UsernameField value={username} onChange={(v) => { setUsername(v); setError(""); }} />
        <PasswordField label="Senha" value={password} error={error || undefined} onChange={(v) => { setPassword(v); setError(""); }} />
        <Button type="submit" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</Button>
      </form>
    </Frame>
  );
}

export function LoginScreen() {
  return useAppState().state?.needsSetup ? <Setup /> : <SignIn />;
}
