import { authClient, isAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { buildPrintPdf } from "@/lib/print-prepare";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;
const fail = (error: string, status = 400) => Response.json({ error }, { status });

// Admin only. Returns one A4 PDF made from the chosen files and pages. Nothing is sent to a printer here.
export async function POST(req: Request) {
  const { data } = await (await authClient("admin")).auth.getUser();
  if (!isAdmin(data.user?.email)) return fail("Not allowed.", 401);
  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId ?? "");
  const fileIds: string[] = Array.isArray(body?.fileIds) ? body.fileIds.map(String) : [];
  const range = String(body?.range ?? "").slice(0, 60);
  const landscape = body?.landscape === true;
  if (!UUID.test(orderId) || fileIds.length === 0 || !fileIds.every(id => UUID.test(id)))
    return fail("Choose at least one file.");

  const db = supabaseAdmin();
  const { data: rows } = await db.from("order_files")
    .select("id, storage_path, mime_type, page_count").eq("order_id", orderId).in("id", fileIds);
  if (!rows || rows.length !== new Set(fileIds).size) return fail("One of those files was not found on this order.");
  const inputs = [];
  for (const r of rows) {
    const dl = await db.storage.from("order-files").download(r.storage_path);
    if (dl.error) return fail("A file could not be read. Try again.", 500);
    inputs.push({ bytes: new Uint8Array(await dl.data.arrayBuffer()), mime: r.mime_type, pages: r.page_count });
  }
  const result = await buildPrintPdf(inputs, range, landscape);
  if (typeof result === "string") return fail(result);
  return new Response(new Uint8Array(result), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" },
  });
}
