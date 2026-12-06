import argparse
import json
from pathlib import Path
import struct
import sys
import numpy as np

TIPOS = {2: '<f4', 3: 'u1'}

def ler(caminho, tipo):
    with caminho.open('rb') as arquivo:
        cabecalho = arquivo.read(16)
        if len(cabecalho) != 16:
            raise ValueError(f'Cabecalho incompleto: {caminho}')
        assinatura, largura, altura, t = struct.unpack('<4sIII', cabecalho)
        if assinatura != b'APB1' or t != tipo or not largura or not altura:
            raise ValueError(f'Cabecalho invalido: {caminho}')
        quantidade = largura * altura
        if caminho.stat().st_size != 16 + quantidade * np.dtype(TIPOS[t]).itemsize:
            raise ValueError(f'Tamanho invalido: {caminho}')
        dados = np.memmap(caminho, mode='r', dtype=TIPOS[t], offset=16, shape=(quantidade,))
        return (largura, altura), dados

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('referencia', type=Path)
    parser.add_argument('teste', type=Path)
    parser.add_argument('--tolerancia', type=float, default=1e-4)
    parser.add_argument('--tolerancia-mascara', type=float, default=0, help='percentual maximo de pixels diferentes')
    args = parser.parse_args()
    if args.tolerancia < 0 or args.tolerancia_mascara < 0:
        parser.error('Tolerancias devem ser nao negativas')
    falhou = False
    print(f'{"arquivo":18} {"maximo":>14} {"medio":>14} {"situacao":>10}')
    for nome in ('delta.bin', 'sobel.bin', 'mascara.bin'):
        dimensoes, a = ler(args.referencia / nome, 3 if nome == 'mascara.bin' else 2)
        dimensoes_b, b = ler(args.teste / nome, 3 if nome == 'mascara.bin' else 2)
        if dimensoes != dimensoes_b:
            raise ValueError(f'Dimensoes diferentes: {nome}')
        if nome == 'mascara.bin':
            quantidade = 0
            for inicio in range(0, a.size, 1000000):
                quantidade += np.count_nonzero(a[inicio:inicio+1000000] != b[inicio:inicio+1000000])
            percentual = 100 * quantidade / a.size
            ok = percentual <= args.tolerancia_mascara
            print(f'{nome:18} {quantidade:14d} {percentual:13.6f}% {"OK" if ok else "FALHOU":>10}')
        else:
            maximo, soma = 0.0, 0.0
            for inicio in range(0, a.size, 1000000):
                diferenca = np.abs(a[inicio:inicio+1000000].astype(np.float64) - b[inicio:inicio+1000000].astype(np.float64))
                maximo = np.maximum(maximo, np.max(diferenca))
                soma += np.sum(diferenca)
            medio = soma / a.size
            ok = np.isfinite(maximo) and maximo <= args.tolerancia
            print(f'{nome:18} {maximo:14.8g} {medio:14.8g} {"OK" if ok else "FALHOU":>10}')
        falhou |= not ok
    a = json.loads((args.referencia / 'resultado.json').read_text(encoding='utf-8'))
    b = json.loads((args.teste / 'resultado.json').read_text(encoding='utf-8'))
    for chave in ('histograma', 'area_ha', 'pixels_validos', 'pixels_desmatados'):
        ok = a[chave] == b[chave]
        print(f'{chave:18} {"igual" if ok else "diferente":>14} {"":14} {"OK" if ok else "FALHOU":>10}')
        falhou |= not ok
    return int(falhou)

if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError) as erro:
        print(f'Erro: {erro}', file=sys.stderr)
        sys.exit(2)
