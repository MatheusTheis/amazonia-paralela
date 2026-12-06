import { useEffect, useRef, useState } from 'react';
import { formatar, media } from '../formatacao';
import {
  tamanhos,
  type Configuracao,
  type Execucao,
  type LinhaExecucao,
  type Resultado,
  type Resumo,
  type Tamanho,
  type Versao,
} from '../tipos';

interface Props {
  tamanho: Tamanho;
  setTamanho: (valor: Tamanho) => void;
  resultados: Partial<Record<Tamanho, Resultado>>;
  resumo: Resumo | null;
}

const coresFases: Record<string, string> = {
  leitura: '#748b7f',
  calculo: '#9FB3A8',
  distribuicao: '#C9A24A',
  halo: '#C9A24A',
  computacao: '#6CC4C9',
  reducao: '#C9A24A',
  coleta: '#C9A24A',
  h2d: '#4E8F93',
  kernels: '#6CC4C9',
  d2h: '#A9DDE0',
};

const nomesFases: Record<string, string> = {
  leitura: 'Leitura',
  calculo: 'Cálculo sequencial',
  distribuicao: 'Distribuição',
  halo: 'Halo',
  computacao: 'Computação MPI',
  reducao: 'Redução',
  coleta: 'Coleta',
  h2d: 'Cópia para GPU',
  kernels: 'Kernels',
  d2h: 'Cópia para host',
};

function fases(versao: Versao): string[] {
  if (versao === 'mpi')
    return ['leitura', 'distribuicao', 'halo', 'computacao', 'reducao', 'coleta'];
  if (versao === 'hip') return ['leitura', 'h2d', 'kernels', 'd2h'];
  return ['leitura', 'calculo'];
}

function amostras(execucao: Execucao): LinhaExecucao[] {
  if (Number(execucao.configuracao.repeticoes) === 1) return execucao.linhas;
  return execucao.linhas.filter((linha) => linha.repeticao > 1);
}

function rotulo(configuracao: Configuracao): string {
  if (configuracao.versao === 'mpi')
    return `MPI, ${configuracao.processos} ${configuracao.processos === '1' ? 'processo' : 'processos'}`;
  if (configuracao.versao === 'hip') {
    return `HIP, ${configuracao.bloco.replace('x', '×')}, ${configuracao.memoria}, ${configuracao.host}`;
  }
  return 'Sequencial';
}

