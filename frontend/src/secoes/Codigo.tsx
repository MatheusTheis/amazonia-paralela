import type { ReactNode } from "react";

// Slides finais com os trechos mais importantes do código, como num editor.
// Os trechos foram compactados para caber no slide (quebras de linha e recuo);
// o que foi omitido aparece como comentário /* … */.

type Cor = "a" | "b" | "n";

interface Faixa {
  de: number;
  ate: number;
  cor: Exclude<Cor, "n">;
}

interface Nota {
  cor: Cor;
  rotulo: string;
  texto: ReactNode;
}

interface SlideCodigo {
  id: string;
  titulo: string;
  arquivo: string;
  destaques: (string | RegExp)[];
  faixas: Faixa[];
  codigo: string;
  notas: Nota[];
}

const palavras = new Set([
  "int", "float", "double", "size_t", "uint8_t", "uint16_t", "const", "static", "inline",
  "void", "for", "if", "return", "extern", "unsigned", "#if", "#else", "#endif", "#define",
  "__global__", "__shared__", "__host__", "__device__", "dim3",
]);

export const slidesCodigo: SlideCodigo[] = [
  {
    id: "codigo-calculo",
    titulo: "Um só cálculo, na CPU e na GPU",
    arquivo: "comum/algoritmo.h",
    destaques: ["HD", "ndvi", "classificar"],
    faixas: [
      { de: 1, ate: 5, cor: "a" },
      { de: 16, ate: 19, cor: "b" },
    ],
    codigo: `#if defined(__CUDACC__) || defined(__HIPCC__)
#define HD __host__ __device__
#else
#define HD
#endif

HD static inline float ndvi(uint16_t b04, uint16_t b08) {
    if (!b04 || !b08) {
        return 0.0f;
    }
    float vermelho = b04 * 1e-4f;
    float infravermelho = b08 * 1e-4f;
    return (infravermelho - vermelho) / (infravermelho + vermelho + 1e-6f);
}

HD static inline uint8_t classificar(int valido, float suave_2018,
                                     float suave_2024, float delta) {
    return (uint8_t)(valido && suave_2018 >= 0.6f && suave_2024 < 0.4f
                     && delta <= -0.2f);
}`,
    notas: [
      {
        cor: "a",
        rotulo: "Linhas 1–5 · macro HD",
        texto: (
          <>
            No HIP, <b>HD</b> vira <i>__host__ __device__</i> e a função roda na placa. No GCC,
            some.
          </>
        ),
      },
      {
        cor: "n",
        rotulo: "Linhas 7–14 · NDVI",
        texto: "Infravermelho menos vermelho, sobre a soma. Perto de 1: mata. Perto de 0: solo.",
      },
      {
        cor: "b",
        rotulo: "Linhas 16–19 · a regra",
        texto: "Era mata em 2018 (≥ 0,6), é pasto em 2024 (< 0,4) e caiu ao menos 0,2.",
      },
    ],
  },
  {
    id: "codigo-sequencial",
    titulo: "Sequencial: pixel por pixel",
    arquivo: "sequencial/processamento.c · processar_sequencial()",
    destaques: ["ndvi", "gaussiano"],
    faixas: [
      { de: 7, ate: 8, cor: "a" },
      { de: 10, ate: 13, cor: "b" },
    ],
    codigo: `/* Etapa 1: NDVI dos dois anos. */
for (size_t indice = 0; indice < quantidade; indice++) {
    buffers->ndvi_2018[indice] = ndvi(b04_2018[indice], b08_2018[indice]);
    buffers->ndvi_2024[indice] = ndvi(b04_2024[indice], b08_2024[indice]);
}
/* Etapa 2: filtro gaussiano dos dois anos. */
for (int linha = 0; linha < altura; linha++) {
    for (int coluna = 0; coluna < largura; coluna++) {
        size_t indice = (size_t)linha * largura + coluna;
        buffers->suave_2018[indice] = gaussiano(buffers->ndvi_2018,
                                         largura, altura, coluna, linha);
        buffers->suave_2024[indice] = gaussiano(buffers->ndvi_2024,
                                         largura, altura, coluna, linha);
    }
}
/* Etapas 3 a 5: delta, Sobel e mascara. */
/* … os mesmos dois laços, pixel por pixel … */
/* Etapas 6 e 7: histograma e contagem para a area. */`,
    notas: [
      {
        cor: "a",
        rotulo: "Linhas 7–8 · dois laços",
        texto: "Um núcleo visita cada pixel, um depois do outro: 120 milhões no recorte G.",
      },
      {
        cor: "b",
        rotulo: "Linhas 10–13 · o filtro",
        texto: (
          <>
            Para cada pixel, <b>gaussiano()</b> faz 25 leituras, nos dois anos.
          </>
        ),
      },
      {
        cor: "n",
        rotulo: "Resultado",
        texto: "11,0 s no recorte G. É a base de comparação das outras versões.",
      },
    ],
  },
  {
    id: "codigo-mpi",
    titulo: "MPI: cada processo, uma faixa",
    arquivo: "mpi/processamento_mpi.c · processar_mpi()",
    destaques: ["distribuir_faixas", "trocar_halo", "reduzir_resultados", "coletar_saidas"],
    faixas: [
      { de: 1, ate: 2, cor: "a" },
      { de: 6, ate: 7, cor: "a" },
      { de: 11, ate: 11, cor: "a" },
      { de: 16, ate: 18, cor: "a" },
    ],
    codigo: `distribuir_faixas(b04_2018, b08_2018, b04_2024, b08_2024,
                  buffers, comunicador);
/* Etapa 1: NDVI dos dois anos. */
calcular_ndvi_local(buffers);
/* O gaussiano 5x5 precisa de duas linhas de NDVI do vizinho. */
trocar_halo(buffers->ndvi_2018, 2, buffers, comunicador);
trocar_halo(buffers->ndvi_2024, 2, buffers, comunicador);
/* Etapa 2: filtro gaussiano dos dois anos. */
aplicar_gaussiano_local(buffers);
/* O Sobel 3x3 precisa de uma linha suavizada de 2024 do vizinho. */
trocar_halo(buffers->suave_2024, 1, buffers, comunicador);
/* Etapas 3 a 5: delta, Sobel e mascara. */
calcular_delta_sobel_mascara_local(buffers);
/* Etapas 6 e 7: histograma e contagem para a area. */
contar_resultados_local(buffers, &local);
reduzir_resultados(&local, resultado, tempos, comunicador);
coletar_saidas(buffers, delta_global, sobel_global, mascara_global,
               comunicador);`,
    notas: [
      {
        cor: "a",
        rotulo: "Destaque · comunicação",
        texto: (
          <>
            <b>Scatterv</b> reparte as faixas, <b>Sendrecv</b> troca bordas, <b>Reduce</b> e{" "}
            <b>Gatherv</b> juntam.
          </>
        ),
      },
      {
        cor: "n",
        rotulo: "O resto · computação",
        texto: "O mesmo cálculo do sequencial, só nas linhas de cada processo.",
      },
      {
        cor: "n",
        rotulo: "Resultado",
        texto: "1,75 s no recorte G com 16 processos: 6,3× mais rápido.",
      },
    ],
  },
  {
    id: "codigo-hip",
    titulo: "HIP: uma thread por pixel",
    arquivo: "gpu/kernels.hip",
    destaques: ["blockIdx", "blockDim", "threadIdx", "ndvi", "hipLaunchKernelGGL"],
    faixas: [
      { de: 2, ate: 3, cor: "a" },
      { de: 4, ate: 6, cor: "b" },
      { de: 16, ate: 17, cor: "a" },
    ],
    codigo: `__global__ void k_ndvi(DadosGPU dados, int largura, int altura) {
    int coluna = blockIdx.x * blockDim.x + threadIdx.x;
    int linha = blockIdx.y * blockDim.y + threadIdx.y;
    if (coluna >= largura || linha >= altura) {
        return;
    }
    size_t indice = (size_t)linha * largura + coluna;
    dados.ndvi_2018[indice] = ndvi(dados.b04_2018[indice],
                                   dados.b08_2018[indice]);
    dados.ndvi_2024[indice] = ndvi(dados.b04_2024[indice],
                                   dados.b08_2024[indice]);
}

void executar_ndvi(DadosGPU *dados, int largura, int altura,
                   dim3 grade, dim3 bloco) {
    hipLaunchKernelGGL(k_ndvi, grade, bloco, 0, 0,
                       *dados, largura, altura);
}`,
    notas: [
      {
        cor: "a",
        rotulo: "Linhas 2–3 · meu pixel",
        texto: "Cada thread acha sua coluna e linha pela posição do bloco e dentro dele.",
      },
      {
        cor: "b",
        rotulo: "Linhas 4–6 · sobras",
        texto: "A grade arredonda para cima; as threads além da borda param aqui.",
      },
      {
        cor: "a",
        rotulo: "Linhas 16–17 · disparo",
        texto: "Com blocos 16 × 16, o recorte G vira ~472 mil blocos: 121 milhões de threads.",
      },
    ],
  },
];

