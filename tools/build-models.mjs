// node tools/build-models.mjs <папка с исходными glb> <id>  →  public/models/<id>.glb и <id>-lite.glb
import { NodeIO, Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, prune } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import { MeshBVH } from "three-mesh-bvh";
import * as THREE from "three";
import sharp from "sharp";
import fs from "node:fs";
import CONFIG from "./models.config.mjs";

const [src, id] = process.argv.slice(2);
const cfg = CONFIG[id];
const BUDGET = { full: 330_000, lite: 72_000 };
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(`${src}/${cfg.file}.glb`);

const imgs = new Map();
for (const m of doc.getRoot().listMaterials()) {
  const t = m.getBaseColorTexture();
  if (t) imgs.set(m, await sharp(t.getImage()).ensureAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true }));
}
const ruleFor = (name) => {
  const keys = Object.keys(cfg.map).filter((k) => name === k || new RegExp(`^${k.replace(/[.\\]/g, "\\$&")}\\.\\d+$`).test(name));
  if (!keys.length) throw new Error(`${id}: нет правила для материала ${name}`);
  return cfg.map[keys.sort((a, b) => b.length - a.length)[0]];
};

// 1. Все треугольники в мировых координатах
const T = []; // {p:[9], n:[9], rule, c}
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = new THREE.Matrix4().fromArray(node.getWorldMatrix()), N = new THREE.Matrix3().getNormalMatrix(M), flip = M.determinant() < 0;
  for (const pr of mesh.listPrimitives()) {
    const rule = ruleFor(pr.getMaterial()?.getName() ?? ""); if (rule === null) continue;
    const P = pr.getAttribute("POSITION"), Nn = pr.getAttribute("NORMAL"), UV = pr.getAttribute("TEXCOORD_0"), ix = pr.getIndices(), im = imgs.get(pr.getMaterial());
    const cnt = (ix ?? P).getCount(), v = new THREE.Vector3(), el = [];
    for (let i = 0; i + 2 < cnt; i += 3) {
      const k = [0, 1, 2].map((j) => (ix ? ix.getScalar(i + j) : i + j)); if (flip) k.reverse();
      const p = [], n = []; let u = 0, w = 0;
      for (const j of k) {
        p.push(...v.fromArray(P.getElement(j, el)).applyMatrix4(M).toArray());
        n.push(...(Nn ? v.fromArray(Nn.getElement(j, el)).applyMatrix3(N).normalize().toArray() : [0, 0, 0]));
        if (UV) { UV.getElement(j, el); u += el[0] / 3; w += el[1] / 3; }
      }
      let c = [0, 0, 0, 255];
      if (im) { const { width: W, height: H } = im.info, f = (x) => x - Math.floor(x); const o = (Math.min(H - 1, (f(w) * H) | 0) * W + Math.min(W - 1, (f(u) * W) | 0)) * 4; c = [...im.data.subarray(o, o + 4)]; }
      if (cfg.maxXZ && (Math.abs(p[0]) > cfg.maxXZ || Math.abs(p[2]) > cfg.maxXZ || p[1] > cfg.maxY)) continue;
      T.push({ p, n, rule, c });
    }
  }
}
// 2. Масштаб по длине, центр, пол
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (const t of T) for (let i = 0; i < 9; i++) { const a = i % 3; if (t.p[i] < lo[a]) lo[a] = t.p[i]; if (t.p[i] > hi[a]) hi[a] = t.p[i]; }
const s = cfg.length / (hi[2] - lo[2]), off = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
for (const t of T) for (let i = 0; i < 9; i++) t.p[i] = (t.p[i] - off[i % 3]) * s;

// 3. Колёса: четыре бокса резины → центры и радиусы
const cen = (t) => [(t.p[0] + t.p[3] + t.p[6]) / 3, (t.p[1] + t.p[4] + t.p[7]) / 3, (t.p[2] + t.p[5] + t.p[8]) / 3];
const isRub = (t) => { const r = typeof t.rule === "function" ? t.rule(t.c, { r: 1, inWheel: true, p: cen(t) }) : t.rule; return r === "rubber"; };
const W = {};
for (const t of T) if (isRub(t)) {
  const c = cen(t); if (c[1] > 0.85) continue;
  const k = (c[2] > 0 ? "f" : "r") + (c[0] > 0 ? "l" : "r"), b = (W[k] ??= { lo: [9, 9, 9], hi: [-9, -9, -9] });
  for (let i = 0; i < 9; i++) { const a = i % 3; b.lo[a] = Math.min(b.lo[a], t.p[i]); b.hi[a] = Math.max(b.hi[a], t.p[i]); }
}
for (const b of Object.values(W)) { b.c = b.lo.map((x, a) => (x + b.hi[a]) / 2); b.R = Math.max(b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) / 2; }
const floor = Math.min(...Object.values(W).map((b) => b.lo[1])); // пол там, где шины
const wheelOf = (c) => { for (const [k, b] of Object.entries(W)) { const r = Math.hypot(c[1] - b.c[1], c[2] - b.c[2]) / b.R; if (r < 1.02 && c[0] > b.lo[0] - 0.05 && c[0] < b.hi[0] + 0.05) return { k, r }; } return null; };

