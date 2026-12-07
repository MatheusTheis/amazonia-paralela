import json
import shutil
import struct
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import Affine, array_bounds
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform, transform_bounds


BASE = Path(__file__).resolve().parent.parent
DESTINO = BASE / 'frontend' / 'public' / 'visual'
TAMANHOS = ('p', 'm', 'g', 'xg')
TILES = ('20LMP', '20LNP', '20LMQ', '20LNQ')
# Fotos e máscara saem com mais detalhe para o zoom no mapa; as outras camadas, 2048 px.
RESOLUCAO_ZOOM = 4096
RESOLUCAO_CAMADAS = 2048
Image.MAX_IMAGE_PIXELS = None


def binario(caminho):
    with caminho.open('rb') as arquivo:
        magia, largura, altura, tipo = struct.unpack('<4sIII', arquivo.read(16))
    if magia != b'APB1':
        raise ValueError(f'Binário inválido: {caminho}')
    return np.memmap(
        caminho,
        dtype={1: '<u2', 2: '<f4', 3: 'u1'}[tipo],
        mode='r',
        offset=16,
        shape=(altura, largura),
    )


def reduzir(imagem, tamanho, maximo=False):
    # Processa faixas para evitar carregar a imagem inteira na memória.
    altura, largura = imagem.shape
    linhas = np.linspace(0, altura, tamanho + 1, dtype=int)
    colunas = np.linspace(0, largura, tamanho + 1, dtype=int)
    saida = np.empty((tamanho, tamanho), dtype=np.float32)
    for linha in range(tamanho):
        faixa = np.asarray(imagem[linhas[linha]:linhas[linha + 1]], dtype=np.float32)
        resumo = faixa.max(axis=0) if maximo else faixa.mean(axis=0)
        if maximo:
            saida[linha] = np.maximum.reduceat(resumo, colunas[:-1])
        else:
            saida[linha] = np.add.reduceat(resumo, colunas[:-1]) / np.diff(colunas)
    return saida


def ndvi(vermelho, infravermelho):
    vermelho_float = vermelho.astype(np.float32) * np.float32(1e-4)
    infravermelho_float = infravermelho.astype(np.float32) * np.float32(1e-4)
    valor = (infravermelho_float - vermelho_float) / (
        infravermelho_float + vermelho_float + np.float32(1e-6)
    )
    return np.where((vermelho != 0) & (infravermelho != 0), valor, 0)


def colorir(imagem, modo):
    rgba = np.zeros((*imagem.shape, 4), dtype=np.uint8)
    if modo == 'mascara':
        rgba[:, :, :3] = [229, 72, 77]
        rgba[:, :, 3] = np.where(imagem > 0, 220, 0)
    elif modo == 'delta':
        perda = imagem < 0
        rgba[:, :, :3] = np.where(perda[:, :, None], [201, 91, 57], [47, 125, 78])
        rgba[:, :, 3] = (np.clip((np.abs(imagem) - 0.025) * 4, 0, 1) * 215).astype('u1')
    elif modo == 'sobel':
        rgba[:, :, :3] = [231, 238, 232]
        rgba[:, :, 3] = (np.clip((imagem - 0.04) * 2, 0, 1) * 220).astype('u1')
    else:
        proporcao = np.clip((imagem + 0.05) / 0.9, 0, 1)[:, :, None]
        rgba[:, :, :3] = np.asarray([201, 162, 74]) * (1 - proporcao) + np.asarray([47, 125, 78]) * proporcao
        rgba[:, :, 3] = np.where(imagem == 0, 0, 255)
    return Image.fromarray(rgba)


def salvar(imagem, modo, caminho):
    colorir(imagem, modo).quantize(
        colors=128,
        method=Image.Quantize.FASTOCTREE,
        dither=Image.Dither.NONE,
    ).save(caminho, optimize=True)


def imagens_reais(tamanho, info, cenas, resolucao, destino):
    transformada = Affine(*info['transformada'])
    grade = transformada * Affine.scale(info['largura'] / resolucao, info['altura'] / resolucao)
    tiles = TILES if tamanho == 'xg' else ('20LNQ',)
    for ano in ('2018', '2024'):
        rgb = np.zeros((3, resolucao, resolucao), dtype='uint8')
        for tile in tiles:
            url = cenas[tile][ano]['assets']['visual']['href']
            print(f'Lendo visual {tamanho} {ano} {tile}', flush=True)
            with rasterio.open(url) as fonte:
                with WarpedVRT(
                    fonte,
                    crs=f'EPSG:{info["epsg"]}',
                    transform=grade,
                    width=resolucao,
                    height=resolucao,
                    resampling=Resampling.bilinear,
                ) as vrt:
                    bloco = vrt.read([1, 2, 3], out_shape=(3, resolucao, resolucao))
                    valido = np.any(bloco != 0, axis=0)
                    rgb[:, valido] = bloco[:, valido]
        Image.fromarray(np.moveaxis(rgb, 0, 2)).save(
            destino / f'real_{ano}.webp', 'WEBP', quality=78, method=4
        )


