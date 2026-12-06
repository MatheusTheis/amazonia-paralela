from pathlib import Path
import json
import statistics
import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
TAMANHOS = ('p', 'm', 'g', 'xg')
PROCESSOS = (1, 2, 4, 8, 16)


def carregar():
    grupos = []
    for arquivo in sorted((RAIZ / 'analise/resultados').glob('*.jsonl')):
        linhas = [json.loads(linha) for linha in arquivo.read_text(encoding='utf-8').splitlines() if linha.strip()]
        linhas = [linha for linha in linhas if linha['repeticao'] != 1]
        if not linhas:
            raise ValueError(f'Sem repetições válidas: {arquivo}')
        item = dict(linhas[0])
        item['tempos'] = {chave: statistics.mean(linha['tempos'][chave] for linha in linhas) for chave in linhas[0]['tempos']}
        item['desvios'] = {chave: statistics.stdev(linha['tempos'][chave] for linha in linhas) for chave in linhas[0]['tempos']}
        grupos.append(item)
    return grupos


def selecionar(dados, **filtros):
    return [item for item in dados if all(item.get(chave) == valor for chave, valor in filtros.items())]


def unico(dados, **filtros):
    itens = selecionar(dados, **filtros)
    if len(itens) != 1:
        raise ValueError(f'Esperado um resultado para {filtros}, encontrados {len(itens)}')
    return itens[0]


def melhor(dados, versao, tamanho):
    return min(selecionar(dados, versao=versao, tamanho=tamanho), key=lambda item: item['tempos']['calculo'])


def ajustar_amdahl(dados, tamanho):
    seq = unico(dados, versao='sequencial', tamanho=tamanho)['tempos']['calculo']
    observados = np.array([seq / unico(dados, versao='mpi', tamanho=tamanho, processos=p)['tempos']['calculo'] for p in PROCESSOS[:4]])
    ps = np.array(PROCESSOS[:4])
    # Busca unidimensional refinada, minimizando resíduos no próprio speedup.
    esquerda, direita = 0.0, 1.0
    for _ in range(100):
        a = esquerda + (direita - esquerda) / 3
        b = direita - (direita - esquerda) / 3
        erro = lambda f: np.sum((1 / (f + (1 - f) / ps) - observados) ** 2)
        if erro(a) < erro(b):
            direita = b
        else:
            esquerda = a
    return (esquerda + direita) / 2
