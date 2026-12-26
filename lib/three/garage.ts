import * as THREE from "three";
import { Font, FontLoader, type FontData } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import signFont from "./sign-font.json";
import { LIGHT_GLSL, propMaterial, shared } from "./materials";

export const R = 12.4, STEP = 0.243; // дуга, по которой стоят машины
export const slotAngle = (i: number) => (i - 3) * STEP;
export const slotPos = (i: number, r = R) => new THREE.Vector3(Math.sin(slotAngle(i)) * r, 0, Math.cos(slotAngle(i)) * r - R);
const H = 4.9, WALL_Z = -8.4, SIDE_X = 11.6, HEX = 1.12;

const lampMat = (gain: number, halo = false) => new THREE.ShaderMaterial({
  uniforms: { ...shared, uGain: { value: gain } }, transparent: halo, depthWrite: !halo, blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending,
  vertexShader: `varying vec2 vUv; varying float vX; varying float vSeed; void main(){ vUv = uv; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vX = c.x; vSeed = fract(sin(dot(c.xz, vec2(12.98,78.23))) * 43758.5); gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 vUv; varying float vX; varying float vSeed; uniform float uGain; ${LIGHT_GLSL}
    void main(){ float d = uSweep - vX - vSeed * 1.3; float on = step(0., d) * (.55 + .45 * step(.35, d)) * (1. - .8 * step(.12, d) * step(d, .22));
      vec3 c = vec3(.92,.965,1.) * uGain * on * mix(.45, 1., uWorld);
      ${halo ? "float g = 1. - abs(vUv.y - .5) * 2.; gl_FragColor = vec4(c * g * g * g, 1.);" : "gl_FragColor = vec4(c + .006, 1.);"}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

function honeycomb() {
  const seen = new Set<string>(), e: [number, number, number, number][] = [];
  const w = Math.sqrt(3) * HEX;
  for (let r = -5; r <= 9; r++) for (let q = -9; q <= 9; q++) {
    const cx = (q + (r & 1) * 0.5) * w, cz = r * 1.5 * HEX + 1;
    if (Math.abs(cx) > 11 || cz < -7 || cz > 13) continue;
    // Соты редеют к краям: рисунок не похож на обои
    if ((Math.abs(cx) > 8.2 && (q * 7 + r * 3) % 4 === 0) || ((q * 5 + r * 11) % 13 === 0)) continue;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6, b = a + Math.PI / 3;
      const p = [cx + Math.cos(a) * HEX, cz + Math.sin(a) * HEX, cx + Math.cos(b) * HEX, cz + Math.sin(b) * HEX];
      const id = `${Math.round((p[0] + p[2]) * 20)},${Math.round((p[1] + p[3]) * 20)}`;
      if (!seen.has(id)) { seen.add(id); e.push(p as [number, number, number, number]); }
    }
  }
  const tube = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 0.042), lampMat(2.6), e.length);
  const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), lampMat(0.13, true), e.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  e.forEach(([x1, z1, x2, z2], i) => {
    q.setFromAxisAngle(Y, -Math.atan2(z2 - z1, x2 - x1));
    tube.setMatrixAt(i, m.compose(new THREE.Vector3((x1 + x2) / 2, H - 0.12, (z1 + z2) / 2), q, new THREE.Vector3(HEX * 0.955, 1, 1)));
    halo.setMatrixAt(i, m.compose(new THREE.Vector3((x1 + x2) / 2, H - 0.02, (z1 + z2) / 2), q, new THREE.Vector3(HEX * 1.15, 1, 0.85)));
  });
  tube.frustumCulled = halo.frustumCulled = false;
  return [tube, halo];
}

const WALL_FS = /* glsl */ `
varying vec3 vP; varying vec3 vN; uniform float uSign; uniform float uHalf; ${LIGHT_GLSL}
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 p = abs(vN.z) > .5 ? vP.xy : vP.zy;
  float c = .5 + .28*(n(p*.9)-.5) + .2*(n(p*3.7)-.5) + .12*(n(p*17.)-.5) + .06*(n(p*70.)-.5);
  c *= 1. - .22 * smoothstep(.35,.8, n(vec2(p.x*2.6, p.y*.35)));          // потёки
  vec2 s = vec2(2.4, 1.5), q = mod(p + vec2(1.2, 0.), s), aa = fwidth(p) + .006;
  float seam = min(smoothstep(0., aa.x*2., min(q.x, s.x-q.x)), smoothstep(0., aa.y*2., min(q.y, s.y-q.y)));
  c *= mix(.45, 1., seam);
  vec2 t = abs(q - s*.5) - (s*.5 - .3); c *= mix(.35, 1., smoothstep(.02, .035, length(t)));   // отверстия опалубки
  float top = exp(-(${H.toFixed(1)} - vP.y) * .75);
  float amb = (.028 + .26 * top) * lit(vP.x) * uWorld;
  amb += .085 * exp(-abs(vP.y - 1.1) * 1.3) * (1. - .75 * lit(vP.x)) * uWorld * exp(-abs(vP.x) * .06); // слабый контровой: до включения ламп видны силуэты
  vec2 d = abs(vP.xy - vec2(0., 2.96)) - vec2(uHalf, .42);
  float glow = abs(vN.z) > .5 ? exp(-length(max(d, 0.)) * 2.1) * uSign * .5 * mix(.35, 1., uWorld) : 0.;
  gl_FragColor = vec4(c * (vec3(.80,.86,.92) * amb + vec3(.85,.93,1.) * glow), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { p: number[]; s?: number[]; r?: number[] }[]) => {
  geo.setAttribute("ao", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4).fill(1), 4));
  const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(({ p, s = [1, 1, 1], r = [0, 0, 0] }, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(...(p as [number, number, number])), q.setFromEuler(new THREE.Euler(...(r as [number, number, number]))), new THREE.Vector3(...(s as [number, number, number])))));
  im.frustumCulled = false;
  return im;
};

