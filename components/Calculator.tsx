"use client";
import { useState } from "react";
import { DEFAULTS, money, monthly } from "@/lib/finance";
import { fullName, type Car } from "@/lib/cars";

const years = (m: number) => { const y = m / 12; return `${m} мес. (${y.toLocaleString("ru-RU")} ${y % 1 ? "года" : y === 1 ? "год" : y < 5 ? "года" : "лет"})`; };

export function Calculator({ car }: { car: Car }) {
  const [v, set] = useState(DEFAULTS), pay = monthly(car.price, v), loan = car.price * (1 - v.downPct / 100), over = pay * v.months - loan;
  const row = (id: keyof typeof v, name: string, value: string, min: number, max: number, step: number) => (
    <div className="range">
      <label htmlFor={`c-${id}`}>{name}</label><output htmlFor={`c-${id}`}>{value}</output>
      <input id={`c-${id}`} type="range" min={min} max={max} step={step} value={v[id]} aria-valuetext={value} style={{ "--p": `${((v[id] - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => set({ ...v, [id]: Number(e.target.value) })} />
    </div>
  );
  return (
    <div className="calc">
      <h2>Рассрочка на {fullName(car)}</h2>
      <p className="calc-pay" aria-live="polite"><b data-testid="pay">{money(pay)}</b> в месяц</p>
      {row("downPct", "Первый взнос", `${v.downPct} %, ${money((car.price * v.downPct) / 100)}`, 10, 80, 5)}
      {row("months", "Срок", years(v.months), 6, 84, 6)}
      {row("rate", "Ставка в год", `${v.rate.toLocaleString("ru-RU")} %`, 0, 30, 0.5)}
      <dl><div><dt>Цена машины</dt><dd>{money(car.price)}</dd></div><div><dt>Сумма рассрочки</dt><dd>{money(loan)}</dd></div><div><dt>Переплата</dt><dd>{money(Math.max(0, over))}</dd></div></dl>
      <p className="note">Пример расчёта с равными платежами. Это не предложение банка.</p>
    </div>
  );
}
