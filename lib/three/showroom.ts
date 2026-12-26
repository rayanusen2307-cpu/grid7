import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ANGLES, asset, CARS, modelUrl, type AngleId, type Paint, type Pose } from "../cars";
import { carMaterials, setPaint, shared, type CarMaterials, type CarUniforms } from "./materials";
import { buildGarage, garageEnvScene, R, slotAngle, slotPos, studioEnvScene } from "./garage";

export type Mode = "row" | "car" | "studio";
export type Insets = { l: number; r: number; t: number; b: number };
type Shot = { x: number; y: number; z: number; yaw: number; pitch: number; dist: number; ox: number; oy: number };
type Handlers = { onHover(i: number | null): void; onIndex(i: number): void; onPick(i: number): void; onAngleLost(): void };

type CarNode = {
  i: number; group: THREE.Group; lite: THREE.Object3D; full: THREE.Object3D | null; loading: Promise<void> | null;
  mats: CarMaterials; u: CarUniforms; shadow: THREE.MeshBasicMaterial; glow: THREE.SpriteMaterial; pool: THREE.MeshBasicMaterial;
  box: THREE.Mesh; lamp: number; wheels: THREE.Object3D[]; roll: number; paint: string;
};

const FOV = 35, TAN = Math.tan((FOV * Math.PI) / 360), LEVELS = [1, 0.8, 0.65, 0.5, 0.4];
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const linear = (t: number) => t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const RIMS: Record<string, string> = { "720s": "#8d9196", vulcan: "#2c2d30", senna: "#55585d", huracan: "#a9adb2", chiron: "#6d7075", corvette: "#5b5e62", huayra: "#b5b8bc" };

export class Showroom {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  private mirror = new THREE.PerspectiveCamera();
  private garage = buildGarage();
  private cars: CarNode[] = [];
  private refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private overlay: { scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial };
  private env!: { a: THREE.Texture; b: THREE.Texture };
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private tweens = new Map<string, { from: number; to: number; t0: number; dur: number; ease: (t: number) => number; set: (v: number) => void; done?: () => void }>();
  private W = 1; private Hpx = 1; private level = 0; private base = 1; private slow = 0;
  private raf = 0; private last = 0; private until = 0; private visible = true; private ready = false; private dead = false;
  private mode: Mode = "row"; private sel = 3; private stage: CarNode | null = null; private guests = new Set<CarNode>(); private studio = 0;
  private row = 3; private rowTo = 3; private hover: number | null = null;
  private shot: Shot = { x: 0, y: 0.8, z: 0, yaw: 0, pitch: 0.05, dist: 16, ox: 0, oy: 0 };
  private flight: { from: Shot; t0: number; dur: number } | null = null;
  private angle: AngleId = "quarter"; private free = { yaw: 0, pitch: 0, zoom: 1, vy: 0, vp: 0, zoomTo: 1 };
  private look = { x: 0, y: 0, tx: 0, ty: 0 };
  private insets: Insets = { l: 0, r: 0, t: 0, b: 0 };
  private ptr = new Map<number, { x: number; y: number }>(); private drag: { x: number; y: number; moved: number; row: number; t: number; v: number } | null = null; private pinch = 0;
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2();
  private off: (() => void)[] = [];
  label: HTMLElement | null = null;
  /** Время каждого кадра в мс: читают замеры в tools/measure.mjs */
  times: number[] = [];

