import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent-text underline">Voltar para a visão geral</Link>
    </div>
  );
}