function racks() {
  const metal: { p: number[]; s: number[] }[] = [], crates: { p: number[]; s: number[] }[] = [], tyres: { p: number[]; r: number[] }[] = [];
  const rnd = (i: number) => Math.abs(Math.sin(i * 91.7) * 4375.5) % 1; let k = 1;
  for (const side of [-1, 1]) for (let b = 0; b < 4; b++) {
    const x = side * (SIDE_X - 0.5), z = -6.9 + b * 2.3;
    for (const dz of [-1.1, 1.1]) for (const dx of [-0.34, 0.34]) metal.push({ p: [x + dx, 1.6, z + dz], s: [0.06, 3.2, 0.06] });
    for (const y of [0.32, 1.12, 1.92, 2.72]) {
      metal.push({ p: [x, y, z], s: [0.74, 0.045, 2.24] }, { p: [x - side * 0.36, y - 0.04, z], s: [0.03, 0.1, 2.24] });
      if (rnd(k++) > 0.45) for (let t = 0; t < 4; t++) tyres.push({ p: [x, y + 0.37, z - 0.78 + t * 0.32], r: [0, 0, 0] });
      else for (let c = 0, zz = z - 0.95; c < 4 && zz < z + 0.75; c++) { const w = 0.3 + rnd(k++) * 0.4, h = 0.2 + rnd(k++) * 0.34; if (rnd(k++) > 0.25) crates.push({ p: [x, y + 0.03 + h / 2, zz + w / 2], s: [0.55, h, w] }); zz += w + 0.07; }
    }
  }
  const torus = new THREE.TorusGeometry(0.245, 0.105, 10, 28); torus.scale(1, 1, 1.25);
  return [
    instanced(new THREE.BoxGeometry(1, 1, 1), propMaterial("#24272b", 0.42, 0.85), metal),
    instanced(new THREE.BoxGeometry(1, 1, 1), propMaterial("#1b1d20", 0.7, 0.1), crates),
    instanced(torus, propMaterial("#101112", 0.8, 0), tyres),
  ];
}

