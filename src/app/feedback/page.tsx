import { sendFeedback } from "./actions";

const MESSAGES: Record<string, string> = {
  sent: "Feedback sent. Thank you.", missing: "Enter your name and your feedback.",
  busy: "Too many messages just now. Try again in a few minutes.", error: "Your feedback was not saved. Try again.",
};

export default async function Feedback({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { result } = await searchParams;
  const box = "mt-1 w-full rounded-lg border border-slate-300 p-3";
  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="mb-4 text-2xl font-bold text-violet-900">Feedback</h1>
      {result && MESSAGES[result] && <p role="status" className="mb-4 rounded-lg bg-violet-50 p-3">{MESSAGES[result]}</p>}
      <form action={sendFeedback} className="space-y-3">
        <label className="block">Name<input name="name" required maxLength={100} className={box} /></label>
        <label className="block">Class<input name="class_name" maxLength={50} className={box} /></label>
        <label className="block">Roll number<input name="roll_number" maxLength={30} className={box} /></label>
        <label className="block">Email<input name="email" type="email" maxLength={200} className={box} /></label>
        <label className="block">Your feedback<textarea name="message" required rows={5} maxLength={2000} className={box} /></label>
        <button className="w-full rounded-lg bg-violet-700 p-3 font-semibold text-white">Send feedback</button>
      </form>
    </main>
  );
}
