"use client";
import { useState } from "react";

// A password box with a Show/Hide button, so the student can check what they typed.
export default function PasswordInput({ name, label, placeholder, autoComplete }: {
  name: string; label: string; placeholder?: string; autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">{label}
      <div className="mt-1 flex items-center rounded-lg border border-slate-300 bg-white">
        <input name={name} type={show ? "text" : "password"} required minLength={6} maxLength={72}
          placeholder={placeholder} autoComplete={autoComplete} className="w-full rounded-lg p-3 outline-none" />
        <button type="button" onClick={() => setShow(s => !s)} className="px-3 text-sm font-semibold text-violet-700">
          {show ? "Hide" : "Show"}
        </button>
      </div>
    </label>
  );
}
