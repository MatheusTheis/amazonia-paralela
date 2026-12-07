// Transição entre slides: o que está na tela é cortado em colunas finas que
// escorrem para baixo, como se derretesse, revelando o próximo slide por baixo.
// Ao voltar, o filme roda ao contrário: o slide anterior sobe e se remonta por cima.
const largura_coluna = 24;
const duracao = 700;
const atraso_maximo = 260;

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

// Cópia das seções que cruzam a tela, nas posições atuais; ou, ao voltar,
// cópia do slide de destino como ele vai ficar depois da troca (no topo da tela).
function copiarTela(destino?: HTMLElement) {
  const copia = document.createElement("main");
  copia.className = "transicao-copia";
  const secoes = destino ? [destino] : document.querySelectorAll<HTMLElement>("main > section");
  secoes.forEach((secao) => {
    const atual = secao.getBoundingClientRect();
    const retangulo = destino ? new DOMRect(atual.left, 0, atual.width, atual.height) : atual;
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

export function derreter(trocar: () => void, voltarPara?: HTMLElement | null) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    trocar();
    return;
  }
  if (animando) return;
  animando = true;

  const voltar = Boolean(voltarPara);
  const copia = copiarTela(voltarPara ?? undefined);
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
    const derretida = { transform: "translateY(115vh)", filter: "brightness(0.6)" };
    const inteira = { transform: "translateY(0)", filter: "brightness(1)" };
    animacoes.push(
      faixa.animate(voltar ? [derretida, inteira] : [inteira, derretida], {
        duration: duracao - atraso_maximo,
        // Ao contrário, quem caiu por último é o primeiro a voltar.
        delay: voltar ? atraso_maximo - atrasos[coluna] : atrasos[coluna],
        easing: voltar ? "cubic-bezier(0.1, 0.5, 0.45, 1)" : "cubic-bezier(0.55, 0, 0.9, 0.5)",
        fill: "both",
      }),
    );
  }

  document.body.appendChild(camada);
  // Indo em frente, o slide novo já fica por baixo da cópia antes de ela escorrer.
  // Voltando, a troca só acontece quando a cópia terminou de se remontar.
  if (!voltar) trocar();
  Promise.all(animacoes.map((animacao) => animacao.finished)).finally(() => {
    if (voltar) trocar();
    camada.remove();
    animando = false;
  });
}
