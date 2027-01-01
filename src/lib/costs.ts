import "server-only";
import { supabaseAdmin } from "./supabase-admin";
import { istToday } from "./daily-report";

export const SHEETS_PER_REAM = 500;
const PRINTED = new Set(["printing", "ready", "completed"]); // paper leaves stock once printing starts
const money = (n: number) => Math.round(n * 100) / 100;
const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((t, r) => t + Number(f(r) ?? 0), 0);

// Paper and toner costs, stock left, and the day's earnings and profit. Everything is worked out from the records.
export async function getCosts() {
  const db = supabaseAdmin();
  const today = istToday();
  const [paperQ, tonerQ, ordersQ, linesQ, settingsQ] = await Promise.all([
    db.from("paper_purchases").select("bought_on, reams, total_cost"),
    db.from("toner_refills").select("refilled_on, amount, yield_sheets"),
    db.from("orders").select("id, order_date, status, copies, sheets, estimated_price, final_price").neq("status", "cancelled"),
    db.from("order_print_options").select("order_id, sheets_snapshot, copies"),
    db.from("settings").select("rate").eq("id", 1).single(),
  ]);
  const paper = paperQ.data ?? [];
  const toner = (tonerQ.data ?? []).sort((a, b) => (a.refilled_on < b.refilled_on ? -1 : 1));
  const orders = ordersQ.data ?? [];
  const lines = linesQ.data ?? [];

  // Paper
  const reams = sum(paper, p => p.reams);
  const paperCost = sum(paper, p => p.total_cost);
  const paperSheets = reams * SHEETS_PER_REAM;
  const paperPerSheet = paperSheets ? paperCost / paperSheets : 0;

  // Toner: cost per sheet is the average over every refill
  const tonerSpent = sum(toner, t => t.amount);
  const tonerYield = sum(toner, t => t.yield_sheets);
  const tonerPerSheet = tonerYield ? tonerSpent / tonerYield : 0;
  const lastRefill = toner.length ? toner[toner.length - 1] : null;

  // Sheets per order: files and written prints, plus class prints
  const perOrder = new Map<string, number>();
  for (const o of orders) perOrder.set(o.id, Number(o.sheets) * Number(o.copies));
  for (const l of lines) perOrder.set(l.order_id, (perOrder.get(l.order_id) ?? 0) + Number(l.sheets_snapshot) * Number(l.copies));

  let printedTotal = 0, printedSinceRefill = 0, todaySheets = 0, todayEarned = 0;
  for (const o of orders) {
    const s = perOrder.get(o.id) ?? 0;
    if (PRINTED.has(o.status)) {
      printedTotal += s;
      if (!lastRefill || o.order_date >= lastRefill.refilled_on) printedSinceRefill += s;
    }
    if (o.order_date === today) {
      todaySheets += s;
      todayEarned += Number(o.final_price ?? o.estimated_price);
    }
  }

  const costPerSheet = paperPerSheet + tonerPerSheet;
  const todayPaper = sum(paper.filter(p => p.bought_on === today), p => p.total_cost);
  const todayToner = sum(toner.filter(t => t.refilled_on === today), t => t.amount);
  const todayCost = todaySheets * costPerSheet;
  const stockSheets = paperSheets - printedTotal;

  return {
    shopRate: Number(settingsQ.data?.rate ?? 2),
    reams, paperCost: money(paperCost), paperSheets, paperPerSheet: money(paperPerSheet),
    stockSheets, printedTotal, lowStock: stockSheets < SHEETS_PER_REAM,
    tonerSpent: money(tonerSpent), tonerPerSheet: money(tonerPerSheet),
    lastRefill, printedSinceRefill,
    tonerMayBeEmpty: !!lastRefill && printedSinceRefill >= 0.8 * lastRefill.yield_sheets,
    costPerSheet: money(costPerSheet),
    today: {
      date: today, sheets: todaySheets, earned: money(todayEarned),
      paidPaper: money(todayPaper), paidToner: money(todayToner), spent: money(todayPaper + todayToner),
      cost: money(todayCost), profit: money(todayEarned - todayCost),
      salePerSheet: todaySheets ? money(todayEarned / todaySheets) : 0,
    },
    recentPurchases: paper.length, recentRefills: toner.length,
  };
}
