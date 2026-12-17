/* Entrada do site: cardápio, montagem, pedido e carregamento do 3D e das animações.
   O texto todo já está no HTML; aqui entra só o que é interativo. */

import { INGREDIENTES, LANCHES, PAO, precoDe, reais } from "./cardapio.js";

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
const html = document.documentElement;
const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LIMITE = 9;

let palco = null; // só existe quando o 3D está ligado
let cenaAtual = "inicio";
let escolhido = "brasa";
let meu = ["molho", "carne", "queijo"];

const receitaDa = (cena) => (cena === "cardapio" ? LANCHES[escolhido].camadas : cena === "monte" ? meu : LANCHES.brasa.camadas);

// ---------- Aviso curto ----------
const aviso = $(".aviso");
let relogioAviso = 0;
function avisar(texto) {
  aviso.textContent = texto;
  aviso.classList.add("visivel");
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => aviso.classList.remove("visivel"), 2400);
}

// ---------- Pedido ----------
const pedido = [];
const janela = $(".pedido");
const contagem = $(".contagem");
function desenharPedido() {
  contagem.textContent = pedido.reduce((n, i) => n + i.quantos, 0);
  $(".abrir-pedido").setAttribute("aria-label", `Pedido, ${contagem.textContent} ${contagem.textContent === "1" ? "lanche" : "lanches"}`);
  $(".itens", janela).replaceChildren(...pedido.map((item) => {
    const li = document.createElement("li");
    const nome = document.createElement("strong"), valor = document.createElement("span"), detalhe = document.createElement("p"), tirar = document.createElement("button");
    nome.textContent = item.quantos > 1 ? `${item.quantos} × ${item.nome}` : item.nome;
    valor.className = "valor";
    valor.textContent = reais(item.quantos * precoDe(item.camadas));
    detalhe.textContent = item.camadas.map((id) => INGREDIENTES[id].nome.toLowerCase()).join(", ") || "só o pão";
    tirar.type = "button";
    tirar.textContent = "Remover";
    tirar.setAttribute("aria-label", `Remover ${item.nome}`);
    tirar.addEventListener("click", () => {
      pedido.splice(pedido.indexOf(item), 1);
      desenharPedido();
      $(".fechar", janela).focus();
    });
    li.append(nome, valor, detalhe, tirar);
    return li;
  }));
  const vazio = !pedido.length;
  $(".vazio", janela).hidden = !vazio;
  $(".pedido-base", janela).hidden = vazio;
  $(".total", janela).textContent = reais(pedido.reduce((s, i) => s + i.quantos * precoDe(i.camadas), 0));
  $(".retorno", janela).textContent = "";
}
function adicionar(nome, camadas) {
  const igual = pedido.find((i) => i.nome === nome && i.camadas.join() === camadas.join());
  if (igual) igual.quantos++;
  else pedido.push({ nome, camadas: [...camadas], quantos: 1 });
  desenharPedido();
  avisar(`${nome} entrou no pedido`);
  palco?.impacto();
  if (!semMovimento) contagem.animate([{ transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
}
$(".abrir-pedido").addEventListener("click", () => {
  desenharPedido();
  janela.showModal();
  rolagem?.stop();
});
$(".fechar", janela).addEventListener("click", () => janela.close());
janela.addEventListener("click", (e) => e.target === janela && janela.close());
janela.addEventListener("close", () => rolagem?.start());
$(".concluir", janela).addEventListener("click", () => {
  $(".retorno", janela).textContent = "Pedido montado. Como este site é uma demonstração, nada foi enviado nem cobrado.";
});
desenharPedido();

// ---------- Cardápio ----------
const lanches = $$("[data-lanche]");
const fotoCardapio = $("#cardapio .reserva");
function escolher(id) {
  escolhido = id;
  for (const li of lanches) {
    const este = li.dataset.lanche === id;
    li.classList.toggle("aberto", este);
    $("button", li).setAttribute("aria-expanded", String(este));
  }
  if (palco) {
    if (cenaAtual === "cardapio") palco.montar(receitaDa("cardapio"));
  } else fotoCardapio.src = `assets/img/${id}.webp`;
}
for (const li of lanches) {
  const id = li.dataset.lanche;
  $("button", li).addEventListener("click", () => escolher(id));
  $(".adicionar", li).addEventListener("click", () => adicionar(LANCHES[id].nome, LANCHES[id].camadas));
}
escolher("brasa");

// ---------- Monte o seu ----------
const CORES = { carne: "#5a2410", cogumelo: "#8a5a30", queijo: "#f08a00", bacon: "#a33a22", ovo: "#ffffff", alface: "#4f9a1d", tomate: "#d4301a", cebola: "#a02765", picles: "#7d9a22", molho: "#b3260a" };
const avisoMonte = $("#aviso-monte");
const totalMeu = $(".conta .total");
const linhas = Object.entries(INGREDIENTES).map(([id, { nome, preco }]) => {
  const li = document.createElement("li");
  li.innerHTML = `<button class="por" type="button"><strong>${nome}</strong><span>${reais(preco)}</span></button><button class="tirar" type="button"><b></b><span>Tirar</span></button>`;
  $(".por", li).addEventListener("click", () => {
    if (meu.length >= LIMITE) return anunciar(`O lanche aguenta até ${LIMITE} camadas. Tire uma para colocar outra.`, true);
    meu = [...meu, id];
    mudouMeu(`${nome} colocado.`);
    if (navigator.vibrate) navigator.vibrate(12);
  });
  $(".tirar", li).addEventListener("click", () => {
    const i = meu.lastIndexOf(id);
    meu = meu.filter((_, k) => k !== i);
    if (!meu.includes(id)) $(".por", li).focus();
    mudouMeu(`${nome} tirado.`);
  });
  return { id, nome, li };
});
$(".despensa").replaceChildren(...linhas.map((l) => l.li));

function anunciar(texto, visivel) {
  avisoMonte.textContent = texto;
  if (visivel) avisar(texto);
}
let precoNaTela = 0, quadroPreco = 0;
function mostrarPreco(alvo) {
  cancelAnimationFrame(quadroPreco);
  const ini = precoNaTela, t0 = performance.now();
  const passo = (t) => {
    const k = semMovimento ? 1 : Math.min(1, (t - t0) / 420);
    precoNaTela = ini + (alvo - ini) * (1 - (1 - k) ** 3);
    totalMeu.textContent = reais(k < 1 ? Math.round(precoNaTela) : alvo);
    if (k < 1) quadroPreco = requestAnimationFrame(passo);
  };
  passo(t0);
}
function mudouMeu(texto) {
  for (const { id, nome, li } of linhas) {
    const n = meu.filter((x) => x === id).length;
    li.classList.toggle("usado", n > 0);
    $(".tirar b", li).textContent = n;
    $(".tirar", li).setAttribute("aria-label", `Tirar ${nome}, há ${n} no lanche`);
  }
  const preco = precoDe(meu);
  mostrarPreco(preco);
  if (texto) anunciar(`${texto} Total: ${reais(preco)}.`);
  $(".pilha").innerHTML = ["base", ...meu, "topo"].map((id) => `<li class="${id}" style="--cor:${CORES[id] ?? "#c4661c"}"></li>`).join("");
  if (palco && cenaAtual === "monte") palco.montar(meu);
}
$("#adicionar-meu").addEventListener("click", () => adicionar("Do meu jeito", meu));
$("#limpar").addEventListener("click", () => { meu = []; mudouMeu("Lanche vazio, só com o pão."); });
$("#sortear").addEventListener("click", () => {
  const tirar = (lista) => lista.splice(Math.floor(Math.random() * lista.length), 1)[0];
  const proteina = Math.random() < 0.75 ? "carne" : "cogumelo";
  const frios = ["alface", "tomate", "picles"], quentes = ["bacon", "ovo", "cebola"];
  const novo = [Math.random() < 0.6 && "molho", tirar(frios), Math.random() < 0.5 && tirar(frios), proteina, "queijo"];
  if (Math.random() < 0.35) novo.push(proteina, "queijo");
  novo.push(tirar(quentes), Math.random() < 0.4 && tirar(quentes));
  meu = novo.filter(Boolean);
  mudouMeu("Lanche sorteado.");
});
mudouMeu();

// ---------- Menu: seção atual ----------
const links = $$(".cabecalho nav a");
new IntersectionObserver((es) => {
  for (const e of es) {
    const link = links.find((l) => l.hash === `#${e.target.id}`);
    if (!link) continue;
    if (e.isIntersecting) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}, { rootMargin: "-50% 0px -50% 0px" }).observe($("#montagem"));
const vigia = new IntersectionObserver((es) => es.forEach((e) => {
  const link = links.find((l) => l.hash === `#${e.target.id}`);
  if (e.isIntersecting) link.setAttribute("aria-current", "true");
  else link.removeAttribute("aria-current");
}), { rootMargin: "-50% 0px -50% 0px" });
for (const l of links.slice(1)) vigia.observe($(l.hash));

// ---------- 3D e animações, depois que a página já apareceu ----------
let rolagem = null;
const respirar = () => new Promise((r) => setTimeout(r, 16));
function semTresD() {
  palco = null;
  html.classList.remove("com-3d");
  html.classList.add("sem-3d");
  $(".reacender").hidden = true;
  escolher(escolhido);
}
async function ligar() {
  if (semMovimento) return semTresD();
  const movimento = await import("./movimento.js").catch(() => null);
  rolagem = movimento?.rolagem ?? null;
  if (!window.WebGL2RenderingContext || navigator.connection?.saveData) return semTresD();
  try {
    await respirar();
    const { criarPalco } = await import("./palco.js");
    const novo = await criarPalco($(".palco"), { receita: LANCHES.brasa.camadas, aoFalhar: semTresD, respirar });
    palco = novo;
    html.classList.add("com-3d");
    palco.quandoTrocar((cena) => {
      cenaAtual = cena;
      palco.montar(receitaDa(cena));
      palco.estado.ambiente = ["inicio", "montagem", "fim"].includes(cena) ? 1 : 0;
      if (cena !== "montagem") { palco.estado.abertura = 0; palco.estado.foco = -1; }
    });
    palco.acender();
    const botao = $(".reacender");
    botao.hidden = false;
    botao.addEventListener("click", () => palco.acender());
    movimento?.ligarPalco(palco);
  } catch (erro) {
    console.info("3D indisponível, usando imagens.", erro.message);
    semTresD();
  }
}
const folga = window.requestIdleCallback ?? ((f) => setTimeout(f, 150));
if (document.readyState === "complete") folga(ligar, { timeout: 1200 });
else addEventListener("load", () => folga(ligar, { timeout: 1200 }), { once: true });
