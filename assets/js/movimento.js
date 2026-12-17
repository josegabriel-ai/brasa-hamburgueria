/* Rolagem suave (Lenis) e animações ligadas à rolagem (GSAP ScrollTrigger).
   Só é carregado quando a pessoa não pediu movimento reduzido. */

import { gsap, ScrollTrigger } from "../vendor/gsap.min.js";
import Lenis from "../vendor/lenis.min.js";

export const rolagem = new Lenis({ lerp: 0.11, anchors: true });
rolagem.on("scroll", ScrollTrigger.update);
gsap.ticker.add((t) => rolagem.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

// ---------- Títulos: cada palavra sobe de dentro da linha ----------
for (const titulo of document.querySelectorAll(".titulo")) {
  const palavras = titulo.textContent.trim().split(/\s+/);
  titulo.replaceChildren(...palavras.flatMap((p, i) => {
    const fora = document.createElement("span"), dentro = document.createElement("span");
    fora.className = "fresta";
    dentro.textContent = p;
    fora.append(dentro);
    return i ? [" ", fora] : [fora];
  }));
  gsap.from(titulo.querySelectorAll(".fresta span"), {
    yPercent: 115, rotation: 7, transformOrigin: "0 100%", duration: 0.95, ease: "power4.out", stagger: 0.09,
    scrollTrigger: { trigger: titulo, start: "top 88%", once: true },
  });
}

// ---------- Letreiro: as letras caem no lugar e afundam com a rolagem ----------
const letras = document.querySelectorAll(".letras span");
gsap.from(letras, { yPercent: -130, duration: 1.1, ease: "bounce.out", stagger: 0.09 });
gsap.to(".letreiro", { yPercent: 38, scale: 0.93, ease: "none", scrollTrigger: { trigger: ".inicio", start: "top top", end: "bottom top", scrub: true } });

// ---------- Divisas: o molho e o queijo escorrem por cima da próxima seção ----------
for (const gota of document.querySelectorAll(".escorre")) {
  gsap.fromTo(gota, { scaleY: 0.12 }, { scaleY: 1.15, ease: "none", scrollTrigger: { trigger: gota, start: "top bottom", end: "top 12%", scrub: 0.5 } });
}

// ---------- Como é feito: abre o lanche e destaca uma camada por vez ----------
const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const etapas = [...document.querySelectorAll(".etapas li")];
const FOCO = [7, 4, 5, 3, 1]; // posição de cada etapa na pilha do lanche Brasa
export function ligarPalco(palco) {
  let fechado = false;
  ScrollTrigger.create({
    trigger: ".montagem", start: "top top", end: "bottom bottom",
    onUpdate({ progress: p, direction }) {
      palco.estado.abertura = suave(0.01, 0.13, p) * (1 - suave(0.9, 0.97, p));
      const i = p > 0.1 && p < 0.9 ? Math.min(4, Math.floor(((p - 0.1) / 0.8) * 5)) : -1;
      palco.estado.foco = i < 0 ? -1 : FOCO[i];
      if (p > 0.965 && !fechado && direction > 0) { fechado = true; palco.impacto(); }
      if (p < 0.9) fechado = false;
    },
  });
  // despedida: o lanche volta a ser brasa
  ScrollTrigger.create({
    trigger: ".fim .ancora", start: "center 48%", endTrigger: ".fim", end: "bottom bottom",
    onUpdate: ({ progress }) => palco.apagar(progress),
  });
}
const marcar = (n) => etapas.forEach((li, i) => li.classList.toggle("ativa", i === n));
marcar(0);
ScrollTrigger.create({
  trigger: ".montagem", start: "top top", end: "bottom bottom",
  onUpdate: ({ progress: p }) => marcar(Math.min(4, Math.max(0, Math.floor(((p - 0.1) / 0.8) * 5)))),
});
document.fonts.ready.then(() => ScrollTrigger.refresh());