  constructor(private canvas: HTMLCanvasElement, private h: Handlers, private reduced: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    const r = this.renderer;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.autoClear = false; r.setClearColor("#0a0b0c", 1); r.info.autoReset = false;
    this.scene.add(this.garage.group);
    this.garage.floor.material.uniforms.tRefl.value = this.refl.texture;
    const mat = new THREE.ShaderMaterial({ uniforms: { a: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: "void main(){ gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: "uniform float a; void main(){ gl_FragColor = vec4(243./255., 240./255., 236./255., a); }" });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false;
    this.overlay = { scene: new THREE.Scene().add(q), cam: new THREE.OrthographicCamera(), mat };
    this.bind();
  }

  // ---------- загрузка ----------
  async load(onProgress: (p: number) => void) {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- это метод декодера, не хук
    MeshoptDecoder.useWorkers?.(2);
    const tex = new THREE.TextureLoader(), got = CARS.map(() => 0);
    const order = [3, 2, 4, 1, 5, 0, 6];
    const parts = await Promise.all(order.map(async (i) => {
      const c = CARS[i], res = await fetch(modelUrl(c.id, true));
      if (!res.ok) throw new Error(`${c.id}: ${res.status}`);
      const total = Number(res.headers.get("content-length")) || 6e5, rd = res.body!.getReader(), chunks: Uint8Array[] = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; got[i] = Math.min(1, n / total); onProgress(got.reduce((a, b) => a + b, 0) / CARS.length); }
      const buf = await new Blob(chunks as BlobPart[]).arrayBuffer();
      return { i, gltf: await this.loader.parseAsync(buf, ""), shadow: await tex.loadAsync(asset(`/shadows/${c.id}.webp`)) };
    }));
    if (this.dead) return;
    parts.sort((a, b) => a.i - b.i);
    this.buildEnv();
    const dot = this.dot();
    for (const p of parts) this.cars.push(this.buildCar(p.i, p.gltf.scene, p.shadow, dot));
    this.resize();
    // Шейдеры собираем заранее и для буфера отражений, и для экрана: иначе первый подъезд дёрнется
    this.layout(true); this.place();
    this.renderer.setRenderTarget(this.refl); const j1 = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null); const j2 = this.renderer.compileAsync(this.scene, this.camera);
    await Promise.all([j1, j2, this.renderer.compileAsync(this.overlay.scene, this.overlay.cam)]);
    if (this.dead) return;
    for (const s of [1, 0.5, 0]) { this.studio = s; this.stage = this.cars[3]; this.render(); await new Promise((r) => setTimeout(r, 0)); }
    this.stage = null; this.ready = true;
  }

  /** Включить свет: лампы загораются по очереди слева направо */
  lightsOn() {
    const s = this.garage.sign;
    if (this.reduced) { shared.uSweep.value = 40; s.uSign.value = 1; this.signLevel(1); }
    else { this.tween("sweep", -13, 17, 1900, linear, (v) => (shared.uSweep.value = v)); this.tween("sign", 0.12, 1, 700, easeOut, (v) => { s.uSign.value = v; this.signLevel(v); }, undefined, 900); }
    this.kick(200);
  }
  darken() { shared.uSweep.value = -40; this.garage.sign.uSign.value = 0.12; this.signLevel(0.12); }
  private signLevel(v: number) { this.garage.sign.face.color.set("#eef5ff").multiplyScalar(v * 1.5); this.garage.sign.gold.color.set("#c9a646").multiplyScalar(v * 1.6); }

  private buildEnv() {
    const r = this.renderer, p = new THREE.PMREMGenerator(r), size = this.canvas.clientWidth < 700 ? 256 : 512;
    const o = { size, position: new THREE.Vector3(0, 0.9, -0.5) };
    const a = p.fromScene(garageEnvScene(), 0, 0.1, 60, o), b = p.fromScene(studioEnvScene(), 0.02, 0.1, 60, o);
    this.env = { a: a.texture, b: b.texture }; p.dispose();
    this.scene.traverse((m) => { const s = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (s?.isMeshStandardMaterial) { s.envMap = a.texture; s.envMapIntensity = 0.55; } });
  }
  private dot() {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!, k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    k.addColorStop(0, "#fff"); k.addColorStop(0.12, "rgba(230,240,255,.55)"); k.addColorStop(0.4, "rgba(200,220,255,.1)"); k.addColorStop(1, "rgba(200,220,255,0)"); g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private dress(root: THREE.Object3D, mats: CarMaterials) {
    const wheels: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (o.name.startsWith("wheel_")) wheels.push(o);
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const part = (m.material as THREE.Material).name, g = m.geometry;
      if (g.hasAttribute("color")) { g.setAttribute("ao", g.getAttribute("color")); g.deleteAttribute("color"); } // одинаковые колёса делят геометрию
      m.material = mats[part]; m.userData.part = part;
      m.renderOrder = part === "glass" ? 3 : part === "lens" ? 2 : 0;
    });
    return wheels;
  }

