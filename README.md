# Amazônia Paralela

Detecção de desmatamento em Rondônia (região de Ariquemes) entre 2018 e 2024
com imagens do satélite Sentinel-2, implementada em três versões que produzem
**exatamente o mesmo resultado**:

| Versão | Tecnologia | Onde roda |
|---|---|---|
| Sequencial | C (GCC) | 1 núcleo da CPU |
| MPI | C + Microsoft MPI | vários processos na CPU (memória distribuída) |
| HIP | C++ + AMD HIP | GPU AMD Radeon RX 9070 XT |

Trabalho da disciplina de Programação Paralela, de Matheus Theis e Bernardo
Belmonte. O algoritmo (NDVI, filtro gaussiano 5×5, ΔNDVI, Sobel, máscara de
desmatamento e histograma) está descrito em [docs/ESPECIFICACAO.md](docs/ESPECIFICACAO.md).

## Resultados em uma tabela

Média de 9 execuções (10 repetições, descartada a primeira).

| Recorte | Pixels | Sequencial | Melhor MPI | Melhor HIP | Área desmatada |
|---|---|---:|---:|---:|---:|
| p | 2048² | 0,36 s | 0,074 s (8 proc., 4,9×) | 7,8 ms (47×) | 680 ha |
| m | 5490² | 2,76 s | 0,42 s (16 proc., 6,6×) | 45 ms (61×) | 7.668 ha |
| g | 10980² | 11,0 s | 1,75 s (16 proc., 6,3×) | 172 ms (64×) | 45.701 ha |
| xg | 20480² | 39,6 s | 6,7 s (16 proc., 5,9×) | 1,03 s (39×) | 197.862 ha |

Hardware: AMD Ryzen 7 5700X3D (8 núcleos / 16 threads), 32 GB DDR4-3200,
AMD Radeon RX 9070 XT 16 GB (gfx1201), Windows 11 Pro.

---

## 1. Ver a aplicação de apresentação (o jeito mais rápido)

A aplicação web mostra o mapa antes/depois, o pipeline, os gráficos de
desempenho e permite executar as versões ao vivo. As imagens e os resultados
já estão no repositório, então **só para ver o mapa e os gráficos basta o
Node.js** — não precisa baixar dados nem compilar nada.

