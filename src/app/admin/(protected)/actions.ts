"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_SESSION_COOKIE, endAdminSession } from "@/server/admin/auth";
import { requireAdmin } from "@/server/admin/session";
import { getDb } from "@/server/db/client";

export async function signOutAction(): Promise<void> {
  await requireAdmin();
  const jar = await cookies();
  await endAdminSession(getDb(), jar.get(ADMIN_SESSION_COOKIE)?.value);
  jar.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/admin",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  redirect("/admin/sign-in?signed-out=1");
}
