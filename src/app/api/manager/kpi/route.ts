import { handleRouteError, jsonOk, requireRole } from "@/lib/api";
import { getManagerAnalytics, parseManagerFilter } from "@/lib/manager-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireRole("manager");
    const url = new URL(request.url);
    const filter = parseManagerFilter({
      period: url.searchParams.get("period"),
      type: url.searchParams.get("type"),
      area: url.searchParams.get("area"),
    });
    const analytics = await getManagerAnalytics(filter);
    return jsonOk(analytics);
  } catch (error) {
    return handleRouteError(error);
  }
}