// 4. Связные куски: целиком внутри колеса → крутится вместе с ним
const key = (t, j) => `${Math.round(t.p[j * 3] * 5e3)},${Math.round(t.p[j * 3 + 1] * 5e3)},${Math.round(t.p[j * 3 + 2] * 5e3)}`;
const ids = new Map(), par = []; const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
for (const t of T) { t.v = [0, 1, 2].map((j) => { const k = key(t, j); let i = ids.get(k); if (i === undefined) { i = par.length; par.push(i); ids.set(k, i); } return i; }); const a = find(t.v[0]); par[find(t.v[1])] = a; par[find(t.v[2])] = find(a); }
const comp = new Map();
for (const t of T) { const r = find(t.v[0]), w = [0, 1, 2].map((j) => wheelOf(t.p.slice(j * 3, j * 3 + 3))); const ok = w.every((x) => x && x.k === w[0].k); const e = comp.get(r); if (e === undefined) comp.set(r, ok ? w[0].k : null); else if (!ok || e !== w[0].k) comp.set(r, null); }
// Краска, которую не видно снаружи (торпедо, спинки сидений), это салон: цвет кузова её не касается
const shell = (() => { const a = new Float32Array(T.length * 9); T.forEach((t, i) => a.set(t.p, i * 9)); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); return new MeshBVH(g); })();
const OUT = Array.from({ length: 40 }, (_, i) => { const y = 1 - (i / 39) * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)); });
const hidden = (t) => { const c = new THREE.Vector3(...cen(t)), r = new THREE.Ray(); const cabin = Math.abs(c.x) < 0.62 && c.y > 0.3 && c.y < 1.05 && Math.abs(c.z) < 1.05; let gaps = cabin ? 6 : 0;
  for (const d of OUT) { r.origin.copy(c).addScaledVector(d, 0.003); r.direction.copy(d); if (!shell.raycastFirst(r, THREE.DoubleSide, 0, 6) && gaps-- <= 0) return false; } return true; };
const SPIN = new Set(["rubber", "rim", "disc", "chrome", "badge", "gloss", "black", "red", "metal"]);
const groups = new Map();
for (const t of T) {
  const w = wheelOf(cen(t)), whole = comp.get(find(t.v[0]));
  let part = typeof t.rule === "function" ? t.rule(t.c, { r: w ? w.r : 9, inWheel: !!whole, p: cen(t) }) : t.rule;
  if (part === "paint" && hidden(t)) part = "interior";
  const forced = (part === "rubber" || part === "rim") && w;
  const node = SPIN.has(part) && (whole || forced) ? `wheel_${whole ?? w.k}` : "body";
  const g = `${node}|${part}`; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t);
}
// 5. Сварка вершин
const parts = [];
for (const [g, ts] of groups) {
  const [node, part] = g.split("|"), b = node !== "body" ? W[node.slice(6)] : null, o = b ? [b.c[0], b.c[1], b.c[2]] : [0, floor, 0];
  const map = new Map(), pos = [], nor = [], idx = [];
  for (const t of ts) {
    const a = new THREE.Vector3().fromArray(t.p, 0), e1 = new THREE.Vector3().fromArray(t.p, 3).sub(a), e2 = new THREE.Vector3().fromArray(t.p, 6).sub(a), fn = e1.cross(e2); if (fn.length() < 1e-10) continue; fn.normalize();
    const tri = [];
    for (let j = 0; j < 3; j++) {
      const n = t.n.slice(j * 3, j * 3 + 3); if (Math.hypot(...n) < 0.5) n.splice(0, 3, fn.x, fn.y, fn.z);
      const p = t.p.slice(j * 3, j * 3 + 3), k = p.map((x) => Math.round(x * 1e4)).join() + "/" + n.map((x) => Math.round(x * 24)).join();
      let i = map.get(k); if (i === undefined) { i = pos.length / 3; map.set(k, i); pos.push(p[0] - o[0], p[1] - o[1], p[2] - o[2]); nor.push(...n); } tri.push(i);
    }
    if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) idx.push(...tri);
  }
  if (idx.length) parts.push({ node, part, o, pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) });
}
const LOOSE = { paint: 0.45, carbon: 0.8, interior: 3, metal: 3, rubber: 1.6, black: 1.6, mesh: 1.4, disc: 2, chrome: 1.3 };
const simp = (E, lock) => parts.map((p) => {
  const [ix] = MeshoptSimplifier.simplifyWithAttributes(p.idx, p.pos, 3, p.nor, 3, [0.35, 0.35, 0.35], null, 3, E * (cfg.keepPaint && p.part === "paint" ? 0.02 : LOOSE[p.part] ?? 1), ["ErrorAbsolute", ...(lock ? ["LockBorder"] : ["Prune", "Permissive"])]);
  return ix;
});
const total = (a) => a.reduce((x, i) => x + i.length / 3, 0);
// Поиск единой погрешности под бюджет: детали мельчают равномерно
const fit = (budget, lock) => { let a = 1e-5, b = 0.06, best = simp(b, lock); if (total(parts.map((p) => p.idx)) <= budget) return parts.map((p) => p.idx); for (let i = 0; i < 9; i++) { const m = Math.sqrt(a * b), r = simp(m, lock); if (total(r) > budget) a = m; else { b = m; best = r; } } console.log(id, "погрешность, мм", (b * 1000).toFixed(2)); return best; };

