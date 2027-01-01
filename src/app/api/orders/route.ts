import { SPIRAL_PRICE } from "@/lib/spiral";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getShop } from "@/lib/shop";
import { countPages, toSheets, MAX_FILES } from "@/lib/files";
import { matchesClass, classKey } from "@/lib/classes";
import { authClient } from "@/lib/auth";
import { findStudent, studentDues, DUES_LIMIT } from "@/lib/students";

const fail = (error: string, status = 400) => Response.json({ error }, { status });
const clean = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = (n: number) => Math.round(n * 100) / 100;
const typeFor = (ext: string) => (ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg");

async function handle(req: Request) {
  // Login is required for every order.
  const who = (await (await authClient()).auth.getUser()).data.user;
  if (!who) return fail("Please log in to place an order.", 401);

  const b = await req.json().catch(() => null);
  if (!b) return fail("Invalid request.");
  const name = clean(b.name), cls = clean(b.className).toUpperCase(), roll = clean(b.roll).toUpperCase();
  const description = clean(b.description), copies = Number(b.copies), typed = Number(b.sheets);
  const files: { path: string; name: string; save?: boolean }[] = Array.isArray(b.files) ? b.files : [];
  const savedIds: string[] = Array.isArray(b.savedIds) ? b.savedIds.map(String) : [];
  const picks: { id: string; copies: number }[] = Array.isArray(b.options) ? b.options : [];

  if (name.length < 2 || name.length > 80) return fail("Enter your full name.");
  if (!cls || cls.length > 20 || !roll || roll.length > 20) return fail("Enter your class and roll number.");
  if (description.length > 1000) return fail("Instructions are too long (up to 1000 characters).");
  if (!Number.isInteger(copies) || copies < 1 || copies > 100) return fail("Copies must be 1 to 100.");
  if (b.payment !== "cash" && b.payment !== "upi") return fail("Choose cash or UPI.");
  if (files.length + savedIds.length > MAX_FILES) return fail("Up to 5 files in one order.");
  if (savedIds.some(id => !UUID.test(id)) || new Set(savedIds).size !== savedIds.length) return fail("Invalid saved file selection.");
  if (picks.length > 30) return fail("Too many class prints in one order.");
  const hasFiles = files.length + savedIds.length > 0;
  if (!hasFiles && !picks.length && !description)
    return fail("Upload a file, choose a class print, or describe what to print.");
  const typedOk = Number.isInteger(typed) && typed >= 1 && typed <= 5000;
  if (!hasFiles && !picks.length && !typedOk) return fail("Sheets must be 1 to 5000.");

  const shop = await getShop();
  if (!shop.open) return fail("Orders are closed right now.", 403);
  const db = supabaseAdmin();

  // The order goes to the student on this account. The class and roll must match the account.
  const mine = await db.from("students").select("id, class_name, roll_number, email, blocked_at").eq("auth_user_id", who.id).maybeSingle();
  let studentId: string;
  if (mine.data) {
    if (mine.data.blocked_at) return fail("This account has been blocked. Please contact the shop.", 403);
    if (!mine.data.email) return fail("Please add your email in your account before ordering.", 403);
    if (classKey(mine.data.class_name) !== classKey(cls) || classKey(mine.data.roll_number) !== classKey(roll))
      return fail(`Your account is for ${mine.data.class_name}, roll ${mine.data.roll_number}. Please order with those details.`, 403);
    studentId = mine.data.id;
  } else {
    const existing = await findStudent(db, cls, roll);
    if (existing?.auth_user_id) return fail("This roll number belongs to another account.", 403);
    if (existing) {
      await db.from("students").update({ auth_user_id: who.id }).eq("id", existing.id);
      studentId = existing.id;
    } else {
      const ins = await db.from("students").insert({ full_name: name, class_name: cls, roll_number: roll, auth_user_id: who.id }).select("id").single();
      if (ins.error || !ins.data) return fail("Could not save your order. Try again.", 500);
      studentId = ins.data.id;
    }
  }

  // Unpaid dues block new orders.
  const dues = await studentDues(db, studentId);
  if (dues > DUES_LIMIT)
    return fail("You have unpaid dues from earlier orders. Please clear them with the shop before placing a new order.", 403);

  // Read every uploaded file back and count pages here, never trusting the browser.
  const rows: { storage_path: string; original_name: string; mime_type: string; size_bytes: number; page_count: number; keep: boolean }[] = [];
  const folder = crypto.randomUUID();
  for (const f of files) {
    const path = String(f?.path);
    const ext = path.match(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png)$/)?.[1];
    if (!ext) return fail("Invalid file.");
    const type = typeFor(ext);
    const file = await db.storage.from("order-files").download(path);
    if (file.error) return fail("A file did not upload. Try again.");
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    const pages = await countPages(bytes, type).catch(() => 0);
    if (!pages) return fail(`${clean(f.name)} is damaged, password protected or the wrong type.`);
    rows.push({ storage_path: path, original_name: clean(f.name).slice(0, 200), mime_type: type, size_bytes: bytes.length, page_count: pages, keep: f.save === true });
  }

  // Files the student chose from their saved files. Each gets its own copy for this order.
  const savedRows: typeof rows = [];
  if (savedIds.length) {
    const { data: saved } = await db.from("saved_files")
      .select("id, storage_path, original_name, mime_type, size_bytes, page_count").eq("student_id", studentId).in("id", savedIds);
    if (!saved || saved.length !== savedIds.length) return fail("One of your saved files is no longer available. Refresh and try again.", 409);
    for (const s of saved) {
      const ext = s.storage_path.split(".").pop();
      const newPath = `${folder}/${crypto.randomUUID()}.${ext}`;
      const copied = await db.storage.from("order-files").copy(s.storage_path, newPath);
      if (copied.error) return fail("A saved file could not be used. Try again.", 500);
      savedRows.push({ storage_path: newPath, original_name: s.original_name, mime_type: s.mime_type, size_bytes: s.size_bytes, page_count: s.page_count, keep: false });
    }
  }
  const allRows = [...rows, ...savedRows];

  // Typed sheets count only for written instructions, or when no class print is chosen.
  // This stops a class print order from being charged for the default 1 sheet.
  const written = !picks.length || description.length > 0;
  const extra = allRows.length ? toSheets(allRows.map(x => x.page_count), false) : typedOk && written ? typed : 0;
  if (extra > 5000) return fail("That is more than 5000 sheets.");

  // A student with a custom price pays sheets × their price for class prints too.
  const { data: pricing } = await db.from("students").select("custom_rate").eq("id", studentId).single();
  const rate = pricing?.custom_rate != null ? Number(pricing.custom_rate) : shop.rate;
  const customRate = pricing?.custom_rate != null ? Number(pricing.custom_rate) : null;

  // Class prints: every selection must exist, be active, be open, and be for this class.
  const optionRows: { id: string; subject: string; title: string; sheets: number; unit_price: string; copies: number }[] = [];
  if (picks.length) {
    const ids = picks.map(p => String(p?.id));
    if (!ids.every(id => UUID.test(id)) || new Set(ids).size !== ids.length) return fail("Invalid class print selection.");
    if (picks.some(p => !Number.isInteger(Number(p.copies)) || Number(p.copies) < 1 || Number(p.copies) > 100))
      return fail("Copies for each class print must be 1 to 100.");
    const { data, error } = await db.from("class_print_options")
      .select("id, subject, title, sheets, unit_price, audience, is_active, closes_at").in("id", ids);
    const now = Date.now();
    const live = (data ?? []).filter(o => o.is_active && matchesClass(cls, o.audience) && (!o.closes_at || new Date(o.closes_at).getTime() > now));
    if (error || live.length !== ids.length)
      return fail("One of the selected class prints is no longer available. Refresh the page and try again.", 409);
    for (const p of picks) {
      const o = live.find(x => x.id === String(p.id))!;
      optionRows.push({ id: o.id, subject: o.subject, title: o.title, sheets: o.sheets, unit_price: customRate != null ? String(money(o.sheets * customRate)) : o.unit_price, copies: Number(p.copies) });
    }
  }
  const optionTotal = money(optionRows.reduce((s, o) => s + Number(o.unit_price) * o.copies, 0));

  const spiral = Number(b.spiral) || 0;
  if (!Number.isInteger(spiral) || spiral < 0 || spiral > 100) return fail("Spiral bindings must be 0 to 100.");
  const estimate = money(extra * copies * rate + optionTotal + spiral * SPIRAL_PRICE);

  const order = await db.from("orders").insert({
    student_id: studentId, description, copies, sheets: extra, rate,
    estimated_price: estimate, duplex: false, spiral_count: spiral, payment_preference: b.payment,
  }).select("id, public_code").single();
  if (order.error) return fail("Could not save your order. Try again.", 500);

  const orderId = order.data.id;
  const undo = async (msg: string) => {
    await db.from("orders").delete().eq("id", orderId); // cascades to any saved children
    return fail(msg, 500);
  };
  if (allRows.length) {
    const saved = await db.from("order_files").insert(allRows.map(({ keep: _keep, ...x }) => ({ ...x, order_id: orderId })));
    if (saved.error) return undo("Could not save your files. Try again.");
  }
  // Files marked "save for future use" get a separate copy, kept until you delete it.
  for (const r of rows.filter(x => x.keep)) {
    const ext = r.storage_path.split(".").pop();
    const keepPath = `saved/${studentId}/${crypto.randomUUID()}.${ext}`;
    const copied = await db.storage.from("order-files").copy(r.storage_path, keepPath);
    if (!copied.error) {
      await db.from("saved_files").insert({
        student_id: studentId, storage_path: keepPath, original_name: r.original_name,
        mime_type: r.mime_type, size_bytes: r.size_bytes, page_count: r.page_count,
      });
    } else {
      console.error("Could not keep file:", copied.error);
    }
  }
  if (optionRows.length) {
    const saved = await db.from("order_print_options").insert(optionRows.map(o => ({
      order_id: orderId, option_id: o.id, subject_snapshot: o.subject, title_snapshot: o.title,
      copies: o.copies, sheets_snapshot: o.sheets, unit_price_snapshot: o.unit_price,
    })));
    if (saved.error) return undo("Could not save your class prints. Try again.");
  }
  if (optionRows.length) {
    // Tells the admin about this order. A failure here must not fail the student's order.
    const note = await db.from("admin_notifications").insert({
      order_id: orderId, type: "new_order",
      message: `New class print order ${order.data.public_code} from ${name} (${roll})`,
    });
    if (note.error) console.error("Notification not saved:", note.error);
  }
  void folder;
  return Response.json({ code: order.data.public_code });
}

export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (err) {
    console.error("Order request failed:", err);
    return fail("Something went wrong while placing your order. Check My orders before trying again.", 500);
  }
}
