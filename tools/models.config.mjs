// Как материалы исходников раскладываются по частям машины. null = деталь не нужна.
const near = (c, r, g, b, t = 26) => Math.abs(c[0] - r) < t && Math.abs(c[1] - g) < t && Math.abs(c[2] - b) < t;
const lum = (c) => (c[0] + c[1] + c[2]) / 3;
const sat = (c) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);

const huracanBody = (c, ctx) => {
  if (c[3] < 128) return "glass";
  if (near(c, 160, 43, 0, 40)) return "paint";
  if (c[2] > c[0] + 40) return "glass";
  if (c[0] > 150 && c[1] < 60) return ctx.p[1] < 0.5 && ctx.p[2] < -1.8 ? "black" : "tail";
  if (c[0] > 180 && c[1] > 110 && c[2] < 90) return ctx.p[2] < -1.8 ? "tail" : "orange";
  if (lum(c) > 225) return ctx.p[2] > 1 ? "lamp" : "chrome";
  if (lum(c) > 120) return "chrome";
  return "black";
};
const huracanMisc = (c, ctx) => {
  if (c[3] < 128) return "lens";
  if (c[0] > 180 && c[1] < 80) return ctx.inWheel ? "caliper" : ctx.p[1] < 0.5 && ctx.p[2] < -1.8 ? "black" : "red";
  if (c[0] > 180 && c[1] > 110 && c[2] < 90) return ctx.p[2] < -1.8 ? "tail" : "orange";
  if (lum(c) > 225) return ctx.p[2] > 1 ? "lamp" : "chrome";
  if (lum(c) > 90) return ctx.inWheel ? "disc" : "chrome";
  if (lum(c) < 12) return "interior";
  return "black";
};
const paganiBody = (c, ctx) => {
  const [x, y, z] = ctx.p;
  if (lum(c) < 60 && Math.abs(x) > 0.58 && Math.abs(x) < 0.94 && y > 0.52 && y < 0.77 && z > 1.45) return "lamp"; // овалы фар
  if (sat(c) > 60) return "tail";
  if (near(c, 180, 174, 172, 9)) return "glass";
  if (lum(c) > 175) return "paint";
  if (lum(c) > 60) return "chrome";
  return "carbon";
};

