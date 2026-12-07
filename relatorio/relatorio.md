---
titulo: Amazônia Paralela
subtitulo: Detecção de desmatamento em imagens Sentinel-2 com MPI e GPU (HIP) — avaliação de desempenho
disciplina: Programação Paralela
autor: Matheus Theis e Bernardo Belmonte
data: Dezembro de 2026
---

# Introdução

Este trabalho implementa a mesma detecção de desmatamento em três versões — sequencial, MPI (memória distribuída) e GPU — e mede o ganho de desempenho das versões paralelas em relação à sequencial. O problema foi escolhido por ter carga computacional real e dados reais: imagens do satélite Sentinel-2 de uma região de Rondônia em 2018 e 2024, com até 419 milhões de pixels por imagem.

A versão de GPU foi escrita em **HIP**, a interface da AMD equivalente ao CUDA, porque a máquina usada tem uma placa AMD Radeon RX 9070 XT, que não executa CUDA. O modelo de programação é o mesmo do CUDA (kernels, grade de blocos de threads, memória global e compartilhada, cópias explícitas entre CPU e GPU), e todas as análises pedidas para CUDA — configurações de blocos e threads e tempo gasto com cópias — foram feitas com ela.

O código, os resultados brutos e uma aplicação de apresentação estão em <https://github.com/MatheusTheis/amazonia-paralela>.

# Problema e dados

## Área de estudo e imagens

A região é Ariquemes (RO), conhecida pelo desmatamento em "espinha de peixe" ao longo de estradas vicinais. Foram usadas imagens **Sentinel-2 L2A** (reflectância de superfície, 10 m por pixel, logo cada pixel corresponde a 0,01 ha), bandas B04 (vermelho) e B08 (infravermelho próximo), obtidas do catálogo STAC público Earth Search (`https://earth-search.aws.element84.com/v1`, coleção `sentinel-2-l2a`).

Para cada um dos quatro tiles MGRS da região (20LMP, 20LNP, 20LMQ, 20LNQ) e cada ano, foi escolhida a cena da estação seca (julho a setembro) com menor cobertura de nuvens entre as que têm menos de 5% de pixels sem dados. As oito cenas têm menos de 0,01% de nuvens. Os IDs estão em `dados/cenas.json`.

Um cuidado de pré-processamento foi necessário: a partir de 2022 a ESA passou a somar um deslocamento de 1000 aos valores das imagens, e o catálogo informa esse deslocamento nos metadados. Porém, nas cenas marcadas com `boa_offset_applied = true`, o próprio Earth Search já o havia removido. Aplicá-lo de novo zerava cerca de 60% dos pixels de 2024. A verificação foi empírica: em florestas, o vermelho tem mediana parecida nos dois anos (800 e 965), o que mostra que as imagens já estavam harmonizadas.

## Tamanhos de entrada

Foram gerados quatro recortes alinhados no mesmo grade para os dois anos:

| Recorte | Pixels | Área | Origem |
| :--- | ---: | ---: | :--- |
| p | 2048 × 2048 (4,2 M) | 419 km² | recorte central do tile 20LNQ |
| m | 5490 × 5490 (30,1 M) | 3.014 km² | recorte maior do mesmo tile |
| g | 10980 × 10980 (120,6 M) | 12.056 km² | tile 20LNQ inteiro |
| xg | 20480 × 20480 (419,4 M) | 41.943 km² | mosaico dos 4 tiles |

Cada recorte é gravado num binário simples (cabeçalho de 16 bytes com largura, altura e tipo, seguido dos pixels `uint16`), lido pelos programas em C com um único `fread`. O download soma cerca de 2,6 GB e os binários 4,3 GB; por isso os dados não estão no repositório, mas o script que os obtém está.

## Algoritmo

As três versões executam exatamente as mesmas etapas, todas em `float` de 32 bits, com bordas tratadas por repetição do pixel da borda (*clamp-to-edge*):