Requisito: [Node.js 20+](https://nodejs.org/).

```powershell
git clone https://github.com/MatheusTheis/amazonia-paralela.git
cd amazonia-paralela
npm --prefix frontend install
npm --prefix frontend run dev
```

Abra http://localhost:5173 (F11 para tela cheia). Funciona sem internet.

Para usar também a seção **Executar ao vivo**, rode o backend num segundo
terminal (ele executa os programas de `bin/`, então os dados precisam estar
preparados e as versões compiladas — ver as seções 2 e 3):

```powershell
npm --prefix backend install
npm --prefix backend start
```

O roteiro sugerido de apresentação está em
[frontend/README-visual.md](frontend/README-visual.md).

## Rodar no macOS (apresentação)

Instale as ferramentas do Xcode com `xcode-select --install` e o
[Homebrew](https://brew.sh/). Depois, na raiz do projeto:

```bash
brew install node open-mpi
chmod +x build.sh
./build.sh todos
```

Copie deste PC as pastas `dados/bin/p`, `dados/bin/m` e `dados/bin/g` por
pendrive ou nuvem para `dados/bin/` no Mac (aproximadamente 35 MB, 233 MB e
923 MB, respectivamente). Como alternativa, gere os dados com Python pela
seção 2, usando `dados/.venv/bin/python` no macOS.

Em terminais separados, inicie backend e frontend:

```bash
npm --prefix backend install
npm --prefix backend start
# Em outro terminal:
npm --prefix frontend install
npm --prefix frontend run dev
```

Abra o endereço mostrado pelo Vite. HIP não roda no Mac; a referência fixa
mostra os números da Radeon RX 9070 XT do PC de desenvolvimento.

## 2. Preparar os dados

Requisito: Python 3.11+ (testado com 3.13). Os dados vêm do catálogo público
do Sentinel-2 na AWS (Earth Search), sem login. O download tem ~2,6 GB e os
binários gerados ~4,3 GB; nada disso é versionado.

```powershell
python -m venv dados/.venv
./dados/.venv/Scripts/python.exe -m pip install -r dados/requirements.txt
./dados/.venv/Scripts/python.exe dados/buscar_cenas.py
./dados/.venv/Scripts/python.exe dados/preparar.py
```

`buscar_cenas.py` escolhe, para cada um dos 4 tiles (20LMP, 20LNP, 20LMQ,
20LNQ) e cada ano, a cena de julho a setembro com menos nuvem entre as que
têm menos de 5% de pixels sem dados; as cenas escolhidas ficam em
[dados/cenas.json](dados/cenas.json). `preparar.py` gera os recortes p, m, g
(tile 20LNQ) e xg (mosaico dos 4 tiles) em `dados/bin/`. Use
`--tamanhos p,m` para gerar só alguns.

**Normalização:** quando a cena informa `earthsearch:boa_offset_applied=true`,
o Earth Search já descontou o offset de reflectância, e o preparo não o aplica
de novo. (Nos COGs do tile 20LNQ, a mediana do vermelho foi 800 em 2018 e 965
em 2024, e a do infravermelho 2480 e 2586: os valores de 2024 já estão
harmonizados com os de 2018.)

## 3. Compilar e executar

Requisitos:

- **GCC** (MinGW-w64 / WinLibs no Windows) — sequencial e MPI;
- **Microsoft MPI** — runtime e SDK (`winget install Microsoft.msmpi` e
  `winget install Microsoft.msmpisdk`);
- **AMD HIP SDK 7.2** para Windows — versão HIP (GPU AMD RDNA; o código usa
  `--offload-arch=gfx1201`, ajuste em `build.ps1` para outra placa).

```powershell
./build.ps1 todos        # ou: ./build.ps1 sequencial | mpi | hip
```

Todas as versões têm os mesmos argumentos:
`<programa> <pasta_entrada> <pasta_saida> [--repeticoes N] [--sem-saida]`,
e imprimem uma linha JSON por repetição com os tempos de cada fase.

```powershell
# Sequencial
./bin/sequencial.exe dados/bin/p saidas/sequencial/p --repeticoes 3

# MPI com 8 processos
& 'C:/Program Files/Microsoft MPI/Bin/mpiexec.exe' -n 8 ./bin/mpi.exe dados/bin/p saidas/mpi/p_p8 --repeticoes 3

# HIP: bloco 16x16, gaussiano com memória compartilhada, cópias com memória pinned
./bin/hip.exe dados/bin/p saidas/hip/p --bloco 16x16 --memoria compartilhada --host pinned --repeticoes 3
```

Opções do HIP: `--bloco LxA` (até 1024 threads), `--memoria global|compartilhada`,
`--host pageable|pinned`.

## 4. Verificar que as versões dão o mesmo resultado

```powershell
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/mpi/p_p8 --tolerancia 0 --tolerancia-mascara 0
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/p saidas/hip/p --tolerancia 0 --tolerancia-mascara 0
```

O verificador compara ΔNDVI, Sobel, máscara, histograma e área. MPI e HIP dão
resultado **bit a bit igual** ao sequencial (o HIP é compilado com
`-ffp-contract=off` para não usar FMA).

## 5. Reproduzir os benchmarks

Feche programas pesados antes; cada configuração roda 10 vezes.

```powershell
./analise/benchmark.ps1 -Versao sequencial
./analise/benchmark.ps1 -Versao mpi -Processos 1,2,4,8,16
./analise/benchmark.ps1 -Versao hip -Blocos 8x8,16x16,32x8,32x32 -Memorias global,compartilhada -Hosts pageable,pinned
```

Os resultados brutos (JSONL) ficam em [analise/resultados/](analise/resultados/).
Para atualizar a aplicação com novos resultados e imagens:

```powershell
./dados/.venv/Scripts/python.exe analise/resumir_resultados.py
./dados/.venv/Scripts/python.exe analise/exportar_visual.py
```

## Estrutura

```
dados/       busca e preparo das imagens Sentinel-2 (Python)
comum/       leitura/gravação dos binários e o cálculo por pixel (algoritmo.h), usado por todas as versões
sequencial/  versão sequencial (C)
mpi/         versão MPI: faixas de linhas, troca de halo, Scatterv/Gatherv/Reduce
gpu/         versão HIP: kernels e programa principal
analise/     verificação, benchmarks, resultados e scripts do visual
frontend/    aplicação de apresentação (React + MapLibre + gráficos SVG)
backend/     servidor que executa as versões e envia os tempos ao vivo (Node + Express)
relatorio/   relatório em PDF
docs/        especificação do algoritmo
```

## Fonte dos dados

Imagens Sentinel-2 L2A (ESA / Copernicus), obtidas pelo catálogo STAC público
Earth Search (Element 84) em https://earth-search.aws.element84.com/v1,
coleção `sentinel-2-l2a`.
