import { formatar } from '../formatacao';
import type { Medicao } from '../tipos';

export default function GraficoComunicacao({ processos }: { processos: Record<string, Medicao> }) {
  const itens = Object.entries(processos)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([p, item]) => {
      const computacao = item.tempos.computacao?.media ?? 0;
      const comunicacao = ['distribuicao', 'halo', 'reducao', 'coleta'].reduce(
        (soma, fase) => soma + (item.tempos[fase]?.media ?? 0),
        0,
      );
      const percentual = (100 * comunicacao) / Math.max(computacao + comunicacao, 1e-10);
      return { p, computacao, comunicacao, percentual };
    });
  const ultimo = itens.at(-1);
  return (
    <div className="bloco-grafico">
      <h3>Composição do tempo MPI</h3>
      <div className="legenda-grafico">
        <span>
          <i style={{ background: '#6CC4C9' }} />
          Computação
        </span>
        <span>
          <i style={{ background: '#C9A24A' }} />
          Comunicação
        </span>
      </div>
      <div className="composicao">
        {itens.map((item) => (
          <div key={item.p}>
            <span>
              {item.p} {item.p === '1' ? 'processo' : 'processos'}
            </span>
            <div
              className="barra"
              title={`Computação ${formatar(item.computacao, 4)} s; comunicação ${formatar(item.comunicacao, 4)} s`}
            >
              <span style={{ width: `${100 - item.percentual}%`, background: '#6CC4C9' }} />
              <span style={{ width: `${item.percentual}%`, background: '#C9A24A' }} />
            </div>
            <span>{formatar(item.percentual, 1)}% comunicação</span>
          </div>
        ))}
      </div>
      <p>
        {ultimo
          ? `Com ${ultimo.p} ${ultimo.p === '1' ? 'processo' : 'processos'}, as fases de comunicação representam ${formatar(ultimo.percentual, 1)}% da soma das fases medidas.`
          : 'Não há fases MPI disponíveis.'}{' '}
        As fases podem incluir espera e não somam necessariamente o tempo de cálculo.
      </p>
    </div>
  );
}
