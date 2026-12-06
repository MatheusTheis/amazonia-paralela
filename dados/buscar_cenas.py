from pathlib import Path
import json
import warnings
from pystac_client import Client

BASE = Path(__file__).resolve().parent
TILES = ('20LMP', '20LNP', '20LMQ', '20LNQ')

def main():
    catalogo = Client.open('https://earth-search.aws.element84.com/v1')
    cenas = {}
    for tile in TILES:
        cenas[tile] = {}
        for ano in (2018, 2024):
            escolhido = None
            for ano_busca in ([2018, 2019, 2020, 2021, 2022, 2023] if ano == 2018 else [ano]):
                busca = catalogo.search(collections=['sentinel-2-l2a'], datetime=f'{ano_busca}-07-01/{ano_busca}-09-30', query={'mgrs:utm_zone': {'eq': int(tile[:2])}, 'mgrs:latitude_band': {'eq': tile[2]}, 'mgrs:grid_square': {'eq': tile[3:]}})
                itens = list(busca.items())
                if itens:
                    escolhido = min(itens, key=lambda item: item.properties.get('eo:cloud_cover', float('inf')))
                    break
            if escolhido is None:
                raise RuntimeError(f'Nenhuma cena encontrada para {tile} em {ano}')
            if ano_busca != ano:
                warnings.warn(f'{tile}: {ano} indisponivel; usando {ano_busca}')
            cenas[tile][str(ano)] = escolhido.to_dict()
            print(tile, ano, escolhido.id, escolhido.datetime, escolhido.properties.get('eo:cloud_cover'), flush=True)
    (BASE / 'cenas.json').write_text(json.dumps(cenas, indent=2), encoding='utf-8')

if __name__ == '__main__':
    main()

