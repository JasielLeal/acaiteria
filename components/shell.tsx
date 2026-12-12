"use client";

import { AlertTriangle, BarChart3, Bell, Home, IceCreamBowl, Lock, LogOut, Menu, Moon, Package, Plus, Settings, Sun, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { num } from "@/lib/format";
import { useMaybeUser } from "@/lib/auth";
import { logout, refresh, useAppState, usePending } from "@/lib/store";
import { ROLE, type Data } from "@/lib/types";
import { LoginScreen } from "./login";
import { Card, Empty, IconButton, Modal, Toaster, buttonClass, cx } from "./ui";

const main = [
  { href: "/", label: "Visão geral", short: "Início", icon: Home },
  { href: "/venda", label: "Nova venda", short: "Vender", icon: Plus },
  { href: "/caixa", label: "Caixa", short: "Caixa", icon: Wallet },
  { href: "/estoque", label: "Estoque", short: "Estoque", icon: Package },
  { href: "/cardapio", label: "Cardápio", short: "Cardápio", icon: IceCreamBowl },
] as const;
const secondary = [
  { href: "/clientes", label: "Clientes", icon: Users },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
] as const;
/** Telas liberadas para quem não é administrador. */
const attendantPaths = ["/", "/venda"];
const ADMIN_IDLE_MS = 10 * 60 * 1000;

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("acaiteria:theme", next);
}

function ThemeButton() {
  return (
    <IconButton label="Alternar tema claro ou escuro" onClick={toggleTheme}>
      <Sun className="hidden size-5 dark:block" aria-hidden />
      <Moon className="size-5 dark:hidden" aria-hidden />
    </IconButton>
  );
}

