"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { accelText, ANGLES, asset, CARS, fullName, paintsOf, type AngleId, type Car, type Paint } from "@/lib/cars";
import { money, moneyShort, monthly } from "@/lib/finance";
import type { Mode, Showroom } from "@/lib/three/showroom";
import { Calculator } from "./Calculator";
import { Catalog } from "./Catalog";
import { Booking, Offer } from "./Forms";
import { Modal } from "./Modal";

type View = { mode: Mode; sel: number };
/** '' → ряд, '#senna' → машина в гараже, '#senna/studio' → студия, остальное → якорь страницы */
const parse = (hash: string): View | null => {
  const [id, s] = hash.replace("#", "").split("/"); if (!id) return { mode: "row", sel: -1 };
  const sel = CARS.findIndex((c) => c.id === id); return sel < 0 ? null : { mode: s === "studio" ? "studio" : "car", sel };
};
const hashOf = (v: View) => (v.mode === "row" ? "" : `#${CARS[v.sel].id}${v.mode === "studio" ? "/studio" : ""}`);
const hasGL = () => { if (new URLSearchParams(location.search).has("nogl")) return false; try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } };
const Arrow = ({ flip = false }) => <svg viewBox="0 0 24 24" aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;

function Swatches({ ui, car, paint, onPick }: { ui: string; car: Car; paint: Paint; onPick: (id: string) => void }) {
  return (
    <fieldset className="swatches"><legend>Цвет{ui === "studio" && <span>: {paint.name.toLowerCase()}</span>}</legend>
      <div>{paintsOf(car).map((p) => <label key={p.id} title={p.name}><input type="radio" name={`paint-${ui}`} checked={p.id === paint.id} onChange={() => onPick(p.id)} aria-label={p.id === "factory" ? `Заводской: ${p.name.toLowerCase()}` : p.name} /><i style={{ background: p.hex }} /></label>)}</div>
    </fieldset>
  );
}

