import type { Resumo } from "./tipos";

export function melhorHip(resumo: Resumo | null, tamanho: string) {
  return resumo?.hip[tamanho]?.reduce((melhor, atual) =>
    atual.tempos.calculo.media < melhor.tempos.calculo.media ? atual : melhor,
  );
}

export function melhorSpeedupHip(resumo: Resumo | null) {
  if (!resumo) return 64;
  const valores = Object.keys(resumo.hip).flatMap((tamanho) => {
    const sequencial = resumo.sequencial[tamanho]?.tempos.calculo.media;
    return sequencial
      ? resumo.hip[tamanho].map((item) => sequencial / item.tempos.calculo.media)
      : [];
  });
  return valores.length ? Math.max(...valores) : 64;
}