function Alerts({ data, admin }: { data: Data; admin: boolean }) {
  const [open, setOpen] = useState(false);
  const low = admin ? data.stock.filter((s) => s.qty <= s.min) : [];
  const total = low.length;
  return (
    <>
      <IconButton label={`Avisos: ${total}`} onClick={() => setOpen(true)} className="relative">
        <Bell className="size-5" aria-hidden />
        {total > 0 && <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-surface">{total}</span>}
      </IconButton>
      {open && (
        <Modal title="Avisos" onClose={() => setOpen(false)}>
          {total === 0 && <p className="text-sm text-muted">Tudo em ordem por aqui.</p>}
          {low.map((s) => (
            <Link key={s.id} href="/estoque" onClick={() => setOpen(false)} className="flex min-h-12 items-center gap-3 rounded-2xl bg-warn-soft px-4 text-sm font-semibold text-warn">
              <AlertTriangle className="size-4" aria-hidden />
              Estoque baixo: {s.name} ({num(s.qty)} {s.unit})
            </Link>
          ))}
        </Modal>
      )}
    </>
  );
}

function Saving() {
  return usePending() ? <div className="saving" role="progressbar" aria-label="Salvando" /> : null;
}

function Skeleton() {
  return (
    <div role="status" aria-label="Carregando" className="grid animate-pulse gap-4 md:grid-cols-3">
      <div className="h-10 w-56 rounded-full bg-line md:col-span-3" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-52 rounded-3xl bg-line" />
      ))}
      <div className="h-72 rounded-3xl bg-line md:col-span-3" />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { state, error } = useAppState();
  const data = state?.data ?? null;
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);

  // Busca os dados ao abrir, ao voltar para a aba e de tempos em tempos (outro aparelho pode ter vendido).
  useEffect(() => {
    refresh();
    const onFocus = () => document.visibilityState === "visible" && refresh();
    const timer = setInterval(onFocus, 30_000);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
  const user = useMaybeUser();
  const admin = user?.role === "admin";

  // O administrador esquecido aberto no balcão sai sozinho depois de um tempo parado.
  useEffect(() => {
    if (!admin) return;
    let timer = setTimeout(logout, ADMIN_IDLE_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(logout, ADMIN_IDLE_MS);
    };
    const events = ["pointerdown", "keydown", "scroll"];
    events.forEach((e) => window.addEventListener(e, reset, true));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset, true));
    };
  }, [admin]);

  // Atalho: tecla N abre uma nova venda (fora de campos de texto e modais).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select, dialog")) return;
      router.push("/venda");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const current = (href: string) => (path === href ? "page" : undefined);
  const shop = state?.shopName ?? "Açaí da Casa";

  if (!state && error)
    return (
      <main className="grid min-h-dvh place-items-center p-4">
        <Card className="max-w-sm">
          <Empty icon={<AlertTriangle className="size-5" />} title="Sem conexão com os dados">
            <p>{error}</p>
            <button type="button" className={buttonClass()} onClick={() => refresh()}>Tentar de novo</button>
          </Empty>
        </Card>
      </main>
    );

  if (state && !user)
    return (
      <>
        <Saving />
        <LoginScreen />
        <Toaster />
      </>
    );

  const allowed = admin || attendantPaths.includes(path);
  const nav = main
    .filter((item) => admin || attendantPaths.includes(item.href))
    .map((item) => (!admin && item.href === "/" ? { ...item, label: "Vendas do dia", short: "Vendas" } : item));
  const mobile = admin ? nav.slice(0, 4) : nav;
  const overflow = admin ? [...nav.slice(4), ...secondary] : [];

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col px-3 pb-36 sm:px-5 lg:pb-8">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-3 focus:text-on-ink">
        Pular para o conteúdo
      </a>

      <Saving />
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-page py-3">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-4 pl-1.5 font-bold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={32} height={32} className="rounded-full" />
          <span className="max-w-40 truncate lg:max-xl:sr-only">{shop}</span>
        </Link>

        <nav aria-label="Principal" className="hidden rounded-full border border-line bg-surface p-1 lg:flex">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={current(item.href)} className="flex min-h-10 items-center rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted transition hover:text-text aria-[current=page]:bg-ink aria-[current=page]:text-on-ink xl:px-4">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1">
          {data && <Alerts data={data} admin={admin} />}
          <span className="lg:hidden">
            <ThemeButton />
          </span>
          {user && (
            <>
              <p className="hidden max-w-32 px-2 leading-tight sm:block">
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                <span className="block truncate text-xs text-muted">{ROLE[user.role]}</span>
              </p>
              <IconButton label="Sair" onClick={logout}>
                <LogOut className="size-5" aria-hidden />
              </IconButton>
            </>
          )}
        </div>
      </header>

      <div className="flex flex-1 gap-4">
        <aside className="sticky top-20 hidden h-fit flex-col gap-4 lg:flex">
          <div className="rounded-full border border-line bg-surface p-1">
            <ThemeButton />
          </div>
          {admin && (
          <nav aria-label="Gestão" className="flex flex-col gap-1 rounded-full border border-line bg-surface p-1">
            {secondary.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-label={label} title={label} aria-current={current(href)} className="grid size-11 place-items-center rounded-full text-muted transition hover:bg-subtle hover:text-text aria-[current=page]:bg-ink aria-[current=page]:text-on-ink">
                <Icon className="size-5" aria-hidden />
              </Link>
            ))}
          </nav>
          )}
        </aside>

        <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 pt-2 outline-none">
          {!data ? (
            <Skeleton />
          ) : allowed ? (
            children
          ) : (
            <Card>
              <Empty icon={<Lock className="size-5" />} title="Área do administrador">
                <p>Seu perfil permite vender e ver o que foi vendido.</p>
                <Link href="/venda" className={buttonClass()}>Ir para a venda</Link>
              </Empty>
            </Card>
          )}
        </main>
      </div>

      <nav aria-label="Principal no celular" className="fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobile.map(({ href, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={current(href)} className="group flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold text-muted aria-[current=page]:text-accent-text">
            <span className="grid h-7 w-12 place-items-center rounded-full group-aria-[current=page]:bg-accent-soft">
              <Icon className="size-5" aria-hidden />
            </span>
            {short}
          </Link>
        ))}
        {admin && (
        <button type="button" onClick={() => setMore(true)} className={cx("flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", overflow.some((o) => o.href === path) ? "text-accent-text" : "text-muted")}>
          <span className="grid h-7 w-12 place-items-center">
            <Menu className="size-5" aria-hidden />
          </span>
          Mais
        </button>
        )}
      </nav>

      {more && (
        <Modal title="Mais opções" onClose={() => setMore(false)}>
          <nav aria-label="Mais" className="grid grid-cols-2 gap-2">
            {overflow.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setMore(false)} aria-current={current(href)} className="flex min-h-16 items-center gap-3 rounded-2xl border border-line px-4 font-semibold aria-[current=page]:bg-accent-soft">
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        </Modal>
      )}
      <Toaster />
    </div>
  );
}
