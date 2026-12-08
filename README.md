# Amazônia Paralela

Detecção de desmatamento em Rondônia (região de Ariquemes) entre 2018 e 2024,
com imagens do satélite Sentinel-2. O mesmo cálculo foi implementado em três
versões, que produzem **exatamente o mesmo resultado**:

| Versão | Tecnologia | Onde roda |
|---|---|---|
| Sequencial | C11 (GCC) | 1 núcleo da CPU |
| MPI | C11 + Microsoft MPI (ou Open MPI) | vários processos na CPU |
| HIP | C++ + AMD HIP (equivalente ao CUDA para placas AMD) | GPU AMD Radeon RX 9070 XT |

Trabalho da disciplina de **Programação Paralela**, Curso de Ciência da
Computação, Unijuí. Autores: **Matheus Theis** e **Bernardo Belmonte**.

- Relatório: [relatorio/relatorio.pdf](relatorio/relatorio.pdf)
- Descrição detalhada do algoritmo: [docs/ESPECIFICACAO.md](docs/ESPECIFICACAO.md)

> **Por que HIP e não CUDA?** A máquina usada tem uma placa AMD, que não roda
> CUDA. O HIP tem o mesmo modelo de programação (kernels, blocos de threads,
> memória global e compartilhada, cópias entre CPU e GPU) e a mesma sintaxe,
> trocando o prefixo `cuda` por `hip`.

## Resultados

Média de 9 execuções por configuração (10 repetições, descartada a primeira).

| Recorte | Pixels | Sequencial | Melhor MPI | Melhor HIP | Área desmatada |
|---|---|---:|---:|---:|---:|
| p | 2048 × 2048 | 0,36 s | 0,074 s (8 proc., 4,9×) | 7,8 ms (47×) | 680 ha |
| m | 5490 × 5490 | 2,76 s | 0,42 s (16 proc., 6,6×) | 45 ms (61×) | 7.668 ha |
| g | 10980 × 10980 | 11,0 s | 1,75 s (16 proc., 6,3×) | 172 ms (64×) | 45.701 ha |
| xg | 20480 × 20480 | 39,6 s | 6,7 s (16 proc., 5,9×) | 1,03 s (39×) | 197.862 ha |

Máquina: AMD Ryzen 7 5700X3D (8 núcleos, 16 threads), 32 GB de RAM,
AMD Radeon RX 9070 XT 16 GB, Windows 11 Pro. As medições brutas estão em
[analise/resultados/](analise/resultados/).

---

## O que é preciso para cada parte

Os comandos abaixo são para **Windows (PowerShell)**, executados na pasta raiz
do repositório. Para Linux/macOS, veja a seção 8.

| Quero... | Preciso de | Seções |
|---|---|---|
| Só ver a aplicação de apresentação (mapa, gráficos, resultados) | Node.js 20+ | 1 |
| Compilar e rodar sequencial e MPI | Python 3.11+, GCC, Microsoft MPI | 2, 3, 4, 5 |
| Rodar também a versão HIP | AMD HIP SDK e uma placa AMD compatível | 3, 4 |
| Rodar as versões pela aplicação | tudo acima + Node.js | 6 |

Se o PowerShell bloquear os scripts `.ps1`, libere-os só nesta janela:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

## 1. Ver a aplicação de apresentação (sem compilar nada)

As imagens e os resultados já estão no repositório, então basta o
[Node.js](https://nodejs.org/) (versão 20 ou mais nova).

```powershell
git clone https://github.com/MatheusTheis/amazonia-paralela.git
cd amazonia-paralela
npm --prefix frontend install
npm --prefix frontend run dev
```

Abra http://localhost:5173 no navegador. Use as setas ← → do teclado (ou as
setas no canto inferior direito) para trocar de slide.

## 2. Baixar e preparar as imagens

