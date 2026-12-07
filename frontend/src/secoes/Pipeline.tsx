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

function Histograma({ valores }: { valores: number[] }) {
  const maximo = Math.max(...valores, 1);
  return (
    <svg
      viewBox="0 0 256 256"
      role="img"
      aria-label="Histograma real do NDVI de 2024, com 256 faixas"
    >
      <rect width="256" height="256" fill="#172A23" />
      {valores.map((valor, indice) => {
        const proporcao = indice / 255;
        const vermelho = Math.round(201 + (47 - 201) * proporcao);
        const verde = Math.round(162 + (125 - 162) * proporcao);
        const azul = Math.round(74 + (78 - 74) * proporcao);
        const altura = (215 * valor) / maximo;
        return (
          <rect
            key={indice}
            x={indice}
            y={235 - altura}
            width="1"
            height={altura}
            fill={`rgb(${vermelho}, ${verde}, ${azul})`}
          />
        );
      })}
      <path d="M 0 235 H 256" stroke="#9FB3A8" />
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
        <article>
          {resultado ? (
            <Histograma valores={resultado.histograma} />
          ) : (
            <div className="imagem-pendente">Histograma indisponível</div>
          )}
          <h3>7. Histograma e área</h3>
          <p>
            Contamos os pixels válidos por faixa e multiplicamos os desmatados por 0,01 hectare.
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
