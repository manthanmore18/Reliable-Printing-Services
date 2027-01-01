"use client";
import { SPIRAL_PRICE } from "@/lib/spiral";
import Stepper from "@/components/stepper";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import { countPages, toSheets, MAX_FILES, MAX_BYTES, TYPES } from "@/lib/files";
import { upiLink } from "@/lib/upi";

export type ClassOption = {
  id: string; subject: string; title: string; description: string;
  sheets: number; unit_price: string; default_copies: number;
};
export type Me = { name: string; className: string; roll: string };
type Picked = { file: File; pages: number; save: boolean };
type Saved = { id: string; original_name: string; page_count: number };

const box = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 focus:outline-2 focus:outline-violet-600";
const money = (n: number) => Math.round(n * 100) / 100;

export default function OrderForm({ rate, me, upi, customRate, pickIds }: { rate: number; me?: Me; upi?: { id: string; name: string }; customRate?: number; pickIds?: string[] }) {
  const router = useRouter();
  const loggedIn = !!me;
  const [cls, setCls] = useState(me?.className ?? "");
  const [options, setOptions] = useState<ClassOption[]>([]);
  const [copies, setCopies] = useState(1);
  const [sheets, setSheets] = useState(1);
  const [desc, setDesc] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Picked[]>([]);
  const duplex = false; // double-sided printing is not offered
  const [reading, setReading] = useState(false);
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [pay, setPay] = useState("cash");
  const [spiral, setSpiral] = useState(0);
  const [qr, setQr] = useState("");
  const [saved, setSaved] = useState<Saved[]>([]);
  const [savedPick, setSavedPick] = useState<string[]>([]);
  const [done, setDone] = useState("");

  // The student's saved files, for reuse.
  useEffect(() => {
    if (!loggedIn) return;
    fetch("/api/saved-files").then(r => (r.ok ? r.json() : { files: [] })).then(d => setSaved(d.files ?? []));
  }, [loggedIn]);

  // Class prints for the class typed in, after a short pause.
  useEffect(() => {
    setChosen({});
    const k = cls.trim();
    if (!k) { setOptions([]); return; }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/options?class=${encodeURIComponent(k)}`);
      const d = await res.json();
      setOptions(res.ok ? d.options : []);
      // Options chosen on the dashboard start ticked.
      if (res.ok && pickIds?.length)
        setChosen(Object.fromEntries(d.options.filter((x: ClassOption) => pickIds.includes(x.id)).map((x: ClassOption) => [x.id, 1])));
    }, 400);
    return () => clearTimeout(t);
  }, [cls]);

  const byId = Object.fromEntries(options.map(o => [o.id, o]));
  // Price per copy of a class print: the student's custom price if they have one, else the option's price.
  function unitPrice(o: ClassOption) {
    return customRate != null ? money(o.sheets * customRate) : Number(o.unit_price);
  }
  const picks = Object.keys(chosen);
  const optionTotal = picks.reduce((s, id) => s + (byId[id] ? unitPrice(byId[id]) : 0) * chosen[id], 0);
  const pageList = [
    ...picked.map(p => p.pages),
    ...saved.filter(s => savedPick.includes(s.id)).map(s => s.page_count),
  ];
  // Typed sheets count only for written instructions, or when no class print is chosen.
  const written = desc.trim().length > 0 || picks.length === 0;
  const orderSheets = pageList.length ? toSheets(pageList, duplex) : written ? sheets || 0 : 0;
  const total = money(orderSheets * copies * rate + optionTotal + (spiral || 0) * SPIRAL_PRICE);
  const groups = options.reduce<Record<string, ClassOption[]>>((g, o) => {
    (g[o.subject] ??= []).push(o);
    return g;
  }, {});

  // The UPI QR shows below the UPI option, for the estimated total.
  useEffect(() => {
    if (pay !== "upi" || !upi || total <= 0) { setQr(""); return; }
    QRCode.toDataURL(upiLink(upi.id, upi.name, total, "Print order"), { margin: 2, width: 220 })
      .then(setQr).catch(() => setQr(""));
  }, [pay, total, upi?.id, upi?.name]);

  function toggle(o: ClassOption) {
    setChosen(c => {
      const next = { ...c };
      if (o.id in next) delete next[o.id]; else next[o.id] = 1;
      return next;
    });
  }

  function setOptCopies(id: string, n: number) {
    setChosen(c => ({ ...c, [id]: n }));
  }

  async function pick(list: File[]) {
    setError(""); setPicked([]); setReading(true);
    try {
      if (list.length > MAX_FILES || list.some(x => !TYPES[x.type] || x.size > MAX_BYTES)) throw new Error();
      const out: Picked[] = [];
      for (const file of list) {
        out.push({ file, pages: await countPages(new Uint8Array(await file.arrayBuffer()), file.type), save: false });
      }
      setPicked(out);
    } catch {
      setError("Choose up to 5 PDF, JPG or PNG files (20 MB each, no password).");
    }
    setReading(false);
  }

  async function upload() {
    if (!picked.length) return [];
    const res = await fetch("/api/uploads", { method: "POST", body: JSON.stringify({ files: picked.map(p => ({ type: p.file.type, size: p.file.size })) }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    const bucket = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!).storage.from("order-files");
    return Promise.all(picked.map(async (p, i) => {
      const { path, token } = data.links[i];
      const up = await bucket.uploadToSignedUrl(path, token, p.file, { contentType: p.file.type });
      if (up.error) throw new Error("A file did not upload. Try again.");
      return { path, name: p.file.name, save: p.save };
    }));
  }

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    const f = new FormData(e.currentTarget);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const files = await upload();
      const res = await fetch("/api/orders", {
        method: "POST",
        signal: ctrl.signal,
        body: JSON.stringify({
          ...Object.fromEntries(f), description: desc, duplex, copies, sheets, spiral, files, savedIds: savedPick,
          options: picks.map(id => ({ id, copies: chosen[id] })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      clearTimeout(timer);
      if (res.ok && data.code) {
        setDone(data.code);
        window.location.href = `/order/${data.code}`; // full page change, so the confirmation always loads
        return;
      }
      setError(data.error ?? "Could not place the order. Try again.");
    } catch (err) {
      setError(err instanceof DOMException && err.name === "AbortError"
        ? "The shop is taking too long. Your order may already be placed: check My orders before trying again."
        : err instanceof Error ? err.message : "Could not reach the shop. Try again.");
    }
    clearTimeout(timer);
    setBusy(false);
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <div className={me ? "hidden" : "space-y-4"}>
        <label className="block">Full name<input name="name" required={!me} maxLength={80} defaultValue={me?.name} readOnly={!!me} className={box} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label>Class<input name="className" required={!me} maxLength={20} placeholder="FY IT B2" value={cls} readOnly={!!me} onChange={e => setCls(e.target.value)} className={box} /></label>
          <label>Roll number<input name="roll" required={!me} maxLength={20} defaultValue={me?.roll} readOnly={!!me} className={box} /></label>
        </div>
      </div>

      {options.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-violet-900">Available Class Prints</h2>
          {Object.entries(groups).map(([subject, items]) => (
            <div key={subject} className="space-y-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{subject}</h3>
              {items.map(o => (
                <div key={o.id} className="rounded-xl border border-violet-100 bg-white p-3 shadow-sm">
                  <label className="flex items-start gap-3">
                    <input type="checkbox" className="mt-1 h-5 w-5" checked={o.id in chosen} onChange={() => toggle(o)} />
                    <span>
                      <span className="font-semibold">{o.title}</span>
                      {o.description && <span className="block text-sm text-slate-600">{o.description}</span>}
                      <span className="block text-sm">{o.sheets} sheets · ₹{unitPrice(o).toFixed(2)} per copy{customRate != null ? " (your price)" : ""}</span>
                    </span>
                  </label>
                  {o.id in chosen && (
                    <div className="mt-2 flex items-center gap-2 text-sm">Copies
                      <Stepper max={100} value={chosen[o.id]} onChange={n => setOptCopies(o.id, n)} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      <label className="block">Files (optional)
        <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={e => pick([...(e.target.files ?? [])])} className={box} /></label>
      {reading && <p>Counting pages…</p>}
      {picked.map((p, i) => (
        <label key={i} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{p.file.name}: {p.pages} page(s)</span>
          <span className="flex items-center gap-1">
            <input type="checkbox" checked={p.save}
              onChange={() => setPicked(list => list.map((x, j) => (j === i ? { ...x, save: !x.save } : x)))} />
            Save for future use
          </span>
        </label>
      ))}

      {saved.length > 0 && (
        <fieldset className="space-y-1 rounded-xl border border-violet-100 p-3">
          <legend className="px-1 text-sm font-semibold">Your saved files</legend>
          {saved.map(s => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={savedPick.includes(s.id)}
                onChange={() => setSavedPick(l => (l.includes(s.id) ? l.filter(x => x !== s.id) : [...l, s.id]))} />
              {s.original_name} ({s.page_count} page{s.page_count === 1 ? "" : "s"})
            </label>
          ))}
        </fieldset>
      )}

      <label className="block">Enter what print you want
        <textarea name="description" rows={3} maxLength={1000} value={desc} onChange={e => setDesc(e.target.value)}
          required={!picked.length && !picks.length && !savedPick.length} className={box} /></label>

      {!picked.length && !savedPick.length && (
        <div className="block text-sm">Sheets per copy
          <Stepper max={5000} value={sheets} onChange={setSheets} /></div>
      )}
      <div className="block text-sm">Copies (of your files and written print)
        <Stepper max={100} value={copies} onChange={setCopies} /></div>

      <div className="text-sm">Spiral binding (number of books, ₹{SPIRAL_PRICE} each)
        <Stepper min={0} max={100} value={spiral} onChange={setSpiral} /></div>

      <label className="block">How will you pay?
        <select name="payment" value={pay} onChange={e => setPay(e.target.value)} className={box}><option value="cash">Cash</option><option value="upi">UPI</option></select></label>
      {pay === "upi" && qr && (
        <div className="rounded-xl border border-violet-100 p-3 text-center">
          <p className="text-sm font-semibold">Pay ₹{total} with UPI</p>
          <img src={qr} alt={`UPI QR to pay ₹${total}`} width={220} height={220} className="mx-auto my-2" />
          <p className="text-xs text-slate-600">Pay after you place the order. The shop confirms the payment.</p>
        </div>
      )}

      <div className="rounded-xl border-2 border-dashed border-violet-300 bg-violet-50 p-4 text-violet-900">
        {picks.map(id => (
          <div key={id} className="text-sm">{byId[id].title} × {chosen[id]} = ₹{money(unitPrice(byId[id]) * chosen[id]).toFixed(2)}</div>
        ))}
        {orderSheets > 0 && <div className="text-sm">{orderSheets} sheets × {copies} copies × ₹{rate}</div>}
        {spiral > 0 && <div className="text-sm">Spiral binding {spiral} × ₹{SPIRAL_PRICE}</div>}
        <div className="text-3xl font-bold">₹{total}</div>
        <p className="text-sm">Estimate. The shop may confirm a different final price.</p>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy || reading} className="w-full rounded-lg bg-violet-700 p-4 font-semibold text-white disabled:opacity-50">
        {busy ? (done ? "Opening your order…" : "Placing order…") : "Place order"}
      </button>
    </form>
  );
}
