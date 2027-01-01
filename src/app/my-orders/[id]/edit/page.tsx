import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getShop } from "@/lib/shop";
import { saveMyOrder } from "../../actions";

const box = "mt-1 w-full rounded-lg border border-slate-300 p-3";

export default async function EditOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) redirect("/account");
  const db = supabaseAdmin();
  const { data: st } = await db.from("students").select("id").eq("auth_user_id", user.id).maybeSingle();
  const order = st ? (await db.from("orders").select("*").eq("id", id).eq("student_id", st.id).maybeSingle()).data : null;
  if (!order || order.status !== "pending") notFound();
  const { open, rate } = await getShop();
  if (!open) redirect("/my-orders?error=" + encodeURIComponent("Orders are closed, so this order can't be changed now."));
  const { count: fileCount } = await db.from("order_files").select("id", { count: "exact", head: true }).eq("order_id", id);
  const { data: lines } = await db.from("order_print_options").select("id, title_snapshot, subject_snapshot, copies").eq("order_id", id);

  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Edit order</h1>
      <form action={saveMyOrder} className="space-y-4">
        <input type="hidden" name="id" value={id} />
        <label className="block">What should we print?
          <textarea name="description" rows={3} maxLength={1000} defaultValue={order.description} className={box} /></label>
        {fileCount ? (
          <p className="text-sm text-slate-600">
            Your uploaded files can&apos;t be changed here. To change files, delete this order and place a new one.
          </p>
        ) : (
          <label className="block">Sheets per copy
            <input type="number" name="sheets" min={0} max={5000} defaultValue={order.sheets} className={box} /></label>
        )}
        <label className="block">Copies
          <input type="number" name="copies" min={1} max={100} required defaultValue={order.copies} className={box} /></label>
        {(lines ?? []).length > 0 && (
          <fieldset className="space-y-3">
            <legend className="font-semibold">Class prints (copies)</legend>
            {(lines ?? []).map(l => (
              <label key={l.id} className="block text-sm">{l.subject_snapshot}: {l.title_snapshot}
                <input type="number" name={`opt_${l.id}`} min={1} max={100} required defaultValue={l.copies} className={box} />
              </label>
            ))}
          </fieldset>
        )}
        <label className="block">How will you pay?
          <select name="payment" defaultValue={order.payment_preference} className={box}>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
          </select></label>
        <p className="text-sm text-slate-600">Rate for this order: ₹{order.rate} per sheet. Class print prices stay the same.</p>
        <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Save changes</button>
      </form>
    </main>
  );
}
