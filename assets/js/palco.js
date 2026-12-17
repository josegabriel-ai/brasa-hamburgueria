/* O palco: um único hambúrguer 3D que atravessa a página inteira.
   Ele se prende à `.ancora` de cada seção e passa de uma para a outra conforme a rolagem. */

import * as THREE from "../vendor/three.min.js";
import { gsap } from "../vendor/gsap.min.js";
import { criarDespensa } from "./ingredientes.js";

const CAMPO = 28, DISTANCIA = 13;
const VAO = 0.5; // distância entre as camadas com o lanche aberto
const ALTURA_MUNDO = 2 * Math.tan((CAMPO * Math.PI) / 360) * DISTANCIA;
const INTEIRO = 50; // corte bem acima do lanche: nada é queimado, nem com ele aberto
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const suave = (t) => t * t * (3 - 2 * t);

// ---------- Brasas ----------
const VERTICE_BRASA = /* glsl */ `
  attribute vec3 aOrigem;
  attribute vec3 aCor;
  attribute float aSemente;
  uniform float uTempo, uForma, uCorte, uTamanho, uLargura;
  varying vec3 vCor;
  varying float vAlfa;
  void main() {
    // subida: cada brasa sobe, oscila com o calor e recomeça embaixo
    float ritmo = 0.35 + aSemente * 0.8;
    float y = mod(aOrigem.y + uTempo * ritmo, 9.0) - 4.5;
    vec3 solta = vec3(aOrigem.x * uLargura, y, aOrigem.z);
    solta.x += sin(y * 1.3 + aSemente * 40.0 + uTempo * 0.7) * 0.35;
    solta.z += cos(y * 1.1 + aSemente * 70.0) * 0.3;

    float k = smoothstep(aSemente * 0.55, aSemente * 0.55 + 0.45, uForma);
    vec3 volta = vec3(sin(k * 9.0 + aSemente * 60.0), 0.0, cos(k * 9.0 + aSemente * 60.0)) * (1.0 - k) * k * 1.7;
    vec3 p = mix(solta, position, k) + volta;
    p += sin(uTempo * 2.0 + aSemente * vec3(50.0, 80.0, 30.0)) * 0.012 * k;

    vec4 visao = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * visao;
    float pisca = 0.6 + 0.4 * sin(uTempo * (3.0 + aSemente * 5.0) + aSemente * 90.0);
    gl_PointSize = uTamanho * (0.5 + aSemente * aSemente * 1.6) * (13.0 / -visao.z) * mix(1.25, 1.0, k);
    vec3 fogo = mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.75, 0.3), aSemente * pisca);
    vCor = mix(fogo, mix(fogo, aCor * 1.25 + 0.06, 0.82), k);

    float nivel = (position.y + 1.5) / 3.0;
    float virouSolido = smoothstep(nivel - 0.04, nivel + 0.08, uCorte) * k;
    float longe = smoothstep(4.5, 2.6, abs(y));
    vAlfa = (1.0 - virouSolido) * mix(longe * (0.35 + pisca * 0.65), 1.0, k);
  }
`;
const FRAGMENTO_BRASA = /* glsl */ `
  uniform float uOpacidade;
  varying vec3 vCor;
  varying float vAlfa;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.18, r) * vAlfa * uOpacidade;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vCor, a);
    #include <colorspace_fragment>
  }
`;

