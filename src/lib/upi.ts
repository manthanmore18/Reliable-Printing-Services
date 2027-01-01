// Standard UPI payment link. Any UPI app fills in the payee and the amount from it.
export const UPI_ID_PATTERN = /^[A-Za-z0-9._-]{2,255}@[A-Za-z]{2,64}$/;

export function upiLink(upiId: string, payeeName: string, amount: number, note: string) {
  const q = new URLSearchParams({
    pa: upiId, pn: payeeName, am: amount.toFixed(2), cu: "INR", tn: note,
  });
  return `upi://pay?${q.toString()}`;
}