1. **NDVI** de cada ano: NDVI = (NIR − Vermelho) / (NIR + Vermelho). Vale perto de 0,8 em floresta e de 0,2–0,4 em pasto.
2. **Filtro gaussiano 5×5** sobre o NDVI de cada ano, para reduzir ruído — a etapa mais pesada (25 leituras por pixel, duas imagens).
3. **ΔNDVI** = NDVI suavizado de 2024 − de 2018.
4. **Sobel** sobre o NDVI suavizado de 2024 (bordas das áreas abertas).
5. **Máscara de desmatamento**: pixel válido com NDVI ≥ 0,6 em 2018, < 0,4 em 2024 e queda de pelo menos 0,2.
6. **Histograma** do NDVI de 2024 (256 faixas) e **área desmatada** = pixels marcados × 0,01 ha.

O cálculo de cada pixel (NDVI, gaussiano, Sobel, classificação, faixa do histograma) está num único arquivo, `comum/algoritmo.h`, usado literalmente pelas três versões (na GPU, as funções são marcadas como `__host__ __device__`). Assim, a diferença entre as versões é só a forma de dividir o trabalho.

![Etapas do processamento num recorte de 512 × 512 pixels: NDVI de 2018 e 2024, NDVI suavizado, ΔNDVI, Sobel e máscara de desmatamento (vermelho).](figuras/fig_pipeline.png)

O resultado no recorte m está na Figura 2: as manchas vermelhas são lotes que eram floresta em 2018 e viraram pasto ou lavoura até 2024. No mosaico xg a área detectada foi de **197.862 ha** (cerca de 277 mil campos de futebol).

![Máscara de desmatamento 2018–2024 (vermelho) sobre a imagem de 2024, recorte m (5490 × 5490 pixels).](figuras/fig_mapa.png)

# Estratégias de paralelização

## Sequencial

Quatro laços sobre a imagem, um por grupo de etapas (NDVI; gaussiano; ΔNDVI, Sobel e máscara; histograma e contagem). Os buffers intermediários são alocados uma vez, fora do trecho cronometrado. Compilado com GCC 16.2, `-O2`, sem `-ffast-math`.

## MPI — decomposição por faixas de linhas

A imagem é dividida em faixas horizontais contíguas, uma por processo (o resto da divisão vai para os primeiros processos):

1. O processo 0 lê as quatro bandas e as distribui com `MPI_Scatterv`.
2. Cada processo calcula o NDVI da sua faixa.
3. **Troca de halo:** o gaussiano 5×5 de um pixel na fronteira precisa de 2 linhas da faixa vizinha. Cada processo troca 2 linhas de NDVI com o vizinho de cima e o de baixo (`MPI_Sendrecv`). Depois do gaussiano, uma nova troca de 1 linha alimenta o Sobel 3×3. Nas bordas da imagem, o primeiro e o último processo repetem a própria linha extrema, o que reproduz exatamente o *clamp-to-edge* do sequencial.
4. Histograma e contagens locais são somados no processo 0 com `MPI_Reduce`.
5. As faixas de ΔNDVI, Sobel e máscara voltam ao processo 0 com `MPI_Gatherv`.

O tempo paralelo (Tp) vai do início da distribuição ao fim da coleta, ou seja, inclui toda a comunicação. As fases são medidas separadamente com `MPI_Wtime` (a computação é o máximo entre os processos). Foi usado o Microsoft MPI 10.1, com todos os processos na mesma máquina.

## GPU (HIP) — grade 2D de blocos de threads

Cada etapa é um kernel com uma thread por pixel, numa grade 2D de blocos:

- `k_ndvi`: NDVI dos dois anos;
- `k_gauss`: gaussiano lendo direto da memória global, **ou** `k_gauss_compartilhada`: cada bloco carrega na memória compartilhada o seu pedaço da imagem mais 2 pixels de halo em volta e aplica o filtro sobre esse *tile* (cada pixel é lido por até 25 threads; na memória compartilhada essa releitura sai do chip);
- `k_delta_sobel_mascara`: ΔNDVI, Sobel e máscara;
- `k_histograma`: histograma por bloco em memória compartilhada (com `atomicAdd` local) e depois somado ao global, o que reduz a disputa entre threads nos contadores globais.

O tempo de cálculo inclui a cópia das entradas para a GPU (H2D), os kernels e a cópia das saídas de volta (D2H), medidos com eventos HIP. Foram variados: tamanho do bloco (8×8, 16×16, 32×8, 32×32), memória do gaussiano (global ou compartilhada) e memória do lado da CPU (*pageable* comum ou *pinned*, alocada com `hipHostMalloc`, que permite cópia direta por DMA). Para o recorte xg caber nos 16 GB da placa, os buffers de NDVI são reaproveitados para ΔNDVI e Sobel depois do gaussiano. Compilado com HIP SDK 7.2 (`hipcc -O2 --offload-arch=gfx1201 -ffp-contract=off`).