/* Sorteia pontos na superfície dos ingredientes, com a cor de cada um. */
function amostrar(malhas, total) {
  const pos = new Float32Array(total * 3), cor = new Float32Array(total * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const listas = malhas.map(({ geometria, y }) => {
    const p = geometria.attributes.position, idx = geometria.index;
    const n = idx.count / 3, soma = new Float32Array(n);
    let area = 0;
    for (let i = 0; i < n; i++) {
      a.fromBufferAttribute(p, idx.getX(i * 3));
      b.fromBufferAttribute(p, idx.getX(i * 3 + 1)).sub(a);
      c.fromBufferAttribute(p, idx.getX(i * 3 + 2)).sub(a);
      // o miolo fica escondido: pesa menos
      const raio = Math.hypot(a.x, a.z);
      area += b.cross(c).length() * (raio > 1.1 || a.y > 0.6 ? 1 : 0.12);
      soma[i] = area;
    }
    return { p, idx, cores: geometria.attributes.color, soma, area, y };
  });
  const tudo = listas.reduce((s, l) => s + l.area, 0);
  for (let i = 0; i < total; i++) {
    let alvo = Math.random() * tudo, l = listas[0];
    for (l of listas) {
      if (alvo < l.area) break;
      alvo -= l.area;
    }
    let ini = 0, fim = l.soma.length - 1;
    while (ini < fim) {
      const m = (ini + fim) >> 1;
      if (l.soma[m] < alvo) ini = m + 1;
      else fim = m;
    }
    let u = Math.random(), v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const ia = l.idx.getX(ini * 3);
    a.fromBufferAttribute(l.p, ia);
    b.fromBufferAttribute(l.p, l.idx.getX(ini * 3 + 1)).sub(a);
    c.fromBufferAttribute(l.p, l.idx.getX(ini * 3 + 2)).sub(a);
    a.addScaledVector(b, u).addScaledVector(c, v);
    pos.set([a.x, a.y + l.y, a.z], i * 3);
    cor.set([l.cores.getX(ia), l.cores.getY(ia), l.cores.getZ(ia)], i * 3);
  }
  return { pos, cor };
}

/* Luz do ambiente: reflexos de um estúdio com janela quente e faixas de fogo, já processados em `luz.bin`.
   Calcular isso em cada visita travaria a abertura da página. */
const LADO = 128, NIVEIS = 5;
async function carregarLuz() {
  const resposta = await fetch(new URL("../luz.bin", import.meta.url));
  if (!resposta.ok) throw new Error("luz.bin não carregou");
  const bytes = new Uint8Array(await new Response(resposta.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  for (let i = 1; i < bytes.length; i++) bytes[i] += bytes[i - 1];
  const metade = bytes.length / 2;
  let o = 0;
  const cubo = (lado) => Array.from({ length: 6 }, () => {
    const total = lado * lado, dados = new Uint16Array(total * 4).fill(0x3c00);
    for (let c = 0; c < 3; c++) for (let i = 0; i < total; i++, o++) dados[i * 4 + c] = (bytes[o] << 8) | bytes[o + metade];
    return new THREE.DataTexture(dados, lado, lado, THREE.RGBAFormat, THREE.HalfFloatType);
  });
  const luz = new THREE.CubeTexture(cubo(LADO));
  luz.type = THREE.HalfFloatType;
  luz.generateMipmaps = false;
  luz.isPMREMTexture = true;
  // O three conta os níveis por esta lista, sem o nível base: o último é só para a conta fechar.
  for (let n = 1; n <= NIVEIS; n++) {
    const lado = LADO >> n;
    const image = n < NIVEIS ? cubo(lado) : luz.mipmaps[n - 2].image.map(() => new THREE.DataTexture(new Uint16Array(lado * lado * 4), lado, lado));
    luz.mipmaps.push({ width: LADO >> (n - 1), height: LADO >> (n - 1), image });
  }
  luz.needsUpdate = true;
  return luz;
}

export async function criarPalco(caixa, { receita, aoFalhar, respirar }) {
  const pequeno = matchMedia("(max-width: 899px)").matches;
  const renderizador = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  const densidade = Math.min(devicePixelRatio, pequeno ? 1.6 : 1.75);
  renderizador.setPixelRatio(densidade);
  renderizador.toneMapping = THREE.ACESFilmicToneMapping;
  renderizador.toneMappingExposure = 1.12;
  renderizador.shadowMap.enabled = true;
  renderizador.shadowMap.type = THREE.PCFShadowMap;
  const tela = renderizador.domElement;
  let quadro = 0, anterior = 0;
  const medida = { soma: 0, n: 0, nivel: 0 };

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 40);
  camera.position.z = DISTANCIA;
  await respirar();
  cena.environment = await carregarLuz();
  cena.environmentIntensity = 0.72;
  await respirar();

  const chave = new THREE.DirectionalLight("#ffe9cf", 2.5);
  chave.position.set(-3.2, 6, 5);
  chave.castShadow = true;
  chave.shadow.mapSize.setScalar(pequeno ? 768 : 1536);
  Object.assign(chave.shadow.camera, { left: -3, right: 3, top: 4, bottom: -4, near: 1, far: 18 });
  chave.shadow.radius = 4;
  chave.shadow.intensity = 0;
  chave.shadow.bias = -0.0006;
  chave.shadow.normalBias = 0.025;
  const contra = new THREE.DirectionalLight("#ff5a1c", 3.2);
  contra.position.set(4, 1.5, -4);
  cena.add(chave, contra);

  // ---------- Lanche ----------
  const comuns = { uCorte: { value: -0.5 }, uCalor: { value: 0.55 }, uTempo: { value: 0 }, uInversa: { value: new THREE.Matrix4() } };
  const despensa = criarDespensa(comuns);
  const ancora = new THREE.Group(); // posição e escala da seção
  const lanche = new THREE.Group(); // giro
  ancora.add(lanche);
  cena.add(ancora);
  chave.target = contra.target = ancora;

  const camadas = []; // { id, malha, y, vy, alvo, giro, some }
  const saindo = [];
  let alturaAlvo = 3, altura = 3;
  let amassado = 0, vAmassado = 0;
  const estado = { forma: 0, abertura: 0, calor: 0.55, ambiente: 1, foco: -1 };

  for (const id of ["base", ...receita, "topo"]) {
    despensa.preparar(id);
    await respirar();
  }

  const novaCamada = (id, atraso, altoY) => {
    const malha = despensa.criar(id);
    malha.rotation.y = Math.random() * 6.28;
    lanche.add(malha);
    return { id, malha, y: altoY, vy: 0, alvo: 0, atraso, pousou: false, entra: atraso < 0 ? 1 : 0, foco: 0, lado: Math.random() < 0.5 ? -1 : 1 };
  };
  function empilhar() {
    let y = 0;
    for (const c of camadas) {
      c.alvo = y;
      y += despensa.altura(c.id);
    }
    alturaAlvo = y;
  }
  /* Troca a receita mantendo o que já está no lanche: só entra e sai o que mudou. */
  function montar(ids, { direto = false } = {}) {
    const nova = ["base", ...ids, "topo"];
    const velhas = camadas.splice(0);
    let cursor = 0, entradas = 0;
    const teto = alturaAlvo;
    for (const id of nova) {
      let achou = -1;
      for (let i = cursor; i < velhas.length; i++) {
        if (velhas[i].id !== id) continue;
        achou = i;
        break;
      }
      // o topo nunca é "gasto" antes da hora, e nada depois dele é pulado
      if (achou >= 0) {
        camadas.push(velhas[achou]);
        velhas[achou] = null;
        if (id !== "topo") cursor = achou + 1;
      } else camadas.push(novaCamada(id, direto ? -1 : entradas++ * 0.075, direto ? 0 : teto + 2.6 + entradas * 0.35));
    }
    for (const v of velhas) {
      if (!v) continue;
      v.vx = v.lado * (4 + Math.random() * 2);
      v.vy = 2.5 + Math.random() * 1.5;
      v.tempo = 0;
      saindo.push(v);
    }
    empilhar();
    const topo = camadas.at(-1);
    if (direto) for (const c of camadas) c.y = c.alvo;
    else if (entradas) topo.vy += 5.5;
    if (direto) altura = alturaAlvo;
    acordar();
  }
  montar(receita, { direto: true });

  // ---------- Partículas ----------
  const total = pequeno ? 7000 : 19000;
  const meio = alturaAlvo / 2;
  const { pos, cor } = amostrar(camadas.map((c) => ({ geometria: c.malha.geometry, y: c.alvo - meio })), total);
  await respirar();
  const uniformes = {
    uTempo: comuns.uTempo, uCorte: comuns.uCorte, uForma: { value: 0 }, uOpacidade: { value: 1 }, uLargura: { value: 1 },
    uTamanho: { value: (pequeno ? 3 : 3.3) * densidade },
  };
  const nuvem = (posicoes, cores, n, u) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));
    g.setAttribute("aCor", new THREE.BufferAttribute(cores, 3));
    const origem = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) origem.set([gauss() * 1.7, Math.random() * 9, gauss() * 1.1], i * 3);
    g.setAttribute("aOrigem", new THREE.BufferAttribute(origem, 3));
    g.setAttribute("aSemente", new THREE.BufferAttribute(new Float32Array(n).map(Math.random), 1));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERTICE_BRASA, fragmentShader: FRAGMENTO_BRASA, transparent: true, depthWrite: false }));
    p.frustumCulled = false;
    return p;
  };
  const enxame = nuvem(pos, cor, total, uniformes);
  lanche.add(enxame);
  // brasas do ar, que continuam subindo mesmo com o lanche pronto
  const nAr = pequeno ? 90 : 220;
  const uAr = { ...uniformes, uForma: { value: 0 }, uCorte: { value: -1 }, uOpacidade: { value: 1 }, uLargura: { value: 2.4 }, uTamanho: { value: 4.6 * densidade } };
  const ar = nuvem(new Float32Array(nAr * 3), new Float32Array(nAr * 3), nAr, uAr);
  cena.add(ar);

  // ---------- Faíscas do impacto ----------
  const nF = pequeno ? 70 : 140;
  const faiscas = { p: new Float32Array(nF * 3).fill(99), v: new Float32Array(nF * 3), vida: new Float32Array(nF), prox: 0 };
  const gF = new THREE.BufferGeometry();
  gF.setAttribute("position", new THREE.BufferAttribute(faiscas.p, 3));
  const mF = new THREE.Points(gF, new THREE.PointsMaterial({ color: "#ffb340", size: 0.055, transparent: true, opacity: 0.95, depthWrite: false }));
  mF.frustumCulled = false;
  lanche.add(mF);
  function soltarFaiscas(y, quantas) {
    for (let i = 0; i < quantas; i++) {
      const k = faiscas.prox++ % nF, a = Math.random() * 6.28, f = 1.5 + Math.random() * 3;
      faiscas.p.set([Math.cos(a) * 1.5, y, Math.sin(a) * 1.5], k * 3);
      faiscas.v.set([Math.cos(a) * f, 1 + Math.random() * 3, Math.sin(a) * f], k * 3);
      faiscas.vida[k] = 0.5 + Math.random() * 0.5;
    }
  }

  // ---------- Âncoras ----------
  const pontos = [...document.querySelectorAll(".ancora")];
  let ativa = null, aoTrocar = null;
  const alvo = { x: 0, y: 0, l: 1, a: 1 };
  let larguraTela = 1, alturaTela = 1;
  function lerAncoras() {
    const centro = innerHeight / 2;
    const r = pontos.map((el) => {
      const b = el.getBoundingClientRect(), s = el.closest("[data-cena]").getBoundingClientRect();
      // a seção comprida segura o lanche enquanto atravessa o meio da tela
      const longe = s.top > centro ? s.top - centro : s.bottom < centro ? s.bottom - centro : 0;
      return { el, x: b.left + b.width / 2, y: b.top + b.height / 2, l: b.width, a: b.height, longe, s };
    });
    let i = r.findIndex((q) => q.longe === 0);
    if (i < 0) i = r[0].longe > 0 ? 0 : r.length - 1;
    // perto da divisa entre duas seções, mistura as duas posições
    const faixa = innerHeight * 0.32;
    const atual = r[i], antes = r[i - 1], depois = r[i + 1];
    let outro = null, t = 0;
    if (depois && atual.s.bottom - centro < faixa) { outro = depois; t = 0.5 - (atual.s.bottom - centro) / faixa / 2; }
    else if (antes && centro - atual.s.top < faixa) { outro = antes; t = 0.5 - (centro - atual.s.top) / faixa / 2; }
    const k = outro ? suave(Math.min(1, Math.max(0, t)) ) : 0;
    for (const c of ["x", "y", "l", "a"]) alvo[c] = outro ? atual[c] + (outro[c] - atual[c]) * k : atual[c];
    if (ativa !== atual.el) {
      ativa = atual.el;
      aoTrocar?.(ativa.closest("[data-cena]").dataset.cena);
    }
  }
  function ajustar() {
    larguraTela = caixa.clientWidth;
    alturaTela = caixa.clientHeight;
    if (!larguraTela || !alturaTela) return;
    renderizador.setSize(larguraTela, alturaTela, false);
    camera.aspect = larguraTela / alturaTela;
    camera.updateProjectionMatrix();
    uAr.uLargura.value = 1.1 * camera.aspect + 0.5;
  }

  // ---------- Ponteiro: gira com o arraste, acompanha com o movimento ----------
  let giro = 0.4, vGiro = 0, arraste = null, miraX = 0, miraY = 0, inclina = 0;
  const giroLivre = { v: 0.28 };
  addEventListener("pointermove", (e) => {
    miraX = (e.clientX / innerWidth) * 2 - 1;
    miraY = (e.clientY / innerHeight) * 2 - 1;
    if (!arraste) return;
    vGiro = (e.clientX - arraste) * 0.6;
    giro += (e.clientX - arraste) * 0.0095;
    arraste = e.clientX;
  }, { passive: true });
  for (const el of pontos) el.addEventListener("pointerdown", (e) => { arraste = e.clientX || 1; el.classList.add("pegando"); });
  const soltar = () => { arraste = null; pontos.forEach((el) => el.classList.remove("pegando")); };
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);

  // ---------- Ciclo ----------

  const inversa = new THREE.Matrix4();
  function mover(dt) {
    const n = camadas.length, vao = estado.abertura * VAO;
    camadas.forEach((c, i) => {
      if (c.atraso > 0) { c.atraso -= dt; c.malha.visible = false; return; }
      c.malha.visible = true;
      const destino = c.alvo + i * vao;
      if (estado.abertura > 0.001 && c.pousou) {
        c.y += (destino - c.y) * (1 - Math.exp(-dt * 16));
        c.vy = 0;
      } else {
        c.vy += ((destino - c.y) * 190 - c.vy * 19) * dt;
        c.y += c.vy * dt;
        if (!c.pousou && c.y <= destino + 0.02) {
          c.pousou = true;
          if (c.entra < 1) {
            vAmassado -= 1.5;
            soltarFaiscas(c.y - altura / 2, pequeno ? 7 : 12);
          }
        }
      }
      if (c.entra < 1) c.entra = Math.min(1, c.entra + dt * 5);
      c.foco += ((estado.foco === i ? 1 : 0) - c.foco) * (1 - Math.exp(-dt * 7));
      const respira = estado.abertura * 0.05;
      c.malha.position.set(c.foco * 0.12, c.y - (altura + (n - 1) * vao) / 2, c.foco * 0.75);
      c.malha.rotation.x = c.foco * 0.3 + Math.sin(comuns.uTempo.value * 1.1 + i * 1.7) * respira;
      c.malha.rotation.z = Math.cos(comuns.uTempo.value * 0.9 + i * 2.1) * respira;
      c.malha.scale.setScalar((0.55 + 0.45 * suave(c.entra)) * (1 + c.foco * 0.07));
    });
    for (let i = saindo.length - 1; i >= 0; i--) {
      const c = saindo[i];
      c.tempo += dt;
      c.vy -= 13 * dt;
      c.malha.position.x += c.vx * dt;
      c.malha.position.y += c.vy * dt;
      c.malha.rotation.z -= c.lado * dt * 5;
      c.malha.scale.setScalar(Math.max(0.001, 1 - c.tempo / 0.6));
      if (c.tempo > 0.6) {
        lanche.remove(c.malha);
        saindo.splice(i, 1);
      }
    }
    vAmassado += (-amassado * 260 - vAmassado * 15) * dt;
    amassado += vAmassado * dt;
    altura += (alturaAlvo - altura) * (1 - Math.exp(-dt * 8));

    for (let i = 0; i < nF; i++) {
      if (faiscas.vida[i] <= 0) continue;
      faiscas.vida[i] -= dt;
      if (faiscas.vida[i] <= 0) { faiscas.p[i * 3 + 1] = 99; continue; }
      faiscas.v[i * 3 + 1] -= 7 * dt;
      for (let k = 0; k < 3; k++) faiscas.p[i * 3 + k] += faiscas.v[i * 3 + k] * dt;
    }
    gF.attributes.position.needsUpdate = true;
  }
  /* Aparelho lento: primeiro menos pixels, depois menos ainda e sem sombra. */
  function aliviar(ms) {
    if (medida.nivel > 1 || ms > 250) return;
    medida.soma += ms;
    if (++medida.n < 80) return;
    const media = medida.soma / medida.n;
    medida.soma = medida.n = 0;
    if (media < 26) return;
    medida.nivel++;
    renderizador.setPixelRatio(medida.nivel === 1 ? Math.min(densidade, 1.1) : 0.85);
    if (medida.nivel === 2) renderizador.shadowMap.autoUpdate = false;
    ajustar();
  }
  function ciclo(agora) {
    aliviar(agora - anterior);
    const dt = Math.min((agora - anterior) / 1000, 0.04);
    anterior = agora;
    comuns.uTempo.value += dt;
    lerAncoras();
    mover(dt / 2);
    mover(dt / 2);

    const porPx = ALTURA_MUNDO / alturaTela;
    const alto = altura + (camadas.length - 1) * estado.abertura * VAO + 0.5;
    const escala = Math.min((alvo.l * porPx) / 3.75, (alvo.a * porPx) / (alto * 0.97 + 0.35), 1.35);
    ancora.position.set((alvo.x - larguraTela / 2) * porPx, (alturaTela / 2 - alvo.y) * porPx, 0);
    ancora.scale.setScalar(ancora.scale.x + (escala - ancora.scale.x) * (1 - Math.exp(-dt * 12)));
    if (!arraste) {
      giro += (giroLivre.v + vGiro * 0.35) * dt;
      vGiro *= Math.exp(-dt * 2.4);
    }
    inclina += (0.26 - miraY * 0.1 - inclina) * (1 - Math.exp(-dt * 4));
    lanche.rotation.set(inclina, giro + miraX * 0.18, 0);
    lanche.scale.set(1 - amassado * 0.4, 1 + amassado, 1 - amassado * 0.4);
    lanche.position.y = Math.sin(comuns.uTempo.value * 1.1) * 0.035;

    ancora.updateMatrixWorld(true);
    comuns.uInversa.value.copy(inversa.copy(lanche.matrixWorld).invert());
    uniformes.uForma.value = estado.forma;
    comuns.uCalor.value = estado.calor;
    enxame.visible = comuns.uCorte.value < 1.35;
    uAr.uOpacidade.value = estado.ambiente;
    ar.visible = estado.ambiente > 0.01;
    // a sombra entra aos poucos; desligar a luz recompilaria todos os materiais
    chave.shadow.intensity += ((comuns.uCorte.value > 1.2 ? 1 : 0) - chave.shadow.intensity) * (1 - Math.exp(-dt * 6));

    renderizador.render(cena, camera);
    quadro = document.hidden ? 0 : requestAnimationFrame(ciclo);
  }
  function acordar() {
    if (quadro || document.hidden || !tela.isConnected) return;
    anterior = performance.now();
    quadro = requestAnimationFrame(ciclo);
  }

  ajustar();
  lerAncoras();
  ativa = null;
  ancora.scale.setScalar(0.8);
  await renderizador.compileAsync(cena, camera);
  caixa.append(tela);
  new ResizeObserver(ajustar).observe(caixa);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return acordar();
    cancelAnimationFrame(quadro);
    quadro = 0;
  });
  tela.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(quadro);
    tela.remove();
    aoFalhar();
  });

  // ---------- Fogo: das brasas ao lanche, e de volta ----------
  let linha = null;
  function acender() {
    linha?.kill();
    uniformes.uOpacidade.value = 1;
    linha = gsap.timeline();
    if (comuns.uCorte.value > 0) linha.set(comuns.uCorte, { value: Math.min(1.5, comuns.uCorte.value) }).to(comuns.uCorte, { value: -0.35, duration: 0.9, ease: "power2.in" }).to(estado, { forma: 0, duration: 0.9, ease: "power2.in" }, 0.35);
    linha.to(estado, { forma: 1, duration: 2.1, ease: "power1.inOut" })
      .to(comuns.uCorte, { value: 1.5, duration: 1.7, ease: "power1.inOut" }, "-=0.35")
      .fromTo(giroLivre, { v: 2.6 }, { v: 0.28, duration: 2.6, ease: "power3.out" }, "<")
      .set(comuns.uCorte, { value: INTEIRO })
      .fromTo(estado, { calor: 1.5 }, { calor: 0.55, duration: 3 }, "-=2");
    return linha;
  }
  /* 0 = lanche inteiro; 1 = só brasas. Usado na despedida, junto com a rolagem. */
  function apagar(t) {
    linha?.progress(1);
    comuns.uCorte.value = t > 0 ? 1.5 - Math.min(1, t * 1.6) * 1.85 : INTEIRO;
    uniformes.uOpacidade.value = 1 - t * 0.5; // deixa o texto da despedida legível
    estado.forma = 1 - Math.min(1, Math.max(0, (t - 0.42) / 0.58));
  }
  // as outras geometrias ficam prontas quando o navegador tiver folga
  const resto = ["bacon", "picles", "ovo", "cogumelo"];
  const folga = window.requestIdleCallback ?? ((f) => setTimeout(f, 300));
  const proxima = () => { const id = resto.shift(); if (id) { despensa.preparar(id); folga(proxima); } };
  setTimeout(() => folga(proxima), 4500);

  acordar();
  return {
    montar, acender, apagar, estado, pronto: () => comuns.uCorte.value > 1.3,
    impacto: () => { vAmassado -= 3.2; soltarFaiscas(0, pequeno ? 40 : 90); },
    quandoTrocar(f) { aoTrocar = f; ativa = null; },
  };
}
