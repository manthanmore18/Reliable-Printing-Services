"use client";
import { useRef, useState } from "react";

type F = { id: string; original_name: string; page_count: number; url: string };

// Admin printing. The browser's own print dialog does the printing, so you choose the printer,
// sides and copies there. Nothing is sent to a printer without you pressing Open print dialog.
export default function PrintPanel({ orderId, files }: { orderId: string; files: F[] }) {
  const [picked, setPicked] = useState<string[]>(files.map(f => f.id));
  const [range, setRange] = useState("");
  const [landscape, setLandscape] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);

  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  async function prepare() {
    if (!picked.length) { setMsg("Tick at least one file."); return; }
    setBusy(true); setMsg("");
    const res = await fetch("/api/admin/print", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, fileIds: picked, range, landscape }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setMsg(d.error ?? "Could not prepare the print.");
      setBusy(false);
      return;
    }
    setPdfUrl(URL.createObjectURL(await res.blob()));
    setMsg("Ready. Check the preview, then press Open print dialog.");
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <section className="space-y-2 rounded-xl border border-violet-100 p-4 shadow-sm">
        <h2 className="font-semibold">Files on this order</h2>
        {files.length === 0 && <p className="text-sm text-slate-600">No files. Class prints are printed from their own PDFs on the Class Print Options page.</p>}
        {files.map(f => (
          <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={picked.includes(f.id)} onChange={() => toggle(f.id)} />
              {f.original_name} ({f.page_count} page{f.page_count === 1 ? "" : "s"})
            </label>
            <a href={f.url} target="_blank" className="text-violet-700 underline">Preview</a>
          </div>
        ))}
      </section>

      <section className="grid gap-3 rounded-xl border border-violet-100 p-4 shadow-sm sm:grid-cols-3">
        <label className="text-sm">Pages (blank = all)
          <input value={range} onChange={e => setRange(e.target.value)} placeholder="e.g. 1-3,5" className="mt-1 w-full rounded-lg border border-slate-300 p-2" /></label>
        <label className="text-sm">Orientation
          <select value={landscape ? "landscape" : "portrait"} onChange={e => setLandscape(e.target.value === "landscape")}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2">
            <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
          </select></label>
        <div className="text-sm text-slate-600 sm:col-span-3">
          Paper is A4. Choose the printer, single or double sided, and the number of copies in the print dialog.
        </div>
        <div className="sm:col-span-3">
          <button onClick={prepare} disabled={busy}
            className="rounded-xl bg-violet-700 px-5 py-2.5 font-semibold text-white disabled:opacity-50">
            {busy ? "Preparing…" : "Prepare print"}
          </button>
        </div>
      </section>

      {msg && <p className="text-sm text-violet-900">{msg}</p>}

      {pdfUrl && (
        <section className="space-y-3">
          <button onClick={() => frame.current?.contentWindow?.print()}
            className="rounded-xl border-2 border-violet-700 px-5 py-2.5 font-semibold text-violet-700">
            Open print dialog
          </button>
          <iframe ref={frame} src={pdfUrl} title="Print preview" className="h-[70vh] w-full rounded-xl border border-violet-100" />
        </section>
      )}
    </div>
  );
}
