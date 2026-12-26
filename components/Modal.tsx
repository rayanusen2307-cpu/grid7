"use client";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";

const CloseContext = createContext<(after?: () => void) => void>(() => {});
/** Закрыть окно изнутри, при желании с действием после анимации */
export const useClose = () => useContext(CloseContext);

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Родной <dialog>: Esc, ловушка фокуса и фон от браузера. Если передан origin, окно вырастает из него и возвращается туда же. */
export function Modal({ label, origin, onClose, children, className = "" }: { label: string; origin?: HTMLElement | null; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), back = useRef<Element | null>(null), after = useRef<(() => void) | undefined>(undefined), closing = useRef(false);

  const frames = () => {
    const d = ref.current!, a = origin?.getBoundingClientRect(), b = d.getBoundingClientRect();
    if (!a || !b.width) return [{ opacity: 0, transform: "scale(.97)" }, { opacity: 1, transform: "none" }];
    const cut = `inset(0 0 ${Math.max(0, 100 - ((a.height / a.width) * b.width * 100) / b.height)}% 0 round 20px)`;
    return [{ opacity: 0.4, transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`, clipPath: cut }, { opacity: 1, transform: "none", clipPath: "inset(0 0 0% 0 round 20px)" }];
  };
  useEffect(() => {
    const d = ref.current!; back.current = origin ?? document.activeElement;
    if (!d.open) d.showModal();
    if (!calm()) d.animate(frames(), { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- анимация появления нужна один раз
  }, []);

  const close = (then?: () => void) => {
    const d = ref.current; if (!d || closing.current) return; closing.current = true; after.current = then;
    if (calm()) return d.close();
    d.dataset.closing = ""; d.animate(frames().reverse(), { duration: 260, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" }).finished.then(() => d.close());
  };
  return (
    <dialog ref={ref} aria-label={label} className={`modal ${className}`}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClose={() => { (back.current as HTMLElement | null)?.focus?.({ preventScroll: true }); onClose(); after.current?.(); }}
      onPointerDown={(e) => { if (e.target === ref.current) { const b = ref.current!.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close(); } }}>
      <button className="x" type="button" aria-label="Закрыть" onClick={() => close()}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <CloseContext value={close}>{children}</CloseContext>
    </dialog>
  );
}
