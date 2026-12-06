import { scaleLinear } from 'd3-scale';
import { line } from 'd3-shape';
import { formatar } from '../formatacao';
import type { Medicao } from '../tipos';
import Eixos from './Eixos';

export default function GraficoEficiencia({ processos }: { processos: Record<string, Medicao> }) {
  const pontos = Object.entries(processos).sort((a, b) => Number(a[0]) - Number(b[0]));
  const maximo = Math.max(1, ...pontos.map(([, item]) => item.eficiencia ?? 0));
  const limite = Math.ceil(maximo * 5) / 5;
  const x = scaleLinear().domain([1, 16]).range([70, 700]);
  const y = scaleLinear().domain([0, limite]).range([290, 25]);
  const caminho = line<[number, number]>()
    .x((p) => x(p[0]))
    .y((p) => y(p[1]));
  const valores: [number, number][] = pontos.map(([p, item]) => [Number(p), item.eficiencia ?? 0]);
  const ultimo = pontos.at(-1);
  return (
    <div className="bloco-grafico">
      <h3>Eficiência por processos</h3>
      <div className="rolagem-grafico">
        <svg viewBox="0 0 760 355" role="img" aria-label="Eficiência MPI por processos">
          <rect x={x(8)} y="25" width={x(16) - x(8)} height="265" fill="#172A23" />
          <Eixos
            x={x}
            y={y}
            valoresX={[1, 2, 4, 8, 16]}
            valoresY={[0, limite / 4, limite / 2, (3 * limite) / 4, limite]}
            formatoY={(v) => `${formatar(v * 100, 0)}%`}
          />
          <text x={x(8) + 10} y="48">
            threads SMT
          </text>
          <path d={caminho(valores) ?? ''} fill="none" stroke="#6CC4C9" strokeWidth="3" />
          {pontos.map(([p, item]) => (
            <circle key={p} cx={x(Number(p))} cy={y(item.eficiencia ?? 0)} r="5" fill="#6CC4C9">
              <title>
                {p} {p === '1' ? 'processo' : 'processos'}:{' '}
                {formatar((item.eficiencia ?? 0) * 100, 2)}%; cálculo{' '}
                {formatar(item.tempos.calculo.media, 4)} ± {formatar(item.tempos.calculo.desvio, 4)}{' '}
                s
              </title>
            </circle>
          ))}
        </svg>
      </div>
      <p>
        {ultimo
          ? `Com ${ultimo[0]} ${ultimo[0] === '1' ? 'processo' : 'processos'}, a eficiência medida é ${formatar((ultimo[1].eficiencia ?? 0) * 100, 1)}%.`
          : 'Não há medições de eficiência neste recorte.'}
      </p>
    </div>
  );
}
