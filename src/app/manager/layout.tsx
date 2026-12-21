import { AppShell } from "@/components/layout/app-shell";
import { requirePageRole } from "@/lib/page-auth";

export const dynamic = "force-dynamic";

export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageRole("manager");
  return <AppShell user={user}>{children}</AppShell>;
}
