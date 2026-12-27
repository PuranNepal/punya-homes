import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { ADMIN_SESSION_COOKIE, findAdminSession } from "./auth";

/** The signed-in admin, or null. Re-checks the session row and that the email is still in ADMIN_EMAILS. */
export async function getAdmin(): Promise<{ email: string } | null> {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  return findAdminSession(getDb(), getEnv(), token, new Date());
}

/** Every admin page and action calls this first. Anyone else is sent to the sign-in page. */
export async function requireAdmin(): Promise<{ email: string }> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/sign-in");
  return admin;
}
