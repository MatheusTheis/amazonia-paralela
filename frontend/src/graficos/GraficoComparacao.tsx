import { scaleLog } from 'd3-scale';
import { formatar, nomeConfiguracao } from '../formatacao';
import { tamanhos, type Resumo, type Estatistica } from '../tipos';
import { melhorGpu } from './GraficoGpuCopias';

const dimensoes = { p: 2048, m: 5490, g: 10980, xg: 20480 };

function tempoLegivel(segundos: number): string {
  return segundos < 1 ? `${formatar(segundos * 1000, 1)} ms` : `${formatar(segundos, 2)} s`;
}

interface Linha {
  nome: string;
  versao: string;
  tempo: Estatistica;
  cor: string;
}

export default function GraficoComparacao({ resumo }: { resumo: Resumo }) {
  const grupos = tamanhos.flatMap((tamanho) => {
    const sequencial = resumo.sequencial[tamanho]?.tempos.calculo;
    if (!sequencial || sequencial.media <= 0) return [];
    const mpi = Object.entries(resumo.mpi[tamanho] ?? {})
      .filter(([, item]) => item.tempos.calculo?.media > 0)
      .sort((a, b) => a[1].tempos.calculo.media - b[1].tempos.calculo.media)[0];
    const hip = melhorGpu(resumo.hip[tamanho] ?? []);
    const linhas: Linha[] = [
      { nome: 'Sequencial', versao: 'Sequencial', tempo: sequencial, cor: '#9FB3A8' },
    ];
    if (mpi) {
      linhas.push({
        nome: `MPI (${mpi[0]} ${mpi[0] === '1' ? 'processo' : 'processos'})`,
        versao: 'MPI',
        tempo: mpi[1].tempos.calculo,
        cor: '#6CC4C9',
      });
    }
    if (hip) {
      linhas.push({
        nome: `HIP (${nomeConfiguracao(hip)})`,
        versao: 'HIP',
        tempo: hip.tempos.calculo,
        cor: '#A9DDE0',
      });
    }
    const vencedor = linhas.reduce((melhor, linha) =>
      linha.tempo.media < melhor.tempo.media ? linha : melhor,
    );
    return [
      { tamanho, sequencial, linhas, vencedor, speedup: sequencial.media / vencedor.tempo.media },
    ];
  });
  if (!grupos.length) return <p>Não há tempos de cálculo disponíveis.</p>;

  const tempos = grupos.flatMap((grupo) => grupo.linhas.map((linha) => linha.tempo.media));
  const minimo = Math.min(0.01, 10 ** Math.floor(Math.log10(Math.min(...tempos))));
  const maximo = Math.max(10, 10 ** Math.ceil(Math.log10(Math.max(...tempos))));
  const escala = scaleLog().domain([minimo, maximo]).range([0, 100]);
  const ticks = Array.from(
    { length: Math.round(Math.log10(maximo / minimo)) + 1 },
    (_, i) => minimo * 10 ** i,
  );
  const ganhos = grupos.map((grupo) => grupo.speedup);

  return (
    <div className="bloco-grafico comparacao-tempos">
      <h3>Melhor tempo de cálculo por recorte</h3>
      <p>O comprimento das barras usa escala logarítmica de tempo.</p>
      <div className="eixo-comparacao">
        <span>Tempo</span>
        <svg
          viewBox="0 0 600 40"
          preserveAspectRatio="none"
          role="img"
          aria-label="Escala logarítmica de tempo"
        >
          <line x1="0" x2="600" y1="5" y2="5" stroke="#9FB3A8" />
          {ticks.map((tick, indice) => {
            const x = escala(tick) * 6;
            return (
              <g key={tick}>
                <line x1={x} x2={x} y1="5" y2="12" stroke="#9FB3A8" />
                <text
                  x={x}
                  y="31"
                  textAnchor={
                    indice === 0 ? 'start' : indice === ticks.length - 1 ? 'end' : 'middle'
                  }
                >
                  {tempoLegivel(tick)}
                </text>
              </g>
            );
          })}
        </svg>
        <span />
      </div>
      {grupos.map((grupo) => (
        <div className="grupo-comparacao" key={grupo.tamanho}>
          <h4>
            {grupo.tamanho.toUpperCase()}{' '}
            <span>
              {dimensoes[grupo.tamanho]} × {dimensoes[grupo.tamanho]} px
            </span>
          </h4>
          {grupo.linhas.map((linha) => (
            <div className="linha-comparacao" key={linha.versao}>
              <span>{linha.nome}</span>
              <div
                className="pista-comparacao"
                title={`${tempoLegivel(linha.tempo.media)} ± ${tempoLegivel(linha.tempo.desvio)}`}
              >
                <div
                  style={{
                    width: `${Math.max(0, escala(linha.tempo.media))}%`,
                    background: linha.cor,
                  }}
                />
              </div>
              <span>
                {tempoLegivel(linha.tempo.media)}{' '}
                {linha.versao !== 'Sequencial' &&
                  `${formatar(grupo.sequencial.media / linha.tempo.media, 1)}× mais rápido`}
              </span>
            </div>
          ))}
        </div>
      ))}
      <p>
        {grupos
          .map((grupo) => `${grupo.tamanho.toUpperCase()}: ${grupo.vencedor.versao}`)
          .join('; ')}
        . Os ganhos dos vencedores vão de {formatar(Math.min(...ganhos), 1)}× a{' '}
        {formatar(Math.max(...ganhos), 1)}× em relação ao sequencial.
      </p>
    </div>
  );
}