  private buildCar(i: number, lite: THREE.Object3D, shadowTex: THREE.Texture, dot: THREE.Texture): CarNode {
    const c = CARS[i], group = new THREE.Group();
    group.position.copy(slotPos(i)); group.rotation.y = slotAngle(i); group.updateMatrixWorld(true);
    const f = c.factory, col = new THREE.Color(f.hex);
    const u: CarUniforms = { uDim: { value: 0.84 }, uStage: { value: 0 }, uEnvB: { value: this.env.b }, uRotB: { value: new THREE.Matrix3() }, uInv: { value: group.matrixWorld.clone().invert() }, uA: { value: col.clone() }, uB: { value: col.clone() }, uMA: { value: f.metal }, uMB: { value: f.metal }, uWave: { value: 1.1 }, uLen: { value: c.length } };
    const mats = carMaterials(u, RIMS[c.id]);
    for (const m of Object.values(mats)) { m.envMap = this.env.a; m.name = "car"; }
    const wheels = this.dress(lite, mats);
    // Точки фар: средние левая и правая по материалу ламп
    const acc = [[0, 0, 0, 0], [0, 0, 0, 0]], v = new THREE.Vector3();
    lite.updateMatrixWorld(true);
    lite.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.userData.part !== "lamp") return; const p = m.geometry.getAttribute("position"); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld); if (v.z < 1) continue; const s = acc[v.x > 0 ? 0 : 1]; s[0] += v.x; s[1] += v.y; s[2] += v.z; s[3]++; } });
    const lamps = c.lamps ?? acc.filter((s) => s[3]).map((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3] + 0.12] as [number, number, number]);
    const glow = new THREE.SpriteMaterial({ map: dot, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, color: "#dfeaff" });
    for (const [x, y, z] of lamps) { const s = new THREE.Sprite(glow); s.position.set(x, y, z); s.scale.setScalar(0.72); s.renderOrder = 5; group.add(s); }
    const pool = new THREE.MeshBasicMaterial({ map: dot, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, color: "#8fa3bd" });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 6).rotateX(-Math.PI / 2).translate(0, 0.012, c.length / 2 + 1.3), pool); pm.renderOrder = 2; pm.userData.skipMirror = true; group.add(pm);
    const shadow = new THREE.MeshBasicMaterial({ color: "#000", alphaMap: shadowTex, transparent: true, depthWrite: false, opacity: 0.9 });
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 8.2).rotateX(-Math.PI / 2).translate(0, 0.006, 0), shadow); sm.renderOrder = 1; sm.userData.skipMirror = true;
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, c.length).translate(0, 0.65, 0)); box.visible = false;
    group.add(lite, sm, box); this.scene.add(group);
    return { i, group, lite, full: null, loading: null, mats, u, shadow, glow, pool, box, lamp: 0, wheels, roll: 0, paint: f.id };
  }

  /** Полная версия: греем по одному мешу за кадр, чтобы загрузка в видеопамять не роняла кадры */
  private loadFull(c: CarNode) {
    c.loading ??= (async () => {
      try {
        const g = (await this.loader.loadAsync(modelUrl(CARS[c.i].id))).scene; if (this.dead) return;
        const wheels = this.dress(g, c.mats), warm = new THREE.Scene().add(g), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), list: THREE.Mesh[] = [];
        g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { list.push(o as THREE.Mesh); o.visible = false; } });
        for (const m of list) {
          await new Promise(requestAnimationFrame); if (this.dead) return;
          m.visible = true; m.frustumCulled = false; this.renderer.setRenderTarget(rt); this.renderer.render(warm, this.camera); this.renderer.setRenderTarget(null); m.visible = false; m.frustumCulled = true;
        }
        list.forEach((m) => (m.visible = true)); rt.dispose();
        c.full = g; g.visible = false; c.group.add(g); c.wheels.push(...wheels); this.lod(); this.kick();
      } catch { c.loading = null; /* остаётся лёгкая версия */ }
    })();
  }
  private lod() { for (const c of this.cars) { const f = !!c.full && ((this.mode !== "row" && c.i === this.sel) || c === this.stage || this.guests.has(c)); c.lite.visible = !f; if (c.full) c.full.visible = f; } }

  // ---------- команды из интерфейса ----------
  setInsets(i: Insets) { if (JSON.stringify(i) === JSON.stringify(this.insets)) return; this.insets = i; if (this.ready && !this.flight) this.fly(350); }

  setView(mode: Mode, sel: number, instant = false) {
    const was = this.mode, prev = this.sel; if (mode === was && sel === prev && !instant) return;
    this.mode = mode; this.sel = sel; if (!this.cars.length) return;
    const car = this.cars[sel], quick = instant || this.reduced, resetFree = () => { this.free = { yaw: 0, pitch: 0, zoom: 1, vy: 0, vp: 0, zoomTo: 1 }; };
    this.look.tx = this.look.ty = 0;
    if (mode === "row") this.row = this.rowTo = sel;
    else this.loadFull(car);
    if (mode === "studio" && was === "studio" && sel !== prev && !instant) { this.swap(this.cars[prev], car); this.lights(); this.lod(); return; }
    resetFree();
    if (mode === "studio") {
      this.endSwap(); this.stage = car; this.angle = "quarter";
      this.tween("studio", this.studio, 1, quick ? 0 : 1000, easeInOut, (v) => (this.studio = v));
    } else if (this.studio > 0) {
      this.endSwap(); this.stage = this.cars[was === "studio" ? prev : sel];
      this.tween("studio", this.studio, 0, quick ? 0 : 900, easeInOut, (v) => (this.studio = v), () => { this.stage = null; this.lod(); });
    }
    this.lights(quick); this.lod(); this.fly(quick ? 0 : mode === "studio" || was === "studio" ? 1500 : 1400);
  }

  setIndex(i: number) { this.rowTo = clamp(i, 0, 6); if (this.reduced) this.row = this.rowTo; this.h.onIndex(Math.round(this.rowTo)); this.kick(); }
  setHover(i: number | null) { if (i === this.hover) return; this.hover = i; this.h.onHover(i); this.lights(); }

  setColor(i: number, p: Paint, instant = false) {
    const c = this.cars[i]; if (!c || c.paint === p.id) return; c.paint = p.id; setPaint(c.u, p);
    const len = 1.06; if (instant || this.reduced) { c.u.uWave.value = len; this.tweens.delete("wave" + i); this.kick(); }
    else this.tween("wave" + i, 0, len, 600, linear, (v) => (c.u.uWave.value = v));
  }

  setAngle(a: AngleId) { this.angle = a; Object.assign(this.free, { vy: 0, vp: 0, yaw: 0, pitch: 0, zoom: 1, zoomTo: 1 }); this.fly(this.reduced ? 0 : 1300); }
  nudge(dy: number, dp: number) { this.free.vy += dy; this.free.vp += dp; this.h.onAngleLost(); this.kick(); }
  zoom(k: number) { this.free.zoomTo = clamp(this.free.zoomTo * k, 0.5, 1.35); if (this.reduced) this.free.zoom = this.free.zoomTo; this.kick(); }

  setVisible(v: boolean) { this.visible = v; if (v) this.kick(); }

  // ---------- свет и машины ----------
  private lights(quick = false) {
    const focus = this.mode === "row" ? null : this.sel;
    for (const c of this.cars) {
      const hot = this.hover === c.i, dim = focus === null ? (hot ? 1.3 : 0.84) : c.i === focus ? 0.92 : 0.04, lamp = focus === c.i || (focus === null && hot) ? 1 : 0, ms = quick ? 0 : focus === null ? 350 : 1000;
      if (c.u.uDim.value !== dim) this.tween("dim" + c.i, c.u.uDim.value, dim, ms, easeOut, (v) => (c.u.uDim.value = v));
      if (c.lamp !== lamp) this.tween("lamp" + c.i, c.lamp, lamp, quick ? 0 : 450, easeOut, (v) => { c.lamp = v; c.mats.lamp.emissiveIntensity = v * 3.2; c.mats.tail.emissiveIntensity = 0.05 + v * 1.1; }, undefined, focus === c.i ? 350 : 0);
    }
    const w = focus === null ? 1 : 0.34; if (shared.uWorld.value !== w) this.tween("world", shared.uWorld.value, w, quick ? 0 : 1000, easeOut, (v) => (shared.uWorld.value = v));
    this.kick();
  }

  /** В студии: старая машина уезжает носом вперёд, новая приезжает следом. Камера незаметно переносится на место новой. */
  private swap(a: CarNode, b: CarNode) {
    this.endSwap();
    const pb = slotPos(b.i), ya = slotAngle(a.i), yb = slotAngle(b.i), q = new THREE.Vector3(this.shot.x, 0, this.shot.z).sub(slotPos(a.i)).applyAxisAngle(new THREE.Vector3(0, 1, 0), yb - ya).add(pb);
    this.shot.x = q.x; this.shot.z = q.z; this.shot.yaw += yb - ya; if (this.flight) this.flight = null;
    this.stage = b; this.guests = new Set([a]);
    const dir = new THREE.Vector3(Math.sin(yb), 0, Math.cos(yb)), move = (c: CarNode, d: number) => { const old = c.roll; c.roll = d; c.group.position.copy(pb).addScaledVector(dir, d); c.group.rotation.y = yb; for (const w of c.wheels) w.rotation.x += (d - old) / 0.35; };
    a.roll = 0; b.roll = this.reduced ? 0 : -13; b.group.position.copy(pb).addScaledVector(dir, b.roll);
    if (this.reduced) { this.endSwap(); this.fly(0); return; }
    this.tween("out", 0, 14, 1000, (t) => t * t, (v) => move(a, v), () => this.endSwap());
    this.tween("in", -13, 0, 1500, (t) => 1 - Math.pow(1 - t, 3.2), (v) => move(b, v), undefined, 180);
    this.fly(1300);
  }
  private endSwap() {
    this.tweens.delete("out"); if (this.mode !== "studio" || this.reduced) this.tweens.delete("in");
    for (const c of this.guests) this.home(c);
    this.guests.clear(); if (!this.tweens.has("in")) for (const c of this.cars) this.home(c); this.lod();
  }
  private home(c: CarNode) { c.group.position.copy(slotPos(c.i)); c.group.rotation.y = slotAngle(c.i); c.roll = 0; }

  // ---------- камера ----------
  private target(): Shot {
    const W = this.W, H = this.Hpx, asp = W / H, n = clamp((asp - 0.75) / 0.65, 0, 1), { l, r, t, b } = this.insets;
    if (this.mode === "row") {
      const k = 1 - 0.5 * n, a = slotAngle(this.row) * k, rr = R - 1.4;
      const one = 1.42 / (TAN * asp), all = 9.3 / (TAN * asp), dist = (one + (Math.min(all, 21) - one) * n) * (1 - Math.min(1, Math.abs(this.row - 3)) * 0.06 * n);
      return { x: Math.sin(a) * rr, y: 1.12, z: Math.cos(a) * rr - R + 1, yaw: a, pitch: 0.02, dist: Math.max(6.5, dist), ox: 0, oy: n < 0.5 ? b / 2 / H - 0.02 : 0.03 };
    }
    const c = CARS[this.sel], p: Pose = this.mode === "car" ? c.garage : ANGLES.find((x) => x.id === this.angle)!.pose, free = this.free;
    const fw = Math.max(0.3, (W - l - r) / W), fh = Math.max(0.25, (H - t - b) / H), slim = asp < 1 && this.mode === "car";
    const yaw = slim ? p.yaw * 0.72 : p.yaw, w = slim ? p.w * 0.74 : p.w, m = 1;
    const dist = Math.max((w * m) / 2 / (TAN * asp * fw), (p.h * m) / 2 / (TAN * fh)) + 0.8, pos = slotPos(this.sel);
    return { x: pos.x, y: p.pitch > 1 ? 0.4 : 0.56, z: pos.z, yaw: slotAngle(this.sel) + yaw + free.yaw, pitch: clamp(p.pitch + free.pitch, 0.015, 1.5), dist: dist * free.zoom, ox: (l - r) / 2 / W, oy: (b - t) / 2 / H };
  }
  private layout(snap = false) { if (snap) { this.flight = null; this.shot = this.target(); } }
  private fly(dur: number) { if (dur <= 0) { this.flight = null; this.shot = this.target(); } else { const to = this.target(), from = { ...this.shot }; while (from.yaw - to.yaw > Math.PI) from.yaw -= 2 * Math.PI; while (from.yaw - to.yaw < -Math.PI) from.yaw += 2 * Math.PI; this.flight = { from, t0: performance.now(), dur }; } this.kick(); }
  private place() {
    const s = this.shot, yaw = s.yaw + this.look.x, pitch = clamp(s.pitch + this.look.y, 0.012, 1.52), c = Math.cos(pitch);
    this.camera.position.set(s.x + Math.sin(yaw) * c * s.dist, s.y + Math.sin(pitch) * s.dist, s.z + Math.cos(yaw) * c * s.dist);
    this.camera.up.set(0, 1, 0); if (pitch > 1.3) this.camera.up.set(-Math.sin(yaw), 0.0001, -Math.cos(yaw));
    this.camera.lookAt(s.x, s.y, s.z); this.camera.aspect = this.W / this.Hpx;
    this.camera.setViewOffset(this.W, this.Hpx, -s.ox * this.W, s.oy * this.Hpx, this.W, this.Hpx); this.camera.updateMatrixWorld(true);
  }

  // ---------- цикл ----------
  private tween(k: string, from: number, to: number, dur: number, ease: (t: number) => number, set: (v: number) => void, done?: () => void, delay = 0) {
    if (dur <= 0) { this.tweens.delete(k); set(to); done?.(); this.kick(); return; }
    set(from); this.tweens.set(k, { from, to, t0: performance.now() + delay, dur, ease, set, done }); this.kick();
  }
  private kick(ms = 60) { this.until = Math.max(this.until, performance.now() + ms); if (!this.raf && this.ready && this.visible && !this.dead) { this.last = 0; this.raf = requestAnimationFrame(this.tick); } }

  private tick = (now: number) => {
    this.raf = 0; if (this.dead || !this.visible) return;
    const dtRaw = this.last ? now - this.last : 0, dt = Math.min(dtRaw || 16, 50) / 1000; this.last = now;
    if (dtRaw) { this.times.push(dtRaw); if (this.times.length > 2000) this.times.shift(); this.adapt(dtRaw); }
    let busy = false; const T = performance.now();
    for (const [k, w] of [...this.tweens]) { busy = true; const t = clamp((T - w.t0) / w.dur, 0, 1); if (T >= w.t0) w.set(w.from + (w.to - w.from) * w.ease(t)); if (t >= 1 && this.tweens.get(k) === w) { this.tweens.delete(k); w.done?.(); } }
    const f = this.free, damp = (a: number, b: number, k: number) => (Math.abs(b - a) < 1e-4 ? b : a + (b - a) * (1 - Math.exp(-dt * k)));
    if (this.row !== this.rowTo) { this.row = damp(this.row, this.rowTo, this.drag ? 22 : 6.5); busy = true; }
    if (Math.abs(f.vy) + Math.abs(f.vp) > 1e-4 && !this.drag) { f.yaw += f.vy; f.pitch += f.vp; const k = Math.exp(-dt * 4.2); f.vy *= k; f.vp *= k; this.limit(); busy = true; } else if (!this.drag) f.vy = f.vp = 0;
    if (f.zoom !== f.zoomTo) { f.zoom = damp(f.zoom, f.zoomTo, 9); busy = true; }
    if (this.look.x !== this.look.tx || this.look.y !== this.look.ty) { this.look.x = damp(this.look.x, this.look.tx, 3); this.look.y = damp(this.look.y, this.look.ty, 3); busy = true; }
    const to = this.target();
    if (this.flight) {
      const { from, t0, dur } = this.flight, t = clamp((T - t0) / dur, 0, 1), e = easeInOut(t); busy = true;
      for (const k of Object.keys(to) as (keyof Shot)[]) this.shot[k] = from[k] + (to[k] - from[k]) * e;
      if (t >= 1) { this.flight = null; this.shot = to; }
    } else this.shot = to;
    this.place(); this.render(); this.moveLabel();
    if (busy || this.drag) this.until = Math.max(this.until, T + 60);
    if (T < this.until) this.raf = requestAnimationFrame(this.tick);
  };

  private limit() { const f = this.free; if (this.mode === "car") { // камера не выходит за стеллажи у боковых стен
      const s = this.target(), b = slotAngle(this.sel) + CARS[this.sel].garage.yaw, wall = (x: number) => Math.asin(clamp((x - s.x) / s.dist, -1, 1));
      f.yaw = clamp(f.yaw, Math.max(-0.95, wall(-10.2) - b), Math.min(0.95, wall(10.2) - b)); f.pitch = clamp(f.pitch, -0.09, 0.3);
    } else { const p = ANGLES.find((x) => x.id === this.angle)!.pose.pitch; f.pitch = clamp(f.pitch, 0.015 - p, 1.5 - p); } }

  /** На слабой видеокарте падает чёткость, а не плавность */
  private adapt(ms: number) {
    // Доля кадров длиннее 21 мс. Одиночная заминка порог не проходит, а дюжина медленных кадров подряд или три совсем долгих проходят.
    this.slow = this.slow * 0.9 + (ms > 60 ? 0.3 : ms > 21 ? 0.1 : 0);
    if (this.slow > 0.72 && this.level < LEVELS.length - 1) { this.level++; this.slow = 0; this.resize(); }
  }

  private render() {
    const r = this.renderer, t = this.studio, on = (c: CarNode) => c === this.stage || this.guests.has(c); r.info.reset();
    for (const c of this.cars) {
      const s = on(c) ? t : 0; c.u.uStage.value = s; c.group.updateMatrixWorld(true); c.u.uInv.value.copy(c.group.matrixWorld).invert();
      // Отражения студии повёрнуты вместе с машиной: смена машины и возврат в гараж проходят без скачка
      if (s) c.u.uRotB.value.setFromMatrix4(c.group.matrixWorld).transpose();
      const k = s * s * (3 - 2 * s); c.shadow.color.setRGB(0.07 * k, 0.05 * k, 0.035 * k); c.shadow.opacity = 0.92 - 0.24 * k; c.glow.opacity = c.lamp * (1 - k) * 0.9; c.pool.opacity = c.lamp * (1 - k) * 0.12;
    }
    r.setRenderTarget(null);
    if (t < 1) {
      this.garage.group.visible = true; for (const c of this.cars) c.group.visible = true;
      this.reflect(); r.setRenderTarget(null); r.clear(); r.render(this.scene, this.camera);
    } else r.clear();
    if (t > 0) {
      this.overlay.mat.uniforms.a.value = t; r.render(this.overlay.scene, this.overlay.cam); r.clearDepth();
      this.garage.group.visible = false; for (const c of this.cars) c.group.visible = on(c);
      r.render(this.scene, this.camera);
    }
  }

  private reflect() {
    const cam = this.camera, m = this.mirror, r = this.renderer, p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), d = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    m.position.set(p.x, -p.y, p.z); m.up.set(-up.x, up.y, -up.z); m.lookAt(p.x + d.x, -(p.y + d.y), p.z + d.z); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); m.updateMatrixWorld(true);
    const tx = this.garage.floor.material.uniforms.uTex.value as THREE.Matrix4;
    tx.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const hidden: THREE.Object3D[] = [this.garage.floor, this.garage.lines];
    for (const c of this.cars) c.group.traverse((o) => { if (o.visible && (o.userData.skipMirror || o.userData.part === "interior" || o.userData.part === "metal" || o.userData.part === "disc")) hidden.push(o); });
    hidden.forEach((o) => (o.visible = false)); r.setRenderTarget(this.refl); r.clear(); r.render(this.scene, m); hidden.forEach((o) => (o.visible = true));
  }

  private moveLabel() {
    if (!this.label || this.mode !== "row") return; const i = this.hover ?? Math.round(this.rowTo), p = slotPos(i); const v = new THREE.Vector3(p.x, 1.5, p.z).project(this.camera);
    const w = this.label.offsetWidth / 2 + 12; this.label.style.transform = `translate(${clamp(((v.x + 1) / 2) * this.W, w, this.W - w).toFixed(1)}px, ${(((1 - v.y) / 2) * this.Hpx).toFixed(1)}px) translate(-50%, -100%)`;
  }

  resize = () => {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight; if (!W || !H) return; this.W = W; this.Hpx = H;
    // На обычном мониторе рисуем с запасом 1,5×: тонкие зазоры кузова не рябят
    const dpr = window.devicePixelRatio || 1; this.base = Math.min(dpr < 1.5 && W > 900 ? 1.5 : dpr, 2, Math.sqrt(4.4e6 / (W * H))); const pr = this.base * LEVELS[this.level];
    this.renderer.setPixelRatio(pr); this.renderer.setSize(W, H, false);
    const w = Math.max(2, Math.round((W * pr) / 2)), h = Math.max(2, Math.round((H * pr) / 2)); this.refl.setSize(w, h); this.garage.floor.material.uniforms.uPx.value.set(1 / w, 1 / h);
    if (this.ready) { if (!this.flight) this.shot = this.target(); this.place(); this.render(); this.moveLabel(); this.kick(); }
  };

  // ---------- мышь и пальцы ----------
  private pick(x: number, y: number) {
    const b = this.canvas.getBoundingClientRect(); this.ndc.set(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2); this.ray.setFromCamera(this.ndc, this.camera);
    const hit = this.ray.intersectObjects(this.cars.map((c) => c.box), false)[0]; return hit ? this.cars.findIndex((c) => c.box === hit.object) : null;
  }
  private bind() {
    const el = this.canvas, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { el.addEventListener(k, f, o); this.off.push(() => el.removeEventListener(k, f, o)); };
    on("pointerdown", (e) => {
      if (!this.ready || e.button > 0) return; this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); this.free.vy = this.free.vp = 0;
      if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
      else this.drag = { x: e.clientX, y: e.clientY, moved: 0, row: this.rowTo, t: performance.now(), v: 0 };
    });
    on("pointermove", (e) => {
      if (!this.ready) return; const p = this.ptr.get(e.pointerId);
      if (!p) { if (e.pointerType === "mouse") { if (this.mode === "row") this.setHover(this.pick(e.clientX, e.clientY)); if (this.mode !== "studio" && !this.reduced) { this.look.tx = -(e.clientX / this.W - 0.5) * 0.05; this.look.ty = (e.clientY / this.Hpx - 0.5) * 0.02; this.kick(); } } el.style.cursor = this.mode === "row" ? (this.hover === null ? "grab" : "pointer") : "grab"; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (this.ptr.size === 2 && this.mode === "studio") { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (this.pinch) this.zoom(this.pinch / d); this.pinch = d; return; }
      const g = this.drag; if (!g) return; g.moved += Math.abs(dx) + Math.abs(dy); el.style.cursor = "grabbing";
      const now = performance.now(), dt = Math.max(1, now - g.t); g.t = now; g.v = g.v * 0.6 + (dx / dt) * 0.4;
      if (this.mode === "row") { if (g.moved > 6) { const per = this.W / this.Hpx < 1 ? this.W * 0.62 : this.W * 0.13; this.rowTo = clamp(g.row - (e.clientX - g.x) / per, -0.3, 6.3); this.h.onIndex(clamp(Math.round(this.rowTo), 0, 6)); this.setHover(null); this.kick(); } }
      else { if (this.flight) { this.flight = null; } const k = 0.0062; this.free.yaw -= dx * k; if (e.pointerType === "mouse") this.free.pitch += dy * k * 0.7; this.free.vy = -dx * k * 0.75; this.free.vp = e.pointerType === "mouse" ? dy * k * 0.4 : 0; this.limit(); if (this.mode === "studio" && g.moved > 8) this.h.onAngleLost(); this.kick(); }
    });
    const up = (e: PointerEvent) => {
      if (!this.ptr.delete(e.pointerId)) return; this.pinch = 0; const g = this.drag; if (this.ptr.size) return; this.drag = null; el.style.cursor = ""; if (!g) return;
      if (this.mode === "row") {
        if (g.moved <= 6 && e.type === "pointerup") { const i = this.pick(e.clientX, e.clientY); if (i !== null) this.h.onPick(i); return; }
        const fling = this.W / this.Hpx < 1 && Math.abs(g.v) > 0.35 ? -Math.sign(g.v) * 0.45 : 0; this.setIndex(Math.round(this.rowTo + fling));
      } else { if (performance.now() - g.t > 90 || this.reduced) this.free.vy = this.free.vp = 0; this.kick(); }
    };
    on("pointerup", up); on("pointercancel", up); on("pointerleave", () => { if (!this.ptr.size) { this.setHover(null); this.look.tx = this.look.ty = 0; this.kick(); } });
    on("wheel", (e) => { if (this.mode === "studio" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.004)); } }, { passive: false });
    on("webglcontextlost" as keyof HTMLElementEventMap, (e) => e.preventDefault());
    const ro = new ResizeObserver(() => { if (this.canvas.clientWidth !== this.W || this.canvas.clientHeight !== this.Hpx) this.resize(); }); ro.observe(el); this.off.push(() => ro.disconnect());
  }

  /** Для замеров и снимков */
  stats() { const i = this.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, programs: i.programs?.length, ratio: this.renderer.getPixelRatio(), level: this.level, full: this.cars.map((c) => !!c.full) }; }
  settle() { for (const [k, w] of [...this.tweens]) { this.tweens.delete(k); w.set(w.to); w.done?.(); } this.row = this.rowTo; this.fly(0); this.look = { x: 0, y: 0, tx: 0, ty: 0 }; this.place(); this.render(); }

  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.off.forEach((f) => f()); this.renderer.dispose(); }
}
