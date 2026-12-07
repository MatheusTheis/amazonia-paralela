// Transição entre slides: a tela "derrete" em pixels, troca o slide e os pixels escorrem.
const tamanho_pixel = 16;
const tempo_cobrir = 420;
const tempo_escorrer = 620;
// Cores de imagem de satélite: mata, pasto e, de vez em quando, desmatamento.
const cores = ["#0f1d18", "#172a23", "#1d3a2b", "#24543a", "#2f7d4e", "#3f6b4a"];
const cores_raras = ["#c9a24a", "#e5484d"];

let animando = false;

function escolherCor() {
  const sorteio = Math.random();
  if (sorteio < 0.03) return cores_raras[sorteio < 0.012 ? 1 : 0];
  return cores[Math.floor(Math.random() * cores.length)];
}

// Atraso de cada coluna como um passeio aleatório: vizinhas derretem quase juntas.
function atrasosColunas(colunas: number) {
  const atrasos: number[] = [];
  let atual = Math.random() * 0.3;
  for (let coluna = 0; coluna < colunas; coluna++) {
    atual = Math.min(0.35, Math.max(0, atual + (Math.random() - 0.5) * 0.08));
    atrasos.push(atual);
  }
  return atrasos;
}

function progresso(tempo: number, duracao: number, atraso: number) {
  const valor = (tempo / duracao - atraso) / (1 - 0.35);
  return Math.min(1, Math.max(0, valor));
}

export function derreter(trocar: () => void) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    trocar();
    return;
  }
  if (animando) return;
  animando = true;

  const tela = document.createElement("canvas");
  tela.className = "transicao-pixels";
  tela.width = innerWidth;
  tela.height = innerHeight;
  document.body.appendChild(tela);
  const contexto = tela.getContext("2d")!;

  const colunas = Math.ceil(innerWidth / tamanho_pixel);
  const linhas = Math.ceil(innerHeight / tamanho_pixel);
  const grade = Array.from({ length: colunas * linhas }, escolherCor);
  const atrasos_cobrir = atrasosColunas(colunas);
  const atrasos_escorrer = atrasosColunas(colunas);
  // Cada coluna tem pingos de comprimento diferente na ponta.
  const pingos = Array.from({ length: colunas }, () => Math.floor(Math.random() * 4));

  function desenharColuna(coluna: number, ate_linha: number, deslocamento: number) {
    for (let linha = 0; linha < ate_linha && linha < linhas; linha++) {
      contexto.fillStyle = grade[linha * colunas + coluna];
      contexto.fillRect(
        coluna * tamanho_pixel,
        linha * tamanho_pixel + deslocamento,
        tamanho_pixel,
        tamanho_pixel,
      );
    }
  }

  let inicio = performance.now();

  function cobrir(agora: number) {
    const tempo = agora - inicio;
    contexto.clearRect(0, 0, tela.width, tela.height);
    for (let coluna = 0; coluna < colunas; coluna++) {
      const p = progresso(tempo, tempo_cobrir, atrasos_cobrir[coluna]);
      const suave = 1 - (1 - p) * (1 - p);
      const ate = Math.ceil(suave * (linhas + pingos[coluna]));
      desenharColuna(coluna, ate, 0);
    }
    if (tempo < tempo_cobrir) {
      requestAnimationFrame(cobrir);
      return;
    }
    trocar();
    // Espera o navegador pintar o slide novo por baixo antes de escorrer.
    requestAnimationFrame(() =>
      requestAnimationFrame((depois) => {
        inicio = depois;
        requestAnimationFrame(escorrer);
      }),
    );
  }

  function escorrer(agora: number) {
    const tempo = agora - inicio;
    contexto.clearRect(0, 0, tela.width, tela.height);
    for (let coluna = 0; coluna < colunas; coluna++) {
      const p = progresso(tempo, tempo_escorrer, atrasos_escorrer[coluna]);
      desenharColuna(coluna, linhas, p * p * innerHeight * 1.1);
    }
    if (tempo < tempo_escorrer) {
      requestAnimationFrame(escorrer);
      return;
    }
    tela.remove();
    animando = false;
  }

  requestAnimationFrame(cobrir);
}
