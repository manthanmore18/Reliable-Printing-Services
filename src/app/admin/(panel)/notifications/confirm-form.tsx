"use client";

// A button that asks the admin to confirm before the server action runs.
export default function ConfirmForm({ action, id, label, message }: {
  action: (f: FormData) => Promise<void>; id: string; label: string; message: string;
}) {
  return (
    <form action={action} onSubmit={e => { if (!window.confirm(message)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-700">{label}</button>
    </form>
  );
}
