---
titulo: Amazônia Paralela
subtitulo: Detecção de desmatamento em imagens de satélite com MPI e GPU (HIP)
instituicao: Universidade Regional do Noroeste do Estado do Rio Grande do Sul (Unijuí)
curso: Curso de Ciência da Computação
disciplina: Programação Paralela
autor: Matheus Theis e Bernardo Belmonte
data: Ijuí, 07 de dezembro de 2026
---

# Introdução

Este trabalho detecta desmatamento em imagens de satélite e compara três versões do mesmo programa: uma sequencial, uma paralela com MPI e uma paralela na placa de vídeo (GPU). O objetivo é medir quanto as versões paralelas ganham em relação à sequencial e entender o que limita esse ganho.

Usamos imagens reais do satélite Sentinel-2 da região de Ariquemes, em Rondônia, nos anos de 2018 e 2024. A maior imagem tem 419 milhões de pixels.

A versão de GPU foi escrita em **HIP**, o equivalente ao CUDA para placas AMD, porque a máquina usada tem uma AMD Radeon RX 9070 XT, que não roda CUDA. O HIP funciona do mesmo jeito que o CUDA (kernels, blocos de threads, memória global e compartilhada, cópias entre CPU e GPU), então todas as análises pedidas para CUDA foram feitas com ele.

O código, os resultados e uma aplicação de apresentação estão em <https://github.com/MatheusTheis/amazonia-paralela>.

# Problema e dados

## Imagens usadas