function Seletor({
  nome,
  valor,
  opcoes,
  mudar,
}: {
  nome: string;
  valor: string;
  opcoes: string[];
  mudar: (valor: string) => void;
}) {
  return (
    <label>
      {nome}
      <select value={valor} onChange={(evento) => mudar(evento.target.value)}>
        {opcoes.map((opcao) => (
          <option key={opcao} value={opcao}>
            {opcao}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function ExecutarAoVivo({ tamanho, setTamanho, resultados, resumo }: Props) {
  const [versao, setVersao] = useState<Versao>('sequencial');
  const [processos, setProcessos] = useState('2');
  const [bloco, setBloco] = useState('16x16');
  const [memoria, setMemoria] = useState('global');
  const [host, setHost] = useState('pageable');
  const [repeticoes, setRepeticoes] = useState('3');
  const [historico, setHistorico] = useState<Execucao[]>([]);
  const [estado, setEstado] = useState('');
  const [erro, setErro] = useState('');
  const [rodando, setRodando] = useState(false);
  const [incluirLeitura, setIncluirLeitura] = useState(false);
  const [escalaLog, setEscalaLog] = useState(false);
  const [larguraPista, setLarguraPista] = useState(0);
  const pistaRef = useRef<HTMLDivElement>(null);
  const fonteAtual = useRef<EventSource | null>(null);
  const contador = useRef(0);

  useEffect(() => () => fonteAtual.current?.close(), []);

  useEffect(() => {
    if (!pistaRef.current) return;
    const observador = new ResizeObserver(([entrada]) =>
      setLarguraPista(entrada.contentRect.width),
    );
    observador.observe(pistaRef.current);
    return () => observador.disconnect();
  }, [historico.length]);

  function executar() {
    const configuracao: Configuracao = {
      versao,
      tamanho,
      processos,
      bloco,
      memoria,
      host,
      repeticoes,
    };
    const id = ++contador.current;
    const nova: Execucao = {
      id,
      configuracao,
      linhas: [],
      referencia: resultados[tamanho] ?? null,
      estado: 'executando',
    };
    setHistorico((anterior) => [...anterior, nova]);
    setRodando(true);
    setErro('');
    setEstado(`Repetição 1 de ${repeticoes}`);
    const parametros = new URLSearchParams({ ...configuracao });
    const fonte = new EventSource(`http://localhost:3001/executar?${parametros}`);
    fonteAtual.current = fonte;
    let recebeuLinha = false;
    let recebeuErro = false;
    let terminou = false;
    const marcar = (estadoExecucao: Execucao['estado']) => {
      setHistorico((anterior) =>
        anterior.map((item) => (item.id === id ? { ...item, estado: estadoExecucao } : item)),
      );
    };
    fonte.onmessage = (evento) => {
      const dados = JSON.parse(evento.data) as LinhaExecucao | { erro: string };
      if ('erro' in dados) {
        recebeuErro = true;
        setErro(dados.erro);
        marcar('erro');
        return;
      }
      recebeuLinha = true;
      setHistorico((anterior) =>
        anterior.map((item) =>
          item.id === id ? { ...item, linhas: [...item.linhas, dados] } : item,
        ),
      );
      setEstado(`Repetição ${Math.min(dados.repeticao + 1, Number(repeticoes))} de ${repeticoes}`);
    };
    fonte.addEventListener('fim', (evento) => {
      terminou = true;
      const fim = JSON.parse((evento as MessageEvent).data) as { codigo: number | null };
      fonte.close();
      fonteAtual.current = null;
      setRodando(false);
      if (fim.codigo === 0 && !recebeuErro && recebeuLinha) {
        marcar('concluido');
        setEstado('Concluído');
      } else {
        marcar('erro');
        setEstado('Execução interrompida');
        if (!recebeuErro)
          setErro(
            fim.codigo === 0
              ? 'O programa terminou sem enviar resultados.'
              : `O processo terminou com código ${fim.codigo}.`,
          );
      }
    });
    fonte.onerror = () => {
      if (terminou) return;
      fonte.close();
      fonteAtual.current = null;
      setRodando(false);
      marcar('erro');
      setEstado('Execução interrompida');
      if (!recebeuErro) {
        setErro(
          recebeuLinha
            ? 'A conexão foi encerrada antes do fim da execução.'
            : 'Não foi possível conectar. Inicie o backend: cd backend; npm start',
        );
      }
    };
  }

  const fasesDaBarra = (versao: Versao) =>
    fases(versao).filter((fase) => incluirLeitura || fase !== 'leitura');
  const fasesVisiveis = Array.from(
    new Set(historico.flatMap((item) => fasesDaBarra(item.configuracao.versao))),
  );
  const totalFases = (item: Execucao, linhas: LinhaExecucao[]) =>
    fasesDaBarra(item.configuracao.versao).reduce(
      (soma, fase) => soma + media(linhas.map((linha) => linha.tempos[fase] ?? 0)),
      0,
    );
  const escala = Math.max(
    0.001,
    ...historico.map((item) =>
      Math.max(
        totalFases(item, amostras(item)),
        ...amostras(item).map((linha) => totalFases(item, [linha])),
      ),
    ),
  );
  const valoresPositivos = historico
    .flatMap((item) => amostras(item).map((linha) => totalFases(item, [linha])))
    .filter((valor) => valor > 0);
  const baseLog = valoresPositivos.length ? Math.min(...valoresPositivos) / 10 : 0.001;
  const posicao = (valor: number) =>
    escalaLog ? Math.log1p(valor / baseLog) / Math.log1p(escala / baseLog) : valor / escala;

  return (
    <section className="alternada">
      <div className="introducao">
        <h2>Executar ao vivo</h2>
        <p>Escolha uma versão e compare as execuções nesta sessão.</p>
      </div>
      <div className="formulario">
        <Seletor
          nome="Versão"
          valor={versao}
          opcoes={['sequencial', 'mpi', 'hip']}
          mudar={(valor) => setVersao(valor as Versao)}
        />
        <Seletor
          nome="Tamanho"
          valor={tamanho}
          opcoes={[...tamanhos]}
          mudar={(valor) => setTamanho(valor as Tamanho)}
        />
        {versao === 'mpi' && (
          <Seletor
            nome="Processos"
            valor={processos}
            opcoes={['1', '2', '4', '8', '16']}
            mudar={setProcessos}
          />
        )}
        {versao === 'hip' && (
          <>
            <Seletor
              nome="Bloco"
              valor={bloco}
              opcoes={['8x8', '16x16', '32x8', '32x32']}
              mudar={setBloco}
            />
            <Seletor
              nome="Memória"
              valor={memoria}
              opcoes={['global', 'compartilhada']}
              mudar={setMemoria}
            />
            <Seletor nome="Host" valor={host} opcoes={['pageable', 'pinned']} mudar={setHost} />
          </>
        )}
        <Seletor
          nome="Repetições"
          valor={repeticoes}
          opcoes={['1', '2', '3', '5', '10']}
          mudar={setRepeticoes}
        />
        <button disabled={rodando} onClick={executar}>
          {rodando ? 'Executando…' : 'Executar'}
        </button>
        <button
          className="secundario"
          disabled={rodando || !historico.length}
          onClick={() => {
            setHistorico([]);
            setEstado('');
            setErro('');
          }}
        >
          Limpar comparação
        </button>
      </div>
      <p role="status" className="estado-execucao">
        {estado}
      </p>
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      <div className="opcoes-corrida">
        <label>
          <input
            type="checkbox"
            checked={incluirLeitura}
            onChange={(evento) => setIncluirLeitura(evento.target.checked)}
          />
          Incluir leitura do disco
        </label>
        <button
          className="secundario"
          aria-pressed={escalaLog}
          onClick={() => setEscalaLog(!escalaLog)}
        >
          {escalaLog ? 'Escala linear' : 'Escala log'}
        </button>
      </div>
      {!historico.length ? (
        <p className="vazio">Escolha uma configuração e execute para ver os tempos aqui.</p>
      ) : (
        <>
          <div className="legenda-fases">
            {fasesVisiveis.map((fase) => (
              <span key={fase}>
                <i style={{ background: coresFases[fase] }} />
                {nomesFases[fase]}
              </span>
            ))}
          </div>
          <div className="corrida">
            {historico.map((item, indice) => {
              const linhas = amostras(item);
              const calculo = media(linhas.map((linha) => linha.tempos.calculo));
              const sequencial =
                resumo?.sequencial[item.configuracao.tamanho]?.tempos.calculo.media;
              const iguais =
                linhas.length > 0 &&
                item.referencia &&
                linhas.every(
                  (linha) => linha.pixels_desmatados === item.referencia!.pixels_desmatados,
                );
              const ultima = item.linhas.at(-1);
              const total = totalFases(item, linhas);
              const largura = posicao(total);
              const ampliado =
                !escalaLog && total > 0 && larguraPista > 0 && largura * larguraPista < 4;
              let acumulado = 0;
              return (
                <div className="corrida-linha" key={item.id}>
                  <div>
                    <strong>{rotulo(item.configuracao)}</strong>
                    <br />
                    <span>Recorte {item.configuracao.tamanho.toUpperCase()}</span>
                    {item.estado === 'executando' && (
                      <span className="progresso">
                        {ultima
                          ? `Repetição ${Math.min(ultima.repeticao + 1, Number(item.configuracao.repeticoes))} de ${item.configuracao.repeticoes}`
                          : `Repetição 1 de ${item.configuracao.repeticoes}`}
                      </span>
                    )}
                    {item.estado === 'erro' && (
                      <span className="progresso">Execução interrompida</span>
                    )}
                  </div>
                  <div
                    className="pista"
                    ref={indice === 0 ? pistaRef : undefined}
                    aria-label={`Fases na mesma escala ${escalaLog ? 'logarítmica' : 'linear'}`}
                  >
                    <div
                      className="barra-corrida"
                      style={{ width: `${largura * 100}%`, minWidth: ampliado ? '4px' : undefined }}
                    >
                      {fasesDaBarra(item.configuracao.versao).map((fase) => {
                        const valor = media(linhas.map((linha) => linha.tempos[fase] ?? 0));
                        const inicio = posicao(acumulado);
                        acumulado += valor;
                        const larguraFase =
                          largura > 0 ? (100 * (posicao(acumulado) - inicio)) / largura : 0;
                        return (
                          <span
                            key={fase}
                            title={`${nomesFases[fase]}: ${formatar(valor, 4)} s`}
                            style={{
                              width: `${larguraFase}%`,
                              background: coresFases[fase],
                            }}
                          />
                        );
                      })}
                    </div>
                    {ampliado && <span className="ampliado">ampliado</span>}
                    {linhas.map((linha) => (
                      <i
                        className="marca-repeticao"
                        key={linha.repeticao}
                        style={{ left: `${100 * posicao(totalFases(item, [linha]))}%` }}
                        title={`Repetição ${linha.repeticao}: cálculo ${formatar(linha.tempos.calculo, 4)} s`}
                      />
                    ))}
                  </div>
                  <div className="resultado-corrida">
                    {linhas.length ? (
                      <>
                        <strong>{formatar(calculo, 3)} s</strong>
                        <span>
                          {sequencial && calculo > 0
                            ? `${formatar(sequencial / calculo)}×`
                            : 'Sem referência'}
                        </span>
                      </>
                    ) : (
                      <span>Aguardando medições</span>
                    )}
                    {linhas.length > 0 && (
                      <span>{formatar(media(linhas.map((linha) => linha.area_ha)))} ha</span>
                    )}
                    {linhas.length > 0 && item.referencia && (
                      <span className={iguais ? 'verificacao' : 'erro'}>
                        {iguais ? '✓ mesma área' : '✗ área diferente'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="nota">
            Barras: média das fases em segundos
            {incluirLeitura ? ', incluindo leitura' : ', sem leitura'}. Pontos: repetições
            individuais.
            {escalaLog &&
              ' A escala log usa log(1 + tempo/base) para começar em zero; os segmentos representam diferenças entre posições acumuladas.'}
            O tempo e o speedup usam cálculo; descartamos a primeira repetição quando há mais de
            uma. As fases MPI podem incluir espera e não necessariamente somam o cálculo.
          </p>
        </>
      )}
    </section>
  );
}
