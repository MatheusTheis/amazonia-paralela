export default function DiagramaHip() {
  return (
    <svg
      viewBox="0 0 450 250"
      role="img"
      aria-label="Grade de blocos HIP e tile ampliado com halo na memória compartilhada"
    >
      <text x="10" y="20" fill="#E7EEE8">
        Imagem
      </text>
      {[0, 1, 2, 3].flatMap((linha) =>
        [0, 1, 2, 3].map((coluna) => (
          <rect
            key={`${linha}-${coluna}`}
            x={10 + coluna * 37}
            y={30 + linha * 37}
            width="37"
            height="37"
            fill={linha === 1 && coluna === 2 ? '#6CC4C9' : '#2F7D4E'}
            stroke="#0F1D18"
          />
        )),
      )}
      <path d="M 124 68 L 210 30 M 124 105 L 210 190" stroke="#9FB3A8" strokeDasharray="5 4" />
      <text x="210" y="20" fill="#E7EEE8">
        Memória compartilhada
      </text>
      <rect x="210" y="30" width="160" height="160" fill="#C9A24A" />
      <rect x="230" y="50" width="120" height="120" fill="#6CC4C9" />
      <text x="290" y="115" textAnchor="middle" fill="#0F1D18">
        bloco
      </text>
      <text x="210" y="220" fill="#E7EEE8">
        Halo de 2 pixels em cada lado
      </text>
    </svg>
  );
}
