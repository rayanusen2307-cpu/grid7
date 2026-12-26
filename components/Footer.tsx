import { CARS, fullName } from "@/lib/cars";

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-top"><p className="logo">GRID <b>7</b></p><p>Концепт для портфолио. Салон вымышленный, не связан с производителями машин.</p></div>
      <h2>3D-модели</h2>
      <ul>
        {CARS.map((c) => (
          <li key={c.id}><span>{fullName(c)}</span><a href={c.credit.url} target="_blank" rel="noreferrer">«{c.credit.title}»</a><span>{c.credit.author}</span><a href="https://creativecommons.org/licenses/by/4.0/deed.ru" target="_blank" rel="noreferrer">{c.credit.license}</a></li>
        ))}
      </ul>
      <p>Модели изменены: приведены к реальной длине, упрощены и сжаты, материалы и цвета сделаны заново, номерные знаки убраны. Шрифт Unbounded, лицензия OFL. Цены, пробег и условия рассрочки придуманы для примера.</p>
    </footer>
  );
}
