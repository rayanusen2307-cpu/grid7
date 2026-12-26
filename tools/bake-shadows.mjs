// Мягкая тень под машиной: доля неба, закрытая кузовом, для каждой точки пола. node tools/bake-shadows.mjs <id>
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions"; import { MeshoptDecoder } from "meshoptimizer";
import { MeshBVH } from "three-mesh-bvh"; import * as THREE from "three"; import sharp from "sharp";
const id = process.argv[2], W = 96, H = 160, SX = 5.6, SZ = 8.2, N = 96; await MeshoptDecoder.ready;
const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }).read(`public/models/${id}-lite.glb`), a = [], v = new THREE.Vector3(), el = [];
for (const n of d.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const M = new THREE.Matrix4().fromArray(n.getWorldMatrix());
  for (const p of m.listPrimitives()) { const P = p.getAttribute("POSITION"), I = p.getIndices(); for (let i = 0; i < I.getCount(); i++) a.push(...v.fromArray(P.getElement(I.getScalar(i), el)).applyMatrix4(M).toArray()); } }
const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(a), 3)); const b = new MeshBVH(g), r = new THREE.Ray();
const D = Array.from({ length: N }, (_, i) => { const y = Math.sqrt((i + 0.5) / N), s = Math.sqrt(1 - y * y), t = i * 2.39996; return new THREE.Vector3(s * Math.cos(t), y, s * Math.sin(t)); }), px = Buffer.alloc(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { r.origin.set(((i + 0.5) / W - 0.5) * SX, 0.001, ((j + 0.5) / H - 0.5) * SZ); let h = 0; for (const q of D) { r.direction.copy(q); if (b.raycastFirst(r, THREE.DoubleSide)) h++; }
  const e = ((x) => x * x * (3 - 2 * x))(Math.min(1, Math.min(i, W - 1 - i) / 26, Math.min(j, H - 1 - j) / 26)); px[j * W + i] = Math.round((255 * e * h) / N); }
await sharp(px, { raw: { width: W, height: H, channels: 1 } }).resize(W * 2, H * 2, { kernel: "cubic" }).blur(1.2).webp({ quality: 86 }).toFile(`public/shadows/${id}.webp`);
