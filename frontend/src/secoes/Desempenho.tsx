import { tamanhos, type Resumo, type Tamanho } from '../tipos';
import GraficoSpeedup from '../graficos/GraficoSpeedup';
import GraficoEficiencia from '../graficos/GraficoEficiencia';
import GraficoComunicacao from '../graficos/GraficoComunicacao';
import GraficoGpuBlocos from '../graficos/GraficoGpuBlocos';
import GraficoGpuCopias from '../graficos/GraficoGpuCopias';
import GraficoComparacao from '../graficos/GraficoComparacao';

export default function Desempenho({
  tamanho,
  setTamanho,
  resumo,
}: {
  tamanho: Tamanho;
  setTamanho: (valor: Tamanho) => void;
  resumo: Resumo | null;
}) {
  const processos = resumo?.mpi[tamanho] ?? {};
  const gpu = resumo?.hip[tamanho] ?? [];
  return (
    <section id="desempenho">
      <div className="introducao">
        <h2>Desempenho medido</h2>
        <p>Descartamos a primeira repetição e mostramos a média das demais.</p>
      </div>
      <label className="seletor-desempenho">
        Recorte dos gráficos
        <select value={tamanho} onChange={(evento) => setTamanho(evento.target.value as Tamanho)}>
          {tamanhos.map((valor) => (
            <option key={valor} value={valor}>
              {valor.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      {resumo ? (
        <>
          <div className="graficos">
            <GraficoSpeedup processos={processos} fracao={resumo.amdahl[tamanho]} />
            <GraficoEficiencia processos={processos} />
          </div>
          <GraficoComunicacao processos={processos} />
          <h2 className="subtitulo-desempenho">GPU HIP</h2>
          {gpu.length ? (
            <GraficoGpuBlocos itens={gpu} />
          ) : (
            <p className="vazio">Rode o benchmark da GPU: ./analise/benchmark.ps1 -Versao hip</p>
          )}
          {Object.values(resumo.hip).some((itens) => itens.length > 0) && (
            <GraficoGpuCopias resumo={resumo} />
          )}
          <GraficoComparacao resumo={resumo} />
        </>
      ) : (
        <p className="vazio">Gere o resumo de resultados para ver os gráficos.</p>
      )}
    </section>
  );
}