# Metodologia

**Hardware e software.** CPU AMD Ryzen 7 5700X3D (8 núcleos, 16 threads, 96 MB de cache L3), 32 GB de RAM DDR4-3200; GPU AMD Radeon RX 9070 XT (arquitetura RDNA 4, gfx1201, 16 GB, *wavefront* de 32 threads, até 1024 threads por bloco); Windows 11 Pro; GCC 16.2 (MinGW-w64), Microsoft MPI 10.1, AMD HIP SDK 7.2.

**Medições.** Cada configuração foi executada 10 vezes no mesmo processo; a primeira repetição foi descartada (aquecimento de caches, páginas de memória e inicialização da GPU) e é reportada a média ± desvio padrão das outras 9. A leitura dos arquivos do disco fica fora do tempo de cálculo nas três versões. Speedup S = Ts / Tp, com Ts sendo a média do sequencial no mesmo recorte; eficiência E = S / p no MPI. Os testes foram feitos com a máquina sem outras tarefas pesadas. Ao todo: 4 recortes × (1 sequencial + 5 configurações MPI + 16 configurações HIP) × 10 repetições.

**Verificação.** O script `analise/verificar.py` compara as saídas de cada versão com as do sequencial: erro absoluto máximo em ΔNDVI e Sobel, pixels diferentes na máscara, histograma e área. **MPI (com 1, 2, 3, 4, 8 e 16 processos) e HIP (todas as configurações testadas, nos quatro recortes) deram resultado bit a bit idêntico ao sequencial: erro máximo 0, nenhum pixel diferente.** No HIP isso exigiu desligar a contração em FMA (`-ffp-contract=off`), que de outra forma muda o arredondamento de algumas somas.

# Resultados

## Versão sequencial

{{tabela:tab_sequencial}}

O tempo cresce de forma praticamente linear com o número de pixels (≈ 87–94 ns por pixel), como esperado para um algoritmo de custo constante por pixel.

## MPI

{{tabela:tab_mpi}}

![Speedup da versão MPI por número de processos. A faixa sombreada marca os processos além dos 8 núcleos físicos (threads SMT). A curva pontilhada é a Lei de Amdahl ajustada aos pontos do recorte g até 8 processos.](figuras/fig_speedup_mpi.svg)

![Eficiência da versão MPI por número de processos.](figuras/fig_eficiencia_mpi.svg)

{{tabela:tab_mpi_fases}}

![Composição do tempo MPI no recorte g: computação e comunicação (distribuição, halo, redução e coleta), como fração da soma das fases.](figuras/fig_composicao_mpi.svg)

## GPU (HIP)

{{tabela:tab_hip_config}}

![Tempo dos kernels (ms) por tamanho de bloco e tipo de memória, recortes m e g.](figuras/fig_hip_blocos.svg)

{{tabela:tab_hip_melhor}}

![À esquerda, divisão do tempo da GPU entre cópia para a GPU (H2D), kernels e cópia de volta (D2H), na melhor configuração de cada recorte. À direita, tempo total com memória pageable e pinned (bloco 16×16, memória global).](figuras/fig_hip_copias.svg)

## Comparação geral

{{tabela:tab_comparacao}}

![Tempo de cálculo por recorte (escala log-log) para o sequencial, a melhor configuração MPI e a melhor configuração HIP.](figuras/fig_tempos.svg)

# Discussão

## Onde o ganho foi maior

A GPU foi a vencedora em todos os recortes, com speedup entre **39× e 64×**; o maior ganho foi no recorte g (11,0 s → 0,172 s). O MPI chegou a **4,9×–6,6×** com no máximo 16 processos numa CPU de 8 núcleos. O problema é muito adequado à GPU: cada pixel é independente, o acesso à memória é regular e há centenas de milhões de pixels para ocupar milhares de threads.

No MPI, o melhor speedup foi no recorte m (6,63× com 16 processos). No p a imagem é pequena demais para compensar a comunicação, e no xg o volume de dados que o processo 0 precisa distribuir e coletar pesa mais (ver abaixo).

