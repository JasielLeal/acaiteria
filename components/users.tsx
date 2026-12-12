"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MIN_PASSWORD, USERNAME_HINT, cleanUsername, useUser } from "@/lib/auth";
import { removeUser, saveUser, useData } from "@/lib/store";
import { ROLE, type Role, type User } from "@/lib/types";
import { PasswordField } from "./password";
import { Badge, Button, Card, Confirm, Field, IconButton, Modal, toast } from "./ui";

function Editor({ item, onClose }: { item: User | null; onClose: () => void }) {
  const { users } = useData();
  const [name, setName] = useState(item?.name ?? "");
  const [username, setUsername] = useState(item?.username ?? "");
  const [role, setRole] = useState<Role>(item?.role ?? "atendente");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const lastAdmin = item?.role === "admin" && users.filter((u) => u.role === "admin").length === 1;
  const duplicate = users.some((u) => u.id !== item?.id && u.username === username);
  const passwordInvalid = (!item || !!password) && password.length < MIN_PASSWORD;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!name.trim() || !username || duplicate || passwordInvalid) return;
    setBusy(true);
    const saved = await saveUser({ id: item?.id ?? null, name: name.trim(), username, role, password });
    setBusy(false);
    if (!saved) return;
    toast("Usuário salvo");
    onClose();
  };

  return (
    <Modal title={item ? "Editar usuário" : "Novo usuário"} onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nome" error={tried && !name.trim() ? "Informe o nome." : undefined}>
          {(p) => <input {...p} value={name} maxLength={20} autoComplete="off" onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Usuário" hint={USERNAME_HINT} error={duplicate ? "Esse usuário já existe." : tried && !username ? "Informe o usuário." : undefined}>
          {(p) => <input {...p} value={username} maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setUsername(cleanUsername(e.target.value))} />}
        </Field>
        <Field label="Perfil" hint={lastAdmin ? "É o único administrador, por isso não pode mudar." : "Atendente só vende e vê o que foi vendido."}>
          {(p) => (
            <select {...p} value={role} disabled={lastAdmin} onChange={(e) => setRole(e.target.value as Role)}>
              {Object.entries(ROLE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
        </Field>
        <PasswordField isNew label={item ? "Nova senha (opcional)" : "Senha"} value={password} onChange={setPassword} hint={item ? "Deixe em branco para manter a atual." : `Pelo menos ${MIN_PASSWORD} caracteres.`} error={tried && passwordInvalid ? `Use pelo menos ${MIN_PASSWORD} caracteres.` : undefined} />
        <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
      </form>
    </Modal>
  );
}

export function UsersCard() {
  const { users } = useData();
  const me = useUser();
  const [editing, setEditing] = useState<User | "novo" | null>(null);
  const [removing, setRemoving] = useState<User | null>(null);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Usuários e acesso</h2>
        <Button variant="soft" onClick={() => setEditing("novo")}>
          <Plus className="size-4" aria-hidden /> Novo
        </Button>
      </div>
      <ul className="divide-y divide-line">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{u.name}</span>
              <span className="block truncate text-xs text-muted">{u.username}</span>
            </span>
            <Badge className={u.role === "admin" ? "bg-accent-soft text-accent-text" : "bg-subtle text-muted"}>{ROLE[u.role]}</Badge>
            <IconButton label={`Editar ${u.name}`} onClick={() => setEditing(u)}>
              <Pencil className="size-4" aria-hidden />
            </IconButton>
            {/* Ninguém exclui a si mesmo, então sempre sobra um administrador. */}
            <IconButton label={`Excluir ${u.name}`} disabled={u.id === me.id} className="disabled:opacity-30" onClick={() => setRemoving(u)}>
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      {editing && <Editor item={editing === "novo" ? null : editing} onClose={() => setEditing(null)} />}
      {removing && (
        <Confirm title={`Excluir ${removing.name}?`} message="Essa pessoa não consegue mais entrar. As vendas que ela registrou continuam no histórico." action="Excluir" onConfirm={() => removeUser(removing.id)} onClose={() => setRemoving(null)} />
      )}
    </Card>
  );
}
