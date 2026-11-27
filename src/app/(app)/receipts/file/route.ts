import type { NextRequest } from "next/server";
import { sampleStore } from "@/lib/data/sample/store";
import { getCurrentMember } from "@/lib/session/current-member";
import { isSupabaseMode } from "@/lib/supabase/config";

/**
 * GET /receipts/file?path=… : a receipt photo, in sample mode only (photos
 * are kept in memory there). With Supabase, photos are shown through
 * signed Storage links instead, so this always says "not found".
 */
export async function GET(request: NextRequest) {
  if (isSupabaseMode()) return new Response("Not found", { status: 404 });

  const member = await getCurrentMember();
  const path = request.nextUrl.searchParams.get("path") ?? "";
  // Only photos in your own organisation's folder.
  const file = path.startsWith(`${member.organisationId}/`)
    ? sampleStore.receiptFiles[path]
    : undefined;
  if (!file) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "private, no-store",
    },
  });
}
