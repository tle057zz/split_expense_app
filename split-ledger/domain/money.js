export function parseAmountToCents(input) {
  const raw = String(input ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [dollars, fraction = ""] = raw.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

export function formatCents(cents) {
  const abs = Math.abs(cents);
  const text = `$${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

export function splitEqual(totalCents, count) {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new Error("Amount must be a whole number of cents");
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("A split needs at least one person");
  }
  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}
