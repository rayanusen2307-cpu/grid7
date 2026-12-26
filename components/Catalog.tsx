"use client";
import Image from "next/image";
import { useMemo, useState } from "react";
import { accelText, asset, CARS, CATEGORIES, fullName, type Car } from "@/lib/cars";
import { money, moneyShort, monthly } from "@/lib/finance";
import { Modal, useClose } from "./Modal";

const SORT = { cheap: "Сначала дешевле", dear: "Сначала дороже", strong: "Сначала мощнее", weak: "Сначала скромнее по мощности" };

type Actions = { onBook: (id: string) => void; onOpen: (i: number) => void };

function CarDetails({ car, onBook, onOpen }: Actions & { car: Car }) {
  const close = useClose();
  return (<>
    <Image src={asset(`/shots/${car.id}.webp`)} alt={`${fullName(car)} в гараже`} width={1600} height={1000} sizes="(max-width: 959px) 94vw, 900px" quality={82} loading="eager" />
    <div className="car-modal-body">
      <div><h2>{fullName(car)}</h2><p>{car.text}</p><p className="muted">{car.year} год, {car.power} л. с., до 100 км/ч: {accelText(car)}</p></div>
      <div className="car-modal-buy"><p className="price">{money(car.price)}</p><p className="muted">Цена для примера</p>
        <div className="btns"><button className="btn gold" type="button" onClick={() => close(() => onOpen(CARS.indexOf(car)))}>Открыть в 3D</button><button className="btn white" type="button" onClick={() => close(() => onBook(car.id))}>Записаться</button></div></div>
    </div>
  </>);
}

export function Catalog({ onBook, onOpen }: Actions) {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]["id"]>("all"), [sort, setSort] = useState<keyof typeof SORT | "">(""), [open, setOpen] = useState<{ car: Car; el: HTMLElement } | null>(null);
  const list = useMemo(() => {
    const l = CARS.filter((c) => cat === "all" || c.category.includes(cat));
    const by: Record<string, (a: Car, b: Car) => number> = { cheap: (a, b) => a.price - b.price, dear: (a, b) => b.price - a.price, strong: (a, b) => b.power - a.power, weak: (a, b) => a.power - b.power };
    return sort ? l.sort(by[sort]) : l;
  }, [cat, sort]);
  return (
    <section id="catalog" className="catalog" aria-labelledby="cat-h">
      <h2 id="cat-h">Каталог</h2>
      <div className="filters">
        <div role="group" aria-label="Тип машины">{CATEGORIES.map((c) => <button key={c.id} type="button" className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</button>)}</div>
        <label className="sort"><span className="sr">Порядок</span><select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="">Как в гараже</option>{Object.entries(SORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <p className="sr" role="status">Машин: {list.length}</p>
      <ul className="grid">
        {list.map((c) => (
          <li key={c.id}>
            <button type="button" className="card" onClick={(e) => setOpen({ car: c, el: e.currentTarget })} aria-haspopup="dialog">
              <Image src={asset(`/shots/${c.id}.webp`)} alt="" width={1600} height={1000} sizes="(max-width: 599px) 92vw, (max-width: 1099px) 46vw, 23vw" quality={82} />
              <span className="card-name">{c.brand} <b>{c.model}</b></span>
              <span className="card-price">{moneyShort(c.price)}</span><span className="card-pay">{moneyShort(monthly(c.price))} в месяц</span>
            </button>
          </li>
        ))}
        {cat === "all" && <li className="tile"><p>Не можете выбрать? Приходите посмотреть на все семь.</p><a className="btn line" href="#contacts">Выбрать день</a></li>}
      </ul>
      <p className="note">Цена для примера. Платёж: взнос 30 %, 60 месяцев, 18 % в год.</p>
      {open && (
        <Modal label={fullName(open.car)} origin={open.el} onClose={() => setOpen(null)} className="car-modal">
          <CarDetails car={open.car} onBook={onBook} onOpen={onOpen} />
        </Modal>
      )}
    </section>
  );
}
