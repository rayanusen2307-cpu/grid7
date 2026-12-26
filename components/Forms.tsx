"use client";
import { useRef, useState, type FormEvent } from "react";
import { CARS, fullName, type Car } from "@/lib/cars";
import { money } from "@/lib/finance";

type Errors = Record<string, string>;
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

export function checkBooking(f: Record<string, string>, now: string): Errors {
  const e: Errors = {}, digits = (f.phone ?? "").replace(/\D/g, "");
  if ((f.name ?? "").trim().length < 2) e.name = "Напишите имя, хотя бы две буквы.";
  if (!digits) e.phone = "Напишите номер телефона.";
  else if (digits.length !== 11 || !/^[78]/.test(digits)) e.phone = "Нужно 11 цифр, например +7 701 234 56 78.";
  if (!f.car) e.car = "Выберите машину.";
  if (!f.day) e.day = "Выберите день.";
  else if (f.day < now) e.day = "Этот день уже прошёл. Выберите сегодня или позже.";
  return e;
}

export function Booking({ carId, setCarId }: { carId: string; setCarId: (id: string) => void }) {
  const [err, setErr] = useState<Errors>({}), [done, setDone] = useState<string | null>(null), form = useRef<HTMLFormElement>(null);
  const read = () => Object.fromEntries(new FormData(form.current!)) as Record<string, string>;
  const submit = (e: FormEvent) => {
    e.preventDefault(); const f = read(), bad = checkBooking(f, today()); setErr(bad); setDone(null);
    const first = Object.keys(bad)[0]; if (first) return (form.current!.elements.namedItem(first) as HTMLElement).focus();
    const car = CARS.find((c) => c.id === f.car)!; setDone(`${f.name.trim()}, форма заполнена верно: ${fullName(car)}, ${new Date(f.day + "T12:00").toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}. Это концепт, поэтому данные никуда не ушли.`);
  };
  const recheck = (k: string) => () => { if (err[k]) setErr((p) => { const n = { ...p }, m = checkBooking(read(), today())[k]; if (m) n[k] = m; else delete n[k]; return n; }); };
  const a11y = (k: string) => ({ id: `b-${k}`, name: k, "aria-invalid": !!err[k], "aria-describedby": err[k] ? `e-${k}` : undefined, onInput: recheck(k), onChange: undefined });
  const msg = (k: string) => err[k] && <span className="err" id={`e-${k}`}>{err[k]}</span>;
  return (
    <form ref={form} className="booking" onSubmit={submit} noValidate>
      <div><label htmlFor="b-name">Имя</label><input {...a11y("name")} type="text" autoComplete="name" />{msg("name")}</div>
      <div><label htmlFor="b-phone">Телефон</label><input {...a11y("phone")} type="tel" autoComplete="tel" placeholder="+7 701 234 56 78" />{msg("phone")}</div>
      <div><label htmlFor="b-car">Машина</label><select {...a11y("car")} value={carId} onChange={(e) => setCarId(e.target.value)}>{CARS.map((c) => <option key={c.id} value={c.id}>{fullName(c)}</option>)}</select>{msg("car")}</div>
      <div><label htmlFor="b-day">День</label><input {...a11y("day")} type="date" onFocus={(e) => (e.target.min = today())} />{msg("day")}</div>
      <button className="btn gold" type="submit">Записаться</button>
      <p className="form-note" role="status">{done ?? "Форма учебная: данные остаются в вашем браузере."}</p>
    </form>
  );
}

export function Offer({ car }: { car: Car }) {
  const [v, setV] = useState(""), [msg, setMsg] = useState<{ bad: boolean; t: string } | null>(null), n = Number(v.replace(/\D/g, ""));
  return (
    <form className="offer" noValidate onSubmit={(e) => { e.preventDefault(); setMsg(!n ? { bad: true, t: "Напишите сумму в тенге." } : n < car.price * 0.5 ? { bad: true, t: `Слишком мало. Предложите хотя бы ${money(car.price * 0.5)}.` } : { bad: false, t: `Ваша цена: ${money(n)}, это ${Math.round((n / car.price) * 100)} % от цены в примере. Это концепт, предложение никуда не ушло.` }); }}>
      <h2>Ваша цена за {fullName(car)}</h2>
      <p>В примере машина стоит {money(car.price)}.</p>
      <label htmlFor="o-sum">Сумма, ₸</label>
      <input id="o-sum" inputMode="numeric" autoComplete="off" value={v} aria-invalid={!!msg?.bad} aria-describedby="o-msg" onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 12); setV(d ? Number(d).toLocaleString("ru-RU") : ""); setMsg(null); }} />
      <p id="o-msg" role="status" className={msg?.bad ? "err" : ""}>{msg?.t}</p>
      <button className="btn dark" type="submit">Предложить цену</button>
    </form>
  );
}
