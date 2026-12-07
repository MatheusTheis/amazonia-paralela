import type { Resultado } from '../tipos';
import DiagramaMpi from '../diagramas/DiagramaMpi';
import DiagramaHip from '../diagramas/DiagramaHip';

const etapas = [
  ['ndvi_2018', 'NDVI 2018', 'Medimos a vegetação em 2018.'],
  ['ndvi_2024', 'NDVI 2024', 'Repetimos a medida em 2024.'],
  ['suave_2024', 'Gaussiano 5×5', 'Suavizamos variações locais nos dois anos.'],
  ['delta', 'ΔNDVI', 'Subtraímos os dois anos suavizados.'],
  ['sobel', 'Sobel', 'Destacamos as bordas da imagem de 2024.'],
  ['mascara', 'Máscara', 'Selecionamos a perda de vegetação.'],
];

// Faixa do histograma (0 a 255) correspondente a um valor de NDVI, como em faixa_histograma.
const faixa = (valor: number) => Math.round((valor + 1) * 128);

// O NDVI da região fica todo entre 0 e 1; o gráfico mostra só essa metade.
const primeira = faixa(0);
const esquerda = 44;
const direita = 584;
const base = 232;
const topo = 58;
const largura = (direita - esquerda) / (256 - primeira);
const posicao = (valor: number) => esquerda + (faixa(valor) - primeira) * largura;

function Histograma({ valores }: { valores: number[] }) {
  const visiveis = valores.slice(primeira);
  const maximo = Math.max(...visiveis, 1);
  const total = valores.reduce((soma, valor) => soma + valor, 0) || 1;
  const porcentagem = (de: number, ate: number) =>
    Math.round((100 * valores.slice(de, ate).reduce((soma, valor) => soma + valor, 0)) / total);
  const pasto = porcentagem(0, faixa(0.4));
  const floresta = porcentagem(faixa(0.6), 256);
  return (
    <svg
      viewBox="0 0 620 290"
      role="img"
      aria-label={`Histograma do NDVI de 2024: ${pasto}% dos pixels abaixo de 0,4 (pasto ou solo) e ${floresta}% a partir de 0,6 (floresta)`}
      className="histograma"
    >
      <rect width="620" height="290" fill="#172A23" />
      <rect x={esquerda} y={topo} width={posicao(0.4) - esquerda} height={base - topo} fill="#C9A24A" opacity="0.12" />
      <rect x={posicao(0.6)} y={topo} width={direita - posicao(0.6)} height={base - topo} fill="#2F7D4E" opacity="0.18" />
      {visiveis.map((valor, indice) => {
        const proporcao = indice / (visiveis.length - 1);
        const vermelho = Math.round(201 + (47 - 201) * proporcao);
        const verde = Math.round(162 + (125 - 162) * proporcao);
        const azul = Math.round(74 + (78 - 74) * proporcao);
        const altura = ((base - topo) * valor) / maximo;
        return (
          <rect
            key={indice}
            x={esquerda + indice * largura}
            y={base - altura}
            width={largura + 0.3}
            height={altura}
            fill={`rgb(${vermelho}, ${verde}, ${azul})`}
          />
        );
      })}
      {[0.4, 0.6].map((corte) => (
        <line
          key={corte}
          x1={posicao(corte)}
          x2={posicao(corte)}
          y1={topo - 6}
          y2={base}
          stroke="#E7EEE8"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      ))}
      <text x={(esquerda + posicao(0.4)) / 2} y="26" className="histograma-zona">
        Pasto ou solo
      </text>
      <text x={(esquerda + posicao(0.4)) / 2} y="46" className="histograma-porcentagem">
        {pasto}% dos pixels
      </text>
      <text x={(posicao(0.6) + direita) / 2} y="26" className="histograma-zona">
        Floresta
      </text>
      <text x={(posicao(0.6) + direita) / 2} y="46" className="histograma-porcentagem">
        {floresta}% dos pixels
      </text>
      <line x1={esquerda} x2={direita} y1={base} y2={base} stroke="#9FB3A8" />
      {[0, 0.2, 0.4, 0.6, 0.8, 1].map((marca) => (
        <g key={marca}>
          <line x1={posicao(marca)} x2={posicao(marca)} y1={base} y2={base + 5} stroke="#9FB3A8" />
          <text
            x={posicao(marca)}
            y={base + 22}
            className={marca === 0.4 || marca === 0.6 ? 'histograma-corte' : 'histograma-marca'}
          >
            {marca.toLocaleString('pt-BR')}
          </text>
        </g>
      ))}
      <text x={(esquerda + direita) / 2} y="282" className="histograma-eixo">
        NDVI em 2024 (cada barra conta os pixels com esse valor)
      </text>
    </svg>
  );
}

export default function Pipeline({ resultado }: { resultado?: Resultado }) {
  return (
    <section id="pipeline">
      <div className="introducao">
        <h2>Como o cálculo funciona</h2>
        <p>
          Comparamos a vegetação em duas datas. Cada etapa transforma os mesmos pixels até chegar à
          área desmatada.
        </p>
      </div>
      <div className="pipeline">
        {etapas.map(([imagem, titulo, descricao], indice) => (
          <article key={imagem}>
            <img src={`/visual/pipeline/${imagem}.png`} alt={`Recorte central: ${titulo}`} />
            <h3>
              {indice + 1}. {titulo}
            </h3>
            <p>{descricao}</p>
          </article>
        ))}
        <article className="pipeline-histograma">
          {resultado ? (
            <Histograma valores={resultado.histograma} />
          ) : (
            <div className="imagem-pendente">Histograma indisponível</div>
          )}
          <h3>7. Histograma e área</h3>
          <p>
            Contamos os pixels válidos por faixa e multiplicamos os desmatados por 0,01 hectare (a área
            de chão que cada pixel do Sentinel-2 cobre: 10 m × 10 m).
          </p>
        </article>
      </div>
      <div className="versoes">
        <article>
          <h3>Sequencial</h3>
          <p>Um laço percorre todos os pixels. Uma única execução faz cada etapa em ordem.</p>
        </article>
        <article>
          <h3>MPI</h3>
          <p>
            Cada processo recebe uma faixa de linhas. Os vizinhos trocam duas linhas de halo para
            calcular junto às fronteiras.
          </p>
          <DiagramaMpi />
        </article>
        <article>
          <h3>HIP</h3>
          <p>
            Uma grade de blocos distribui as threads pela imagem. Na memória compartilhada, cada
            tile inclui dois pixels de halo em cada lado.
          </p>
          <DiagramaHip />
        </article>
      </div>
    </section>
  );
}
