import { getShop } from "@/lib/shop";
import { currentUser } from "@/lib/student";
import { supabaseAdmin } from "@/lib/supabase-admin";
import OrderForm from "../order-form";
import { addEmail } from "../account/actions";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The order form. Options picked on the dashboard arrive here already ticked.
export default async function NewOrder({ searchParams }: { searchParams: Promise<{ pick?: string | string[]; error?: string }> }) {
  const { pick, error } = await searchParams;
  const raw = Array.isArray(pick) ? pick.join(",") : (pick ?? "");
  const pickIds = raw.split(",").filter(id => UUID.test(id));
  const { open, rate: shopRate } = await getShop();
  const user = await currentUser();
  if (!user) {
    return <main className="mx-auto max-w-md p-5"><p className="rounded-xl bg-violet-100 p-5">Log in to place an order.</p></main>;
  }
  const db = supabaseAdmin();
  const { data: me } = await db.from("students")
    .select("full_name, class_name, roll_number, custom_rate, email, blocked_at")
    .eq("auth_user_id", user.id).maybeSingle();
  if (me?.blocked_at) return <main className="mx-auto max-w-md p-5"><p className="rounded-xl bg-red-100 p-5 text-red-800">This account has been blocked.</p></main>;
  if (!me?.email) {
    return (
      <main className="mx-auto max-w-md p-5">
        <form action={addEmail} className="space-y-3 rounded-xl bg-violet-100 p-5 text-violet-900">
          <p>Add your email to continue.</p>
          <label className="block">Email<input name="email" type="email" required maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3" /></label>
          <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Save email</button>
        </form>
      </main>
    );
  }
  const custom = me.custom_rate != null;
  const rate = custom ? Number(me.custom_rate) : shopRate;
  const { data: settings } = await db.from("settings").select("upi_id, upi_name").eq("id", 1).single();
  const upi = settings?.upi_id ? { id: settings.upi_id, name: settings.upi_name ?? "Print Shop" } : undefined;

  return (
    <main className="mx-auto max-w-md p-5">
      <a href="/" className="text-sm text-violet-700 underline">← Back to home</a>
      <h1 className="mt-2 text-3xl font-bold text-violet-900">Place an order</h1>
      <p className="mt-1 mb-6 text-slate-600">₹{rate} per sheet{custom ? " (your price)" : ""}.</p>
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
      {!open ? (
        <p className="rounded-xl bg-violet-100 p-5 text-violet-900">Orders are closed right now. Please come back when ordering reopens.</p>
      ) : (
        <OrderForm rate={rate} upi={upi} customRate={custom ? rate : undefined} pickIds={pickIds}
          me={{ name: me.full_name, className: me.class_name, roll: me.roll_number }} />
      )}
    </main>
  );
}
