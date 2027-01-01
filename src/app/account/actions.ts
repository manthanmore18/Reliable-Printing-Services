"use server";
import { redirect } from "next/navigation";
import { authClient } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { classKey } from "@/lib/classes";
import { hashAnswer, checkAnswer } from "@/lib/security";
import { findStudent } from "@/lib/students";

const MAX_WRONG_ANSWERS = 5;
const LOCK_MINUTES = 15;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clean = (v: FormDataEntryValue | null) => String(v ?? "").trim().replace(/\s+/g, " ");
const sameName = (a: string, b: string) =>
  a.toLowerCase().replace(/\s+/g, " ") === b.toLowerCase().replace(/\s+/g, " ");
// Students never see this address. Supabase needs one internally, so each roll number gets a fixed one.
const emailFor = (cls: string, roll: string) =>
  `${classKey(cls).toLowerCase()}.${classKey(roll).toLowerCase()}@students.printshop.in`;

function back(msg: string, mode: string): never {
  redirect(`/account?mode=${mode}&error=${encodeURIComponent(msg)}`);
}

function checkPassword(p: string, mode: string) {
  if (p.length < 6 || p.length > 72) back("Your password must be 6 to 72 characters.", mode);
}

// Finds an account by email, or by roll number when only one account uses that roll number.
async function findAccount(identifier: string) {
  const db = supabaseAdmin();
  const id = identifier.trim();
  if (id.includes("@")) {
    const { data } = await db.from("students")
      .select("id, full_name, class_name, roll_number, auth_user_id, blocked_at")
      .eq("email", id.toLowerCase()).maybeSingle();
    return { st: data?.auth_user_id ? data : null, ambiguous: false };
  }
  const { data } = await db.from("students")
    .select("id, full_name, class_name, roll_number, auth_user_id, blocked_at")
    .eq("roll_number", id.toUpperCase()).not("auth_user_id", "is", null);
  if ((data ?? []).length > 1) return { st: null, ambiguous: true };
  return { st: data?.[0] ?? null, ambiguous: false };
}

// Create account: name, class and roll number are chosen once here. Email and password are required.
export async function createAccount(f: FormData) {
  const m = "create";
  const name = clean(f.get("name"));
  const cls = clean(f.get("className")).toUpperCase();
  const roll = clean(f.get("roll")).toUpperCase();
  const email = clean(f.get("email")).toLowerCase();
  const password = String(f.get("password") ?? "");
  const question = Number(f.get("question"));
  const answer = clean(f.get("answer"));
  if (name.length < 2 || !cls || !roll) back("Enter your name, class and roll number.", m);
  if (!EMAIL.test(email) || email.length > 120) back("Enter a valid email address.", m);
  checkPassword(password, m);
  if (!Number.isInteger(question) || question < 1 || question > 5) back("Choose a security question.", m);
  if (answer.length < 2 || answer.length > 60) back("Enter an answer to your security question.", m);

  const db = supabaseAdmin();
  const st = await findStudent(db, cls, roll);
  if (st?.auth_user_id) back("This roll number already has an account. Log in instead.", "login");
  if (st && !sameName(st.full_name, name)) back("That name doesn't match this roll number. Check the spelling.", m);
  const taken = await db.from("students").select("id").eq("email", email).maybeSingle();
  if (taken.data && taken.data.id !== st?.id) back("That email is already used by another account.", m);

  const loginEmail = emailFor(cls, roll);
  const created = await db.auth.admin.createUser({ email: loginEmail, password, email_confirm: true });
  if (created.error || !created.data.user) back("Could not create the account. If you already made one, log in instead.", m);
  const security = {
    auth_user_id: created.data.user.id, security_question: question,
    security_answer_hash: hashAnswer(answer), email,
  };
  if (st) await db.from("students").update(security).eq("id", st.id);
  else await db.from("students").insert({ full_name: name, class_name: cls, roll_number: roll, ...security });

  const login = await (await authClient()).auth.signInWithPassword({ email: loginEmail, password });
  if (login.error) back("Account created. Now log in.", "login");
  redirect("/my-orders");
}