As imagens não estão no repositório porque são grandes. Elas vêm do catálogo
público do Sentinel-2 na AWS (Earth Search), **sem login**; os links diretos
de cada arquivo estão na seção [Dataset](#dataset-imagens-usadas). É preciso
[Python](https://www.python.org/) 3.11 ou mais novo (testado com 3.13).

```powershell
python -m venv dados/.venv
./dados/.venv/Scripts/python.exe -m pip install -r dados/requirements.txt
./dados/.venv/Scripts/python.exe dados/preparar.py --tamanhos p,m,g
```

O comando `--tamanhos p,m,g` baixa só um tile do satélite (cerca de 870 MB) e
gera os recortes p, m e g em `dados/bin/` (1,2 GB). Para testar rápido, use
`--tamanhos p` (35 MB depois de pronto; o download é o mesmo).

O recorte **xg** junta quatro tiles: são **3,5 GB de download** e mais 3,2 GB
em disco, e a versão HIP precisa de uma placa com 16 GB. Para gerá-lo, rode o
script sem opções, que gera os quatro recortes:

```powershell
./dados/.venv/Scripts/python.exe dados/preparar.py
```

As fotos usadas (uma por tile e por ano, na estação seca, com menos de 0,01% de
nuvens) estão listadas em [dados/cenas.json](dados/cenas.json). O script
`dados/buscar_cenas.py` refaz essa escolha; não é preciso rodá-lo.

## 3. Compilar

Instale:

- **GCC** para Windows, por exemplo o [WinLibs](https://winlibs.com/)
  (MinGW-w64, UCRT). O `gcc` precisa estar no PATH.
- **Microsoft MPI**, o programa e o kit de desenvolvimento:

  ```powershell
  winget install Microsoft.msmpi
  winget install Microsoft.msmpisdk
  ```

- **Opcional, para a versão HIP:**
  [AMD HIP SDK 7.2 para Windows](https://www.amd.com/en/developer/resources/rocm-hub/hip-sdk.html)
  e uma placa AMD compatível. O `build.ps1` compila para a RX 9070 XT
  (`--offload-arch=gfx1201`); para outra placa, troque esse valor no arquivo.

Depois compile:

```powershell
./build.ps1 todos
```

Os executáveis ficam em `bin/`. Também dá para compilar uma versão por vez:
`./build.ps1 sequencial`, `./build.ps1 mpi` ou `./build.ps1 hip`. Com
`todos`, a versão HIP só é compilada se o HIP SDK estiver instalado.

Os caminhos de instalação esperados pelo `build.ps1` são os padrões:
`C:\Program Files (x86)\Microsoft SDKs\MPI` e `C:\Program Files\AMD\ROCm\7.2`.

## 4. Executar

As três versões aceitam os mesmos argumentos:

```
<programa> <pasta_de_entrada> <pasta_de_saida> [--repeticoes N] [--sem-saida]
```

Cada repetição imprime uma linha JSON com o tempo de cada fase e a área
desmatada. A pasta de saída recebe as imagens do resultado e o `resultado.json`.

```powershell
# Sequencial
./bin/sequencial.exe dados/bin/p saidas/sequencial/p --repeticoes 3

# MPI com 8 processos
& 'C:/Program Files/Microsoft MPI/Bin/mpiexec.exe' -n 8 ./bin/mpi.exe dados/bin/p saidas/mpi/p --repeticoes 3

# HIP: blocos de 16x16 threads, memória compartilhada, cópias com memória pinned
./bin/hip.exe dados/bin/p saidas/hip/p --bloco 16x16 --memoria compartilhada --host pinned --repeticoes 3
```

Opções só do HIP:

| Opção | Valores | O que muda |
|---|---|---|
| `--bloco LxA` | ex.: `8x8`, `16x16`, `32x8`, `32x32` (até 1024 threads) | tamanho do bloco de threads |
| `--memoria` | `global` ou `compartilhada` | onde o filtro gaussiano lê os vizinhos |
| `--host` | `pageable` ou `pinned` | tipo de memória do PC usado nas cópias |

`--sem-saida` não grava as imagens; serve para medir só o tempo.

## 5. Conferir que as versões dão o mesmo resultado

```powershell
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/mpi/p --tolerancia 0 --tolerancia-mascara 0
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/hip/p --tolerancia 0 --tolerancia-mascara 0
```

O verificador compara a diferença de NDVI, as bordas (Sobel), a máscara, o
histograma e a área. Com tolerância zero, MPI e HIP saem **bit a bit iguais**
ao sequencial: todo o cálculo por pixel está num único arquivo,
[comum/algoritmo.h](comum/algoritmo.h), usado pelas três versões, e tudo é
compilado com `-ffp-contract=off`.

## 6. Rodar as versões pela aplicação (opcional)

A aplicação tem um slide **Executar ao vivo**, que roda os programas de `bin/`
e mostra os tempos. Para isso, as seções 2 e 3 precisam estar feitas. Abra dois
terminais na raiz do repositório:

```powershell
# Terminal 1: servidor que executa os programas (porta 3001)
npm --prefix backend install
npm --prefix backend start
```

```powershell
# Terminal 2: aplicação (porta 5173)
npm --prefix frontend install
npm --prefix frontend run dev
```

Abra http://localhost:5173. Sem o servidor, a aplicação funciona normalmente
e mostra os resultados já medidos.

## 7. Refazer as medições (opcional)

Cada configuração roda 10 vezes. Feche programas pesados antes.

```powershell
./analise/benchmark.ps1 -Versao sequencial
./analise/benchmark.ps1 -Versao mpi -Processos 1,2,4,8,16
./analise/benchmark.ps1 -Versao hip -Blocos 8x8,16x16,32x8,32x32 -Memorias global,compartilhada -Hosts pageable,pinned
```

Use `-Tamanhos p,m,g` se não gerou o recorte xg. Os resultados vão para
`analise/resultados/`. Para atualizar gráficos, tabelas e a aplicação:

```powershell
./dados/.venv/Scripts/python.exe analise/graficos.py
./dados/.venv/Scripts/python.exe analise/tabelas.py
./dados/.venv/Scripts/python.exe analise/resumir_resultados.py
```

O PDF do relatório é gerado a partir de `relatorio/relatorio.md` com
`./dados/.venv/Scripts/python.exe relatorio/gerar_pdf.py` (usa o Microsoft Edge).

## 8. Linux e macOS

Sequencial e MPI também compilam com GCC/Clang e Open MPI. O HIP não roda no
macOS.

```bash
# macOS: xcode-select --install; brew install node open-mpi
# Ubuntu: sudo apt install build-essential openmpi-bin libopenmpi-dev nodejs npm python3-venv
chmod +x build.sh
./build.sh todos

python3 -m venv dados/.venv
dados/.venv/bin/python -m pip install -r dados/requirements.txt
dados/.venv/bin/python dados/preparar.py --tamanhos p,m,g

./bin/sequencial dados/bin/p saidas/sequencial/p --repeticoes 3
mpiexec -n 8 ./bin/mpi dados/bin/p saidas/mpi/p --repeticoes 3
```

## Organização do código

```
comum/       cálculo por pixel (algoritmo.h), leitura/gravação das imagens e saída JSON, usados pelas três versões
sequencial/  versão sequencial: um laço sobre todos os pixels
mpi/         versão MPI: imagem dividida em faixas de linhas, troca de halo, Scatterv/Gatherv/Reduce
gpu/         versão HIP: kernels (uma thread por pixel) e programa principal
dados/       download e preparo das imagens Sentinel-2 (Python)
analise/     verificação, benchmarks, resultados medidos, gráficos e tabelas
relatorio/   relatório (Markdown e PDF)
frontend/    aplicação de apresentação (React + MapLibre)
backend/     servidor que executa as versões pela aplicação (Node + Express)
docs/        especificação do algoritmo
build.ps1    compilação no Windows
build.sh     compilação no Linux/macOS
```

## Problemas comuns

- **`gcc` não é reconhecido:** o GCC não está no PATH. Abra um novo terminal
  depois de instalar, ou adicione a pasta `bin` do WinLibs ao PATH.
- **Erro com `mpi.h` ou `msmpi.lib`:** falta o kit de desenvolvimento
  (`Microsoft.msmpisdk`), não só o programa.
- **`mpiexec` não encontrado:** use o caminho completo,
  `C:/Program Files/Microsoft MPI/Bin/mpiexec.exe`.
- **`hipcc nao encontrado`:** o HIP SDK não está instalado. A versão HIP é
  opcional; sequencial e MPI funcionam sem ela.
- **Falta memória no xg:** o recorte xg usa mais de 20 GB de RAM no MPI com
  poucos processos e cerca de 10,5 GB na placa. Use os recortes p, m e g.

## Dataset (imagens usadas)

Imagens **Sentinel-2 nível L2A** (reflectância de superfície, 10 m por pixel),
da ESA/Copernicus, distribuídas gratuitamente na AWS pelo projeto
[Sentinel-2 Cloud-Optimized GeoTIFFs](https://registry.opendata.aws/sentinel-2-l2a-cogs/)
e catalogadas no [Earth Search](https://earth-search.aws.element84.com/v1)
(coleção `sentinel-2-l2a`). Não precisa de login.

Usamos 8 fotos (4 tiles × 2 anos) e de cada uma só duas bandas: **B04**
(vermelho) e **B08** (infravermelho próximo). Os links abaixo baixam cada
arquivo direto (GeoTIFF, 16 bits). O link da cena abre os metadados completos
(data, nuvens, coordenadas).

| Tile | Data | Cena | Vermelho | Infravermelho |
|---|---|---|---|---|
| 20LNQ | 20/07/2018 | [S2A_20LNQ_20180720_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_20LNQ_20180720_0_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NQ/2018/7/S2A_20LNQ_20180720_0_L2A/B04.tif) (215 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NQ/2018/7/S2A_20LNQ_20180720_0_L2A/B08.tif) (233 MB) |
| 20LNQ | 13/07/2024 | [S2B_20LNQ_20240713_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20LNQ_20240713_0_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NQ/2024/7/S2B_20LNQ_20240713_0_L2A/B04.tif) (214 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NQ/2024/7/S2B_20LNQ_20240713_0_L2A/B08.tif) (246 MB) |
| 20LMP | 08/09/2018 | [S2A_20LMP_20180908_1_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_20LMP_20180908_1_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MP/2018/9/S2A_20LMP_20180908_1_L2A/B04.tif) (212 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MP/2018/9/S2A_20LMP_20180908_1_L2A/B08.tif) (249 MB) |
| 20LMP | 18/07/2024 | [S2A_20LMP_20240718_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_20LMP_20240718_0_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MP/2024/7/S2A_20LMP_20240718_0_L2A/B04.tif) (219 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MP/2024/7/S2A_20LMP_20240718_0_L2A/B08.tif) (249 MB) |
| 20LNP | 20/07/2018 | [S2A_20LNP_20180720_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_20LNP_20180720_0_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NP/2018/7/S2A_20LNP_20180720_0_L2A/B04.tif) (223 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NP/2018/7/S2A_20LNP_20180720_0_L2A/B08.tif) (229 MB) |
| 20LNP | 13/07/2024 | [S2B_20LNP_20240713_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20LNP_20240713_0_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NP/2024/7/S2B_20LNP_20240713_0_L2A/B04.tif) (224 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/NP/2024/7/S2B_20LNP_20240713_0_L2A/B08.tif) (244 MB) |
| 20LMQ | 05/07/2018 | [S2B_20LMQ_20180705_1_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20LMQ_20180705_1_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MQ/2018/7/S2B_20LMQ_20180705_1_L2A/B04.tif) (213 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MQ/2018/7/S2B_20LMQ_20180705_1_L2A/B08.tif) (249 MB) |
| 20LMQ | 23/07/2024 | [S2B_20LMQ_20240723_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20LMQ_20240723_0_L2A) | [B04.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MQ/2024/7/S2B_20LMQ_20240723_0_L2A/B04.tif) (214 MB) | [B08.tif](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/20/L/MQ/2024/7/S2B_20LMQ_20240723_0_L2A/B08.tif) (245 MB) |

- Os recortes **p, m e g** usam só o tile **20LNQ** (as 2 primeiras linhas da
  tabela, 4 arquivos, cerca de 870 MB).
- O recorte **xg** usa os 4 tiles (16 arquivos, cerca de 3,5 GB).
- O script `dados/preparar.py` baixa esses mesmos arquivos para
  `dados/brutos/` e os converte para o formato lido pelos programas; não é
  preciso baixá-los à mão. A lista completa, com os metadados, está em
  [dados/cenas.json](dados/cenas.json).
- Para ver as fotos no navegador, use o
  [STAC Browser](https://radiantearth.github.io/stac-browser/#/external/earth-search.aws.element84.com/v1/collections/sentinel-2-l2a).
