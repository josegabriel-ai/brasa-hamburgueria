/* Cardápio da demonstração: nomes e preços são fictícios. Preços em reais. */

export const PAO = 8;

export const INGREDIENTES = {
  carne: { nome: "Carne na brasa", preco: 12 },
  cogumelo: { nome: "Cogumelo na brasa", preco: 11 },
  queijo: { nome: "Queijo prato", preco: 5 },
  bacon: { nome: "Bacon", preco: 7 },
  ovo: { nome: "Ovo frito", preco: 4 },
  alface: { nome: "Alface", preco: 2 },
  tomate: { nome: "Tomate", preco: 3 },
  cebola: { nome: "Cebola roxa", preco: 3 },
  picles: { nome: "Picles", preco: 3 },
  molho: { nome: "Molho da casa", preco: 2 },
};

/* Camadas sempre de baixo para cima. */
export const LANCHES = {
  brasa: { nome: "Brasa", camadas: ["molho", "alface", "tomate", "carne", "queijo", "cebola"] },
  carvao: { nome: "Duplo Carvão", camadas: ["molho", "carne", "queijo", "carne", "queijo", "bacon"] },
  meianoite: { nome: "Meia-Noite", camadas: ["carne", "queijo", "bacon", "ovo"] },
  curto: { nome: "Curto", camadas: ["carne", "queijo", "picles", "molho"] },
  horta: { nome: "Da Horta", camadas: ["molho", "alface", "tomate", "cogumelo", "queijo", "cebola"] },
};

export const precoDe = (camadas) => camadas.reduce((soma, id) => soma + INGREDIENTES[id].preco, PAO);
export const reais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
