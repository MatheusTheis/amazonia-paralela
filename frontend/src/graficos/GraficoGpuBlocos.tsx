import { formatar, nomeConfiguracao } from '../formatacao';
import type { Medicao } from '../tipos';

export default function GraficoGpuBlocos({ itens }: { itens: Medicao[] }) {
  const blocos = Array.from(new Set(itens.map((item) => item.bloco ?? ''))).sort();
  const colunas = [
    ['global', 'pageable'],
    ['global', 'pinned'],
    ['compartilhada', 'pageable'],
    ['compartilhada', 'pinned'],
  ];
  const validos = itens.filter((item) => item.tempos.kernels);
  const minimo = Math.min(...validos.map((item) => item.tempos.kernels.media));
  const maximo = Math.max(...validos.map((item) => item.tempos.kernels.media));
  const melhor = validos.reduce<Medicao | null>(
    (atual, item) =>
      !atual || item.tempos.kernels.media < atual.tempos.kernels.media ? item : atual,
    null,
  );
  return (
    <div className="bloco-grafico">
      <h3>Kernels por bloco e memória</h3>
      <div className="rolagem-tabela">
        <table className="mapa-calor">
          <thead>
            <tr>
              <th scope="col">Bloco</th>
              {colunas.map(([memoria, host]) => (
                <th key={memoria + host} scope="col">
                  {memoria}
                  <br />
                  {host}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {blocos.map((bloco) => (
              <tr key={bloco}>
                <th scope="row">{bloco.replace('x', '×')}</th>
                {colunas.map(([memoria, host]) => {
                  const item = itens.find(
                    (valor) =>
                      valor.bloco === bloco && valor.memoria === memoria && valor.host === host,
                  );
                  if (!item?.tempos.kernels) return <td key={memoria + host}>—</td>;
                  const tempo = item.tempos.kernels;
                  const intensidade =
                    0.18 + 0.55 * (1 - (tempo.media - minimo) / Math.max(maximo - minimo, 1e-10));
                  return (
                    <td
                      key={memoria + host}
                      style={{ backgroundColor: `rgba(108,196,201,${intensidade})` }}
                      title={`${formatar(tempo.media * 1000, 3)} ± ${formatar(tempo.desvio * 1000, 3)} ms`}
                    >
                      {formatar(tempo.media * 1000, 2)} ms
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {melhor
          ? `O menor tempo de kernels foi ${formatar(melhor.tempos.kernels.media * 1000, 2)} ms com ${nomeConfiguracao(melhor)}.`
          : 'Ainda não há tempos de kernels.'}
      </p>
    </div>
  );
}