function colorir(linha: string, destaques: (string | RegExp)[]) {
  const inicioComentario = linha.indexOf("/*");
  const codigo = inicioComentario >= 0 ? linha.slice(0, inicioComentario) : linha;
  const comentario = inicioComentario >= 0 ? linha.slice(inicioComentario) : "";
  const partes = codigo.split(/([A-Za-z_#][A-Za-z0-9_]*)/).map((parte, indice) => {
    if (palavras.has(parte)) {
      return (
        <span key={indice} className="codigo-palavra">
          {parte}
        </span>
      );
    }
    if (parte && destaques.some((d) => (d instanceof RegExp ? d.test(parte) : d === parte))) {
      return (
        <span key={indice} className="codigo-chamada">
          {parte}
        </span>
      );
    }
    return parte;
  });
  if (comentario) {
    partes.push(
      <span key="comentario" className="codigo-comentario">
        {comentario}
      </span>,
    );
  }
  return partes;
}

function SlideDeCodigo({ slide, claro }: { slide: SlideCodigo; claro: boolean }) {
  const linhas = slide.codigo.split("\n");
  const largura = String(linhas.length).length;
  return (
    <section id={slide.id} className={claro ? "slide slide-claro" : "slide"}>
      <div className="slide-conteudo codigo-conteudo">
        <h2>{slide.titulo}</h2>
        <div className="codigo-corpo">
          <figure className="codigo-janela">
            <figcaption className="codigo-barra">
              <span className="codigo-pontos" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {slide.arquivo}
            </figcaption>
            <pre>
              <code>
                {linhas.map((linha, indice) => {
                  const numero = indice + 1;
                  const faixa = slide.faixas.find((f) => numero >= f.de && numero <= f.ate);
                  return (
                    <span
                      key={numero}
                      className={faixa ? `codigo-linha codigo-linha-${faixa.cor}` : "codigo-linha"}
                    >
                      <span className="codigo-numero" aria-hidden="true">
                        {String(numero).padStart(largura, " ")}
                      </span>
                      {colorir(linha, slide.destaques)}
                      {"\n"}
                    </span>
                  );
                })}
              </code>
            </pre>
          </figure>
          <div className="codigo-notas">
            {slide.notas.map((nota) => (
              <div key={nota.rotulo} className={`codigo-nota codigo-nota-${nota.cor}`}>
                <h3>{nota.rotulo}</h3>
                <p>{nota.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Codigo() {
  // A Conclusão usa o fundo claro; os slides de código alternam a partir dela.
  return (
    <>
      {slidesCodigo.map((slide, indice) => (
        <SlideDeCodigo key={slide.id} slide={slide} claro={indice % 2 === 1} />
      ))}
    </>
  );
}
