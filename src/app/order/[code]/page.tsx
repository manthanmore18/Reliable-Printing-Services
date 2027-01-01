import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { upiLink } from "@/lib/upi";

const money = (n: number) => Math.round(n * 100) / 100;

export default async function Order({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const db = supabaseAdmin();
  // Only non-personal fields are selected.
  const { data } = await db.from("orders")
    .select("id, public_code, status, estimated_price, final_price")
    .eq("public_code", code.toUpperCase()).maybeSingle();
  if (!data) notFound();

  const { data: items } = await db.from("order_print_options")
    .select("subject_snapshot, title_snapshot, copies").eq("order_id", data.id);
  const { data: pays } = await db.from("payments").select("amount").eq("order_id", data.id);
  const { data: settings } = await db.from("settings").select("upi_id, upi_name").eq("id", 1).single();

  const price = money(Number(data.final_price ?? data.estimated_price));
  const paid = money((pays ?? []).reduce((t, p) => t + Number(p.amount), 0));
  const due = money(Math.max(price - paid, 0));

  // The QR carries the amount still owed. It disappears once the shop has recorded full payment.
  let qr = "";
  if (settings?.upi_id && due > 0) {
    qr = await QRCode.toDataURL(
      upiLink(settings.upi_id, settings.upi_name ?? "Print Shop", due, data.public_code),
      { margin: 2, width: 260 },
    );
  }

  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="text-2xl font-bold text-violet-900">Order received</h1>
      <p className="mt-4">Status: {data.status}</p>
      <p>{data.final_price === null ? "Estimated" : "Final"} price: ₹{price}</p>
      {data.final_price === null && <p className="text-slate-600">The shop may confirm a different final price.</p>}
      {items && items.length > 0 && (
        <div className="mt-4">
          <p className="font-semibold">Class prints</p>
          <ul className="mt-1 list-disc pl-5">
            {items.map((i, n) => <li key={n}>{i.subject_snapshot}: {i.title_snapshot} × {i.copies}</li>)}
          </ul>
        </div>
      )}

      {due > 0 && qr && (
        <div className="mt-6 rounded-xl border border-violet-100 p-4 text-center shadow-sm">
          <p className="font-semibold">Pay ₹{due} with UPI</p>
          <img src={qr} alt={`UPI QR code to pay ₹${due}`} width={260} height={260} className="mx-auto my-3" />
          <a href={upiLink(settings!.upi_id, settings!.upi_name ?? "Print Shop", due, data.public_code)}
            className="my-3 block rounded-lg bg-violet-700 p-3 font-semibold text-white">Pay ₹{due} with your UPI app</a>
          <p className="text-xs text-slate-500">The button works on phones. On a computer, scan the QR code.</p>
          <p className="text-sm text-slate-600">Scan with any UPI app. The amount and the order ID are filled in for you.</p>
          <p className="mt-2 text-xs text-slate-500">Payments are confirmed by the shop, so it may take a while to show as paid.</p>
        </div>
      )}
      {due > 0 && !qr && <p className="mt-6 text-slate-600">Amount due: ₹{due}. Pay the shop in cash or by UPI.</p>}
      {due === 0 && paid > 0 && <p className="mt-6 font-semibold text-green-700">Paid in full. Thank you.</p>}
      <a href="/" className="mt-8 block rounded-lg bg-violet-700 p-3 text-center font-semibold text-white">Go to home page (new order)</a>
    </main>
  );
}
