import { redirect } from "next/navigation";
import { getSession } from "./auth";
import { ROLE_HOME, type Role } from "./constants";
import type { ShellUser } from "@/types";

/**
 * Proteksi halaman di server: memastikan pengguna login dengan role yang benar.
 * Mengembalikan data pengguna untuk AppShell; mengarahkan ke halaman yang tepat bila gagal.
 */
export async function requirePageRole(role: Role): Promise<ShellUser> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.role !== role) {
    redirect(ROLE_HOME[session.role]);
  }
  return {
    id: session.id,
    name: session.name,
    email: session.email,
    role: session.role,
    retailerId: session.retailerId,
    retailerName: session.retailer?.name ?? null,
    retailerType: session.retailer?.type ?? null,
    area: session.retailer?.area ?? null,
  };
}
