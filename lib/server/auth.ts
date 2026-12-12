import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { promisify } from "node:util";
import type { User } from "@/lib/types";
import { query } from "./db";

const COOKIE = "acaiteria_session";
const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

/** Erro cuja mensagem pode ser mostrada na tela. */
export class UserError extends Error {}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${(await derive(password, salt, 32)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  if (!salt || !hash) return false;
  return timingSafeEqual(await derive(password, salt, 32), Buffer.from(hash, "hex"));
}

// No banco fica só o resumo do token: quem ler a tabela não consegue se passar por ninguém.
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await query("delete from auth_sessions where expires_at < now()");
  await query("insert into auth_sessions values ($1, $2, now() + interval '12 hours')", [digest(token), userId]);
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/" });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("delete from auth_sessions where token_hash = $1", [digest(token)]);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await query<User>(
    "select u.id, u.name, u.username, u.role from auth_sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()",
    [digest(token)],
  );
  return user ?? null;
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new UserError("Sua sessão terminou. Entre de novo.");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") throw new UserError("Só o administrador pode fazer isso.");
  return user;
}
