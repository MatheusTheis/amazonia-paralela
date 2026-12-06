import { formatar, nomeConfiguracao } from '../formatacao';
import { tamanhos, type Medicao, type Resumo } from '../tipos';

export function melhorGpu(itens: Medicao[]): Medicao | undefined {
  return itens
    .filter((item) => item.tempos.calculo?.media > 0)
    .reduce<Medicao | undefined>(
      (melhor, item) =>
        !melhor || item.tempos.calculo.media < melhor.tempos.calculo.media ? item : melhor,
      undefined,
    );
}

export default function GraficoGpuCopias({ resumo }: { resumo: Resumo }) {
  const linhas = tamanhos.flatMap((tamanho) => {
    const melhor = melhorGpu(resumo.hip[tamanho] ?? []);
    if (!melhor) return [];
    const h2d = melhor.tempos.h2d?.media ?? 0;
    const kernels = melhor.tempos.kernels?.media ?? 0;
    const d2h = melhor.tempos.d2h?.media ?? 0;
    const soma = h2d + kernels + d2h;
    return [
      {
        tamanho,
        melhor,
        h2d,
        kernels,
        d2h,
        soma,
        percentual: (100 * (h2d + d2h)) / Math.max(soma, 1e-10),
      },
    ];
  });
  const maior = linhas.reduce<(typeof linhas)[number] | undefined>(
    (atual, item) => (!atual || item.percentual > atual.percentual ? item : atual),
    undefined,
  );
  const xg = melhorGpu(resumo.hip.xg ?? []);
  const g = (resumo.hip.g ?? []).find(
    (item) => xg && item.bloco === xg.bloco && item.memoria === xg.memoria && item.host === xg.host,
  );
  const razaoPixels = (20480 / 10980) ** 2;
  const kernelsG = g?.tempos.kernels?.media ?? 0;
  const kernelsXg = xg?.tempos.kernels?.media ?? 0;
  const razaoKernels = kernelsG > 0 ? kernelsXg / kernelsG : 0;
  // Quatro bandas uint16, quatro matrizes float e uma máscara uint8 por pixel.
  const buffersGb = (20480 ** 2 * 25) / 1e9;
  return (
    <div className="bloco-grafico">
      <h3>Cópias e kernels na melhor configuração</h3>
      <div className="legenda-grafico">
        <span>
          <i style={{ background: '#6e9ba4' }} />
          Host para GPU
        </span>
        <span>
          <i style={{ background: '#6CC4C9' }} />
          Kernels
        </span>
        <span>
          <i style={{ background: '#b5e7e8' }} />
          GPU para host
        </span>
      </div>
      <div className="copias">
        {linhas.map((item) => (
          <div key={item.tamanho}>
            <div>
              <strong>{item.tamanho.toUpperCase()}</strong>
              <br />
              {nomeConfiguracao(item.melhor)}
            </div>
            <div className="barra">
              {(['h2d', 'kernels', 'd2h'] as const).map((fase, indice) => (
                <span
                  key={fase}
                  style={{
                    width: `${(100 * item[fase]) / Math.max(item.soma, 1e-10)}%`,
                    background: ['#6e9ba4', '#6CC4C9', '#b5e7e8'][indice],
                  }}
                  title={`${fase}: ${formatar(item[fase] * 1000, 2)} ± ${formatar((item.melhor.tempos[fase]?.desvio ?? 0) * 1000, 2)} ms`}
                />
              ))}
            </div>
            <span>{formatar(item.percentual, 1)}% cópias</span>
          </div>
        ))}
      </div>
      <p>
        {maior
          ? `No recorte ${maior.tamanho.toUpperCase()}, as cópias representam ${formatar(maior.percentual, 1)}% da soma destas fases; acelerá-las limita o ganho que resta, mesmo com kernels mais rápidos.`
          : 'Ainda não há medições de cópia para comparar.'}
      </p>
      {razaoKernels > 2 * razaoPixels && xg && (
        <p>
          No XG, os buffers ocupam cerca de {formatar(buffersGb, 1)} GB dos 16 GB da placa. Com a
          mesma configuração ({nomeConfiguracao(xg)}), o tempo de kernels cresce{' '}
          {formatar(razaoKernels, 1)}× para {formatar(razaoPixels, 1)}× mais pixels; isso sugere um
          gargalo de memória, a confirmar por medição específica.
        </p>
      )}
    </div>
  );
}
