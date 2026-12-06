# Amazônia Paralela

Detecção de mudanças de vegetação em Sentinel-2, usando um algoritmo compartilhado entre as implementações. Nesta fase está disponível a versão sequencial.

## Preparação no Windows

```powershell
C:\Python313\python.exe -m venv dados/.venv
./dados/.venv/Scripts/python.exe -m pip install -r dados/requirements.txt
./dados/.venv/Scripts/python.exe dados/buscar_cenas.py
./dados/.venv/Scripts/python.exe dados/preparar.py
```

O preparo baixa as bandas dos quatro tiles e gera p, m, g e xg. Use `--tamanhos p,m` para limitar os tamanhos. Os dados baixados e binários não são versionados. A seleção usa a cena de menor nuvem em julho a setembro; caso 2018 esteja indisponível, usa o ano mais antigo disponível e avisa.

## Compilação e execução

```powershell
./build.ps1
./bin/sequencial.exe dados/bin/p saidas/sequencial/p --repeticoes 3
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/sequencial/p
```

Cada repetição imprime uma linha JSON. `--sem-saida` evita gravar os arquivos; `--tolerancia` e `--tolerancia-mascara` configuram os limites do verificador, sendo a segunda expressa em porcentagem. A prévia de 2024 usa infravermelho próximo e vermelho em falsa cor.

## Normalização dos COGs

Quando a cena informa `earthsearch:boa_offset_applied=true`, o Earth Search já
descontou o BOA_ADD_OFFSET e o preparo não aplica novamente o offset do asset.
Caso contrário, aplica `offset/scale`, preservando nodata zero. Em uma janela
1000×1000 do tile 20LNQ, B04 de 2018 teve p5/p50 197/800 e B04 de 2024
226/965; as medianas de B08 foram 2480 e 2586. Esses valores mostram que os
COGs de 2024 já estão harmonizados com os de 2018.

A seleção por menor nuvem inclui cenas 20LMQ com cobertura parcial: cerca de
97,6% do tile é nodata em cada ano nas cenas escolhidas. Por isso, mesmo após a
correção do offset, aproximadamente 22,3% do mosaico xg permanece zero. Os
pixels sem cobertura são inválidos para a classificação.
