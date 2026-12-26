export type Paint = { id: string; name: string; hex: string; metal: number };
export type Pose = { yaw: number; pitch: number; w: number; h: number };
export type AngleId = "quarter" | "front" | "side" | "rear" | "top";
export type Category = "track" | "hyper" | "coupe";

export type Car = {
  id: string; brand: string; model: string; year: number; text: string;
  category: Category[]; power: number;
  /** null: завод не публиковал разгон до 100 км/ч */
  accel: number | null;
  price: number; mileage: number; length: number;
  factory: Paint;
  /** Поза камеры в гараже: угол от носа, наклон, ширина и высота кадра в метрах */
  garage: Pose;
  /** Точки фар, если в модели нет отдельного материала ламп */
  lamps?: [number, number, number][];
  credit: { title: string; author: string; url: string; license: string };
};

const by = (title: string, author: string, uid: string) => ({ title, author, url: `https://sketchfab.com/3d-models/${uid}`, license: "CC BY 4.0" });

export const PAINTS: Paint[] = [
  { id: "black", name: "Чёрный", hex: "#0b0c0e", metal: 0.4 },
  { id: "grey", name: "Серый", hex: "#6d7278", metal: 0.75 },
  { id: "gold", name: "Золотой", hex: "#b88a2c", metal: 0.85 },
  { id: "blue", name: "Голубой", hex: "#4f9fcb", metal: 0.55 },
  { id: "red", name: "Красный", hex: "#b10d12", metal: 0.35 },
];

export const CARS: Car[] = [
  {
    id: "720s", brand: "McLaren", model: "720S", year: 2019,
    text: "Двери вверх, лишнего ноль. Воздух проходит сквозь кузов, а не вокруг него.",
    category: ["coupe"], power: 720, accel: 2.9, price: 165_000_000, mileage: 8_400, length: 4.543,
    factory: { id: "factory", name: "Белый", hex: "#e9e9e6", metal: 0.05 },
    garage: { yaw: 0.62, pitch: 0.12, w: 4.9, h: 2.3 },
    credit: by("Mclaren 720s", "Andrew Deltoro", "ac20678eb5fc451a98de7ae6b42e66c7"),
  },
  {
    id: "vulcan", brand: "Aston Martin", model: "Vulcan", year: 2016,
    text: "Дороги общего пользования не для неё. V12 на семь литров и крыло, которое видно с другого конца трека.",
    category: ["track"], power: 831, accel: null, price: 1_450_000_000, mileage: 1_900, length: 4.807,
    factory: { id: "factory", name: "Красный гоночный", hex: "#96060c", metal: 0.45 },
    garage: { yaw: 0.6, pitch: 0.12, w: 5.2, h: 2.4 },
    credit: by("2016 Aston Martin Vulcan", "Naitik-choudhary", "c5f6b96a6c1c45e7b8d9de7b61fac547"),
  },
  {
    id: "senna", brand: "McLaren", model: "Senna", year: 2019,
    text: "Построена ради одного: быстрее пройти поворот. Карбон, огромное крыло и стекло в дверях.",
    category: ["track", "hyper"], power: 800, accel: 2.8, price: 890_000_000, mileage: 2_300, length: 4.744,
    factory: { id: "factory", name: "Графит", hex: "#2f3338", metal: 0.75 },
    garage: { yaw: 0.66, pitch: 0.13, w: 5.1, h: 2.4 },
    credit: by("McLaren Senna", "LiteBeet", "42a67f79f3d64ba58c7746b6d48d0ab7"),
  },
  {
    id: "huracan", brand: "Lamborghini", model: "Huracán", year: 2015,
    text: "Острый нос, плоская крыша, ни одной мягкой линии. V10 без турбин и полный привод.",
    category: ["coupe"], power: 610, accel: 3.2, price: 118_000_000, mileage: 14_600, length: 4.459,
    factory: { id: "factory", name: "Оранжевый", hex: "#d23a00", metal: 0.35 },
    garage: { yaw: 0.6, pitch: 0.12, w: 4.9, h: 2.3 },
    credit: by("Lamborghini huracan", "jkazulyblanco", "dc5d8c922ada44cc87d4bd4f7d147929"),
  },
  {
    id: "chiron", brand: "Bugatti", model: "Chiron", year: 2019,
    text: "Шестнадцать цилиндров и тишина в салоне. Скорость, которую почти не замечаешь.",
    category: ["hyper"], power: 1500, accel: 2.4, price: 1_980_000_000, mileage: 3_100, length: 4.544,
    factory: { id: "factory", name: "Белый с карбоном", hex: "#eceae6", metal: 0.05 },
    garage: { yaw: -0.55, pitch: 0.12, w: 4.9, h: 2.3 },
    credit: by("Bugatti Chiron Sport", "syn", "1d1da07ee9dd4324a3b3f1572153a3ab"),
  },
  {
    id: "corvette", brand: "Chevrolet", model: "Corvette Stingray", year: 2014,
    text: "Длинный капот, мотор спереди, водитель почти на задней оси. Простой рецепт, от которого трудно отказаться.",
    category: ["coupe"], power: 466, accel: 4.2, price: 39_900_000, mileage: 27_500, length: 4.493,
    factory: { id: "factory", name: "Жёлтый", hex: "#eba400", metal: 0.15 },
    garage: { yaw: -0.6, pitch: 0.12, w: 4.9, h: 2.3 },
    credit: by("Chevrolet Corvette (C7)", "Martin Trafas", "2b509d1bce104224b147c81757f6f43a"),
  },
  {
    id: "huayra", brand: "Pagani", model: "Huayra", year: 2013,
    text: "Скульптура с V12. Каждый болт сделан так, чтобы на него смотрели.",
    category: ["hyper"], power: 730, accel: null, price: 1_620_000_000, mileage: 4_700, length: 4.605,
    factory: { id: "factory", name: "Серебро", hex: "#b9bdc1", metal: 0.8 },
    garage: { yaw: -0.62, pitch: 0.12, w: 4.9, h: 2.3 },
    credit: by("Pagani Huaryra", "unleasharun", "9459144183d84434aabb592e540be03d"),
  },
];