// 6. Затенение: лучи по полусфере. Стекло свет не закрывает.
const bvhOf = (sel) => { const a = []; for (const p of parts) if (sel(p)) for (const i of p.idx) a.push(p.pos[i * 3] + p.o[0], p.pos[i * 3 + 1] + p.o[1] - (p.node === "body" ? 2 * floor : floor), p.pos[i * 3 + 2] + p.o[2]); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(a), 3)); return new MeshBVH(g); };
const CLEAR = new Set(["glass", "lens"]);
const all = bvhOf((p) => !CLEAR.has(p.part)); const own = {}; for (const k of Object.keys(W)) own[`wheel_${k}`] = bvhOf((p) => p.node === `wheel_${k}`);
const RAYS = 28, dirs = Array.from({ length: RAYS }, (_, i) => { const z = Math.sqrt((i + 0.5) / RAYS), a = i * 2.39996, r = Math.sqrt(1 - z * z); return new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z); });
const ray = new THREE.Ray(), nn = new THREE.Vector3(), oo = new THREE.Vector3(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const ao = (p, P, N) => { const bvh = p.node === "body" ? all : own[p.node], out = new Uint8Array((P.length / 3) * 4).fill(255);
  for (let i = 0; i < P.length / 3; i++) { nn.fromArray(N, i * 3); if (p.part === "glass" || p.part === "lens") continue; oo.fromArray(P, i * 3).add(new THREE.Vector3(p.o[0], p.o[1] - (p.node === "body" ? 2 * floor : floor), p.o[2])).addScaledVector(nn, 0.004); q.setFromUnitVectors(Z, nn); let h = 0;
    for (const d of dirs) { ray.origin.copy(oo); ray.direction.copy(d).applyQuaternion(q); if (p.node === "body" && ray.direction.y < 0 && -oo.y / ray.direction.y < 0.5) h += 0.6; else { const x = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 1.3); if (x) h += 1 - 0.5 * (x.distance / 1.3); } }
    const v = Math.max(0, 1 - h / RAYS); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = Math.round(255 * v); } return out; };

// 7. Запись
for (const lod of process.argv[4] ? [process.argv[4]] : ["full", "lite"]) {
  const ix = fit((lod === "lite" && cfg.lite) || BUDGET[lod], lod === "full"), d = new Document(), buf = d.createBuffer(), sc = d.createScene(), nodes = {}, mats = {};
  d.createExtension(KHRMeshQuantization).setRequired(true); let tris = 0;
  parts.forEach((p, k) => {
    if (!ix[k].length) return; tris += ix[k].length / 3;
    const re = new Map(), P = [], N = [], I = Array.from(ix[k], (i) => { let j = re.get(i); if (j === undefined) { j = P.length / 3; re.set(i, j); P.push(...p.pos.subarray(i * 3, i * 3 + 3)); N.push(...p.nor.subarray(i * 3, i * 3 + 3)); } return j; });
    const A = ao(p, P, N), pr = d.createPrimitive().setMaterial((mats[p.part] ??= d.createMaterial(p.part)));
    pr.setIndices(d.createAccessor().setType("SCALAR").setArray(new Uint32Array(I)).setBuffer(buf));
    pr.setAttribute("POSITION", d.createAccessor().setType("VEC3").setArray(new Float32Array(P)).setBuffer(buf));
    pr.setAttribute("NORMAL", d.createAccessor().setType("VEC3").setArray(new Float32Array(N)).setBuffer(buf));
    pr.setAttribute("COLOR_0", d.createAccessor().setType("VEC4").setArray(A).setNormalized(true).setBuffer(buf));
    if (!nodes[p.node]) { nodes[p.node] = d.createNode(p.node).setMesh(d.createMesh(p.node)); if (p.node !== "body") nodes[p.node].setTranslation([p.o[0], p.o[1] - floor, p.o[2]]); sc.addChild(nodes[p.node]); }
    nodes[p.node].getMesh().addPrimitive(pr);
  });
  await d.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: lod === "full" ? 15 : 13, quantizeNormal: 10 }));
  const out = `public/models/${id}${lod === "lite" ? "-lite" : ""}.glb`; await io.write(out, d);
  console.log(id, lod, (tris / 1000).toFixed(0) + "k", (fs.statSync(out).size / 1e6).toFixed(2) + " МБ", "колёс", Object.keys(nodes).length - 1);
}
fs.mkdirSync("tools/meta", { recursive: true });
fs.writeFileSync(`tools/meta/${id}.json`, JSON.stringify({ source: T.length, size: hi.map((x, i) => +((x - lo[i]) * s).toFixed(3)), wheels: Object.fromEntries(Object.entries(W).map(([k, b]) => [k, [...b.c.map((x) => +x.toFixed(3)), +b.R.toFixed(3)]])) }));
