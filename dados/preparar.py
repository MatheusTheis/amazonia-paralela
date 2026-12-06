import argparse
from contextlib import ExitStack
import json
from pathlib import Path
import shutil
import struct
import urllib.request

import numpy as np
import rasterio
from rasterio.merge import merge
from rasterio.transform import from_origin
from rasterio.warp import transform
from rasterio.windows import Window
from PIL import Image

BASE = Path(__file__).resolve().parent
TAMANHOS = {'p': 2048, 'm': 5490, 'g': 10980, 'xg': 20480}
TILES = ('20LMP', '20LNP', '20LMQ', '20LNQ')

def baixar(url, destino):
    if destino.exists():
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_suffix('.part')
    print(f'Baixando {destino.name}', flush=True)
    try:
        with urllib.request.urlopen(url, timeout=90) as origem, parcial.open('wb') as saida:
            shutil.copyfileobj(origem, saida)
        parcial.replace(destino)
    except Exception:
        parcial.unlink(missing_ok=True)
        raise

def normalizar(dados, asset, propriedades):
    banda = asset['raster:bands'][0]
    escala = banda['scale']
    deslocamento = 0 if propriedades.get('earthsearch:boa_offset_applied') is True else banda['offset']
    valido = dados != 0
    resultado = np.clip(np.rint(dados.astype(np.float32) + deslocamento / escala), 0, 65535).astype('<u2')
    resultado[~valido] = 0
    return resultado

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--tamanhos', default='p,m,g,xg')
    args = parser.parse_args()
    tamanhos = args.tamanhos.split(',')
    if not tamanhos or any(t not in TAMANHOS for t in tamanhos):
        parser.error('Tamanhos validos: p,m,g,xg')
    cenas = json.loads((BASE / 'cenas.json').read_text(encoding='utf-8'))
    tiles = TILES if 'xg' in tamanhos else ('20LNQ',)
    caminhos = {}
    for tile in tiles:
        for ano in ('2018', '2024'):
            for banda, chave in (('b04', 'red'), ('b08', 'nir')):
                asset = cenas[tile][ano]['assets'][chave]
                destino = BASE / 'brutos' / f"{cenas[tile][ano]['id']}_{banda}.tif"
                baixar(asset['href'], destino)
                caminhos[tile, ano, banda] = destino
    with rasterio.open(caminhos['20LNQ', '2024', 'b04']) as base:
        esquerda, topo = base.transform.c, base.transform.f
        if base.crs.to_epsg() != 32720 or base.width != 10980 or base.height != 10980:
            raise ValueError('Grid inesperado do tile 20LNQ')
        xs, ys = transform('EPSG:4326', 'EPSG:32720', [-63.08], [-9.91])
        coluna = round((xs[0]-esquerda)/10)
        linha = round((topo-ys[0])/10)
        # Mantem o recorte maior dentro do tile.
        coluna = min(max(coluna, 2745), 10980-2745)
        linha = min(max(linha, 2745), 10980-2745)
    for tam in tamanhos:
        n = TAMANHOS[tam]
        if tam == 'g': x, y = esquerda, topo
        elif tam == 'xg':
            with ExitStack() as pilha:
                fontes = [pilha.enter_context(rasterio.open(caminhos[t, '2024', 'b04'])) for t in TILES]
                x = round((min(f.bounds.left for f in fontes)+max(f.bounds.right for f in fontes)-n*10)/20)*10
                y = round((min(f.bounds.bottom for f in fontes)+max(f.bounds.top for f in fontes)+n*10)/20)*10
        else: x, y = esquerda + (coluna-n//2)*10, topo - (linha-n//2)*10
        transformada = from_origin(x, y, 10, 10)
        destino = BASE / 'bin' / tam
        destino.mkdir(parents=True, exist_ok=True)
        info = {'epsg': 32720, 'transformada': list(transformada)[:6], 'largura': n, 'altura': n, 'cenas': {t: {a: {'id': cenas[t][a]['id'], 'data': cenas[t][a]['properties']['datetime'], 'nuvem': cenas[t][a]['properties']['eo:cloud_cover']} for a in ('2018','2024')} for t in tiles}}
        (destino / 'info.json').write_text(json.dumps(info, indent=2), encoding='utf-8')
        previa = {}
        for ano in ('2018', '2024'):
            for banda, chave in (('b04','red'), ('b08','nir')):
                nome = destino / f'{banda}_{ano}.bin'
                with nome.open('wb') as arquivo:
                    arquivo.write(struct.pack('<4sIII', b'APB1', n, n, 1))
                    for inicio in range(0, n, 512):
                        altura = min(512, n-inicio)
                        bounds = (x, y-(inicio+altura)*10, x+n*10, y-inicio*10)
                        resultado = np.zeros((altura,n), dtype='<u2')
                        for tile in tiles:
                            with rasterio.open(caminhos[tile,ano,banda]) as fonte:
                                if fonte.bounds.right <= bounds[0] or fonte.bounds.left >= bounds[2] or fonte.bounds.top <= bounds[1] or fonte.bounds.bottom >= bounds[3]: continue
                                dados, _ = merge([fonte], bounds=bounds, res=10, nodata=0)
                                dados = normalizar(dados[0], cenas[tile][ano]['assets'][chave], cenas[tile][ano]['properties'])
                                preencher = (resultado == 0) & (dados != 0)
                                resultado[preencher] = dados[preencher]
                        resultado.tofile(arquivo)
                if ano == '2024':
                    dados = np.memmap(nome, dtype='<u2', mode='r', offset=16, shape=(n,n))
                    passo = max(1, n//1024)
                    previa[banda] = np.array(dados[::passo, ::passo])
                print(f'Gerado {nome}', flush=True)
        vermelho = np.clip(previa['b04'].astype(np.float32)/3000*255,0,255).astype('uint8')
        nir = np.clip(previa['b08'].astype(np.float32)/5000*255,0,255).astype('uint8')
        Image.fromarray(np.stack([nir,vermelho,vermelho],axis=-1)).save(destino/'previa_2024.png')

if __name__ == '__main__':
    main()
