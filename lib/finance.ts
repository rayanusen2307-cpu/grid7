export const DEFAULTS = { downPct: 30, months: 60, rate: 18 };

/** Аннуитет: P·i / (1 − (1+i)^−n), i = годовая ставка / 12. */
export function annuity(principal: number, yearRatePct: number, months: number) {
  if (principal <= 0 || months <= 0) return 0;
  const i = yearRatePct / 1200;
  return i === 0 ? principal / months : (principal * i) / (1 - Math.pow(1 + i, -months));
}

export const monthly = (price: number, { downPct, months, rate } = DEFAULTS) => annuity(price * (1 - downPct / 100), rate, months);

const nf = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
export const money = (v: number) => `${nf.format(Math.round(v))} ₸`;
/** 165 млн ₸, 1,45 млрд ₸ */
export function moneyShort(v: number) {
  const [div, unit] = v >= 1e9 ? [1e9, "млрд"] : [1e6, "млн"];
  const x = v / div;
  return `${x.toLocaleString("ru-RU", { maximumFractionDigits: x < 10 ? 2 : x < 100 ? 1 : 0 })} ${unit} ₸`;
}
