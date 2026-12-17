/* Os ingredientes em 3D, modelados por código: nenhum arquivo de modelo ou textura é baixado.
   Cada um nasce apoiado em y = 0 e é empilhado pela altura que ocupa no lanche. */

import * as THREE from "../vendor/three.min.js";

// ---------- Ruído suave, igual em toda visita ----------
const acaso = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const no = (x, y, z) => acaso(x * 1.13 + y * 57.31 + z * 113.77);
const mistura = (a, b, t) => a + (b - a) * t;
const curva = (t) => t * t * (3 - 2 * t);
const limite = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const degrau = (a, b, v) => curva(limite((v - a) / (b - a)));
function ruido(x, y, z = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = curva(x - xi), v = curva(y - yi), w = curva(z - zi);
  const plano = (k) => mistura(
    mistura(no(xi, yi, k), no(xi + 1, yi, k), u),
    mistura(no(xi, yi + 1, k), no(xi + 1, yi + 1, k), u), v);
  return mistura(plano(zi), plano(zi + 1), w) * 2 - 1;
}

// ---------- Ferramentas de modelagem ----------
/* Solda os vértices repetidos, para a luz correr sem emendas. */
function soldar(g) {
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  const s = THREE.mergeVertices(g, 1e-4);
  s.computeVertexNormals();
  return s;
}
function deformar(g, mover) {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    mover(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const tintas = new Map();
const tinta = (hex) => {
  if (!tintas.has(hex)) tintas.set(hex, new THREE.Color(hex));
  return tintas.get(hex);
};
const misturar = (a, b, t) => tinta(a).clone().lerp(tinta(b), limite(t));
function pintar(g, cor) {
  const p = g.attributes.position;
  const cores = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) cor(p.getX(i), p.getY(i), p.getZ(i)).toArray(cores, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
  return g;
}
const torno = (perfil, lados = 96) => soldar(new THREE.LatheGeometry(perfil.map(([x, y]) => new THREE.Vector2(x, y)), lados));

/* Disco de borda livre: `forma(ang, s)` devolve o raio e a altura de cada ponto. */
function folha(aneis, lados, forma) {
  const pos = [], idx = [];
  for (let i = 0; i <= aneis; i++) {
    for (let j = 0; j < lados; j++) {
      const ang = (j / lados) * Math.PI * 2;
      const [r, y] = forma(ang, i / aneis);
      pos.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
    }
  }
  for (let i = 0; i < aneis; i++) {
    for (let j = 0; j < lados; j++) {
      const a = i * lados + j, b = i * lados + ((j + 1) % lados);
      idx.push(a, b, a + lados, b, b + lados, a + lados);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- Pão ----------
const CUPULA = 0.86;
function pontoCupula(a) { // a: 0 na borda, PI/2 no topo
  return [1.57 * Math.cos(a) ** 0.62, 0.17 + CUPULA * Math.sin(a) ** 0.92];
}
function paoTopo() {
  const perfil = [[0.001, 0], [0.7, 0], [1.3, 0.005], [1.46, 0.04], [1.55, 0.1]];
  for (let i = 0; i <= 34; i++) perfil.push(pontoCupula((i / 34) * Math.PI * 0.4999));
  perfil[perfil.length - 1][0] = 0.001;
  const g = deformar(torno(perfil, 112), (v) => {
    const k = 1 + ruido(v.x * 1.1 + 4, v.y * 1.1, v.z * 1.1) * 0.022;
    v.x *= k;
    v.z *= k;
    if (v.y > 0.3) v.y += ruido(v.x * 1.6, 9, v.z * 1.6) * 0.02;
  });
  return pintar(g, (x, y, z) => {
    if (y < 0.03) return misturar("#f2cf93", "#d99a4e", 0.4 + ruido(x * 6, z * 6) * 0.5);
    const tostado = degrau(0.05, 0.75, y + ruido(x * 1.8, y * 1.8, z * 1.8) * 0.16);
    return misturar("#e9a552", "#a9480f", tostado).lerp(tinta("#7d2f08"), degrau(0.8, 1.08, y) * 0.45);
  });
}
function gergelins() {
  const g = new THREE.SphereGeometry(1, 8, 6);
  g.scale(0.034, 0.02, 0.058);
  const total = 96;
  const m = new THREE.InstancedMesh(g, null, total);
  const base = new THREE.Object3D(), cima = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3();
  for (let i = 0; i < total; i++) {
    const a = mistura(0.62, 1.5, Math.sqrt(acaso(i + 3))) + (acaso(i + 40) - 0.5) * 0.12;
    const giro = i * 2.39996 + acaso(i + 80) * 0.5;
    const [r, y] = pontoCupula(Math.min(a, 1.55));
    const [r2, y2] = pontoCupula(Math.min(a, 1.55) + 0.01);
    normal.set((y2 - y) * Math.cos(giro), r - r2, (y2 - y) * Math.sin(giro)).normalize();
    base.position.set(Math.cos(giro) * r, y, Math.sin(giro) * r).addScaledVector(normal, 0.012);
    base.quaternion.setFromUnitVectors(cima, normal);
    base.rotateY(acaso(i + 120) * 6.28);
    base.scale.setScalar(0.85 + acaso(i + 160) * 0.35);
    base.updateMatrix();
    m.setMatrixAt(i, base.matrix);
  }
  return m;
}
function paoBase() {
  const g = deformar(torno([
    [0.001, 0], [0.8, 0], [1.28, 0.01], [1.46, 0.05], [1.55, 0.14], [1.57, 0.24], [1.54, 0.34], [1.47, 0.4], [1.3, 0.42], [0.9, 0.42], [0.45, 0.42], [0.001, 0.42],
  ]), (v) => {
    const k = 1 + ruido(v.x * 1.2, v.y * 2, v.z * 1.2 + 7) * 0.02;
    v.x *= k;
    v.z *= k;
  });
  return pintar(g, (x, y, z) => {
    if (y > 0.395) return misturar("#f6d9a0", "#d48f43", 0.35 + ruido(x * 5, z * 5) * 0.6);
    return misturar("#a9480f", "#e5a04c", degrau(0, 0.36, y + ruido(x * 2, y, z * 2) * 0.06));
  });
}

// ---------- Carne e cogumelo ----------
function carne() {
  const H = 0.36;
  const perfil = [[0.001, 0], [0.5, 0], [1, 0], [1.36, 0.01], [1.5, 0.06], [1.57, 0.15], [1.57, 0.23], [1.5, 0.31], [1.36, H], [1, H], [0.5, H], [0.001, H]];
  const cheio = [];
  perfil.forEach(([x, y], i) => {
    if (i) for (let k = 1; k < 5; k++) cheio.push([mistura(perfil[i - 1][0], x, k / 5), mistura(perfil[i - 1][1], y, k / 5)]);
    cheio.push([x, y]);
  });
  const relevo = (x, y, z) => ruido(x * 3.1, y * 3.1, z * 3.1) * 0.5 + ruido(x * 8, y * 8, z * 8) * 0.35 + ruido(x * 17, y * 17, z * 17) * 0.15;
  const g = deformar(torno(cheio, 150), (v) => {
    const n = relevo(v.x, v.y, v.z), r = Math.hypot(v.x, v.z);
    if (r > 1.2) {
      const k = 1 + n * 0.05;
      v.x *= k;
      v.z *= k;
    }
    v.y += n * 0.045 * (v.y > H / 2 ? 1 : 0.4);
  });
  return pintar(g, (x, y, z) => misturar("#2a0f07", "#7a3316", 0.5 + relevo(x, y, z) * 1.1));
}
function cogumelo() {
  const g = deformar(torno([
    [0.001, 0.05], [0.5, 0.06], [1.1, 0.03], [1.42, 0], [1.55, 0.05], [1.56, 0.13], [1.46, 0.23], [1.2, 0.32], [0.8, 0.37], [0.4, 0.39], [0.001, 0.395],
  ].flatMap((p, i, t) => (i ? [1, 2, 3].map((k) => [mistura(t[i - 1][0], p[0], k / 3), mistura(t[i - 1][1], p[1], k / 3)]) : [p]))), (v) => {
    const k = 1 + ruido(v.x * 1.1, 3, v.z * 1.1) * 0.045;
    v.x *= k;
    v.z *= k;
    v.y += ruido(v.x * 2.2, 1, v.z * 2.2) * 0.02;
  });
  return pintar(g, (x, y, z) => {
    const r = Math.hypot(x, z), raio = ruido(Math.atan2(z, x) * 14, r * 1.5);
    return misturar("#5c3015", "#b7814a", degrau(0.5, 1.5, r) * 0.6 + raio * 0.22 + ruido(x * 7, y * 7, z * 7) * 0.12);
  });
}

// ---------- Queijo: o que passa da carne derrete para baixo ----------
function queijo() {
  const g = soldar(new THREE.BoxGeometry(3, 0.05, 3, 52, 1, 52));
  deformar(g, (v) => {
    const canto = Math.abs(v.x * v.z) / 2.25;
    v.x *= 1 - canto * 0.06;
    v.z *= 1 - canto * 0.06;
    const d = Math.hypot(v.x, v.z), ang = Math.atan2(v.z, v.x);
    const sobra = Math.max(0, d - 1.36), lado = v.y;
    const queda = sobra ** 1.15 * (1.12 + ruido(ang * 2.2, 5) * 0.28);
    const r = sobra > 0 ? 1.36 + Math.min(sobra, 0.2) + Math.max(0, sobra - 0.2) * 0.1 + lado * Math.min(1, sobra * 4) : d;
    if (d > 0) {
      v.x *= r / d;
      v.z *= r / d;
    }
    v.y = 0.03 + lado * (1 - Math.min(0.9, sobra * 3)) - queda + ruido(v.x * 1.5, 2, v.z * 1.5) * 0.015;
  });
  return pintar(g, (x, y, z) => misturar("#ff9400", "#ffb31f", 0.5 + ruido(x * 1.4, y * 2, z * 1.4) * 0.6));
}

// ---------- Folhas e fatias ----------
function alface() {
  const borda = (a) => 1.72 + ruido(Math.cos(a) * 2.4, Math.sin(a) * 2.4) * 0.13 + Math.sin(a * 31) * 0.018;
  const g = folha(16, 260, (a, s) => {
    const franja = s ** 3.2;
    const y = 0.07 + franja * (Math.sin(a * 13 + ruido(Math.cos(a) * 3, Math.sin(a) * 3) * 3) * 0.13 + Math.sin(a * 29) * 0.05) - s ** 7 * 0.09;
    return [borda(a) * s, y];
  });
  return pintar(g, (x, y, z) => {
    const r = Math.hypot(x, z);
    return misturar("#d9e88f", "#4f9a1d", degrau(0.7, 1.7, r) + ruido(x * 5, z * 5) * 0.2).lerp(tinta("#2f6f10"), degrau(1.62, 1.86, r) * 0.6);
  });
}
function rodelas(raio, altura, centros, cor, ondas = 0) {
  const partes = centros.map(([x, z, inclina = 0], n) => {
    const perfil = [[0.001, 0]];
    for (let i = 1; i <= 9; i++) perfil.push([(raio - 0.02) * (i / 9), 0]);
    perfil.push([raio, altura * 0.3], [raio, altura * 0.7]);
    for (let i = 9; i >= 1; i--) perfil.push([(raio - 0.02) * (i / 9), altura]);
    perfil.push([0.001, altura]);
    const g = torno(perfil, 60);
    if (ondas) deformar(g, (v) => {
      const k = 1 + Math.sin(Math.atan2(v.z, v.x) * ondas) * 0.025;
      v.x *= k;
      v.z *= k;
    });
    pintar(g, (a, y, b) => cor(Math.hypot(a, b) / raio, Math.atan2(b, a) + n, y / altura));
    g.rotateX(inclina);
    g.rotateY(n * 1.7);
    g.translate(x, 0.005 + n * 0.012, z);
    return g;
  });
  return THREE.mergeGeometries(partes);
}
const roda = (n, r, fase = 0) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2 + fase) * r, Math.sin((i / n) * Math.PI * 2 + fase) * r, 0.03]);
const tomate = () => rodelas(0.82, 0.11, roda(3, 0.76, 0.4), (r, a) => {
  if (r > 0.93) return tinta("#b5160a");
  const semente = Math.abs(Math.sin(a * 2.5)) > 0.42 && r > 0.32 && r < 0.78;
  return semente ? misturar("#f0813a", "#e8501f", acaso(Math.round(a * 9) + Math.round(r * 20))) : misturar("#e23a1c", "#f26a48", 1 - r);
});
const picles = () => rodelas(0.42, 0.075, [...roda(6, 1.05, 0.2), [0, 0, 0.02]], (r) => (r > 0.9 ? tinta("#4c6a12") : misturar("#b9c753", "#8ba531", r)), 18);
function cebola() {
  const aneis = [[-0.55, 0.45, 0.72], [0.62, 0.32, 0.66], [0.02, -0.68, 0.74], [-0.5, 0.42, 0.46], [0.66, 0.3, 0.4], [0.06, -0.66, 0.46], [0.9, -0.62, 0.38], [-1, -0.42, 0.4]];
  return THREE.mergeGeometries(aneis.map(([x, z, r], i) => {
    const g = new THREE.TorusGeometry(r, 0.052, 10, 60);
    g.deleteAttribute("uv");
    g.rotateX(Math.PI / 2);
    g.scale(1, 0.95, 0.9 + acaso(i) * 0.14);
    pintar(g, (a, y, b) => misturar("#f6e3ec", "#a02765", degrau(r - 0.01, r + 0.045, Math.hypot(a, b / 0.97))));
    g.rotateZ((acaso(i + 9) - 0.5) * 0.09);
    g.translate(x, 0.055 + (i % 3) * 0.02, z);
    return g;
  }));
}

// ---------- Bacon, ovo e molho ----------
function bacon() {
  return THREE.mergeGeometries([-0.78, 0, 0.78].map((z, n) => {
    const g = new THREE.PlaneGeometry(3.7, 0.56, 110, 10);
    g.deleteAttribute("uv");
    g.rotateX(-Math.PI / 2);
    pintar(g, (x, y, b) => {
      const faixa = Math.sin(b * 17 + ruido(x * 1.3 + n * 9, b * 2) * 2.4);
      return misturar("#f0b183", "#8c2210", degrau(-0.35, 0.3, faixa)).lerp(tinta("#3f0f06"), limite(ruido(x * 5, b * 9, n) * 0.5));
    });
    deformar(g, (v) => {
      const ponta = Math.max(0, Math.abs(v.x) - 1.42);
      v.z += Math.sin(v.x * 4.2 + n * 2) * 0.05;
      v.y = 0.07 + Math.sin(v.x * 6.4 + n * 1.9) * 0.055 * (1 + ponta) + Math.sin(v.z * 9) * 0.012 - ponta ** 1.4 * 0.55;
    });
    g.rotateY((n - 1) * 0.13);
    g.translate(0, 0, z);
    return g;
  }));
}
function ovo() {
  const borda = (a) => 1.42 + ruido(Math.cos(a) * 1.5 + 6, Math.sin(a) * 1.5) * 0.3;
  const clara = folha(22, 130, (a, s) => {
    const r = borda(a) * s, fora = Math.max(0, r - 1.42);
    return [r - fora * 0.5, 0.03 + 0.075 * (1 - s ** 8) + ruido(Math.cos(a) * r * 2, Math.sin(a) * r * 2) * 0.018 - fora * 0.9];
  });
  pintar(clara, (x, y, z) => misturar("#fffaf0", "#b8651f", degrau(borda(Math.atan2(z, x)) - 0.14, borda(Math.atan2(z, x)) + 0.02, Math.hypot(x, z)) * 0.85));
  const gema = new THREE.SphereGeometry(0.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  gema.deleteAttribute("uv");
  gema.scale(1, 0.56, 1);
  gema.translate(0.14, 0.08, 0.16);
  pintar(gema, () => tinta("#ff9a0a"));
  return THREE.mergeGeometries([clara, gema]);
}
function molho() {
  const g = folha(26, 220, (a, s) => {
    const gota = Math.max(0, ruido(Math.cos(a) * 2.9 + 3, Math.sin(a) * 2.9 + 8)) ** 1.6;
    const desce = limite((s - 0.82) / 0.18);
    const r = s < 0.82 ? (s / 0.82) * 1.5 : 1.5 + Math.sin(desce * Math.PI * 0.5) * 0.1;
    return [r, 0.05 - desce ** 1.3 * (0.05 + gota * 0.42) + ruido(Math.cos(a) * r * 2, Math.sin(a) * r * 2) * 0.014];
  });
  return pintar(g, (x, y, z) => misturar("#8e1a06", "#c23a0c", 0.5 + ruido(x * 2, z * 2) * 0.5));
}

/* altura: quanto o ingrediente empurra o que vem acima. */
const MOLDES = {
  base: { altura: 0.42, criar: paoBase, rugoso: 0.62, brilho: 0.12 },
  topo: { altura: 1.03, criar: paoTopo, rugoso: 0.42, brilho: 0.55, extra: gergelins },
  carne: { altura: 0.33, criar: carne, rugoso: 0.5, brilho: 0.35, brasa: true },
  cogumelo: { altura: 0.34, criar: cogumelo, rugoso: 0.45, brilho: 0.4 },
  queijo: { altura: 0.05, criar: queijo, rugoso: 0.34, brilho: 0.4 },
  bacon: { altura: 0.11, criar: bacon, rugoso: 0.36, brilho: 0.5, dupla: true },
  alface: { altura: 0.11, criar: alface, rugoso: 0.5, brilho: 0.15, dupla: true },
  tomate: { altura: 0.13, criar: tomate, rugoso: 0.22, brilho: 0.6 },
  cebola: { altura: 0.1, criar: cebola, rugoso: 0.3, brilho: 0.4 },
  picles: { altura: 0.09, criar: picles, rugoso: 0.28, brilho: 0.5 },
  ovo: { altura: 0.11, criar: ovo, rugoso: 0.28, brilho: 0.5, dupla: true },
  molho: { altura: 0.04, criar: molho, rugoso: 0.16, brilho: 0.9, dupla: true },
};

// ---------- Material: brasa na superfície e aparição queimando ----------
const RUIDO_GLSL = /* glsl */ `
  float sorte(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 39.425))) * 43758.5453); }
  float ruido3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(sorte(i), sorte(i + vec3(1, 0, 0)), f.x), mix(sorte(i + vec3(0, 1, 0)), sorte(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(sorte(i + vec3(0, 0, 1)), sorte(i + vec3(1, 0, 1)), f.x), mix(sorte(i + vec3(0, 1, 1)), sorte(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;
function comFogo(material, comuns, brasa) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, comuns);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLocal;\nvarying vec3 vNoLanche;\nuniform mat4 uInversa;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 noMundo = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          noMundo = instanceMatrix * noMundo;
        #endif
        vLocal = noMundo.xyz;
        vNoLanche = (uInversa * modelMatrix * noMundo).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vLocal;
        varying vec3 vNoLanche;
        uniform float uCorte, uCalor, uTempo;
        ${RUIDO_GLSL}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        float nivel = (vNoLanche.y + 1.5) / 3.0 + (ruido3(vNoLanche * 4.0) - 0.5) * 0.36;
        if (nivel > uCorte) discard;`)
      .replace("#include <tonemapping_fragment>", `
        float franja = smoothstep(uCorte - 0.09, uCorte, nivel);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(3.2, 0.75, 0.08), franja);
        ${brasa ? `
        float veio = abs(ruido3(vLocal * 5.5) - 0.5) + abs(ruido3(vLocal * 12.0 + 3.0) - 0.5) * 0.4;
        float pulso = 0.65 + 0.35 * sin(uTempo * 1.6 + ruido3(vLocal * 2.0) * 9.0);
        gl_FragColor.rgb += vec3(3.0, 0.5, 0.04) * smoothstep(0.13, 0.0, veio) * pulso * uCalor;` : ""}
        #include <tonemapping_fragment>`);
  };
  material.customProgramCacheKey = () => (brasa ? "fogo-brasa" : "fogo");
  return material;
}

/* Cria a despensa: cada geometria é montada uma vez só e reaproveitada. */
export function criarDespensa(comuns) {
  const prontos = {};
  const gergelimMat = comFogo(new THREE.MeshStandardMaterial({ color: "#fbe3b0", roughness: 0.45 }), comuns);
  const pegar = (id) => {
    if (prontos[id]) return prontos[id];
    const m = MOLDES[id];
    const material = comFogo(new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: m.rugoso, clearcoat: m.brilho, clearcoatRoughness: 0.35, side: m.dupla ? THREE.DoubleSide : THREE.FrontSide,
    }), comuns, m.brasa);
    const extra = m.extra?.();
    if (extra) extra.material = gergelimMat;
    return (prontos[id] = { geometria: m.criar(), material, extra });
  };
  return {
    altura: (id) => MOLDES[id].altura,
    preparar: pegar,
    criar(id) {
      const { geometria, material, extra } = pegar(id);
      const malha = new THREE.Mesh(geometria, material);
      malha.castShadow = malha.receiveShadow = true;
      if (extra) {
        const e = extra.clone();
        e.castShadow = true;
        malha.add(e);
      }
      return malha;
    },
  };
}
