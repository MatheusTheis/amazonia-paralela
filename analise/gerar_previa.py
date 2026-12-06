"""Sobrepoe em vermelho a mascara do tamanho p a previa de 2024."""
import argparse
from pathlib import Path
import struct
import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('tamanho', choices=['p', 'm'], nargs='?', default='p')
tamanho = parser.parse_args().tamanho
raiz = Path(__file__).resolve().parent.parent
arquivo = raiz / f'saidas/sequencial/{tamanho}/mascara.bin'
with arquivo.open('rb') as f:
    assinatura, largura, altura, tipo = struct.unpack('<4sIII', f.read(16))
    if assinatura != b'APB1' or tipo != 3:
        raise ValueError('Mascara invalida')
    mascara = np.fromfile(f, dtype=np.uint8)
    if mascara.size != largura * altura:
        raise ValueError('Tamanho de mascara invalido')
    mascara = mascara.reshape(altura, largura)
previa = Image.open(raiz / f'dados/bin/{tamanho}/previa_2024.png').convert('L').convert('RGB').resize((largura, altura))
imagem = np.array(previa)
selecao = mascara != 0
imagem[selecao] = (imagem[selecao].astype(np.float32) * 0.35 + np.array([255, 0, 0]) * 0.65).astype(np.uint8)
Image.fromarray(imagem).save(raiz / f'analise/previa_mascara_{tamanho}.png')

