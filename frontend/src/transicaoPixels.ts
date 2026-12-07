// Transição entre slides: o que está na tela é cortado em colunas finas que
// escorrem para baixo, como se derretesse, revelando o próximo slide por baixo.
const largura_coluna = 24;
const duracao = 900;
const atraso_maximo = 350;

let animando = false;

// Atraso de cada coluna como um passeio aleatório: vizinhas derretem quase juntas.
function atrasosColunas(colunas: number) {
  const atrasos: number[] = [];
  let atual = Math.random() * atraso_maximo;
  for (let coluna = 0; coluna < colunas; coluna++) {
    atual = Math.min(atraso_maximo, Math.max(0, atual + (Math.random() - 0.5) * 90));
    atrasos.push(atual);
  }
  return atrasos;
}

// Cópia do que está visível: as seções que cruzam a tela, nas posições atuais.
function copiarTela() {
  const copia = document.createElement("main");
  copia.className = "transicao-copia";
  document.querySelectorAll<HTMLElement>("main > section").forEach((secao) => {
    const retangulo = secao.getBoundingClientRect();
    if (retangulo.bottom <= 0 || retangulo.top >= innerHeight) return;
    const clone = secao.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((elemento) => elemento.removeAttribute("id"));
    // cloneNode não copia o desenho dos canvas (mapa): copiamos à mão.
    const originais = secao.querySelectorAll("canvas");
    clone.querySelectorAll("canvas").forEach((canvas, indice) => {
      const original = originais[indice];
      canvas.width = original.width;
      canvas.height = original.height;
      canvas.getContext("2d")?.drawImage(original, 0, 0);
    });
    clone.style.position = "absolute";
    clone.style.top = `${retangulo.top}px`;
    clone.style.left = `${retangulo.left}px`;
    clone.style.width = `${retangulo.width}px`;
    clone.style.height = `${retangulo.height}px`;
    copia.appendChild(clone);
  });
  return copia;
}

export function derreter(trocar: () => void) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    trocar();
    return;
  }
  if (animando) return;
  animando = true;

  const copia = copiarTela();
  const camada = document.createElement("div");
  camada.className = "transicao-pixels";
  const colunas = Math.ceil(innerWidth / largura_coluna);
  const atrasos = atrasosColunas(colunas);
  const animacoes: Animation[] = [];

  for (let coluna = 0; coluna < colunas; coluna++) {
    const faixa = document.createElement("div");
    faixa.className = "transicao-faixa";
    faixa.style.left = `${coluna * largura_coluna}px`;
    faixa.style.width = `${largura_coluna}px`;
    const conteudo = coluna === 0 ? copia : (copia.cloneNode(true) as HTMLElement);
    if (coluna > 0) {
      // Canvas clonados de novo também perdem o desenho.
      const fontes = copia.querySelectorAll("canvas");
      conteudo.querySelectorAll("canvas").forEach((canvas, indice) => {
        canvas.width = fontes[indice].width;
        canvas.height = fontes[indice].height;
        canvas.getContext("2d")?.drawImage(fontes[indice], 0, 0);
      });
    }
    conteudo.style.left = `${-coluna * largura_coluna}px`;
    faixa.appendChild(conteudo);
    camada.appendChild(faixa);
    animacoes.push(
      faixa.animate(
        [
          { transform: "translateY(0)", filter: "brightness(1)" },
          { transform: "translateY(115vh)", filter: "brightness(0.6)" },
        ],
        {
          duration: duracao - atraso_maximo,
          delay: atrasos[coluna],
          easing: "cubic-bezier(0.55, 0, 0.9, 0.5)",
          fill: "forwards",
        },
      ),
    );
  }

  document.body.appendChild(camada);
  // O slide novo já fica por baixo da cópia antes de a cópia começar a escorrer.
  trocar();
  Promise.all(animacoes.map((animacao) => animacao.finished)).finally(() => {
    camada.remove();
    animando = false;
  });
}
