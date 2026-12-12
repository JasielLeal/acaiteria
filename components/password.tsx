"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Field, IconButton } from "./ui";

/** Campo de senha com botão de mostrar/ocultar. */
export function PasswordField({ label, value, onChange, hint, error, isNew, disabled }: { label: string; value: string; onChange: (v: string) => void; hint?: string; error?: string; isNew?: boolean; disabled?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error}>
      {({ className, ...p }) => (
        <div className="relative">
          <input
            {...p}
            className={`${className} pr-14`}
            type={visible ? "text" : "password"}
            autoComplete={isNew ? "new-password" : "current-password"}
            autoCapitalize="none"
            spellCheck={false}
            maxLength={64}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <IconButton label={visible ? "Ocultar senha" : "Mostrar senha"} aria-pressed={visible} onClick={() => setVisible(!visible)} className="absolute top-0 right-1">
            {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </IconButton>
        </div>
      )}
    </Field>
  );
}