// Log in with email or roll number, plus password. Same message for every mistake.
export async function logIn(f: FormData) {
  const identifier = clean(f.get("identifier"));
  const password = String(f.get("password") ?? "");
  const wrong = "Email or roll number, or password, is wrong.";
  if (!identifier || !password) back(wrong, "login");
  const { st, ambiguous } = await findAccount(identifier);
  if (ambiguous) back("Several accounts use this roll number. Log in with your email instead.", "login");
  if (!st) back(wrong, "login");
  if (st.blocked_at) back("This account has been blocked. Please contact the shop.", "login");
  const { error } = await (await authClient()).auth.signInWithPassword({
    email: emailFor(st.class_name, st.roll_number), password,
  });
  if (error) back(wrong, "login");
  redirect("/my-orders");
}

// Forgot password: email or roll number, the security question and its answer, then a new password.
export async function resetPassword(f: FormData) {
  const m = "forgot";
  const identifier = clean(f.get("identifier"));
  const question = Number(f.get("question"));
  const answer = clean(f.get("answer"));
  const newPassword = String(f.get("newPassword") ?? "");
  checkPassword(newPassword, m);

  const { st: base, ambiguous } = await findAccount(identifier);
  if (ambiguous) back("Several accounts use this roll number. Enter your email instead.", m);
  if (!base) back("No account found with that email or roll number.", m);
  const db = supabaseAdmin();
  const { data: st } = await db.from("students")
    .select("id, auth_user_id, class_name, roll_number, security_question, security_answer_hash, pin_failed_attempts, pin_locked_until")
    .eq("id", base.id).maybeSingle();
  if (!st?.auth_user_id) back("No account found with that email or roll number.", m);
  if (!st.security_question || !st.security_answer_hash)
    back("This account has no security question. Contact the shop to reset your password.", m);
  if (st.pin_locked_until && new Date(st.pin_locked_until) > new Date())
    back(`Too many wrong answers. Try again in ${LOCK_MINUTES} minutes.`, m);

  const wrongQuestion = question !== st.security_question;
  const wrongAnswer = !wrongQuestion && !checkAnswer(answer, st.security_answer_hash);
  if (wrongQuestion || wrongAnswer) {
    const attempts = (st.pin_failed_attempts ?? 0) + 1;
    const locked = attempts >= MAX_WRONG_ANSWERS;
    await db.from("students").update({
      pin_failed_attempts: locked ? 0 : attempts,
      pin_locked_until: locked ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null,
    }).eq("id", st.id);
    back(wrongQuestion
      ? "That isn't the security question you chose when creating your account. Pick it from the list."
      : "That answer doesn't match. Capitals and extra spaces don't matter, but spelling does.", m);
  }

  await db.from("students").update({ pin_failed_attempts: 0, pin_locked_until: null }).eq("id", st.id);
  const updated = await db.auth.admin.updateUserById(st.auth_user_id, { password: newPassword });
  if (updated.error) back("Could not reset the password. Try again.", m);
  const login = await (await authClient()).auth.signInWithPassword({
    email: emailFor(st.class_name, st.roll_number), password: newPassword,
  });
  if (login.error) back("Password changed. Now log in with your new password.", "login");
  redirect("/my-orders");
}

// Logged-in students without an email add one here before they can order.
export async function addEmail(f: FormData) {
  const user = (await (await authClient()).auth.getUser()).data.user;
  if (!user) redirect("/account");
  const email = clean(f.get("email")).toLowerCase();
  if (!EMAIL.test(email) || email.length > 120) redirect("/?error=" + encodeURIComponent("Enter a valid email address."));
  const { error } = await supabaseAdmin().from("students").update({ email }).eq("auth_user_id", user.id);
  if (error) redirect("/?error=" + encodeURIComponent("That email is already used by another account."));
  redirect("/");
}

export async function signOut() {
  await (await authClient()).auth.signOut();
  redirect("/account");
}

// Logged-in students change their own password.
export async function changePassword(f: FormData) {
  const pw = String(f.get("newPassword") ?? "");
  if (pw.length < 6 || pw.length > 72) redirect("/account?error=" + encodeURIComponent("Your password must be 6 to 72 characters."));
  const { error } = await (await authClient()).auth.updateUser({ password: pw });
  if (error) redirect("/account?error=" + encodeURIComponent("Could not change the password. Try again."));
  redirect("/account?saved=1");
}
