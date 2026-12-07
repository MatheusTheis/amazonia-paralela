import type { Resumo } from "../tipos";
import { formatar } from "../formatacao";
import { melhorHip, melhorSpeedupHip } from "../metricasSlides";
import Rodape from "./Rodape";

export default function Conclusao({ resumo }: { resumo: Resumo | null }) {
  const copias = ["p", "m", "g"].flatMap((tamanho) => {
    const medicao = melhorHip(resumo, tamanho);
    if (!medicao) return [];
    return [
      (100 * (medicao.tempos.h2d.media + medicao.tempos.d2h.media)) / medicao.tempos.calculo.media,
    ];
  });
  const mpi = resumo
    ? Object.values(resumo.mpi).flatMap((processos) => Object.values(processos))
    : [];
  const melhorMpi = mpi.reduce(
    (melhor, item) => ((item.speedup ?? 0) > (melhor?.speedup ?? 0) ? item : melhor),
    mpi[0],
  );
  const comunicacao =
    melhorMpi &&
    ["distribuicao", "halo", "reducao", "coleta"].reduce(
      (soma, fase) => soma + (melhorMpi.tempos[fase]?.media ?? 0),
      0,
    );
  const percentual =
    comunicacao && melhorMpi
      ? (100 * comunicacao) / (comunicacao + melhorMpi.tempos.computacao.media)
      : 35;
  return (
    <section id="conclusao" className="slide slide-claro">
      <div className="slide-conteudo conclusao-conteudo">
        <h2>O que aprendemos</h2>
        <div className="conclusao-blocos">
          <div>
            <h3>A placa de vídeo venceu</h3>
            <p>
              Até {formatar(melhorSpeedupHip(resumo), 0)}× mais rápida que o sequencial; mas{" "}
              {copias.length
                ? `${formatar(Math.min(...copias), 0)}–${formatar(Math.max(...copias), 0)}`
                : "83–87"}
              % do tempo dela é cópia de dados entre a memória do PC e a da placa.
            </p>
          </div>
          <div>
            <h3>Mais processos nem sempre ajudam</h3>
            <p>
              O MPI, que divide o trabalho entre processos, chegou a ~
              {formatar(melhorMpi?.speedup ?? 6.6, 1)}× com 16 processos; acima de 8 (os núcleos
              físicos) o ganho quase para, e a troca de mensagens chega a {formatar(percentual, 0)}%
              do tempo.
            </p>
          </div>
          <div>
            <h3>Lei de Amdahl</h3>
            <p>
              A parte que não paraleliza, como leitura, cópias e comunicação, limita o ganho máximo,
              mesmo com mais unidades trabalhando. No recorte G, o teto teórico para a placa de
              vídeo é ≈ 73×.
            </p>
          </div>
        </div>
        <Rodape />
      </div>
    </section>
  );
}
