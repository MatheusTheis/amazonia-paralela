import { scaleLinear } from 'd3-scale';
import { line } from 'd3-shape';
import { formatar } from '../formatacao';
import type { Medicao } from '../tipos';
import Eixos from './Eixos';

export default function GraficoSpeedup({
  processos,
  fracao,
}: {
  processos: Record<string, Medicao>;
  fracao?: number;
}) {
  const pontos = Object.entries(processos).sort((a, b) => Number(a[0]) - Number(b[0]));
  const x = scaleLinear().domain([1, 16]).range([70, 700]);
  const y = scaleLinear().domain([0, 16]).range([290, 25]);
  const caminho = line<[number, number]>()
    .x((p) => x(p[0]))
    .y((p) => y(p[1]));
  const medidos: [number, number][] = pontos.map(([p, item]) => [Number(p), item.speedup ?? 0]);
  const ajustados: [number, number][] = [1, 2, 4, 8, 16].map((p) => [
    p,
    1 / ((fracao ?? 0) + (1 - (fracao ?? 0)) / p),
  ]);
  const melhor = pontos.reduce<[string, Medicao] | null>(
    (atual, item) => (!atual || (item[1].speedup ?? 0) > (atual[1].speedup ?? 0) ? item : atual),
    null,
  );
  return (
    <div className="bloco-grafico">
      <h3>Speedup por processos</h3>
      <div className="rolagem-grafico">
        <svg viewBox="0 0 760 355" role="img" aria-label="Speedup medido, ideal e ajuste de Amdahl">
          <rect x={x(8)} y="25" width={x(16) - x(8)} height="265" fill="#172A23" />
          <Eixos x={x} y={y} valoresX={[1, 2, 4, 8, 16]} valoresY={[0, 4, 8, 12, 16]} />
          <text x={x(8) + 10} y="48">
            threads SMT
          </text>
          <path
            d={
              caminho([
                [1, 1],
                [16, 16],
              ]) ?? ''
            }
            fill="none"
            stroke="#9FB3A8"
            strokeWidth="2"
            strokeDasharray="8 6"
          />
          {fracao !== undefined && (
            <path
              d={caminho(ajustados) ?? ''}
              fill="none"
              stroke="#C9A24A"
              strokeWidth="2"
              strokeDasharray="3 5"
            />
          )}
          <path d={caminho(medidos) ?? ''} fill="none" stroke="#6CC4C9" strokeWidth="3" />
          {pontos.map(([p, item]) => (
            <circle key={p} cx={x(Number(p))} cy={y(item.speedup ?? 0)} r="5" fill="#6CC4C9">
              <title>
                {p} {p === '1' ? 'processo' : 'processos'}: {formatar(item.speedup ?? 0, 3)}×;
                cálculo {formatar(item.tempos.calculo.media, 4)} ±{' '}
                {formatar(item.tempos.calculo.desvio, 4)} s
              </title>
            </circle>
          ))}
        </svg>
      </div>
      <div className="legenda-grafico">
        <span>
          <i className="linha-medida" />
          MPI medido
        </span>
        <span>
          <i className="linha-ideal" />
          Ideal
        </span>
        <span>
          <i className="linha-amdahl" />
          Amdahl
        </span>
      </div>
      <p>
        {melhor
          ? `O maior speedup medido é ${formatar(melhor[1].speedup ?? 0)}× com ${melhor[0]} ${melhor[0] === '1' ? 'processo' : 'processos'}.`
          : 'Não há medições MPI neste recorte.'}{' '}
        {fracao !== undefined &&
          `A fração serial estimada f = ${formatar(fracao * 100, 1)}%, ajustada até 8 processos.`}
      </p>
    </div>
  );
}
