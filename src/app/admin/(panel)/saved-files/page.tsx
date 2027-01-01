import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { deleteSavedFile } from "./actions";
import ConfirmForm from "./confirm-form";

const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";

export default async function SavedFiles({ searchParams }: { searchParams: Promise<{ q?: string; deleted?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const db = supabaseAdmin();
  const { data, error } = await db.from("saved_files")
    .select("id, storage_path, original_name, page_count, created_at, students(full_name, class_name, roll_number)")
    .order("created_at", { ascending: false }).limit(500);
  if (error) throw error;

  const rows = (data ?? []).filter(r => {
    if (!q) return true;
    const st: unknown = r.students;
    const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | undefined;
    return [r.original_name, s?.full_name, s?.class_name, s?.roll_number].some(v => String(v ?? "").toLowerCase().includes(q));
  });
  const urls = await Promise.all(rows.map(r => db.storage.from("order-files").createSignedUrl(r.storage_path, 600).then(x => x.data?.signedUrl ?? "")));

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Saved Files</h1>
      <p className="mb-4 text-sm text-slate-600">Files students chose to keep for future orders. They stay until you delete them here.</p>
      {sp.deleted && <p className="mb-3 text-green-700">File deleted.</p>}
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
        <label className="flex-1 text-sm">Search file, name, class or roll
          <input name="q" defaultValue={sp.q ?? ""} className={box} /></label>
        <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Search</button>
        <a href="/admin/saved-files" className="text-sm text-violet-700 underline">Clear</a>
      </form>
      {rows.length === 0 && <p className="text-slate-600">No saved files yet.</p>}
      <div className="space-y-3">
        {rows.map((r, i) => {
          const st: unknown = r.students;
          const s = (Array.isArray(st) ? st[0] : st) as { full_name: string; class_name: string; roll_number: string } | undefined;
          return (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-100 p-4 shadow-sm">
              <div className="text-sm">
                <div><strong>{r.original_name}</strong> · {r.page_count} page{r.page_count === 1 ? "" : "s"}</div>
                <div className="text-slate-600">{s?.full_name} · {s?.class_name} · roll {s?.roll_number} · saved {ist(r.created_at)}</div>
              </div>
              <div className="flex items-center gap-3">
                {urls[i] && <a href={urls[i]} target="_blank" className="text-sm text-violet-700 underline">Open</a>}
                <ConfirmForm action={deleteSavedFile} id={r.id} label="Delete"
                  message="Delete this saved file permanently? Orders already placed with it keep their own copy." />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
