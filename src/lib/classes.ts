// "FY IT B", "fy-it-b" and "FYITB" all become the same key.
export const classKey = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// A student in "FY IT B2" sees options for "FY IT B" (both batches in division B).
export const matchesClass = (student: unknown, audience: unknown) => {
  const a = classKey(audience);
  return !!a && classKey(student).startsWith(a);
};
