import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Only the files, grouped by order, newest first (the same order as All Orders).
export default async function AllFiles() {
  await requireAdmin();
  const db = supabaseAdmin();
  const { data, error } = await db.from("orders")
    .select("id, public_code, students(full_name, class_name, roll_number), order_files(id, original_name, storage_path, page_count)")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  const orders = (data ?? []).filter(o => o.order_files.length);
  const paths = orders.flatMap(o => o.order_files.map(f => f.storage_path));
  const signed = paths.length ? (await db.storage.from("order-files").createSignedUrls(paths, 3600)).data ?? [] : [];
  const url = new Map(signed.map(x => [x.path, x.signedUrl]));
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold text-violet-900">All files</h1>
      <p className="text-sm text-slate-500">From the latest 100 orders.</p>
      {!orders.length && <p>No files yet.</p>}
      {orders.map(o => {
        const st: unknown = o.students;
        const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | null;
        return (
          <section key={o.id} className="rounded-xl border bg-white p-4">
            <a href={`/admin/orders/${o.id}`} className="font-semibold text-violet-900 underline">{o.public_code}</a>
            <p className="text-sm text-slate-500">{[s?.full_name, s?.class_name, s?.roll_number].filter(Boolean).join(", ")}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {o.order_files.map(f => (
                <li key={f.id} className="break-all">
                  {url.get(f.storage_path) ? <a href={url.get(f.storage_path)!} target="_blank" rel="noreferrer" className="text-violet-700 underline">{f.original_name}</a> : <span>{f.original_name} (not available)</span>}
                  {" "}({f.page_count} pages)
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
