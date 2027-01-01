import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createOption, updateOption, setActive, deleteOption } from "./actions";

type Opt = {
  id: string; subject: string; title: string; description: string; storage_path: string;
  page_count: number; sheets: number; unit_price: string; default_copies: number; is_active: boolean; audience: string;
};

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2";

// One folder per subject. "Rubrics" is just a folder like the others.
function Fields({ o, subject }: { o?: Opt; subject?: string }) {
  return (
    <>
      <label className="block">Subject (folder)<input name="subject" required maxLength={60} defaultValue={o?.subject ?? subject ?? ""} className={box} /></label>
      <label className="block">Only for class (FY IT B covers batches B1 and B2)<input name="audience" required maxLength={30} defaultValue={o?.audience ?? "FY IT B"} className={box} /></label>
      <label className="block">Title<input name="title" required maxLength={120} defaultValue={o?.title} className={box} /></label>
      <label className="block">Description (optional)<textarea name="description" maxLength={500} rows={2} defaultValue={o?.description} className={box} /></label>
      <div className="grid grid-cols-3 gap-2">
        <label>Sheets<input type="number" name="sheets" min={1} max={5000} required defaultValue={o?.sheets} className={box} /></label>
        <label>Price per copy ₹<input type="number" name="price" min={0} step="0.01" placeholder="auto" defaultValue={o ? Number(o.unit_price) : undefined} className={box} /></label>
        <label>Default copies<input type="number" name="default_copies" min={1} max={100} required defaultValue={o?.default_copies ?? 1} className={box} /></label>
      </div>
    </>
  );
}

export default async function Options({ searchParams }: {
  searchParams: Promise<{ subject?: string; saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { subject: sel, saved, error } = await searchParams;
  const db = supabaseAdmin();
  const { data, error: qErr } = await db.from("class_print_options").select("*").order("title");
  if (qErr) throw qErr;
  const all = (data ?? []) as Opt[];

  // Folders: Rubrics first, then the rest A to Z.
  const counts = new Map<string, number>();
  for (const o of all) counts.set(o.subject, (counts.get(o.subject) ?? 0) + 1);
  const folders = [...counts.keys()].sort((a, b) => {
    const ra = /^rubrics$/i.test(a.trim()) ? 0 : 1, rb = /^rubrics$/i.test(b.trim()) ? 0 : 1;
    return ra - rb || a.localeCompare(b);
  });

  const items = sel ? all.filter(o => o.subject === sel) : [];
  const urls = await Promise.all(items.map(o =>
    db.storage.from("order-files").createSignedUrl(o.storage_path, 600).then(r => r.data?.signedUrl ?? "")));

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Class Print Options</h1>
      {saved && <p className="mb-3 text-green-700">Saved.</p>}
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}

      <section className="mb-6 space-y-3">
        <h2 className="font-semibold">Subject folders</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map(name => (
            <Link key={name} href={`/admin/options?subject=${encodeURIComponent(name)}`}
              className={`rounded-xl border-2 p-4 text-left shadow-sm ${sel === name ? "border-violet-700 bg-violet-50" : "border-violet-100"}`}>
              <div className="font-semibold">{name}</div>
              <div className="text-sm text-slate-600">{counts.get(name)} print{counts.get(name) === 1 ? "" : "s"}</div>
            </Link>
          ))}
        </div>
        <form method="get" action="/admin/options" className="flex flex-wrap items-end gap-2">
          <label className="text-sm">New folder (subject name)<input name="subject" required maxLength={60} placeholder="e.g. Rubrics" className={box} /></label>
          <button className="rounded-xl border-2 border-violet-700 px-4 py-2 font-semibold text-violet-700">Open or create folder</button>
        </form>
      </section>

      {sel && (
        <section className="space-y-5">
          <h2 className="text-xl font-semibold text-violet-900">{sel}</h2>

          <details open className="rounded-xl border border-violet-100 p-4 shadow-sm">
            <summary className="cursor-pointer font-semibold">Add a print to {sel}</summary>
            <form action={createOption} className="mt-4 space-y-3">
              <Fields subject={sel} />
              <label className="block">PDF file<input type="file" name="file" accept="application/pdf" required className={box} /></label>
              <button className="rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white">Add print</button>
            </form>
          </details>

          {items.length === 0 && <p className="text-slate-600">No prints in this folder yet.</p>}
          {items.map((o, i) => (
            <div key={o.id} className="rounded-xl border border-violet-100 p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <strong>{o.title}</strong>
                <span className={`rounded-full px-2 py-0.5 text-xs ${o.is_active ? "bg-green-100 text-green-800" : "bg-slate-200 text-slate-700"}`}>
                  {o.is_active ? "Active" : "Inactive"}
                </span>
                <span className="text-sm text-slate-600">For {o.audience} · {o.sheets} sheets · ₹{Number(o.unit_price).toFixed(2)} per copy · {o.page_count} PDF pages</span>
                {urls[i] && <a href={urls[i]} target="_blank" className="text-violet-700 underline">View PDF</a>}
              </div>
              {o.description && <p className="mt-1 text-sm">{o.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={setActive}>
                  <input type="hidden" name="id" value={o.id} />
                  <input type="hidden" name="active" value={String(!o.is_active)} />
                  <button className="rounded-lg border px-3 py-1 text-sm">{o.is_active ? "Deactivate" : "Activate"}</button>
                </form>
                <form action={deleteOption}>
                  <input type="hidden" name="id" value={o.id} />
                  <button className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700">Delete</button>
                </form>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-violet-700">Edit details</summary>
                <form action={updateOption} className="mt-3 space-y-3">
                  <input type="hidden" name="id" value={o.id} />
                  <Fields o={o} />
                  <p className="text-xs text-slate-500">To replace the PDF, delete this print and add it again.</p>
                  <button className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Save changes</button>
                </form>
              </details>
            </div>
          ))}
        </section>
      )}
      {!sel && <p className="text-slate-600">Open a folder above, or create a new one, to add prints.</p>}
    </>
  );
}
