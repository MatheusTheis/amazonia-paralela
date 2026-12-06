export default function DiagramaMpi() {
  return (
    <svg
      viewBox="0 0 400 250"
      role="img"
      aria-label="Quatro faixas MPI e troca de duas linhas de halo em cada fronteira"
    >
      <defs>
        <marker
          id="seta-mpi"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#6CC4C9" />
        </marker>
      </defs>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="12" y={10 + i * 56} width="260" height="53" fill="#2F7D4E" stroke="#0F1D18" />
          <text x="26" y={42 + i * 56} fill="#E7EEE8">
            processo {i}
          </text>
          {i < 3 && (
            <>
              <rect x="12" y={55 + i * 56} width="260" height="4" fill="#6CC4C9" />
              <rect x="12" y={66 + i * 56} width="260" height="4" fill="#6CC4C9" />
              <path
                d={`M 290 ${48 + i * 56} L 290 ${78 + i * 56} M 310 ${78 + i * 56} L 310 ${48 + i * 56}`}
                stroke="#6CC4C9"
                strokeWidth="2"
                markerEnd="url(#seta-mpi)"
              />
            </>
          )}
        </g>
      ))}
      <text x="12" y="248" fill="#9FB3A8">
        Halo: 2 linhas por fronteira
      </text>
    </svg>
  );
}
