export function parseCents(input, { allowZero = false } = {}) {
  const raw = String(input ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [dollars, fraction = ""] = raw.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents < 0) return null;
  if (cents === 0 && !allowZero) return null;
  return cents;
}

export function parseAmountToCents(input) {
  return parseCents(input);
}

export function parsePercent(input) {
  const raw = String(input ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const units = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(units) || units < 0 || units > 10000) return null;
  return units;
}

export function parseShare(input) {
  const raw = String(input ?? "").trim();
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) return null;
  return value;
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

export function splitByWeights(totalCents, weights) {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new Error("Amount must be a whole number of cents");
  }
  if (!Array.isArray(weights) || weights.length < 1) {
    throw new Error("A split needs at least one person");
  }
  if (weights.some((weight) => !Number.isInteger(weight) || weight < 0)) {
    throw new Error("Enter a share for each person");
  }
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) throw new Error("Enter a share for at least one person");
  const floors = weights.map((weight) => Math.floor((totalCents * weight) / totalWeight));
  let remainder = totalCents - floors.reduce((sum, cents) => sum + cents, 0);
  const order = weights
    .map((weight, index) => ({
      index,
      fraction: (totalCents * weight) / totalWeight - floors[index],
    }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  const result = floors.slice();
  for (const item of order) {
    if (remainder === 0) break;
    result[item.index] += 1;
    remainder -= 1;
  }
  return result;
}