def exportar_limites(info, destino):
    transformada = Affine(*info['transformada'])
    altura = info['altura']
    largura = info['largura']
    crs = f'EPSG:{info["epsg"]}'
    limites = array_bounds(altura, largura, transformada)
    bounds = transform_bounds(crs, 'EPSG:4326', *limites, densify_pts=21)
    pontos = [
        transformada * (0, 0),
        transformada * (largura, 0),
        transformada * (largura, altura),
        transformada * (0, altura),
    ]
    longitudes, latitudes = transform(
        crs, 'EPSG:4326', [ponto[0] for ponto in pontos], [ponto[1] for ponto in pontos]
    )
    area = abs(transformada.a * transformada.e - transformada.b * transformada.d)
    dados = {
        'bounds': bounds,
        'coordenadas': list(zip(longitudes, latitudes)),
        'largura': largura,
        'altura': altura,
        'area_km2': area * largura * altura / 1e6,
    }
    (destino / 'bounds.json').write_text(json.dumps(dados, ensure_ascii=False), encoding='utf-8')


def exportar_ndvi(entrada, resolucao, destino):
    vermelho = binario(entrada / 'b04_2024.bin')
    infravermelho = binario(entrada / 'b08_2024.bin')
    altura, largura = vermelho.shape
    linhas = np.linspace(0, altura, resolucao + 1, dtype=int)
    colunas = np.linspace(0, largura, resolucao + 1, dtype=int)
    pequeno = np.empty((resolucao, resolucao), dtype='float32')
    for linha in range(resolucao):
        trecho = slice(linhas[linha], linhas[linha + 1])
        faixa = ndvi(vermelho[trecho], infravermelho[trecho]).mean(axis=0)
        pequeno[linha] = np.add.reduceat(faixa, colunas[:-1]) / np.diff(colunas)
    salvar(pequeno, 'ndvi', destino / 'ndvi_2024.png')


def exportar_pipeline(entrada, sequencial, altura):
    destino = DESTINO / 'pipeline'
    destino.mkdir(exist_ok=True)
    inicio = altura // 2 - 256
    fatia = np.s_[inicio:inicio + 512, inicio:inicio + 512]
    for ano in ('2018', '2024'):
        vermelho = binario(entrada / f'b04_{ano}.bin')[fatia]
        infravermelho = binario(entrada / f'b08_{ano}.bin')[fatia]
        salvar(ndvi(vermelho, infravermelho), 'ndvi', destino / f'ndvi_{ano}.png')

    # A margem preserva os vizinhos reais do recorte para o filtro gaussiano.
    margem = np.s_[inicio - 2:inicio + 514, inicio - 2:inicio + 514]
    vermelho = binario(entrada / 'b04_2024.bin')[margem]
    infravermelho = binario(entrada / 'b08_2024.bin')[margem]
    imagem = ndvi(vermelho, infravermelho)
    pesos = np.array([
        [1, 4, 7, 4, 1],
        [4, 16, 26, 16, 4],
        [7, 26, 41, 26, 7],
        [4, 16, 26, 16, 4],
        [1, 4, 7, 4, 1],
    ], dtype='float32')
    suave = np.zeros((512, 512), dtype='float32')
    for linha in range(5):
        for coluna in range(5):
            suave += imagem[linha:linha + 512, coluna:coluna + 512] * pesos[linha, coluna]
    salvar(suave / 273, 'ndvi', destino / 'suave_2024.png')
    for nome in ('delta', 'sobel', 'mascara'):
        imagem = np.asarray(binario(sequencial / f'{nome}.bin')[fatia])
        salvar(imagem, nome, destino / f'{nome}.png')


def main():
    cenas = json.loads((BASE / 'dados' / 'cenas.json').read_text(encoding='utf-8'))
    erros = []
    for tamanho in TAMANHOS:
        entrada = BASE / 'dados' / 'bin' / tamanho
        sequencial = BASE / 'saidas' / 'sequencial' / tamanho
        destino = DESTINO / tamanho
        destino.mkdir(parents=True, exist_ok=True)
        info = json.loads((entrada / 'info.json').read_text(encoding='utf-8'))
        resolucao = min(RESOLUCAO_CAMADAS, info['largura'])
        resolucao_zoom = min(RESOLUCAO_ZOOM, info['largura'])
        exportar_limites(info, destino)
        shutil.copyfile(sequencial / 'resultado.json', destino / 'resultado.json')
        try:
            imagens_reais(tamanho, info, cenas, resolucao_zoom, destino)
        except Exception as erro:
            print(f'Falha nas imagens reais de {tamanho}: {erro}', flush=True)
            erros.append(tamanho)
        for nome in ('mascara', 'delta', 'sobel'):
            print(f'Convertendo {tamanho} {nome}', flush=True)
            imagem = binario(sequencial / f'{nome}.bin')
            lado = resolucao_zoom if nome == 'mascara' else resolucao
            salvar(reduzir(imagem, lado, nome == 'mascara'), nome, destino / f'{nome}.png')
        exportar_ndvi(entrada, resolucao, destino)
        if tamanho == 'p':
            exportar_pipeline(entrada, sequencial, info['altura'])
    if erros:
        raise RuntimeError('Imagens reais não geradas: ' + ', '.join(erros))


if __name__ == '__main__':
    main()
