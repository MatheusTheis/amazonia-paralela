import { formatar } from '../formatacao';

interface Props {
  x: (valor: number) => number;
  y: (valor: number) => number;
  valoresX: number[];
  valoresY: number[];
  direita?: number;
  inferior?: number;
  formatoX?: (valor: number) => string;
  formatoY?: (valor: number) => string;
}

export default function Eixos({
  x,
  y,
  valoresX,
  valoresY,
  direita = 700,
  inferior = 290,
  formatoX,
  formatoY,
}: Props) {
  return (
    <g className="eixos">
      {valoresY.map((valor) => (
        <g key={valor}>
          <line x1="70" x2={direita} y1={y(valor)} y2={y(valor)} stroke="#2A4038" />
          <text x="60" y={y(valor) + 5} textAnchor="end">
            {formatoY ? formatoY(valor) : formatar(valor, 1)}
          </text>
        </g>
      ))}
      {valoresX.map((valor) => (
        <g key={valor}>
          <line x1={x(valor)} x2={x(valor)} y1={inferior} y2={inferior + 6} stroke="#9FB3A8" />
          <text x={x(valor)} y={inferior + 27} textAnchor="middle">
            {formatoX ? formatoX(valor) : valor}
          </text>
        </g>
      ))}
      <line x1="70" x2={direita} y1={inferior} y2={inferior} stroke="#9FB3A8" />
    </g>
  );
}
