from pathlib import Path
import json
import warnings
from pystac_client import Client

BASE = Path(__file__).resolve().parent
TILES = ('20LMP', '20LNP', '20LMQ', '20LNQ')


def buscar_periodo(catalogo, tile, ano, inicio, fim):
    consulta = {
        'mgrs:utm_zone': {'eq': int(tile[:2])},
        'mgrs:latitude_band': {'eq': tile[2]},
        'mgrs:grid_square': {'eq': tile[3:]},
    }
    busca = catalogo.search(
        collections=['sentinel-2-l2a'],
        datetime=f'{ano}-{inicio}/{ano}-{fim}',
        query=consulta,
    )
    return list(busca.items())


def escolher_cena(catalogo, tile, ano):
    anos = range(2018, 2025) if ano == 2018 else (ano,)
    for ano_busca in anos:
        for inicio, fim in (('07-01', '09-30'), ('06-01', '10-31')):
            itens = buscar_periodo(catalogo, tile, ano_busca, inicio, fim)
            elegiveis = [item for item in itens
                         if item.properties.get('s2:nodata_pixel_percentage') is not None
                         and item.properties['s2:nodata_pixel_percentage'] < 5
                         and item.properties.get('eo:cloud_cover') is not None]
            if elegiveis:
                cena = min(elegiveis, key=lambda item: (item.properties['eo:cloud_cover'], item.id))
                if ano_busca != ano:
                    warnings.warn(f'{tile}: usando {ano_busca} em vez de {ano}')
                if inicio == '06-01':
                    warnings.warn(f'{tile}/{ano_busca}: periodo ampliado para junho-outubro')
                return cena
        if itens:
            raise RuntimeError(f'{tile}/{ano_busca}: cenas existem, mas nenhuma tem nodata < 5%')
    raise RuntimeError(f'Nenhuma cena encontrada para {tile} em {ano}')


def main():
    catalogo = Client.open('https://earth-search.aws.element84.com/v1')
    cenas = {}
    for tile in TILES:
        cenas[tile] = {}
        for ano in (2018, 2024):
            escolhido = escolher_cena(catalogo, tile, ano)
            cenas[tile][str(ano)] = escolhido.to_dict()
            print(tile, ano, escolhido.id, escolhido.datetime,
                  'nuvem', escolhido.properties['eo:cloud_cover'],
                  'nodata', escolhido.properties['s2:nodata_pixel_percentage'], flush=True)
    (BASE / 'cenas.json').write_text(json.dumps(cenas, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
