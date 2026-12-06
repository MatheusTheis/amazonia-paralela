from dados_relatorio import RAIZ, TAMANHOS, PROCESSOS, carregar, unico, selecionar, melhor, ajustar_amdahl


def numero(valor, casas=3):
    return f'{valor:,.{casas}f}'.replace(',', '_').replace('.', ',').replace('_', '.')


def tabela(nome, cabecalho, linhas):
    texto = '| ' + ' | '.join(cabecalho) + ' |\n'
    texto += '| ' + ' | '.join([':---'] + ['---:'] * (len(cabecalho) - 1)) + ' |\n'
    texto += ''.join('| ' + ' | '.join(map(str, linha)) + ' |\n' for linha in linhas)
    (RAIZ / 'relatorio/tabelas' / f'{nome}.md').write_text(texto, encoding='utf-8')


def config(item):
    return f"{item['bloco']} / {item['memoria']} / {item['host']}"


def main():
    dados = carregar()
    destino = RAIZ / 'relatorio/tabelas'
    destino.mkdir(parents=True, exist_ok=True)
    seqs = {t: unico(dados, versao='sequencial', tamanho=t) for t in TAMANHOS}
    tabela('tab_sequencial', ['Recorte', 'Pixels', 'Leitura (s)', 'Cálculo (s)', 'Área (ha)'], [[t, numero(s['largura'] * s['altura'], 0), numero(s['tempos']['leitura']), f"{numero(s['tempos']['calculo'])} ± {numero(s['desvios']['calculo'])}", numero(s['area_ha'], 2)] for t, s in seqs.items()])
    linhas_mpi = []
    fases = []
    for t in TAMANHOS:
        for p in PROCESSOS:
            item = unico(dados, versao='mpi', tamanho=t, processos=p)
            tempo = item['tempos']['calculo']
            velocidade = seqs[t]['tempos']['calculo'] / tempo
            linhas_mpi.append([t, p, f"{numero(tempo)} ± {numero(item['desvios']['calculo'])}", numero(velocidade, 2), numero(100 * velocidade / p, 1)])
            if t in ('g', 'xg'):
                fases.append([t, p] + [numero(item['tempos'][fase]) for fase in ('distribuicao', 'halo', 'computacao', 'reducao', 'coleta')])
    tabela('tab_mpi', ['Recorte', 'Processos', 'Tp (s)', 'Speedup', 'Eficiência (%)'], linhas_mpi)
    tabela('tab_mpi_fases', ['Recorte', 'Processos', 'Distribuição (s)', 'Halo (s)', 'Computação (s)', 'Redução (s)', 'Coleta (s)'], fases)
    linhas = []
    for item in selecionar(dados, versao='hip', tamanho='g'):
        tempos = item['tempos']
        linhas.append([item['bloco'], item['memoria'], item['host']] + [numero(1000 * tempos[k], 2) for k in ('h2d', 'kernels', 'd2h', 'calculo')] + [numero(seqs['g']['tempos']['calculo'] / tempos['calculo'], 2)])
    tabela('tab_hip_config', ['Bloco', 'Memória', 'Host', 'H2D (ms)', 'Kernels (ms)', 'D2H (ms)', 'Cálculo (ms)', 'Speedup'], linhas)
    melhores = []
    comparacao = []
    amdahl = []
    print('Resumo: cálculo médio ± desvio; speedup relativo ao sequencial (repetição 1 descartada).')
    for t in TAMANHOS:
        seq = seqs[t]['tempos']['calculo']
        mpi = melhor(dados, 'mpi', t)
        hip = melhor(dados, 'hip', t)
        tm = mpi['tempos']['calculo']
        th = hip['tempos']['calculo']
        copia = 100 * (hip['tempos']['h2d'] + hip['tempos']['d2h']) / th
        melhores.append([t, config(hip)] + [numero(1000 * hip['tempos'][k], 2) for k in ('h2d', 'kernels', 'd2h', 'calculo')] + [numero(copia, 1), numero(seq / th, 2)])
        comparacao.append([t, numero(seq), f"{numero(tm)} ({mpi['processos']} proc.)", f'{numero(th)} ({config(hip)})', numero(seq / tm, 2), numero(seq / th, 2)])
        f = ajustar_amdahl(dados, t)
        s8 = seq / unico(dados, versao='mpi', tamanho=t, processos=8)['tempos']['calculo']
        amdahl.append([t, numero(100 * f, 2), numero(1 / f, 2), numero(s8, 2)])
        print(f"{t}: seq {numero(seq)} ± {numero(seqs[t]['desvios']['calculo'])} s; MPI {numero(tm)} s ({mpi['processos']} processos, {numero(seq / tm, 2)}x); HIP {numero(th)} s ({config(hip)}, {numero(seq / th, 2)}x); cópias {numero(copia, 1)}%; Amdahl f={numero(f * 100, 2)}%, S8={numero(s8, 2)}x.")
    tabela('tab_hip_melhor', ['Recorte', 'Configuração', 'H2D (ms)', 'Kernels (ms)', 'D2H (ms)', 'Cálculo (ms)', 'Cópia (%)', 'Speedup'], melhores)
    tabela('tab_comparacao', ['Recorte', 'Sequencial (s)', 'MPI (s)', 'HIP (s)', 'Speedup MPI', 'Speedup HIP'], comparacao)
    tabela('tab_amdahl', ['Recorte', 'f (%)', 'Máximo teórico', 'Speedup com 8'], amdahl)


if __name__ == '__main__':
    main()
