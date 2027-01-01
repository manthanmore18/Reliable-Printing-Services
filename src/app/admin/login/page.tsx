import { login } from "../actions";

const box = "mt-1 w-full rounded-lg border border-slate-300 p-3";

export default async function Login({ searchParams }: { searchParams: Promise<{ failed?: string }> }) {
  const { failed } = await searchParams;
  return (
    <main className="mx-auto max-w-sm p-5">
      <h1 className="mb-5 text-2xl font-bold text-violet-900">Admin login</h1>
      <form action={login} className="space-y-4">
        <label className="block">Email<input name="email" type="email" required className={box} /></label>
        <label className="block">Password<input name="password" type="password" required className={box} /></label>
        {failed && <p role="alert" className="text-red-700">Wrong email or password.</p>}
        <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Log in</button>
      </form>
    </main>
  );
}
