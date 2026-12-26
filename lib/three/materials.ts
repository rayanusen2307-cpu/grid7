import * as THREE from "three";
import type { Paint } from "../cars";

/** Общие для всей сцены: волна света по потолку */
export const shared = {
  uSweep: { value: -40 }, // мировой x, до которого уже дошёл свет
  uWorld: { value: 1 }, // яркость самого гаража
};

export const LIGHT_GLSL = /* glsl */ `
uniform float uSweep; uniform float uWorld;
float lit(float x){ return smoothstep(-1.6, 1.6, uSweep - x); }
`;

export type CarUniforms = {
  uDim: { value: number }; uStage: { value: number }; uEnvB: { value: THREE.Texture | null }; uRotB: { value: THREE.Matrix3 }; uInv: { value: THREE.Matrix4 };
  uA: { value: THREE.Color }; uB: { value: THREE.Color }; uMA: { value: number }; uMB: { value: number };
  uWave: { value: number }; uLen: { value: number };
};

const NOISE = /* glsl */ `
vec3 h33(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
`;

type Kind = "paint" | "carbon" | "glass" | "plain" | "prop";

/** Свет в гараже идёт только от карты окружения, поэтому AO, волна и затемнение множат её вклад. */
function patch<T extends THREE.MeshStandardMaterial>(m: T, kind: Kind, u: CarUniforms | null): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, u ?? {});
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 ao; varying float vAo; varying vec3 vW; varying vec3 vC; ${u ? "uniform mat4 uInv;" : ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp; vW = wp.xyz; vAo = ao.r; vC = ${u ? "(uInv * wp).xyz" : "wp.xyz"};`);
    let f = s.fragmentShader.replace("#include <common>", `#include <common>
        varying float vAo; varying vec3 vW; varying vec3 vC; ${LIGHT_GLSL} ${NOISE}
        ${u ? "uniform float uDim; uniform float uStage; uniform samplerCube uEnvB; uniform mat3 uRotB; uniform vec3 uA; uniform vec3 uB; uniform float uMA; uniform float uMB; uniform float uWave; uniform float uLen;" : ""}`);
    f = f.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        float gl = ${u ? "mix(uDim * (.03 + .97 * lit(vW.x)), 1., uStage)" : "uWorld * lit(vW.x)"};
        float occ = mix(1., vAo, ${kind === "paint" ? ".85" : "1."});
        reflectedLight.indirectDiffuse *= occ * gl * ${kind === "paint" ? "mix(.8, .62, uStage)" : "1."};
        reflectedLight.indirectSpecular *= smoothstep(0., .55, occ) * gl;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= smoothstep(0., .45, occ) * gl;
        #endif`);
    // Две карты окружения: гараж стоит на месте, студия повёрнута вместе с машиной
    if (u) f = f.replace("#include <envmap_physical_pars_fragment>", "vec4 envAB(vec3 v, float lod){ vec4 b = textureLod(uEnvB, uRotB * v, lod); return uStage >= 1. ? b : uStage <= 0. ? textureLod(envMap, envMapRotation * v, lod) : mix(textureLod(envMap, envMapRotation * v, lod), b, uStage); }\n" +
      THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll("textureLod( envMap, envMapRotation * ", "envAB( "));
    if (kind === "paint") {
      f = f.replace("#include <color_fragment>", `
          float along = (uLen * .5 - vC.z) / uLen;
          float old = smoothstep(uWave - .05, uWave, along);
          diffuseColor.rgb = mix(uB, uA, old);`)
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mix(uMB, uMA, old);")
        // Металлическая крошка: наклон нормали в ячейках 0,7 мм, гаснет вдали, чтобы не рябить
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          vec3 fp = vC * 1400.; float fw = max(length(dFdx(fp)), length(dFdy(fp)));
          vec3 fl = h33(floor(fp)) - .5;
          normal = normalize(normal + fl * .34 * metalnessFactor * (1. - smoothstep(.5, 3.5, fw)));`);
    }
    if (kind === "carbon") {
      f = f.replace("#include <color_fragment>", `
          vec3 cn = abs(normalize(cross(dFdx(vC), dFdy(vC))));
          vec2 cu = (cn.y > cn.x && cn.y > cn.z ? vC.xz : cn.x > cn.z ? vC.zy : vC.xy) / .007;
          float tw = step(mod(floor(cu.x) + floor(cu.y) * 1., 4.), 1.5);
          float cf = 1. - smoothstep(.25, .9, max(length(dFdx(cu)), length(dFdy(cu))));
          float thr = mix(.5, tw * (.6 + .8 * abs(fract(cu.x) - .5)) + (1. - tw) * .25, cf);
          diffuseColor.rgb = vec3(.006, .0063, .007) + vec3(.034) * thr;`);
    }
    if (kind === "glass") {
      f = f.replace("#include <opaque_fragment>", `
          float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.);
          diffuseColor.a = clamp(diffuseColor.a + fr * .6, 0., .97);
          #include <opaque_fragment>`);
    }
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => kind + (u ? "c" : "w");
  return m;
}

export type CarMaterials = Record<string, THREE.MeshStandardMaterial> & { lamp: THREE.MeshStandardMaterial; tail: THREE.MeshStandardMaterial };

export function carMaterials(u: CarUniforms, rim: string): CarMaterials {
  const std = (color: string, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    patch(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }), "plain", u);
  const phys = (kind: Kind, p: THREE.MeshPhysicalMaterialParameters) => patch(new THREE.MeshPhysicalMaterial(p), kind, u);
  const glassy = { transparent: true, depthWrite: false } as const;
  return {
    paint: phys("paint", { roughness: 0.38, metalness: 0.5, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }),
    carbon: phys("carbon", { roughness: 0.5, metalness: 0, specularIntensity: 0.35, clearcoat: 0.55, clearcoatRoughness: 0.1 }),
    glass: phys("glass", { color: "#0a0d10", roughness: 0.02, metalness: 0, ior: 1.6, opacity: 0.5, ...glassy }),
    lens: phys("glass", { color: "#1a1d20", roughness: 0.03, metalness: 0, ior: 1.6, opacity: 0.16, ...glassy }),
    lamp: std("#dfe6ee", 0.25, 0.4, { emissive: "#eaf2ff", emissiveIntensity: 0 }),
    tail: std("#5c0206", 0.22, 0.1, { emissive: "#d60a05", emissiveIntensity: 0.05 }),
    red: std("#8d0d0d", 0.35, 0.2), orange: std("#c2500c", 0.35, 0.1),
    black: std("#0b0b0c", 0.62, 0), gloss: std("#050506", 0.16, 0.1), mesh: std("#0d0e0f", 0.5, 0.5),
    rubber: std("#0c0c0d", 0.86, 0), rim: std(rim, 0.28, 1), disc: std("#7a7c80", 0.38, 1),
    chrome: std("#c9cccf", 0.14, 1), mirror: std("#dfe3e6", 0.03, 1), metal: std("#4a4d52", 0.45, 0.9), badge: std("#c0a35a", 0.3, 1),
    caliper: std("#a5120f", 0.35, 0.15), interior: std("#26221f", 0.75, 0),
  };
}

export const propMaterial = (color: string, roughness: number, metalness: number) =>
  patch(new THREE.MeshStandardMaterial({ color, roughness, metalness }), "prop", null);

export function setPaint(u: CarUniforms, p: Paint) {
  u.uA.value.copy(u.uB.value); u.uMA.value = u.uMB.value;
  u.uB.value.set(p.hex); u.uMB.value = p.metal; u.uWave.value = 0;
}
