import { NextRequest, NextResponse } from "next/server";
import { buildServicesPayload, handleApiError } from "@/lib/data/service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const payload = buildServicesPayload(searchParams);
    const noStore = searchParams.get("refresh") === "true";

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": noStore
          ? "no-store"
          : "private, max-age=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
