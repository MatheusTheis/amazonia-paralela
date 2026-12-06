import json
import statistics
from pathlib import Path


BASE = Path(__file__).resolve().parent.parent
RESULTADOS = BASE / 'analise' / 'resultados'
DESTINO = BASE / 'frontend' / 'public' / 'visual' / 'resumo.json'


def ler_medicoes(caminho):
    medicoes = []
    for numero, linha in enumerate(caminho.read_text(encoding='utf-8-sig').splitlines(), 1):
        if not linha.strip():
            continue
        try:
            medicao = json.loads(linha)
        except json.JSONDecodeError:
            print(f'Linha incompleta ignorada: {caminho.name}:{numero}')
            continue
        if medicao.get('repeticao', 1) != 1:
            medicoes.append(medicao)
    return medicoes


def resumir_tempos(medicoes):
    chaves = set().union(*(medicao['tempos'] for medicao in medicoes))
    tempos = {}
    for chave in sorted(chaves):
        valores = [medicao['tempos'][chave] for medicao in medicoes if chave in medicao['tempos']]
        tempos[chave] = {
            'media': statistics.mean(valores),
            'desvio': statistics.stdev(valores) if len(valores) > 1 else 0,
        }
    return tempos


def ajustar_amdahl(pontos):
    def erro(fracao):
        return sum((1 / (fracao + (1 - fracao) / processos) - speedup) ** 2
                   for processos, speedup in pontos)

    esquerda, direita = 0.0, 1.0
    for _ in range(100):
        primeiro = esquerda + (direita - esquerda) / 3
        segundo = direita - (direita - esquerda) / 3
        if erro(primeiro) < erro(segundo):
            direita = segundo
        else:
            esquerda = primeiro
    return (esquerda + direita) / 2


def main():
    resumo = {
        'hardware': {
            'cpu': 'Ryzen 7 5700X3D, 8 núcleos / 16 threads',
            'ram': '32 GB',
            'gpu': 'AMD Radeon RX 9070 XT, 16 GB (gfx1201)',
        },
        'sequencial': {},
        'mpi': {},
        'hip': {},
        'amdahl': {},
    }
    for caminho in sorted(RESULTADOS.glob('*.jsonl')):
        medicoes = ler_medicoes(caminho)
        if not medicoes:
            continue
        primeiro = medicoes[0]
        versao = primeiro.get('versao')
        tamanho = primeiro.get('tamanho')
        if versao not in ('sequencial', 'mpi', 'hip') or not tamanho:
            continue
        item = {'tempos': resumir_tempos(medicoes), 'amostras': len(medicoes)}
        if versao == 'sequencial':
            resumo['sequencial'][tamanho] = item
        elif versao == 'mpi':
            resumo['mpi'].setdefault(tamanho, {})[str(primeiro['processos'])] = item
        else:
            partes = caminho.stem.split('_')
            item['bloco'] = primeiro.get('bloco') or (partes[2] if len(partes) > 2 else None)
            item['memoria'] = primeiro.get('memoria') or (partes[3] if len(partes) > 3 else None)
            item['host'] = primeiro.get('host') or (partes[4] if len(partes) > 4 else None)
            resumo['hip'].setdefault(tamanho, []).append(item)

    for tamanho, processos in resumo['mpi'].items():
        sequencial = resumo['sequencial'].get(tamanho)
        if not sequencial:
            continue
        tempo_sequencial = sequencial['tempos']['calculo']['media']
        pontos = []
        for quantidade, item in processos.items():
            tempo = item['tempos']['calculo']['media']
            if tempo <= 0:
                continue
            item['speedup'] = tempo_sequencial / tempo
            item['eficiencia'] = item['speedup'] / int(quantidade)
            if int(quantidade) <= 8:
                pontos.append((int(quantidade), item['speedup']))
        if any(quantidade > 1 for quantidade, _ in pontos):
            resumo['amdahl'][tamanho] = ajustar_amdahl(pontos)

    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(json.dumps(resumo, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Gerado {DESTINO}')
    print(f'Configurações HIP: {sum(len(itens) for itens in resumo["hip"].values())}')


if __name__ == '__main__':
    main()
