"use client";

// Ticks or unticks every checkbox with this name on the page.
export default function SelectAll({ name }: { name: string }) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      <input type="checkbox" className="h-5 w-5"
        onChange={e => document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach(c => { c.checked = e.target.checked; })} />
      Select all
    </label>
  );
}