export const ANGLES: { id: AngleId; name: string; pose: Pose }[] = [
  { id: "quarter", name: "Три четверти", pose: { yaw: 0.68, pitch: 0.17, w: 4.7, h: 2.2 } },
  { id: "front", name: "Спереди", pose: { yaw: 0, pitch: 0.1, w: 3.5, h: 2.1 } },
  { id: "side", name: "Сбоку", pose: { yaw: Math.PI / 2, pitch: 0.06, w: 5.3, h: 2.2 } },
  { id: "rear", name: "Сзади", pose: { yaw: Math.PI, pitch: 0.14, w: 3.5, h: 2.1 } },
  { id: "top", name: "Сверху", pose: { yaw: Math.PI / 2, pitch: 1.5, w: 5.2, h: 2.8 } },
];

export const CATEGORIES: { id: "all" | Category; name: string }[] = [
  { id: "all", name: "Все" }, { id: "track", name: "Трек" }, { id: "hyper", name: "Гиперкары" }, { id: "coupe", name: "Купе" },
];

export const fullName = (c: Car) => `${c.brand} ${c.model}`;
export const paintsOf = (c: Car) => [c.factory, ...PAINTS];
export const accelText = (c: Car) => (c.accel ? `${c.accel.toLocaleString("ru-RU", { minimumFractionDigits: 1 })} с` : "нет данных завода");
/** Файл из public с учётом подпапки, в которой лежит сайт (на GitHub Pages это /grid7) */
export const asset = (path: string) => `${process.env.NEXT_PUBLIC_BASE ?? ""}${path}`;
export const modelUrl = (id: string, lite = false) => asset(`/models/${id}${lite ? "-lite" : ""}.glb`);
