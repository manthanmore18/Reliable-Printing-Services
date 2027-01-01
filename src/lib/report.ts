import "server-only";
import ExcelJS from "exceljs";
import { supabaseAdmin } from "./supabase-admin";

// The daily Excel report for one order date (IST). Exactly three columns.
export async function buildReport(date: string): Promise<Buffer> {
  const db = supabaseAdmin();
  const { data: orders, error } = await db.from("orders")
    .select("id, description, estimated_price, final_price, students(full_name)")
    .eq("order_date", date).neq("status", "cancelled").order("created_at");
  if (error) throw error;
  const ids = (orders ?? []).map(o => o.id);
  const items = ids.length
    ? ((await db.from("order_print_options").select("order_id, subject_snapshot, title_snapshot, copies").in("order_id", ids)).data ?? [])
    : [];
  const files = ids.length
    ? ((await db.from("order_files").select("order_id, original_name").in("order_id", ids)).data ?? [])
    : [];

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Orders");
  ws.columns = [
    { header: "Student name", key: "name", width: 28 },
    { header: "What print they want", key: "what", width: 60 },
    { header: "Price", key: "price", width: 14, style: { numFmt: '"₹"#,##0.00' } },
  ];
  ws.getRow(1).font = { bold: true };

  for (const o of orders ?? []) {
    const st: unknown = o.students;
    const s = (Array.isArray(st) ? st[0] : st) as { full_name: string } | undefined;
    const parts: string[] = [];
    if (o.description) parts.push(o.description);
    for (const i of items.filter(x => x.order_id === o.id)) parts.push(`${i.subject_snapshot}: ${i.title_snapshot} × ${i.copies}`);
    for (const f of files.filter(x => x.order_id === o.id)) parts.push(`Uploaded file: ${f.original_name}`);
    ws.addRow({ name: s?.full_name ?? "", what: parts.join("; "), price: Number(o.final_price ?? o.estimated_price) });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
