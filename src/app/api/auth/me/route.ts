import { handleRouteError, jsonOk, requireRole } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireRole("retailer", "admin", "manager");
    return jsonOk({ user });
  } catch (error) {
    return handleRouteError(error);
  }
}