const config = {
  "720s": { file: "ac2067", length: 4.543, keepPaint: true, map: {
    "McLaren": "paint", "McLaren.black": "carbon", "plastic.black": "black", glass: "glass", "glass.headlights": "lens",
    "headights.emissions": "lamp", "Metal-gray-smaller": "chrome", "backights.emissions": "tail", "backights.off": "tail",
    "Metal-red": "red", Tyres: "black", side_indicators: "orange", mirrors: "mirror", FrontPlaqueImage: null, stand: null,
    Logo1: "rim", Car_rubber_wheel: "rubber", Car_rubber_Glanzwheel: "rubber", rot: "rubber", material: "rubber", Weis: "rubber",
    "Metal-Black": "rim", "Logo.rim_center": "badge", Cromium: "chrome", Messing: "chrome" } },
  vulcan: { file: "c5f6b9", length: 4.807, map: {
    Paint: "paint", BlackGloss: (c, x) => (x.inWheel ? "rim" : "carbon"), Windows: "glass", Interior: "interior", Taillight: "tail",
    Grill__Badge: "mesh", BlackMatt: "black", Chrome: "chrome", NumberPlate: null, WhiteMatt: "carbon", Headlight: "lamp",
    material: "lamp", HeadlightGlass: "lens", Brake_Disc: "disc", "Tire": (c, x) => (x.r < 0.35 ? "chrome" : "rubber"), Rust: "disc", BrakeCaliper: "caliper" } },
  senna: { file: "42a67f", length: 4.744, map: {
    GreyBlack: "carbon", BodyPaint: "paint", BlackMetallic: "gloss", Metallic: "metal", Glass: "lens", Windows: "glass", Headlight: (c, x) => (x.p[2] > 1 && x.p[1] > 0.35 ? "lamp" : "chrome"),
    Seat: "interior", Interior: "metal", Dashboard: "interior", Red_Light: "interior", Baclight: "tail", Crbon: "carbon", OrangeBody: "orange",
    Shining: "chrome", Seat_lining: "interior", Grey: "black", BackLighs: "orange", material: "black", Translucent: "lens",
    "Material.001": null, Material: "interior", Back_Plate: null, screen: "interior",
    wire_162162162: (c, x) => (x.r > 0.72 ? "rubber" : "rim"), wire_135006006: "caliper" }, maxY: 3, maxXZ: 5 },
  huracan: { file: "dc5d8c", length: 4.459, lite: 56_000, map: {
    lambert15SG: huracanBody, lambert16SG: huracanMisc, lambert14SG: "rubber", lambert13SG: "rim", lambert12SG: "badge",
    lambert11SG: "mesh", lambert10SG: "interior", lambert9SG: "interior" } },
  chiron: { file: "1d1da0", length: 4.544, lite: 54_000, map: {
    Color11Mtl: "paint", Sp2Mtl: "carbon", Rim1Mtl: (c, x) => (x.inWheel ? "rim" : "gloss"), Rim2Mtl: "rim", Tire1Mtl: "rubber", Caliper1Mtl: (c, x) => (x.r < 1 ? "caliper" : "chrome"),
    Dosc1Mtl: "disc", A1Mtl: "metal", Daytime1Mtl: "lamp", Light1Mtl: "lamp", V1Mtl: null, V2Mtl: "tail", R1Mtl: "tail", R2Mtl: "tail",
    Meshpart1Mtl: "mirror", Meshpart2Mtl: "lens", Meshpart11Mtl: "chrome", Meshpart14Mtl: "interior", Meshpart19Mtl: "interior", Meshpart20Mtl: "interior",
    Meshpart29Mtl: "badge", Grille1Mtl: "mesh", Grille2Mtl: "black", Grille6Mtl: "black", Glass1Mtl: "glass", Glass2Mtl: "glass", Glass3Mtl: null,
    Guage1Mtl: "interior", Guage2Mtl: "interior", Okay1Mtl: "chrome", Carbon1Mtl: "metal", Carbon2Mtl: null, Color21Mtl: "chrome" } },
  corvette: { file: "2b509d", length: 4.493, map: {
    Car_Paint: "paint", Car_Paint_2: "carbon", TireMaterial: "rubber", material: "rim", Glossy_Plastic: "gloss", Plastic: "black", Brake_Caliper: "caliper",
    Reflectors: "chrome", Mesh: "mesh", Exhaust: "chrome", Brake_Disc: "disc", Chrome: "chrome", Interior: "interior", Tail_Lights_Red_Cover: "tail",
    Tail_Lights_Red_Cover_2: "tail", Spoiler_Light_Cover: "tail", Blinker_Glass_Cover: "lens", Wipers: "black", Exhaust_Housing: "black", Rubber: "black",
    Windows: "glass", Side_Reflectors_Cover: "orange", WindowBorder: "black", Main_Headlight_Lens: "lamp", Daylight_Cover: "lamp", Lug_Nuts: "chrome",
    Headlight_Cover: "lens", Undercarriage: "black", Tail_Lights_White_Cover: "lens", CorvetteWingEmblem: "chrome", Side_Mirrors: "mirror",
    Shadow: null, License_Plate: null, LicensePlate_Frame: null } },
  huayra: { file: "945914", length: 4.605, map: {
    mainbody: paganiBody, main_body1: paganiBody, window: (c) => (lum(c) > 60 ? "glass" : "black"), backmirrorbody: "carbon",
    tyres: (c) => (sat(c) > 60 ? "caliper" : lum(c) > 90 ? "rim" : "rubber"), back: (c) => (sat(c) > 60 ? "tail" : lum(c) > 120 ? "chrome" : "black"),
    rearviewmirror: (c) => (lum(c) > 250 ? "mirror" : lum(c) > 120 ? "paint" : "carbon"), backlight: (c) => (sat(c) > 60 ? "tail" : lum(c) > 60 ? "chrome" : "gloss"),
    grid: "mesh", pagani: "chrome", huayra: "chrome" } },
};
export default config;