/** Краска на полу: линии мест и номера 01–07 */
function markings(font: Font) {
  const geos: THREE.BufferGeometry[] = [], m = new THREE.Matrix4();
  const rect = (w: number, l: number, x: number, z: number) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(x, 0, z).toNonIndexed();
  for (let i = 0; i < 7; i++) {
    const p = slotPos(i), set: THREE.BufferGeometry[] = [];
    m.makeRotationY(slotAngle(i)).setPosition(p.x, 0.003, p.z);
    set.push(rect(0.07, 5.2, -1.42, -0.1), rect(0.07, 5.2, 1.42, -0.1), rect(0.75, 0.07, -1.08, 2.47), rect(0.75, 0.07, 1.08, 2.47));
    const g = new THREE.ShapeGeometry(font.generateShapes(`0${i + 1}`, 0.52), 6); g.computeBoundingBox();
    g.translate(-(g.boundingBox!.max.x + g.boundingBox!.min.x) / 2, 0, 0).rotateX(-Math.PI / 2).translate(0, 0, 3.28);
    set.push(g.toNonIndexed());
    for (const s of set) { s.applyMatrix4(m); for (const a of Object.keys(s.attributes)) if (a !== "position") s.deleteAttribute(a); geos.push(s); }
  }
  return new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: "varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.); }",
    fragmentShader: `varying vec3 vP; ${LIGHT_GLSL} float h(vec2 p){ return fract(sin(dot(p, vec2(12.7,31.1))) * 4375.5); }
      void main(){ float w = .86 + .14 * h(floor(vP.xz * 42.)); gl_FragColor = vec4(vec3(.46,.49,.52) * w * lit(vP.x) * mix(.25, 1., uWorld), .92);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
}

export type Floor = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export function buildGarage() {
  const group = new THREE.Group(), font = new FontLoader().parse(signFont as unknown as FontData), uSign = { value: 0.12 }, uHalf = { value: 2 };
  const wall = new THREE.ShaderMaterial({
    uniforms: { ...shared, uSign, uHalf }, fragmentShader: WALL_FS,
    vertexShader: "varying vec3 vP; varying vec3 vN; void main(){ vP = (modelMatrix * vec4(position,1.)).xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.); }",
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(SIDE_X * 2, H).translate(0, H / 2, WALL_Z), wall);
  const mk = (s: number) => new THREE.Mesh(new THREE.PlaneGeometry(26, H).rotateY((-s * Math.PI) / 2).translate(s * SIDE_X, H / 2, WALL_Z + 13), wall);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(SIDE_X * 2, 30).rotateX(Math.PI / 2).translate(0, H, WALL_Z + 15), new THREE.MeshBasicMaterial({ color: "#060708" }));
  const lamps = honeycomb();

  const sign = new THREE.Group();
  const face = new THREE.MeshBasicMaterial({ color: new THREE.Color("#eef5ff") }), gold = new THREE.MeshBasicMaterial({ color: new THREE.Color("#c9a646") }), sideM = new THREE.MeshBasicMaterial({ color: "#3a3f45" });
  const text = (t: string, mat: THREE.Material) => { const g = new TextGeometry(t, { font, size: 1.12, depth: 0.18, curveSegments: 8, bevelEnabled: false }); g.computeBoundingBox(); return new THREE.Mesh(g, [mat, sideM]); };
  const a = text("GRID", face), b = text("7", gold), wa = a.geometry.boundingBox!.max.x, wb = b.geometry.boundingBox!.max.x, full = wa + 0.45 + wb; uHalf.value = full / 2 - 0.1;
  a.position.set(-full / 2, 2.5, WALL_Z + 0.1); b.position.set(-full / 2 + wa + 0.45, 2.5, WALL_Z + 0.1); sign.add(a, b);

  const floorMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, tRefl: { value: null }, uTex: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } },
    vertexShader: "varying vec3 vP; varying vec4 vT; uniform mat4 uTex; void main(){ vP = (modelMatrix * vec4(position,1.)).xyz; vT = uTex * vec4(vP,1.); gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.); }",
    fragmentShader: /* glsl */ `varying vec3 vP; varying vec4 vT; uniform sampler2D tRefl; uniform vec2 uPx; ${LIGHT_GLSL}
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 uv = vT.xy / vT.w; vec3 V = normalize(cameraPosition - vP);
        float wear = n(vP.xz * .8) * .6 + n(vP.xz * 4.) * .4, rough = .6 + 1.5 * wear;
        vec3 r = vec3(0.); float w = 0.;
        for (int i = 0; i < 16; i++) { float t = (float(i) + .5) / 16., q = float(i) * 2.39996; vec2 o = vec2(cos(q), sin(q) * 1.8) * sqrt(t) * 2.6 * rough * uPx; r += min(texture2D(tRefl, uv + o).rgb, vec3(3.)); w += 1.; }
        r /= w;
        float f = .16 + .84 * pow(1. - max(V.y, 0.), 4.);
        vec3 c = vec3(.0062,.0068,.0076) * (.7 + .6 * wear) * lit(vP.x) * uWorld + r * f * (.62 - .16 * wear);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const floor: Floor = new THREE.Mesh(new THREE.PlaneGeometry(SIDE_X * 2, 34).rotateX(-Math.PI / 2).translate(0, 0, WALL_Z + 17), floorMat);
  const lines = markings(font);
  group.add(back, mk(-1), mk(1), ceil, ...lamps, ...racks(), sign, floor, lines);
  return { group, floor, lines, sign: { uSign, face, gold } };
}

