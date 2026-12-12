"use client";

import { useState } from "react";
import { openRegister } from "@/lib/store";
import { Button, Field, Modal, MoneyInput, toast } from "./ui";

export function OpenRegisterModal({ onClose }: { onClose: () => void }) {
  const [cash, setCash] = useState(0);
  return (
    <Modal title="Abrir caixa" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!(await openRegister(cash))) return;
          toast("Caixa aberto");
          onClose();
        }}
      >
        <Field label="Dinheiro na gaveta agora" hint="Conte o troco inicial. Pode ser zero.">
          {(p) => <MoneyInput {...p} autoFocus value={cash} onChange={setCash} />}
        </Field>
        <Button type="submit">Abrir caixa</Button>
      </form>
    </Modal>
  );
}
