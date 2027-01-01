import Link from "next/link";
import { currentUser } from "@/lib/student";
import { SECURITY_QUESTIONS } from "@/lib/security-questions";
import { logIn, createAccount, resetPassword, signOut, changePassword } from "./actions";
import { supabaseAdmin } from "@/lib/supabase-admin";
import PasswordInput from "./password-input";

const box = "mt-1 w-full rounded-lg border border-slate-300 p-3";
const tab = (active: boolean) =>
  `rounded-lg border-2 px-3 py-2 text-center font-semibold ${active ? "border-violet-700 bg-violet-700 text-white" : "border-violet-700 text-violet-700"}`;

function QuestionPicker() {
  return (
    <label className="block">Security question (used to reset your password if you forget it)
      <select name="question" required className={box}>
        {SECURITY_QUESTIONS.map((q, i) => <option key={q} value={i + 1}>{q}</option>)}
      </select>
    </label>
  );
}

export default async function Account({ searchParams }: {
  searchParams: Promise<{ mode?: string; error?: string; saved?: string }>;
}) {
  const { mode: rawMode, error, saved } = await searchParams;
  const mode = rawMode === "create" || rawMode === "forgot" ? rawMode : "login";
  const user = await currentUser();
  const details = user
    ? (await supabaseAdmin().from("students").select("full_name, class_name, roll_number, email").eq("auth_user_id", user.id).maybeSingle()).data
    : null;
  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="mb-4 text-2xl font-bold text-violet-900">My account</h1>
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {saved && <p className="mb-3 text-green-700">Password changed.</p>}

      {user ? (
        <div className="space-y-5">
          <section className="space-y-2 rounded-xl border border-violet-100 p-5 shadow-sm">
            <h2 className="font-semibold text-violet-900">Your details</h2>
            <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-sm">
              <dt className="text-slate-500">Name</dt><dd className="break-all">{details?.full_name}</dd>
              <dt className="text-slate-500">Class</dt><dd className="break-all">{details?.class_name}</dd>
              <dt className="text-slate-500">Roll number</dt><dd className="break-all">{details?.roll_number}</dd>
              <dt className="text-slate-500">Email</dt><dd className="break-all">{details?.email}</dd>
            </dl>
            <p className="text-xs text-slate-500">To correct your name, class or roll number, ask the shop.</p>
          </section>

          <form action={changePassword} className="space-y-3 rounded-xl border border-violet-100 p-5 shadow-sm">
            <h2 className="font-semibold text-violet-900">Change password</h2>
            <PasswordInput name="newPassword" label="New password (6 to 72 characters)" autoComplete="new-password" />
            <button className="rounded-xl bg-violet-700 px-4 py-2 font-semibold text-white">Change password</button>
          </form>

          <form action={signOut}>
            <button className="block w-full rounded-xl border-2 border-violet-700 px-4 py-2 font-semibold text-violet-700">Log out</button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <Link href="/account?mode=login" className={tab(mode === "login" || mode === "forgot")}>Log in</Link>
            <Link href="/account?mode=create" className={tab(mode === "create")}>Create an account</Link>
          </div>

          {mode === "login" && (
            <form action={logIn} className="space-y-3">
              <label className="block">Email or roll number
                <input name="identifier" required maxLength={120} autoComplete="username" className={box} /></label>
              <PasswordInput name="password" label="Password" autoComplete="current-password" />
              <Link href="/account?mode=forgot" className="inline-block text-sm text-violet-700 underline">Forgot password?</Link>
              <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Log in</button>
            </form>
          )}

          {mode === "forgot" && (
            <form action={resetPassword} className="space-y-3">
              <p className="text-sm text-slate-600">Answer your security question to set a new password.</p>
              <label className="block">Email or roll number
                <input name="identifier" required maxLength={120} className={box} /></label>
              <QuestionPicker />
              <label className="block">Your answer<input name="answer" required maxLength={60} className={box} /></label>
              <PasswordInput name="newPassword" label="New password (6 to 72 characters)" autoComplete="new-password" />
              <button className="w-full rounded-lg border border-violet-700 p-3 font-semibold text-violet-700">Set new password</button>
              <Link href="/account?mode=login" className="inline-block text-sm text-violet-700 underline">Back to log in</Link>
            </form>
          )}

          {mode === "create" && (
            <form action={createAccount} className="space-y-3">
              <p className="text-sm text-slate-600">Enter your details exactly as in your college records. Your class is set once, here.</p>
              <label className="block">Full name<input name="name" required maxLength={80} className={box} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label>Class<input name="className" required maxLength={20} placeholder="FY IT B2" className={box} /></label>
                <label>Roll number<input name="roll" required maxLength={20} className={box} /></label>
              </div>
              <label className="block">Email (required)<input name="email" type="email" required maxLength={120} autoComplete="email" className={box} /></label>
              <PasswordInput name="password" label="Choose a password (6 to 72 characters)" autoComplete="new-password" />
              <QuestionPicker />
              <label className="block">Your answer<input name="answer" required maxLength={60} className={box} />
                <span className="text-xs text-slate-500">Capitals and extra spaces don't matter.</span></label>
              <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Create an account</button>
            </form>
          )}
        </div>
      )}
      <a href="/" className="mt-6 inline-block text-sm text-violet-700 underline">Back to ordering</a>
    </main>
  );
}