## Gargalos do MPI

**Núcleos físicos.** Até 8 processos o speedup cresce de forma consistente (≈ 5× com 8). De 8 para 16 o ganho é pequeno (de 5,1× para 6,3× no g) ou negativo (no p, de 4,9× para 3,9×): o processador tem 8 núcleos físicos, e os processos 9 a 16 rodam em threads SMT que dividem as unidades de execução e as caches do mesmo núcleo.

**Comunicação.** As fases de comunicação não diminuem com mais processos — pelo contrário, crescem. No recorte g elas passam de cerca de 1% do tempo com 1 processo para 9% com 4, 14% com 8 e 35% com 16. A distribuição e a coleta saem de um único processo (o 0), que copia toda a imagem para os demais e depois a recebe de volta. Essa é a parte que não se paraleliza.

**Largura de banda de memória.** Mesmo a computação pura não escala perfeitamente: no g, ela cai de 9,99 s (1 processo) para 1,87 s com 8 — 5,4× e não 8×. O algoritmo lê e escreve muito mais dados do que calcula (o gaussiano faz 25 leituras e uma multiplicação-adição por vizinho), e os 8 núcleos dividem o mesmo barramento de memória. Além disso, com todos os núcleos ativos o processador reduz a frequência de *boost*.

**Memória do processo 0 no xg.** Com 1 processo, o MPI no xg é 12% mais lento que o sequencial e tem desvio alto (± 8,6 s): o processo 0 guarda a imagem completa e também a cópia da própria faixa e todos os buffers intermediários (mais de 20 GB ao todo, de 32 GB de RAM), e só a distribuição e a coleta levam 3,4 s. Nos recortes m e g, ao contrário, o MPI com 1 processo ficou cerca de 10% mais rápido que o sequencial; a diferença vem da organização dos laços e dos buffers (o MPI trabalha sobre buffers com linhas de halo), e não de paralelismo.

## Gargalos da GPU

**Cópias entre CPU e GPU.** É o principal resultado da parte de GPU. Os kernels levam poucos milissegundos (22 ms no recorte g), mas as cópias levam 150 ms: **83% a 87% do tempo** nos recortes p, m e g. A taxa medida foi de ≈ 13,7 GB/s nos dois sentidos (por exemplo, 964 MB das quatro bandas do g em 70,7 ms), abaixo do teórico do barramento PCIe. Para este problema, que faz pouco cálculo por byte transferido, mover os dados custa mais do que processá-los.

**Memória pinned.** Usar `hipHostMalloc` reduziu o tempo total em 14–18% nos recortes p, m e g e em 8% no xg (no g, de 200,7 ms para 171,8 ms com 16×16 global). O ganho veio quase todo da cópia de volta (D2H: de ≈ 105 para ≈ 79 ms), que com memória comum passa por um buffer intermediário do driver.

**Tamanho do bloco e memória compartilhada.** As diferenças entre 8×8, 16×16 e 32×8 ficaram dentro de ≈ 10% no tempo dos kernels, e a versão com memória compartilhada **não foi mais rápida** que a de memória global (no g: 22,0 ms global contra 26,9 ms compartilhada, com 16×16 pinned). As GPUs RDNA 4 têm caches L1/L2 e *Infinity Cache* grandes, que já aproveitam a releitura dos 25 vizinhos do gaussiano; a carga explícita do tile só acrescenta trabalho e uma barreira (`__syncthreads`). O bloco 32×32 (1024 threads) foi o pior (34–50 ms de kernels no g): blocos tão grandes reduzem quantos blocos cabem ao mesmo tempo em cada unidade e, na versão compartilhada, aumentam o tile.

**Capacidade de memória da GPU no xg.** No xg o tempo dos kernels sobe para 507 ms — 23× o do g para 3,5× mais pixels — e a fração de cópia cai para 50% não porque as cópias melhoraram, mas porque os kernels pioraram. Os buffers do xg somam ≈ 10,5 GB, e o Windows também usa parte dos 16 GB da placa. A hipótese mais provável é que o driver passe a mover páginas entre a memória da GPU e a RAM (*oversubscription*), tornando a capacidade de memória da GPU um novo gargalo. Processar o xg em blocos de linhas, com cópias sobrepostas ao cálculo em *streams*, resolveria isso.

