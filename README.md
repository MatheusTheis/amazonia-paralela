# Amazônia Paralela

Detecção de mudanças de vegetação em Sentinel-2, usando um algoritmo compartilhado entre as implementações. Estão disponíveis as versões sequencial e MPI.

## Preparação no Windows

```powershell
C:\Python313\python.exe -m venv dados/.venv
./dados/.venv/Scripts/python.exe -m pip install -r dados/requirements.txt
./dados/.venv/Scripts/python.exe dados/buscar_cenas.py
./dados/.venv/Scripts/python.exe dados/preparar.py
```

O preparo baixa as bandas dos quatro tiles e gera p, m, g e xg. Use `--tamanhos p,m` para limitar os tamanhos. Os dados baixados e binários não são versionados. A seleção exige `s2:nodata_pixel_percentage < 5` e escolhe a cena de menor nuvem entre julho e setembro. Se não houver cena elegível, amplia a busca para junho a outubro e avisa; registre essa ampliação aqui. Caso 2018 esteja indisponível, usa o ano mais antigo disponível e avisa. Nesta seleção, não foi necessário ampliar o período nem substituir o ano.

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


## MPI e benchmarks

Com o MS-MPI instalado nos caminhos padrão do SDK e do runtime:

```powershell
./build.ps1 mpi            # ou ./build.ps1 todos
& 'C:/Program Files/Microsoft MPI/Bin/mpiexec.exe' -n 4 ./bin/mpi.exe dados/bin/p saidas/mpi/p_p4 --repeticoes 3
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/mpi/p_p4 --tolerancia 0 --tolerancia-mascara 0
./analise/benchmark.ps1 -Versao sequencial
./analise/benchmark.ps1 -Versao mpi -Tamanhos p,m,g,xg -Processos 1,2,4,8,16 -Repeticoes 10
```

O benchmark grava JSONL em `analise/resultados/` e usa `--sem-saida`.
Cada processo precisa receber pelo menos duas linhas, para a troca de halo.

## HIP (GPU AMD)

Com o HIP SDK 7.2 instalado em `C:\Program Files\AMD\ROCm\7.2`:

```powershell
./build.ps1 hip
./bin/hip.exe dados/bin/p saidas/hip/p --bloco 16x16 --memoria compartilhada --host pinned --repeticoes 3
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/hip/p --tolerancia 0
./analise/benchmark.ps1 -Versao hip
```

`--bloco` define as dimensões do bloco de threads (até 1024 threads); `--memoria`
aceita `global` ou `compartilhada` (tile com halo no gaussiano); `--host` aceita
`pageable` ou `pinned`. Se a alocação pinned falhar, a execução usa pageable e
registra a escolha efetiva no JSON. Compilado com `-ffp-contract=off`, o
resultado é bit a bit igual ao sequencial.