export function Site({ footer }: { footer: ReactNode }) {
  const [view, setView] = useState<View>({ mode: "row", sel: 3 }), [gl, setGl] = useState<"wait" | "ready" | "off">("wait"), [progress, setProgress] = useState(0);
  const [index, setIndex] = useState(3), [hover, setHover] = useState<number | null>(null), [angle, setAngle] = useState<AngleId | null>("quarter");
  const [paints, setPaints] = useState<Record<string, string>>({}), [book, setBook] = useState(CARS[3].id), [dialog, setDialog] = useState<"calc" | "offer" | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLElement>(null), label = useRef<HTMLButtonElement>(null), room = useRef<Showroom | null>(null), viewRef = useRef(view), first = useRef(true);
  const car = CARS[view.sel], paint = paintsOf(car).find((p) => p.id === (paints[car.id] ?? "factory"))!;

  const apply = useCallback((v: View) => { const n = v.sel < 0 ? { ...v, sel: viewRef.current.sel } : v; viewRef.current = n; setView(n); setAngle("quarter"); setHover(null); if (n.mode === "row") setIndex(n.sel); else setBook(CARS[n.sel].id); room.current?.setView(n.mode, n.sel); }, []);
  const go = useCallback((v: View, replace = false) => { history[replace ? "replaceState" : "pushState"](null, "", hashOf(v) || location.pathname + location.search); apply(v); window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [apply]);

  useEffect(() => {
    const on = () => { const v = parse(location.hash); if (v) { apply(v); window.scrollTo({ top: 0 }); } };
    if (location.hash) { const v = parse(location.hash); if (v) queueMicrotask(() => apply(v)); }
    addEventListener("popstate", on); return () => removeEventListener("popstate", on);
  }, [apply]);

  // Сцена одна на весь сайт: создаётся после текста и живёт до ухода со страницы
  useEffect(() => {
    let dead = false, io: IntersectionObserver | undefined; const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = async () => {
      if (!hasGL()) return setGl("off");
      try {
        const { Showroom } = await import("@/lib/three/showroom"); if (dead || !canvas.current) return;
        const r = new Showroom(canvas.current, { onHover: setHover, onIndex: setIndex, onPick: (i) => go({ mode: "car", sel: i }), onAngleLost: () => setAngle(null) }, reduced);
        room.current = r; r.label = label.current; await r.load((p) => setProgress(Math.round(p * 100))); if (dead) return;
        r.darken(); const v = viewRef.current; r.setView(v.mode, v.sel, true); setGl("ready"); setTimeout(() => r.lightsOn(), reduced ? 0 : 350);
        io = new IntersectionObserver(([e]) => r.setVisible(e.isIntersecting)); io.observe(stage.current!);
        if (new URLSearchParams(location.search).has("debug")) (window as unknown as { room: Showroom }).room = r;
      } catch (e) { console.warn("3D-сцена не запустилась, показываем снимки", e); if (!dead) setGl("off"); }
    };
    const idle = setTimeout(start, 60);
    return () => { dead = true; clearTimeout(idle); io?.disconnect(); room.current?.dispose(); room.current = null; };
  }, [go]);

  // Сцене нужно знать, какую часть экрана закрывает интерфейс
  useEffect(() => {
    const measure = () => {
      const c = canvas.current!.getBoundingClientRect(), i = { l: 0, r: 0, t: view.mode === "studio" ? 84 : 64, b: 0 };
      stage.current!.querySelectorAll<HTMLElement>(`[data-ui="${view.mode}"] [data-edge], [data-ui="${view.mode}"][data-edge]`).forEach((el) => {
        const b = el.getBoundingClientRect(); if (!b.width) return;
        if (el.dataset.edge === "bottom" || b.width > c.width * 0.62) i.b = Math.max(i.b, Math.min(c.height * 0.62, c.bottom - b.top)); else if (b.left + b.width / 2 < c.left + c.width / 2) i.l = b.right - c.left; else i.r = c.right - b.left;
      });
      room.current?.setInsets(i);
    };
    measure(); const ro = new ResizeObserver(measure); ro.observe(stage.current!); stage.current!.querySelectorAll("[data-edge]").forEach((e) => ro.observe(e)); return () => ro.disconnect();
  }, [view, gl]);

  // Фокус переходит вслед за экраном
  useEffect(() => { if (first.current) { first.current = false; return; } const el = view.mode === "row" ? label.current : stage.current!.querySelector<HTMLElement>(`[data-ui="${view.mode}"] [data-focus]`); el?.focus({ preventScroll: true }); }, [view.mode]);

  const step = (d: number) => { const n = Math.min(6, Math.max(0, index + d)); setIndex(n); setHover(null); room.current?.setIndex(n); };
  const colour = (id: string) => { setPaints((p) => ({ ...p, [car.id]: id })); room.current?.setColor(view.sel, paintsOf(car).find((p) => p.id === id)!); };
  const toBook = (id: string) => { setBook(id); history.pushState(null, "", "#contacts"); document.getElementById("contacts")!.scrollIntoView(); document.getElementById("b-name")!.focus({ preventScroll: true }); };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !dialog && view.mode !== "row") return go({ mode: view.mode === "studio" ? "car" : "row", sel: view.sel });
    const tag = (e.target as HTMLElement).tagName; if (tag === "SELECT" || tag === "INPUT") return;
    if (view.mode === "row" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); }
    if (view.mode === "studio" && e.target === canvas.current) {
      const m: Record<string, [number, number]> = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] };
      if (m[e.key]) { e.preventDefault(); room.current?.nudge(...m[e.key]); } else if (e.key === "+" || e.key === "=") room.current?.zoom(0.85); else if (e.key === "-") room.current?.zoom(1.18);
    }
  };
  const named = hover ?? index, off = gl === "off", still = view.mode === "row" ? null : asset(`/shots/${view.mode === "studio" ? "studio-" : ""}${car.id}.webp`);

  return (<>
    <main>
      <section id="salon" ref={stage} className="stage" data-mode={view.mode} data-gl={gl} onKeyDown={keys} aria-label="Гараж GRID 7">
        <div className="screen">
          <picture>
            <source media="(max-aspect-ratio: 1/1)" srcSet={asset(off ? "/shots/garage-lit-m.webp" : "/shots/garage-m.webp")} />
            <img className="poster" src={asset(off ? "/shots/garage-lit.webp" : "/shots/garage.webp")} alt="" fetchPriority="high" />
          </picture>
          {/* eslint-disable-next-line @next/next/no-img-element -- запасной снимок без WebGL */}
          {off && still && <img className="still" src={still} alt={fullName(car)} />}
          <canvas ref={canvas} tabIndex={view.mode === "studio" && !off ? 0 : -1} role="img" aria-label={view.mode === "row" ? "Семь спорткаров стоят полукругом в тёмном гараже" : `${fullName(car)}, цвет ${paint.name.toLowerCase()}. Стрелки поворачивают машину, плюс и минус меняют масштаб`} />
          <div className="shade" />
        </div>

        <header className="header">
          <a className="logo" href="#" onClick={(e) => { e.preventDefault(); go({ mode: "row", sel: view.sel }); }} aria-label="GRID 7, в салон">GRID <b>7</b></a>
          <nav id="menu" popover="auto" aria-label="Разделы" onClick={(e) => { if ((e.target as HTMLElement).tagName === "A") (e.currentTarget as HTMLElement).hidePopover?.(); }}>
            <a href="#" onClick={(e) => { e.preventDefault(); go({ mode: "row", sel: view.sel }); }}>Салон</a><a href="#catalog">Каталог</a><a href="#about">О нас</a><a href="#contacts">Контакты</a>
          </nav>
          <a className="btn gold head-cta" href="#contacts"><span className="short">Записаться</span><span className="long">Записаться на просмотр</span></a>
          <button className="burger" type="button" popoverTarget="menu" aria-label="Меню"><svg viewBox="0 0 24 24" aria-hidden><path d="M4 8h16M4 16h16" /></svg></button>
        </header>

        <div className="ui row-ui" data-ui="row" inert={view.mode !== "row"}>
          <div className="lead" data-edge="bottom"><h1>Семь легенд. <em>Выбери свою.</em></h1><p>{off ? "Откройте машину в каталоге ниже" : "Нажмите на машину, чтобы подойти ближе"}</p></div>
          {off ? <a className="btn white" href="#catalog">В каталог</a> : (
            <div className="pager" data-wait={gl === "wait"}>
              <p className="loading" role="status">{gl === "wait" ? `Готовим гараж: ${progress} %` : ""}</p>
              <button type="button" className="round" aria-label="Предыдущая машина" disabled={index === 0} onClick={() => step(-1)}><Arrow flip /></button>
              <div className="ticks" role="group" aria-label="Место в ряду">{CARS.map((c, i) => <button key={c.id} type="button" aria-label={`Место ${i + 1}: ${fullName(c)}`} aria-current={i === index} onClick={() => step(i - index)}><i /></button>)}</div>
              <button type="button" className="round" aria-label="Следующая машина" disabled={index === 6} onClick={() => step(1)}><Arrow /></button>
            </div>)}
        </div>
        <button ref={label} type="button" className="label" data-on={gl === "ready" && view.mode === "row"} inert={gl !== "ready" || view.mode !== "row"} onClick={() => go({ mode: "car", sel: named })} onKeyDown={(e) => { if (hover !== null && e.key.startsWith("Arrow")) setHover(null); }}><span>{CARS[named].brand}</span> {CARS[named].model}</button>

        <div className="ui car-ui" data-ui="car" inert={view.mode !== "car"}>
          <article className="panel-dark" data-edge="auto">
            <p className="place"><b>0{view.sel + 1} / 07</b><span>В салоне</span></p>
            <h2 tabIndex={-1} data-focus><span>{car.year}</span> {fullName(car)}</h2>
            <p>{car.text}</p>
            <dl className="stats"><div><dt>Цена</dt><dd>{moneyShort(car.price)}</dd></div><div><dt>В месяц</dt><dd>{moneyShort(monthly(car.price))}</dd></div><div><dt>Мощность</dt><dd>{car.power} л. с.</dd></div><div><dt>До 100 км/ч</dt><dd>{car.accel ? accelText(car) : <small>нет данных завода</small>}</dd></div></dl>
            {!off && <Swatches ui="car" car={car} paint={paint} onPick={colour} />}
            <div className="btns"><button type="button" className="btn gold" onClick={() => go({ mode: "studio", sel: view.sel })}>Смотреть машину</button><button type="button" className="btn white" onClick={() => toBook(car.id)}>Записаться на просмотр</button><button type="button" className="btn line" onClick={() => go({ mode: "row", sel: view.sel })}>Вернуться в ряд</button></div>
            <p className="note">Цена для примера. Платёж: взнос 30 %, 60 месяцев, 18 % в год.</p>
          </article>
        </div>

        <div className="ui studio-ui" data-ui="studio" inert={view.mode !== "studio"}>
          <button type="button" className="btn dark back" data-focus onClick={() => go({ mode: "car", sel: view.sel })}><Arrow flip /> В гараж</button>
          {!off && <div className="angles" data-edge="bottom"><div role="group" aria-label="Ракурс">{ANGLES.map((a) => <button key={a.id} type="button" aria-pressed={angle === a.id} onClick={() => { setAngle(a.id); room.current?.setAngle(a.id); }}>{a.name}</button>)}</div>
            <div role="group" aria-label="Масштаб" className="zoom"><button type="button" aria-label="Отдалить" onClick={() => room.current?.zoom(1.2)}>−</button><button type="button" aria-label="Приблизить" onClick={() => room.current?.zoom(0.82)}>+</button></div></div>}
          <article className="panel-light" data-edge="auto">
            <h2>{fullName(car)}</h2><p>{car.text}</p>
            <ul className="tags"><li>{car.year} год</li><li>{car.mileage.toLocaleString("ru-RU")} км</li><li>{car.power} л. с.</li><li>{car.accel ? `${accelText(car)} до 100` : "Разгон: нет данных завода"}</li></ul>
            {!off && <Swatches ui="studio" car={car} paint={paint} onPick={colour} />}
            <label className="pick"><span>Другая машина</span><select value={car.id} onChange={(e) => go({ mode: "studio", sel: CARS.findIndex((c) => c.id === e.target.value) }, true)}>{CARS.map((c) => <option key={c.id} value={c.id}>{fullName(c)}</option>)}</select></label>
            <div className="deal"><div><h3>Купить</h3><p className="price">{money(car.price)}</p><small>Цена для примера</small></div><button type="button" className="btn dark" onClick={() => setDialog("offer")}>Предложить цену</button></div>
            <div className="deal"><div><h3>В рассрочку</h3><p className="price">{money(monthly(car.price))}</p><small>в месяц, взнос 30 %</small></div><button type="button" className="btn gold" onClick={() => setDialog("calc")}>Рассчитать</button></div>
          </article>
        </div>
      </section>

      <Catalog onBook={toBook} onOpen={(i) => go({ mode: "studio", sel: i })} />

      <section id="about" className="about" aria-labelledby="about-h">
        <h2 id="about-h">Как проходит просмотр</h2>
        <ol>
          <li><h3>Выбираете машину</h3><p>Подойдите к ней в гараже, примерьте цвет, покрутите в светлой студии.</p></li>
          <li><h3>Называете день</h3><p>Имя, телефон и дата. Больше ничего не спрашиваем.</p></li>
          <li><h3>Приезжаете смотреть</h3><p>Машина стоит под светом, двери открыты. Смотрите столько, сколько нужно.</p></li>
        </ol>
        <p className="muted">GRID 7 придуман как концепт. Настоящего салона, адреса и телефона у него нет.</p>
      </section>

      <section id="contacts" className="contacts" aria-labelledby="con-h"><h2 id="con-h">Запишитесь на просмотр</h2><Booking carId={book} setCarId={setBook} /></section>
    </main>
    {footer}
    {dialog && <Modal label={dialog === "calc" ? "Расчёт рассрочки" : "Предложить цену"} onClose={() => setDialog(null)} className="sheet">{dialog === "calc" ? <Calculator car={car} /> : <Offer car={car} />}</Modal>}
  </>);
}
