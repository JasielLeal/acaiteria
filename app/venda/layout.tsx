import type { Metadata } from "next";

export const metadata: Metadata = { title: "Nova venda" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
