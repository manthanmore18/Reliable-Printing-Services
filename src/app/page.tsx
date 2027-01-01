import Link from "next/link";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { matchesClass } from "@/lib/classes";
import { addEmail } from "./account/actions";
import { deleteMySavedFile } from "./student-actions";
import ConfirmForm from "./my-orders/confirm-form";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const user = await currentUser();
  if (!user) {
    return (
      <main className="mx-auto max-w-md p-5">
        <h1 className="text-3xl font-bold text-violet-900">Welcome</h1>
        <p className="mt-3 text-slate-600">Log in or create an account to see your print options and place orders.</p>
        <div className="mt-6 space-y-3">
          <Link href="/account" className="block rounded-xl bg-violet-700 p-4 text-center font-semibold text-white">Login / Register</Link>
          <Link href="/admin/login" className="block rounded-xl border-2 border-violet-700 p-4 text-center font-semibold text-violet-700">Admin login</Link>
        </div>
      </main>
    );
  }
  const db = supabaseAdmin();
  const { data: me } = await db.from("students")
    .select("id, full_name, class_name, roll_number, email, blocked_at")
    .eq("auth_user_id", user.id).maybeSingle();
  if (me?.blocked_at) {
    return <main className="mx-auto max-w-md p-5"><p className="rounded-xl bg-red-100 p-5 text-red-800">This account has been blocked. Please contact the shop.</p></main>;
  }
  if (!me?.email) {
    return (
      <main className="mx-auto max-w-md p-5">
        {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
        <form action={addEmail} className="space-y-3 rounded-xl bg-violet-100 p-5 text-violet-900">
          <p>Add your email to continue. It's required for your account.</p>
          <label className="block">Email<input name="email" type="email" required maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3" /></label>
          <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Save email</button>
        </form>
      </main>
    );
  }

  // The subject folders this student can see: their class only, active prints only.
  const { data: rows } = await db.from("class_print_options")
    .select("subject, audience").eq("is_active", true);
  const mine = (rows ?? []).filter(o => matchesClass(me.class_name, o.audience));
  const counts = new Map<string, number>();
  for (const o of mine) counts.set(o.subject.trim(), (counts.get(o.subject.trim()) ?? 0) + 1);
  const subjects = [...counts.keys()].sort((a, b) => {
    const ra = /^rubrics$/i.test(a) ? 0 : 1, rb = /^rubrics$/i.test(b) ? 0 : 1;
    return ra - rb || a.localeCompare(b);
  });

  const { data: saved } = await db.from("saved_files")
    .select("id, original_name, page_count").eq("student_id", me.id).order("created_at", { ascending: false });

  const btn = "block w-full rounded-xl p-4 text-left font-semibold shadow-sm";
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-5">
      <div>
        <h1 className="text-2xl font-bold text-violet-900">Hello, {me.full_name}</h1>
        <p className="text-sm text-slate-600">{me.class_name} · roll {me.roll_number}</p>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}

      <Link href="/new-order" className={`${btn} bg-violet-700 text-center text-lg text-white`}>Place a custom order</Link>

      {subjects.map(name => (
        <Link key={name} href={`/prints/${encodeURIComponent(name)}`}
          className={`${btn} flex items-center justify-between border-2 border-violet-700 text-violet-900`}>
          <span>{name}</span>
          <span className="text-sm font-normal text-slate-600">{counts.get(name)} print{counts.get(name) === 1 ? "" : "s"} ›</span>
        </Link>
      ))}
      {subjects.length === 0 && <p className="text-slate-600">No print options are available for your class right now.</p>}

      <section className="space-y-3 pt-4">
        <h2 className="text-lg font-semibold text-violet-900">Your saved files</h2>
        {(saved ?? []).length === 0 && <p className="text-sm text-slate-600">Files you save while ordering appear here.</p>}
        {(saved ?? []).map(s => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-100 p-3 text-sm">
            <span>{s.original_name} ({s.page_count} page{s.page_count === 1 ? "" : "s"})</span>
            <ConfirmForm action={deleteMySavedFile} id={s.id} label="Delete"
              message="Delete this saved file? Orders already placed with it are not affected." />
          </div>
        ))}
      </section>

      <Link href="/my-orders" className="block rounded-xl border-2 border-violet-700 p-4 text-center font-semibold text-violet-700">My orders</Link>
    </main>
  );
}
