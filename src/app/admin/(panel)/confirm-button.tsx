"use client";

// A submit button that asks for confirmation first, when a message is given.
export default function ConfirmButton({ message, name, value, className, children }: {
  message?: string; name?: string; value?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <button type="submit" name={name} value={value} className={className}
      onClick={e => { if (message && !window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
