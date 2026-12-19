export function formatINR(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

export function discountPercent(price: number, mrp: number): number {
  if (!mrp || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function conditionLabel(
  condition: "like_new" | "good" | "fair" | null | undefined,
): string | null {
  if (condition === "like_new") return "Like New";
  if (condition === "good") return "Good";
  if (condition === "fair") return "Fair";
  return null;
}

export function whatsappLink(rawPhone: string, message?: string): string {
  const digits = rawPhone.replace(/[^\d]/g, "");
  const normalized =
    digits.length === 10 ? `91${digits}` : digits;
  const base = `https://wa.me/${normalized}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}
