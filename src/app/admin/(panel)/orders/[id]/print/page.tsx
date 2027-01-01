import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import PrintPanel from "./print-panel";

export default async function PrintPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: order } = await db.from("orders").select("public_code").eq("id", id).maybeSingle();
  if (!order) notFound();
  const { data: files } = await db.from("order_files")
    .select("id, storage_path, original_name, page_count").eq("order_id", id).order("created_at");
  const withUrls = await Promise.all((files ?? []).map(async f => ({
    id: f.id, original_name: f.original_name, page_count: f.page_count,
    url: (await db.storage.from("order-files").createSignedUrl(f.storage_path, 600)).data?.signedUrl ?? "",
  })));
  return (
    <>
      <Link href={`/admin/orders/${id}`} className="text-sm text-violet-700 underline">← Back to order {order.public_code}</Link>
      <h1 className="mt-2 mb-4 text-2xl font-bold text-violet-900">Print documents</h1>
      <PrintPanel orderId={id} files={withUrls} />
    </>
  );
}
