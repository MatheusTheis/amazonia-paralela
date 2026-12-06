# Especificação — Amazônia Paralela

Contrato comum às três versões (sequencial, MPI, HIP). Toda versão
lê os mesmos arquivos, aplica exatamente o mesmo algoritmo e grava as mesmas
saídas, para que a verificação compare arquivo com arquivo.

## 1. Problema

Detectar desmatamento entre 2018 e 2024 numa região de Rondônia (Ariquemes,
padrão "espinha de peixe") com imagens Sentinel-2 L2A, bandas B04 (vermelho) e
B08 (infravermelho próximo), resolução de 10 m (cada pixel = 100 m² = 0,01 ha).

## 2. Dados

Fonte: catálogo STAC público `https://earth-search.aws.element84.com/v1`,
coleção `sentinel-2-l2a`, sem login. Tiles MGRS `20LMP`, `20LNP`, `20LMQ`,
`20LNQ` (todos em EPSG:32720). Uma cena por tile e por ano, na estação seca
(julho a setembro), com `s2:nodata_pixel_percentage` inferior a 5% e a menor
cobertura de nuvens entre as cenas elegíveis (alvo < 2%). Se nenhuma cena
passar no período, ampliar a busca para junho a outubro e registrar no README.
Metadados de nodata ou nuvem ausentes não qualificam a cena. Se 2018 não existir
na coleção, usar o ano mais antigo disponível e registrar no README.

### Normalização (feita no Python)

O C não conhece offsets do Sentinel-2. O Python lê `scale`/`offset` de
`raster:bands` e a propriedade `earthsearch:boa_offset_applied` da cena. Quando
ela é `true`, o COG já teve o BOA_ADD_OFFSET aplicado pelo Earth Search:
usa-se deslocamento zero. Caso contrário, usa-se o offset do asset.

```
deslocamento = 0 se earthsearch:boa_offset_applied == true, senão offset
DN_norm = clip(round(DN + deslocamento/scale), 0, 65535)
DN == 0 (nodata) continua 0; reflectância = DN_norm * 1e-4
```

A regra evita aplicar o offset duas vezes. Em uma janela 1000×1000 do 20LNQ,
B04 de 2018 apresentou p5/p50 de 197/800 e B04 de 2024, 226/965; as medianas
de B08 foram 2480 e 2586, respectivamente. A proximidade dos valores brutos
confirma a necessidade de respeitar a indicação de harmonização do catálogo.

### Tamanhos de entrada

| Nome   | Pixels         | Origem                                         |
|--------|----------------|------------------------------------------------|
| `p`    | 2048 × 2048    | recorte central da área de estudo              |
| `m`    | 5490 × 5490    | recorte maior, mesma região                    |
| `g`    | 10980 × 10980  | tile inteiro (`20LNQ`)                         |
| `xg`   | 20480 × 20480  | mosaico dos 4 tiles (`rasterio.merge`), recortado |

Os quatro arquivos de entrada de um tamanho (2018 e 2024) precisam estar **alinhados no
mesmo grid** (mesma transformada e mesma extensão).

### Formato binário `.bin` (little-endian)

```
offset  tipo      campo
0       char[4]   "APB1"
4       uint32    largura
8       uint32    altura
12      uint32    tipo: 1 = uint16, 2 = float32, 3 = uint8
16      ...       pixels, linha a linha (row-major)
```

Entradas: `dados/bin/<tam>/b04_2018.bin`, `b08_2018.bin`, `b04_2024.bin`,
`b08_2024.bin` (uint16). O Python também grava `dados/bin/<tam>/info.json`
(ids das cenas, datas, nuvem, transformada, EPSG) e `previa_2024.png`.

## 3. Algoritmo (idêntico nas três versões)

Tudo em `float` (32 bits). Bordas da imagem: **clamp-to-edge** (repete o
pixel da borda).

1. **NDVI** por ano: `r = B04*1e-4`, `n = B08*1e-4`.
   Se `B04 == 0 || B08 == 0` → pixel inválido, `ndvi = 0`.
   Senão `ndvi = (n - r) / (n + r + 1e-6f)`.
2. **Gaussiano 5×5** sobre o NDVI de cada ano, pesos inteiros / 273:
   ```
   1  4  7  4  1
   4 16 26 16  4
   7 26 41 26  7
   4 16 26 16  4
   1  4  7  4  1
   ```
   Soma na ordem linha a linha (dy = -2..2, dx = -2..2), depois divide por 273.
