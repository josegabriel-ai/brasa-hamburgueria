# Brasa Hamburgueria

Site demonstrativo de hamburgueria, com um hambúrguer 3D que nasce das brasas, se abre conforme a página rola e pode ser montado camada por camada. Marca, cardápio e preços são fictícios.

HTML, CSS e JavaScript, sem etapa de build. Bibliotecas em `assets/vendor`: Three.js, GSAP ScrollTrigger e Lenis.

`assets/luz.bin` guarda os reflexos do hambúrguer já calculados no formato do Three.js 0.187. Ao trocar a versão do Three.js, confira se os reflexos continuam certos.

| Arquivo | O que faz |
|---|---|
| `assets/js/cardapio.js` | Lanches, ingredientes e preços. **É aqui que se muda o cardápio** (os textos ficam no `index.html`) |
| `assets/js/site.js` | Cardápio, montagem, pedido e carregamento do resto |
| `assets/js/palco.js` | Cena 3D: brasas, empilhamento, giro e troca de lanche |
| `assets/js/ingredientes.js` | Os ingredientes modelados por código |
| `assets/js/movimento.js` | Rolagem suave e animações |

Sem WebGL, com economia de dados ou com movimento reduzido, entram imagens no lugar do 3D. Sem JavaScript, o cardápio continua legível.

## Rodar localmente

```
npx serve
```
