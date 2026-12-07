import type { Resumo } from "../tipos";
import { formatar } from "../formatacao";
import { melhorHip } from "../metricasSlides";

export default function Desafio({ resumo }: { resumo: Resumo | null }) {
  const barras = [
    {
      nome: "Sequencial: 1 núcleo",
      valor: resumo?.sequencial.xg?.tempos.calculo.media ?? 39.55,
      cor: "var(--secundario)",
      casas: 1,
    },
    {
      nome: "MPI: 16 processos na CPU",
      valor: resumo?.mpi.xg?.["16"]?.tempos.calculo.media ?? 6.75,
      cor: "var(--pasto)",
      casas: 1,
    },
    {
      nome: "HIP: placa de vídeo",
      valor: melhorHip(resumo, "xg")?.tempos.calculo.media ?? 1.025,
      cor: "var(--computacao)",
      casas: 2,
    },
  ];
  return (
    <section id="desafio" className="slide slide-claro">
      <div className="slide-conteudo desafio-conteudo">
        <div className="slide-cabecalho">
          <h2>
            Por que
            <br />
            paralelizar?
          </h2>
          <p>
            Cada pixel passa pelas mesmas contas e quase não depende dos outros. Então dá para
            dividir a imagem em pedaços e entregar cada pedaço a um núcleo do processador, ou a
            milhares de pequenos núcleos da placa de vídeo.
          </p>
        </div>
        <div className="desafio-colunas">
          <div>
            <h3>O que acontece com cada pixel</h3>
            <ol>
              <li>
                <strong>Nota de verde</strong> em 2018 e em 2024
              </li>
              <li>
                <strong>Desfoque leve</strong>, com a média dos vizinhos, para tirar ruído
              </li>
              <li>
                <strong>Diferença</strong>: quanto o verde caiu
              </li>
              <li>
                <strong>Bordas</strong> das áreas abertas
              </li>
              <li>
                <strong>Decisão</strong>: era floresta e virou pasto?
              </li>
              <li>
                <strong>Contagem</strong> da área perdida
              </li>
            </ol>
          </div>
          <div>
            <h3>Onde os pedaços se encostam</h3>
            <div
              className="grade-pixels"
              role="img"
              aria-label="Grade 7 por 7; o pixel central usa uma janela de 5 por 5 vizinhos"
            >
              {Array.from({ length: 49 }, (_, i) => (
                <span
                  key={i}
                  className={
                    i === 24
                      ? "central"
                      : Math.floor(i / 7) > 0 && Math.floor(i / 7) < 6 && i % 7 > 0 && i % 7 < 6
                        ? "vizinho"
                        : ""
                  }
                />
              ))}
            </div>
            <p>
              O desfoque olha 2 pixels para cada lado. Por isso cada pedaço precisa receber 2 linhas
              emprestadas do pedaço vizinho.
            </p>
          </div>
          <div>
            <h3>Recorte XG, 419 milhões de pixels</h3>
            {barras.map((barra) => (
              <div className="barra-tempo" key={barra.nome}>
                <div>
                  <span>{barra.nome}</span>
                  <strong>{formatar(barra.valor, barra.casas)} s</strong>
                </div>
                <div className="barra-fundo">
                  <div
                    style={{
                      width: `${(100 * barra.valor) / barras[0].valor}%`,
                      background: barra.cor,
                    }}
                  />
                </div>
              </div>
            ))}
            <p>
              As três versões chegam exatamente à mesma área. O resto da apresentação mostra de onde
              vem cada ganho.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