/** Окружение для отражений в гараже: соты с настоящей яркостью, тёмные стены, чёрный пол */
export function garageEnvScene() {
  const s = new THREE.Scene(), lamps = honeycomb()[0];
  (lamps.material as THREE.ShaderMaterial).uniforms = { uSweep: { value: 99 }, uWorld: { value: 1 }, uGain: { value: 30 } };
  const box = (c: string) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(26, H, 34).translate(0, H / 2, 6), [box("#15171a"), box("#15171a"), box("#0c0d0f"), box("#040405"), box("#1b1e22"), box("#14161a")]);
  // Светлая полоса за зрителем рисует длинный блик по бортам
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(20, 0.5).translate(0, 2.6, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.2, 3.5), side: THREE.DoubleSide }));
  s.add(lamps, wall, strip);
  return s;
}

/** Студия: тёплый циклорама-купол, большой мягкий свет сверху, тёмные флаги для контура */
export function studioEnvScene() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec3 vP; void main(){ float y = vP.y; vec3 warm = vec3(1.,.975,.94);
      float v = mix(.5, .16, smoothstep(-.03, .10, y)); v = mix(v, .42, smoothstep(.2, .7, y));
      gl_FragColor = vec4(warm * v, 1.); }`,
  })));
  const card = (w: number, h: number, i: number, az: number, y: number, r: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i * 0.985, i * 0.96), side: THREE.DoubleSide })); m.position.set(Math.sin(az) * r, y, Math.cos(az) * r); m.lookAt(0, 0.5, 0); s.add(m); };
  const top = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 11).rotateX(Math.PI / 2).translate(0, 6.4, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.9, 3.8, 3.7), side: THREE.DoubleSide })); s.add(top);
  card(1.5, 6, 11, 0.95, 3.6, 9); card(1.5, 6, 11, -0.95, 3.6, 9); card(12, 1.1, 7, Math.PI / 2, 3.9, 8.5); card(12, 1.1, 7, -Math.PI / 2, 3.9, 8.5); card(7, 1.3, 6, Math.PI, 4.2, 10);
  for (const a of [Math.PI / 2, -Math.PI / 2]) card(14, 1.4, 0.035, a, 0.9, 9);
  return s;
}
