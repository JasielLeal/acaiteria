"use client";

import { AlertTriangle, Check, CircleX, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { STATUS, money } from "@/lib/format";
import { usePending } from "@/lib/store";
import { subscribeToasts, getToasts, dismissToast } from "@/lib/toast";
import type { SaleStatus } from "@/lib/types";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const variants = {
  primary: "bg-accent text-white hover:brightness-110",
  dark: "bg-ink text-on-ink hover:opacity-90",
  soft: "bg-subtle text-text border border-line hover:bg-accent-soft",
  ghost: "text-muted hover:bg-subtle hover:text-text",
  danger: "bg-bad-soft text-bad hover:brightness-95",
};

export const buttonClass = (variant: keyof typeof variants = "primary", extra?: string) =>
  cx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
    variants[variant],
    extra,
  );

export function Button({ variant, className, type = "button", disabled, ...props }: ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  // Enquanto algo está sendo salvo, os envios ficam travados para não duplicar.
  const pending = usePending();
  return <button type={type} disabled={disabled || (type === "submit" && pending)} className={buttonClass(variant, className)} {...props} />;
}

export function IconButton({ label, className, ...props }: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx("grid size-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-subtle hover:text-text active:scale-95", className)}
      {...props}
    />
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cx("rounded-3xl border border-line bg-surface p-4 sm:p-5", className)} {...props} />;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent-text" aria-hidden>
        {icon}
      </span>
      <p className="font-semibold">{title}</p>
      {children && <div className="flex max-w-sm flex-col items-center gap-3 text-sm text-muted">{children}</div>}
    </div>
  );
}

const inputClass = "min-h-11 w-full rounded-2xl border border-line bg-surface px-4 text-base text-text placeholder:text-muted aria-invalid:border-bad";

type FieldProps = { id: string; className: string; "aria-invalid": boolean; "aria-describedby"?: string };

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: FieldProps) => ReactNode }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({ id, className: inputClass, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={cx("flex items-center gap-1 text-xs", error ? "text-bad" : "text-muted")}>
          {error && <AlertTriangle className="size-3.5" aria-hidden />}
          {note}
        </p>
      )}
    </div>
  );
}

/** Campo de dinheiro com máscara: digita-se só números, como numa maquininha. */
export function MoneyInput({ value, onChange, ...props }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: number; onChange: (cents: number) => void }) {
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={money(value)}
      onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "").slice(0, 9)))}
    />
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label} onClick={() => onChange(!checked)} className="grid h-11 w-14 shrink-0 place-items-center">
      <span className={cx("flex h-7 w-12 items-center rounded-full p-1 transition-colors", checked ? "bg-accent" : "bg-muted")}>
        <span className={cx("size-5 rounded-full bg-white shadow transition-transform", checked && "translate-x-5")} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full shrink-0 gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("min-h-10 flex-1 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition sm:px-4", value === o.value ? "bg-ink text-on-ink" : "text-muted hover:text-text")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Modal nativo: foco preso, Esc fecha, vira folha inferior no celular. */
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none rounded-t-3xl border border-line bg-surface p-0 text-text sm:m-auto sm:max-w-lg sm:rounded-3xl"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <IconButton label="Fechar" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </IconButton>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </dialog>
  );
}

export function Confirm({ title, message, action, onConfirm, onClose }: { title: string; message: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="soft" onClick={onClose} autoFocus>
            Voltar
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {action}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  );
}

const noToasts: ReturnType<typeof getToasts> = [];
export { toast } from "@/lib/toast";

export function Toaster() {
  const list = useSyncExternalStore(subscribeToasts, getToasts, () => noToasts);
  return (
    // No topo, para nunca cobrir os botões de cobrar e a navegação inferior.
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-16 z-50 flex flex-col items-center gap-2 px-4">
      {list.map((t) => (
        <div key={t.id} className={cx(t.leaving ? "leave" : "enter", "pointer-events-auto flex min-h-12 items-center gap-3 rounded-full bg-ink py-1 pr-2 pl-4 text-sm font-medium text-on-ink shadow-lg")}>
          <Check className="size-4" aria-hidden />
          {t.message}
          {t.undo ? (
            <button
              type="button"
              className="min-h-10 rounded-full px-3 font-bold underline"
              onClick={() => {
                t.undo!();
                dismissToast(t.id);
              }}
            >
              Desfazer
            </button>
          ) : (
            <span className="w-2" />
          )}
        </div>
      ))}
    </div>
  );
}

const statusStyle: Record<SaleStatus, [string, typeof Check]> = {
  concluida: ["bg-good-soft text-good", Check],
  cancelada: ["bg-bad-soft text-bad", CircleX],
};

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", className)}>{children}</span>;
}

export function StatusBadge({ status }: { status: SaleStatus }) {
  const [style, Icon] = statusStyle[status];
  return (
    <Badge className={style}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS[status]}
    </Badge>
  );
}

export function Progress({ value, max, label, tone = "bg-accent" }: { value: number; max: number; label: string; tone?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className="h-2.5 overflow-hidden rounded-full bg-subtle ring-1 ring-line ring-inset">
      <div className={cx("fill h-full rounded-full transition-[width] duration-500", tone)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Número que desliza até o novo valor, em vez de trocar de uma vez. */
function useTween(value: number, ms = 450) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const p = reduced ? 1 : Math.min(1, Math.max(0, (now - began) / ms));
      from.current = Math.round(start + (value - start) * (1 - (1 - p) ** 3));
      setShown(from.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

export const Money = ({ value }: { value: number }) => <>{money(useTween(value))}</>;
export const Count = ({ value }: { value: number }) => <>{useTween(value)}</>;

/** Hora atual que se atualiza sozinha (para "há X min"). */
export function useNow(interval = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}