3. **ΔNDVI** = `g2024 - g2018`.
4. **Sobel** sobre `g2024`: `gx`, `gy` com os núcleos clássicos 3×3,
   `sobel = sqrtf(gx*gx + gy*gy)`.
5. **Máscara de desmatamento** (uint8 0/1):
   `valido && g2018 >= 0.6f && g2024 < 0.4f && delta <= -0.2f`,
   onde `valido` = pixel válido nos dois anos.
6. **Histograma** de `g2024`, 256 faixas em [-1, 1]:
   `bin = (int)((v + 1.0f) * 128.0f)`, limitado a 0..255, só pixels válidos.
7. **Área desmatada** = `pixels_desmatados * 0.01` ha.

As funções por pixel (NDVI, gaussiano, Sobel, classificação, faixa do
histograma) ficam em `comum/algoritmo.h`, marcadas com a macro `HD`
(`__host__ __device__` quando compilado pelo hipcc, vazia no gcc), para que
todas as versões usem literalmente o mesmo código de cálculo.

## 4. Saídas

`saidas/<versao>/<tam>/`:

- `delta.bin` (float32), `sobel.bin` (float32), `mascara.bin` (uint8)
- `resultado.json`: `{"pixels_desmatados", "area_ha", "pixels_validos", "histograma":[256]}`

`<versao>` ∈ `sequencial`, `mpi`, `hip`.

## 5. Linha de comando (todas as versões)

```
<programa> <dir_entrada> <dir_saida> [--repeticoes N] [--sem-saida] [opções da versão]
```

- Lê as entradas uma vez; executa o cálculo N vezes (padrão 1); grava as
  saídas uma vez (não grava com `--sem-saida`).
- Imprime **uma linha JSON por repetição** no stdout:

```json
{"versao":"sequencial","tamanho":"p","largura":2048,"altura":2048,
 "repeticao":1,"processos":1,"bloco":null,
 "tempos":{"leitura":0.12,"calculo":0.85,"total":0.97},
 "pixels_desmatados":12345,"area_ha":123.45}
```

- `tempos` sempre em segundos. Cada versão acrescenta suas fases:
  - MPI: `distribuicao`, `halo`, `computacao`, `reducao`, `coleta`, `calculo` (opção `-n` via `mpiexec`)
  - HIP: `h2d`, `k_ndvi`, `k_gauss`, `k_delta_sobel_mascara`, `k_histograma`,
    `kernels`, `d2h` (opções `--bloco 16x16`, `--memoria global|compartilhada`,
    `--host pageable|pinned`)
- No HIP, `calculo` vai do início de `h2d` ao fim de `d2h`, incluindo as
  cópias. `kernels` é a soma dos tempos dos quatro kernels, e `total` é
  `leitura + calculo`. O JSON informa `memoria`, `host` efetivamente utilizado
  e o nome da `gpu`.
- No MPI, uma barreira precede cada repetição. `calculo` mede no rank 0 o tempo
  desde o início da distribuição até o fim da coleta. `distribuicao`, `halo`,
  `reducao` e `coleta` são tempos acumulados no rank 0; `computacao` é o máximo
  entre os ranks do tempo acumulado de cálculo puro. As fases podem incluir
  espera por outros ranks e a soma não necessariamente equivale a `calculo`.
  `total` é `leitura + calculo` e `processos` ? o tamanho do comunicador.
- `leitura` (disco) não entra em `calculo`; o speedup usa `calculo` e também
  é reportado com `total`.

## 6. Verificação

`analise/verificar.py <dir_referencia> <dir_teste>`: compara com a saída
sequencial. Critérios:

- `delta.bin`, `sobel.bin`: erro absoluto máximo e médio (esperado 0 no MPI;
  ≤ 1e-4 na GPU por causa de FMA).
- `mascara.bin`: número de pixels diferentes (esperado 0; GPU pode diferir em
  pixels exatamente no limiar — reportar a porcentagem).
- `resultado.json`: histograma e área.

## 7. Metodologia de tempo

10 repetições por configuração, descarta a primeira (aquecimento), média e
desvio padrão das 9 restantes. Resultados brutos em `analise/resultados/*.jsonl`.
