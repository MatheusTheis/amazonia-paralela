import { useEffect, useRef, useState } from 'react';
import { formatar, media } from '../formatacao';
import {
  tamanhos,
  type Configuracao,
  type Execucao,
  type LinhaExecucao,
  type Maquina,
  type Medicao,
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

interface Referencia {
  nome: string;
  versao: Versao;
  medicao: Medicao;
}

interface PropsReferencia {
  referencia: Referencia;
  fasesDaBarra: (versao: Versao) => string[];
  posicao: (valor: number) => number;
}

function LinhaReferencia({ referencia, fasesDaBarra, posicao }: PropsReferencia) {
  const fasesVisiveis = fasesDaBarra(referencia.versao);
  const total = fasesVisiveis.reduce(
    (soma, fase) => soma + (referencia.medicao.tempos[fase]?.media ?? 0),
    0,
  );
  const largura = posicao(total);
  let acumulado = 0;

  return (
    <div className="corrida-linha">
      <div>
        <strong>{referencia.nome}</strong>
        <br />
        <span>referência</span>
      </div>
      <div className="pista">
        <div className="barra-corrida" style={{ width: `${largura * 100}%` }}>
          {fasesVisiveis.map((fase) => {
            const valor = referencia.medicao.tempos[fase]?.media ?? 0;
            const inicio = posicao(acumulado);
            acumulado += valor;
            const larguraFase = largura ? (100 * (posicao(acumulado) - inicio)) / largura : 0;
            return (
              <span
                key={fase}
                title={`${nomesFases[fase]}: ${formatar(valor, 4)} s`}
                style={{ width: `${larguraFase}%`, background: coresFases[fase] }}
              />
            );
          })}
        </div>
      </div>
      <div className="resultado-corrida">
        <strong>{formatar(referencia.medicao.tempos.calculo.media, 3)} s</strong>
        <span>cálculo</span>
      </div>
    </div>
  );
}

function ReferenciaPc({ resumo, tamanho, referencias, fasesDaBarra, posicao }: {
  resumo: Resumo | null;
  tamanho: Tamanho;
  referencias: Referencia[];
  fasesDaBarra: (versao: Versao) => string[];
  posicao: (valor: number) => number;
}) {
  return (
    <div className="referencia-pc">
      <h3>Medido no PC de desenvolvimento</h3>
      {resumo && (
        <p>{resumo.hardware.cpu} · {resumo.hardware.ram} · {resumo.hardware.gpu}</p>
      )}
      <p>Recorte {tamanho.toUpperCase()} · referência</p>
      {referencias.map((referencia) => (
        <LinhaReferencia
          key={referencia.versao}
          referencia={referencia}
          fasesDaBarra={fasesDaBarra}
          posicao={posicao}
        />
      ))}
    </div>
  );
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
  indisponiveis = {},
}: {
  nome: string;
  valor: string;
  opcoes: string[];
  mudar: (valor: string) => void;
  indisponiveis?: Record<string, string>;
}) {
  return (
    <label>
      {nome}
      <select value={valor} onChange={(evento) => mudar(evento.target.value)}>
        {opcoes.map((opcao) => (
          <option key={opcao} value={opcao} disabled={Boolean(indisponiveis[opcao])}>
            {opcao}
            {indisponiveis[opcao] ? `: ${indisponiveis[opcao]}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function ExecutarAoVivo({ tamanho, setTamanho, resultados, resumo }: Props) {
  const [maquina, setMaquina] = useState<Maquina | null>(null);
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

  useEffect(() => {
    fetch('http://localhost:3001/maquina')
      .then((resposta) => {
        if (!resposta.ok) throw new Error('Backend indisponível');
        return resposta.json() as Promise<Maquina>;
      })
      .then(setMaquina)
      .catch(() => setMaquina(null));
    return () => fonteAtual.current?.close();
  }, []);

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
  const referencias: Referencia[] = [];
  const sequencialPc = resumo?.sequencial[tamanho];
  if (sequencialPc) {
    referencias.push({ nome: 'Sequencial', versao: 'sequencial', medicao: sequencialPc });
  }
  const melhorMpi = Object.entries(resumo?.mpi[tamanho] ?? {}).sort(
    (a, b) => a[1].tempos.calculo.media - b[1].tempos.calculo.media,
  )[0];
  if (melhorMpi) {
    const quantidade = melhorMpi[0];
    const unidade = quantidade === '1' ? 'processo' : 'processos';
    referencias.push({
      nome: `Melhor MPI, ${quantidade} ${unidade}`,
      versao: 'mpi',
      medicao: melhorMpi[1],
    });
  }
  const melhorHip = [...(resumo?.hip[tamanho] ?? [])].sort(
    (a, b) => a.tempos.calculo.media - b.tempos.calculo.media,
  )[0];
  if (melhorHip) {
    const blocoHip = melhorHip.bloco?.replace('x', '×');
    referencias.push({
      nome: `Melhor HIP, ${blocoHip}, ${melhorHip.memoria}, ${melhorHip.host}`,
      versao: 'hip',
      medicao: melhorHip,
    });
  }
  const referenciaConfiguracao = (configuracao: Configuracao): Medicao | undefined => {
    if (configuracao.versao === 'sequencial') return resumo?.sequencial[configuracao.tamanho];
    if (configuracao.versao === 'mpi') {
      return resumo?.mpi[configuracao.tamanho]?.[configuracao.processos];
    }
    return resumo?.hip[configuracao.tamanho]?.find(
      (item) =>
        item.bloco === configuracao.bloco &&
        item.memoria === configuracao.memoria &&
        item.host === configuracao.host,
    );
  };
  const comparar = (atual: number, pc: number) =>
    atual <= pc
      ? `${formatar(pc / atual)}× mais rápido`
      : `${formatar(atual / pc)}× mais lento`;
  const totalReferencia = (item: Referencia) =>
    fasesDaBarra(item.versao).reduce(
      (soma, fase) => soma + (item.medicao.tempos[fase]?.media ?? 0),
      0,
    );
  const fasesVisiveis = Array.from(
    new Set([
      ...referencias.flatMap((item) => fasesDaBarra(item.versao)),
      ...historico.flatMap((item) => fasesDaBarra(item.configuracao.versao)),
    ]),
  );
  const totalFases = (item: Execucao, linhas: LinhaExecucao[]) =>
    fasesDaBarra(item.configuracao.versao).reduce(
      (soma, fase) => soma + media(linhas.map((linha) => linha.tempos[fase] ?? 0)),
      0,
    );
  const escala = Math.max(
    0.001,
    ...referencias.map(totalReferencia),
    ...historico.map((item) =>
      Math.max(
        totalFases(item, amostras(item)),
        ...amostras(item).map((linha) => totalFases(item, [linha])),
      ),
    ),
  );
  const valoresPositivos = [
    ...referencias.map(totalReferencia),
    ...historico.flatMap((item) => amostras(item).map((linha) => totalFases(item, [linha]))),
  ].filter((valor) => valor > 0);
  const baseLog = valoresPositivos.length ? Math.min(...valoresPositivos) / 10 : 0.001;
  const posicao = (valor: number) =>
    escalaLog ? Math.log1p(valor / baseLog) / Math.log1p(escala / baseLog) : valor / escala;
  const versoesIndisponiveis = Object.fromEntries(
    Object.entries(maquina?.versoes ?? {})
      .filter(([, item]) => !item.disponivel)
      .map(([nome, item]) => [nome, item.motivo]),
  );
  const tamanhosIndisponiveis = Object.fromEntries(
    tamanhos
      .filter((item) => maquina && !maquina.tamanhos.includes(item))
      .map((item) => [item, 'dados ausentes']),
  );
  const podeExecutar =
    !rodando &&
    maquina !== null &&
    maquina.versoes[versao].disponivel &&
    maquina.tamanhos.includes(tamanho);

  return (
    <section id="ao-vivo" className="alternada">
      <div className="introducao">
        <h2>Executar ao vivo</h2>
        <p>Escolha uma versão e compare as execuções nesta sessão.</p>
      </div>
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
      <ReferenciaPc
        resumo={resumo}
        tamanho={tamanho}
        referencias={referencias}
        fasesDaBarra={fasesDaBarra}
        posicao={posicao}
      />
      <div className="legenda-fases">
        {fasesVisiveis.map((fase) => (
          <span key={fase}>
            <i style={{ background: coresFases[fase] }} />
            {nomesFases[fase]}
          </span>
        ))}
      </div>
      <h3>Nesta máquina</h3>
      {maquina ? (
        <p>
          {maquina.cpu} · {maquina.nucleos} núcleos lógicos · {maquina.memoria_gb} GB ·{' '}
          {maquina.sistema}
        </p>
      ) : (
        <p>Backend indisponível. Inicie-o com <code>npm --prefix backend start</code>.</p>
      )}
      <div className="formulario">
        <Seletor
          nome="Versão"
          valor={versao}
          opcoes={['sequencial', 'mpi', 'hip']}
          indisponiveis={versoesIndisponiveis}
          mudar={(valor) => setVersao(valor as Versao)}
        />
        <Seletor
          nome="Tamanho"
          valor={tamanho}
          opcoes={[...tamanhos]}
          indisponiveis={tamanhosIndisponiveis}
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
        <button disabled={!podeExecutar} onClick={executar}>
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
      {versao === 'mpi' && maquina && Number(processos) > maquina.nucleos && (
        <p>São mais processos que os {maquina.nucleos} núcleos lógicos disponíveis.</p>
      )}
      {Object.entries(versoesIndisponiveis).map(([nome, motivo]) => (
        <p className="nota" key={nome}>{nome.toUpperCase()}: {motivo}</p>
      ))}
      <p role="status" className="estado-execucao">
        {estado}
      </p>
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      {!historico.length ? (
        <p className="vazio">Escolha uma configuração e execute para ver os tempos aqui.</p>
      ) : (
        <>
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
              const referenciaMesma =
                referenciaConfiguracao(item.configuracao)?.tempos.calculo.media;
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
                        {referenciaMesma && calculo > 0 && (
                          <span>{comparar(calculo, referenciaMesma)} que o PC</span>
                        )}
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
          {historico.filter((item) => item.estado === 'concluido').map((item) => {
            const atual = media(amostras(item).map((linha) => linha.tempos.calculo));
            const pc = referenciaConfiguracao(item.configuracao)?.tempos.calculo.media;
            return pc && atual > 0 ? (
              <p key={item.id}>
                {rotulo(item.configuracao)}: esta máquina {formatar(atual, 3)} s vs PC{' '}
                {formatar(pc, 3)} s ({comparar(atual, pc)})
              </p>
            ) : null;
          })}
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