As imagens vêm do satélite Sentinel-2, da Agência Espacial Europeia, e foram baixadas do catálogo público Earth Search (<https://earth-search.aws.element84.com/v1>, coleção `sentinel-2-l2a`). Cada pixel cobre 10 m × 10 m, ou seja, 0,01 hectare. Usamos só duas cores (bandas) do satélite: o vermelho (B04) e o infravermelho próximo (B08).

A região é coberta por quatro "quadrados" do satélite (tiles 20LMP, 20LNP, 20LMQ e 20LNQ). Para cada um, e para cada ano, um script escolheu a foto da estação seca (julho a setembro) com menos nuvens. As oito fotos escolhidas têm menos de 0,01% de nuvens. A lista está em `dados/cenas.json`.

Houve um cuidado no preparo: a partir de 2022 as imagens passaram a vir com um valor somado aos pixels. O catálogo já tinha corrigido isso nas nossas fotos de 2024, e corrigir de novo estragava cerca de 60% dos pixels. Conferimos comparando a floresta nos dois anos, que tinha valores parecidos.

## Tamanhos de entrada

Testamos quatro tamanhos de imagem, chamados de recortes:

| Recorte | Pixels | Área | O que é |
| :--- | ---: | ---: | :--- |
| p | 2048 × 2048 (4,2 milhões) | 419 km² | pedaço central de um tile |
| m | 5490 × 5490 (30,1 milhões) | 3.014 km² | pedaço maior do mesmo tile |
| g | 10980 × 10980 (120,6 milhões) | 12.056 km² | um tile inteiro |
| xg | 20480 × 20480 (419,4 milhões) | 41.943 km² | os 4 tiles juntos |

Cada recorte é salvo num arquivo binário simples (um cabeçalho com largura, altura e tipo, e depois os pixels), que os programas em C leem de uma vez. Foram baixados cerca de 3,5 GB, e os arquivos preparados somam 4,3 GB. Por isso os dados não estão no repositório, mas os scripts que os baixam e preparam estão.

## Algoritmo

As três versões fazem exatamente as mesmas contas, nesta ordem:

1. **NDVI** de cada ano: um índice de vegetação calculado com o vermelho e o infravermelho. NDVI = (infravermelho − vermelho) / (infravermelho + vermelho). Fica perto de 0,8 em floresta e entre 0,2 e 0,4 em pasto.
2. **Filtro gaussiano 5×5** no NDVI de cada ano, para tirar ruído. É a etapa mais pesada: cada pixel lê 25 vizinhos, nas duas imagens.
3. **Diferença** (ΔNDVI) entre o NDVI suavizado de 2024 e o de 2018.
4. **Filtro de Sobel** no NDVI de 2024, que realça as bordas das áreas abertas.
5. **Máscara de desmatamento**: o pixel é marcado quando era floresta em 2018 (NDVI ≥ 0,6), não é mais em 2024 (NDVI < 0,4) e caiu pelo menos 0,2.
6. **Histograma** do NDVI de 2024 e **área desmatada**, que é o número de pixels marcados vezes 0,01 ha.

Nas bordas da imagem, quando falta vizinho, repetimos o pixel da borda.

O cálculo de cada pixel fica num único arquivo, `comum/algoritmo.h`, usado pelas três versões, inclusive pela GPU. Assim, a única diferença entre elas é o jeito de dividir o trabalho.

![Etapas do processamento num pedaço de 512 × 512 pixels: NDVI de 2018 e 2024, NDVI suavizado, diferença, Sobel e máscara de desmatamento (vermelho).](figuras/fig_pipeline.png)

A Figura 2 mostra o resultado no recorte m. As manchas vermelhas são lotes que eram floresta em 2018 e viraram pasto ou lavoura até 2024. No recorte xg a área detectada foi de **197.862 ha**, cerca de 277 mil campos de futebol.

![Máscara de desmatamento de 2018 a 2024 (vermelho) sobre a imagem de 2024, recorte m (5490 × 5490 pixels).](figuras/fig_mapa.png)

# Como paralelizamos

## Sequencial

Um único núcleo percorre a imagem pixel por pixel, em quatro laços: NDVI; gaussiano; diferença, Sobel e máscara; histograma e contagem. A memória é reservada antes de começar a medir o tempo. Compilado com GCC 16.2 e `-O2`, sem `-ffast-math`.

## MPI: a imagem dividida em faixas

A imagem é cortada em faixas horizontais, uma para cada processo:

1. O processo 0 lê as imagens e entrega a faixa de cada processo (`MPI_Scatterv`).
2. Cada processo calcula o NDVI da sua faixa.
3. **Troca de bordas (halo):** o filtro 5×5 de um pixel perto do limite da faixa precisa de 2 linhas da faixa vizinha. Por isso, cada processo troca 2 linhas com o vizinho de cima e com o de baixo (`MPI_Sendrecv`). Depois do gaussiano, uma nova troca de 1 linha serve para o Sobel 3×3.
4. As contagens e o histograma de cada processo são somados no processo 0 (`MPI_Reduce`).
5. As faixas de resultado voltam para o processo 0 (`MPI_Gatherv`).

O tempo paralelo vai da distribuição até a coleta, então inclui toda a comunicação. Cada fase também foi medida separadamente com `MPI_Wtime`. Usamos o Microsoft MPI 10.1, com todos os processos na mesma máquina.

## GPU (HIP): uma thread por pixel

Cada etapa virou um kernel, uma função que roda na GPU com uma thread para cada pixel. As threads são organizadas em blocos, e os blocos numa grade que cobre a imagem inteira.

- `k_ndvi`: NDVI dos dois anos.
- `k_gauss`: gaussiano lendo os vizinhos direto da memória global da placa. Também testamos `k_gauss_compartilhada`, em que cada bloco primeiro copia o seu pedaço da imagem (com 2 pixels de borda) para a memória compartilhada, que é mais rápida e fica dentro do chip.
- `k_delta_sobel_mascara`: diferença, Sobel e máscara.
- `k_histograma`: cada bloco conta o seu histograma na memória compartilhada e depois soma no total. `atomicAdd` evita que duas threads atrapalhem a soma uma da outra.

O tempo da GPU inclui a cópia das imagens para a placa, os kernels e a cópia dos resultados de volta, medidos com eventos HIP. Variamos três coisas:

- o tamanho do bloco: 8×8, 16×16, 32×8 e 32×32 threads;
- a memória usada pelo gaussiano: global ou compartilhada;
- a memória do lado do PC: comum (pageable) ou fixa (pinned, com `hipHostMalloc`), que a placa consegue copiar direto.

Para o recorte xg caber nos 16 GB da placa, reaproveitamos a memória do NDVI para guardar a diferença e o Sobel. Compilado com o HIP SDK 7.2 (`hipcc -O2 --offload-arch=gfx1201 -ffp-contract=off`).

# Como medimos

**Máquina.** Processador AMD Ryzen 7 5700X3D (8 núcleos, 16 threads), 32 GB de RAM e placa de vídeo AMD Radeon RX 9070 XT (16 GB), com Windows 11 Pro. Programas: GCC 16.2, Microsoft MPI 10.1 e AMD HIP SDK 7.2.

**Repetições.** Cada configuração rodou 10 vezes seguidas. A primeira foi descartada, porque inclui o "aquecimento" da memória e da GPU, e mostramos a média e o desvio padrão das outras 9. A leitura dos arquivos do disco não entra no tempo. Os testes foram feitos com a máquina sem outros programas pesados.

**Fórmulas.** Speedup S = Ts / Tp, em que Ts é o tempo médio do sequencial no mesmo recorte e Tp o da versão paralela. Eficiência E = S / p, em que p é o número de processos MPI.

**Conferência dos resultados.** O script `analise/verificar.py` compara a saída de cada versão com a do sequencial, pixel por pixel. **O MPI (com 1, 2, 3, 4, 8 e 16 processos) e o HIP (todas as configurações, nos quatro recortes) deram resultado idêntico ao sequencial, sem nenhum pixel diferente.** Na GPU, para isso foi preciso compilar com `-ffp-contract=off`, que impede o compilador de juntar uma multiplicação e uma soma numa única operação com arredondamento diferente.

# Resultados

## Versão sequencial

{{tabela:tab_sequencial}}

O tempo cresce na mesma proporção que o número de pixels (cerca de 90 nanossegundos por pixel), como esperado, já que cada pixel faz o mesmo trabalho.

## MPI

{{tabela:tab_mpi}}

![Speedup do MPI por número de processos. A faixa sombreada marca os processos além dos 8 núcleos físicos. A curva pontilhada é a Lei de Amdahl ajustada aos pontos do recorte g até 8 processos.](figuras/fig_speedup_mpi.svg)

![Eficiência do MPI por número de processos.](figuras/fig_eficiencia_mpi.svg)

{{tabela:tab_mpi_fases}}

![Divisão do tempo do MPI no recorte g entre cálculo e comunicação (distribuição, troca de bordas, soma e coleta).](figuras/fig_composicao_mpi.svg)

## GPU (HIP)

{{tabela:tab_hip_config}}

![Tempo dos kernels (ms) por tamanho de bloco e tipo de memória, recortes m e g.](figuras/fig_hip_blocos.svg)

{{tabela:tab_hip_melhor}}

![À esquerda, divisão do tempo da GPU entre cópia para a placa, kernels e cópia de volta, na melhor configuração de cada recorte. À direita, tempo total com memória comum e fixa (pinned), bloco 16×16 e memória global.](figuras/fig_hip_copias.svg)

## Comparação geral

{{tabela:tab_comparacao}}

![Tempo de cálculo por recorte do sequencial, do melhor MPI e do melhor HIP (escala logarítmica).](figuras/fig_tempos.svg)

# Discussão

## Onde o ganho foi maior

A GPU ganhou em todos os recortes, com speedup de **39× a 64×**. O maior ganho foi no recorte g: de 11,0 s para 0,172 s. O MPI chegou a **4,9× a 6,6×**, usando até 16 processos num processador de 8 núcleos.

O problema combina muito com a GPU: cada pixel é calculado sozinho, os acessos à memória são em ordem e há milhões de pixels para ocupar milhares de threads ao mesmo tempo.

No MPI, o melhor speedup foi no recorte m (6,63× com 16 processos). No recorte p a imagem é pequena demais para compensar o custo da comunicação. No xg, o processo 0 tem muitos dados para distribuir e coletar.

## Gargalos do MPI

**Núcleos físicos.** Até 8 processos o speedup cresce bem (cerca de 5× com 8). De 8 para 16 o ganho é pequeno (de 5,1× para 6,3× no g) ou até negativo (no p, de 4,9× para 3,9×). O processador tem 8 núcleos físicos; os processos 9 a 16 dividem o mesmo núcleo com outro processo.

**Comunicação.** O tempo de comunicação aumenta com mais processos. No recorte g ele passa de 1% do tempo com 1 processo para 9% com 4, 14% com 8 e 35% com 16. A distribuição e a coleta dependem só do processo 0, que envia a imagem inteira para os outros e depois a recebe de volta. Essa parte não fica mais rápida com mais processos.

**Velocidade da memória.** Mesmo só o cálculo não escala perfeitamente: no g, ele cai de 9,99 s com 1 processo para 1,87 s com 8, ou seja, 5,4× e não 8×. O programa lê e escreve muitos dados para pouca conta, e os 8 núcleos dividem o mesmo acesso à memória RAM. Além disso, com todos os núcleos ocupados o processador baixa um pouco a frequência.

**Memória do processo 0 no xg.** Com 1 processo, o MPI no xg foi 12% mais lento que o sequencial e variou muito (± 8,6 s). O processo 0 guarda a imagem inteira mais todas as cópias de trabalho, mais de 20 GB dos 32 GB de RAM, e só distribuir e coletar leva 3,4 s. Já nos recortes m e g, o MPI com 1 processo foi cerca de 10% mais rápido que o sequencial, por causa da forma como os laços e a memória foram organizados, e não por paralelismo.

## Gargalos da GPU

**Cópias entre o PC e a placa.** Este é o principal resultado da GPU. Os kernels levam poucos milissegundos (22 ms no recorte g), mas as cópias levam 150 ms: **83% a 87% do tempo** nos recortes p, m e g. A velocidade de cópia medida foi de cerca de 13,7 GB/s. Como o programa faz pouca conta para cada byte, mover os dados custa mais do que calcular.

**Memória fixa (pinned).** Usar `hipHostMalloc` reduziu o tempo total entre 14% e 18% nos recortes p, m e g, e 8% no xg (no g, de 200,7 ms para 171,8 ms). Quase todo o ganho veio da cópia de volta, que caiu de cerca de 105 ms para 79 ms, porque com memória comum a cópia passa por uma área intermediária.

**Tamanho do bloco e memória compartilhada.** Os blocos 8×8, 16×16 e 32×8 ficaram a menos de 10% um do outro no tempo dos kernels. A memória compartilhada **não deixou o programa mais rápido**: no g, 22,0 ms com memória global contra 26,9 ms com compartilhada. A placa já tem caches grandes que aproveitam a releitura dos 25 vizinhos, então copiar para a memória compartilhada só acrescenta trabalho e uma espera entre as threads (`__syncthreads`). O bloco 32×32 (1024 threads) foi o pior, com 34 a 50 ms de kernels no g, porque blocos muito grandes deixam menos blocos rodando ao mesmo tempo.

**Memória da placa no xg.** No xg os kernels levam 507 ms, 23 vezes o tempo do g para só 3,5 vezes mais pixels. Os dados do xg ocupam cerca de 10,5 GB, e o Windows também usa parte dos 16 GB da placa. O mais provável é que o driver tenha começado a trocar dados entre a placa e a RAM do PC, o que deixa tudo mais lento. Processar o xg em pedaços resolveria isso.

## Relação com a Lei de Amdahl

A Lei de Amdahl diz que, se uma parte f do tempo não pode ser paralelizada, o speedup com p processadores é S(p) = 1 / (f + (1 − f) / p), e nunca passa de 1 / f. Ou seja, a parte que não paraleliza define um teto para o ganho.

{{tabela:tab_amdahl}}

Ajustando a curva aos tempos medidos até 8 processos, a parte que não paraleliza no MPI fica entre **6% e 9%**. Isso limitaria o speedup a algo entre 11× e 16×, mesmo com infinitos processadores. No nosso código quase não há trecho sequencial explícito: essa parte vem da distribuição e coleta pelo processo 0, das trocas de bordas e do limite de velocidade da memória. Acima de 8 processos, os pontos medidos ficam abaixo da curva, porque os processos extras dividem núcleos e a comunicação cresce.

Na GPU a lei aparece de forma ainda mais clara: as cópias são a parte que não acelera. No recorte g, mesmo que os kernels levassem tempo zero, o tempo nunca ficaria abaixo dos 150 ms das cópias, e o speedup máximo seria 11,0 s / 0,150 s ≈ **73×**. Medimos 64×, ou seja, já perto do teto. Deixar os kernels mais rápidos quase não mudaria o resultado; o que ajudaria seria copiar menos ou copiar enquanto calcula.

## Limitações

A detecção usa limites fixos de NDVI e não foi comparada com o mapeamento oficial do INPE (PRODES). A área encontrada é uma estimativa do nosso método, não um número oficial. Todos os processos MPI rodaram na mesma máquina; num cluster de verdade, com rede entre os computadores, a comunicação custaria mais.

# Conclusão

As três versões dão exatamente o mesmo resultado, e as duas versões paralelas são bem mais rápidas que a sequencial: o MPI chegou a 6,6× num processador de 8 núcleos e a GPU a 64×.

Os dois casos mostram a Lei de Amdahl na prática. No MPI, o ganho é limitado pelos 8 núcleos físicos, pela comunicação centralizada no processo 0 e pela velocidade da memória. Na GPU, o cálculo ficou tão rápido que **copiar os dados entre o PC e a placa passou a ser 83% a 87% do tempo**, e no maior recorte a própria memória da placa virou o gargalo.

# Como compilar e executar

As instruções completas estão no `README.md` do repositório. Resumo (Windows, PowerShell):

```
# dados (Python 3.11 ou mais novo)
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

# conferência e benchmarks
./dados/.venv/Scripts/python.exe analise/verificar.py saidas/sequencial/g saidas/hip/g --tolerancia 0
./analise/benchmark.ps1 -Versao mpi
./analise/benchmark.ps1 -Versao hip

# figuras, tabelas e este relatório
./dados/.venv/Scripts/python.exe analise/graficos.py
./dados/.venv/Scripts/python.exe analise/tabelas.py
./dados/.venv/Scripts/python.exe relatorio/gerar_pdf.py
```

**Dados:** Sentinel-2 L2A (ESA/Copernicus), catálogo Earth Search em <https://earth-search.aws.element84.com/v1>, coleção `sentinel-2-l2a`. As cenas usadas estão listadas em `dados/cenas.json`.