## Relação com a Lei de Amdahl

A Lei de Amdahl diz que, se uma fração f do tempo não se paraleliza, o speedup com p processadores é S(p) = 1 / (f + (1 − f)/p) e nunca passa de 1/f.

{{tabela:tab_amdahl}}

Ajustando a curva aos pontos medidos até 8 processos, a fração serial efetiva do MPI fica entre **6% e 9%**, o que limitaria o speedup a 11–16× mesmo com infinitos processadores. Neste código quase não há trecho sequencial explícito — a "fração serial" é a distribuição e coleta feitas pelo processo 0, as trocas de halo e o limite de largura de banda de memória, que não melhoram com mais processos. Acima de 8 processos os pontos medidos ficam abaixo da curva de Amdahl, porque os núcleos SMT não acrescentam capacidade proporcional e a comunicação cresce com p (a lei supõe uma parte serial fixa).

Na GPU, a Lei de Amdahl aparece de forma ainda mais clara: as cópias funcionam como a parte não acelerada. No recorte g, mesmo que os kernels levassem tempo zero, o tempo nunca cairia abaixo dos 150 ms das cópias, e o speedup ficaria limitado a 11,0 s / 0,150 s ≈ **73×**. O medido foi 64×, ou seja, já perto do teto. Acelerar mais os kernels (por exemplo, otimizando a memória compartilhada) praticamente não mudaria o resultado; o que mudaria seria reduzir ou esconder as cópias — manter os dados na GPU entre etapas de um pipeline maior, ou sobrepor cópia e cálculo por blocos de linhas.

## Limitações

A classificação usa limiares fixos de NDVI e não foi validada contra o mapeamento oficial (PRODES/INPE); a área detectada deve ser lida como estimativa do método, não como número oficial. Todos os processos MPI rodaram numa única máquina, então a comunicação é por memória compartilhada do sistema operacional; num cluster com rede, o custo de comunicação seria maior. As medições de GPU dependem do driver e do Windows (modelo WDDM), que podem acrescentar latência às cópias.

# Conclusão

As três versões produzem resultado idêntico, bit a bit, e as duas versões paralelas aceleram significativamente o processamento: o MPI chegou a 6,6× numa CPU de 8 núcleos, e a GPU a 64×. Os dois casos mostram a Lei de Amdahl na prática. No MPI, o ganho é limitado pelos núcleos físicos, pela comunicação centralizada no processo 0 e pela largura de banda de memória. Na GPU, o cálculo ficou tão rápido que **mover os dados entre CPU e GPU passou a ser 83–87% do tempo** — e, no maior recorte, a própria capacidade de memória da placa virou o gargalo.

# Como compilar e executar

As instruções completas estão no `README.md` do repositório. Resumo (Windows, PowerShell):

```
# dados (Python 3.11+)
python -m venv dados/.venv
./dados/.venv/Scripts/python.exe -m pip install -r dados/requirements.txt
./dados/.venv/Scripts/python.exe dados/buscar_cenas.py
./dados/.venv/Scripts/python.exe dados/preparar.py

# compilação (GCC, MS-MPI, HIP SDK 7.2)
./build.ps1 todos

# execução
./bin/sequencial.exe dados/bin/g saidas/sequencial/g --repeticoes 10
mpiexec -n 8 ./bin/mpi.exe dados/bin/g saidas/mpi/g_p8 --repeticoes 10
./bin/hip.exe dados/bin/g saidas/hip/g --bloco 16x16 --memoria global --host pinned --repeticoes 10

# verificação e benchmarks
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/g saidas/hip/g --tolerancia 0
./analise/benchmark.ps1 -Versao mpi
./analise/benchmark.ps1 -Versao hip

# figuras, tabelas e este relatório
./dados/.venv/Scripts/python.exe analise/graficos.py
./dados/.venv/Scripts/python.exe analise/tabelas.py
./dados/.venv/Scripts/python.exe relatorio/gerar_pdf.py
```

**Dataset:** Sentinel-2 L2A (ESA/Copernicus), catálogo Earth Search em <https://earth-search.aws.element84.com/v1>, coleção `sentinel-2-l2a`; as cenas usadas estão listadas em `dados/cenas.json`.
