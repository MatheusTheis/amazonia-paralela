# Roteiro da apresentação

Duração prevista: 13 a 15 minutos, mais as perguntas. A divisão entre
Matheus e Bernardo é uma sugestão; troquem à vontade.

**Antes de começar:**
- Abra a aplicação em tela cheia (tecla F) com o backend rodando.
- Deixe o VS Code aberto com a fonte ampliada (Ctrl + =) e estes arquivos em
  abas: `comum/algoritmo.h`, `sequencial/processamento.c`,
  `mpi/processamento_mpi.c`, `gpu/kernels.hip`, `gpu/main.hip`.
- No VS Code, **Ctrl+G** pula direto para uma linha: digite o número e dê Enter.

Avance os slides clicando na seta do canto inferior direito: assim a tela
"derrete" em colunas até o próximo slide, e ao voltar (seta ←) o efeito roda ao
contrário. As teclas → e espaço também avançam, mas com uma rolagem simples,
sem o efeito. Os momentos de código ficam entre os slides 7 e 8, quando vocês
saem do navegador e vão para o VS Code.

---

## 1. Capa (30 s), Matheus

- "Medimos quanto da floresta foi derrubada perto de Ariquemes, em Rondônia,
  entre 2018 e 2024, com fotos de satélite."
- "O mesmo cálculo foi escrito de três jeitos: um núcleo, vários processos com
  MPI e a placa de vídeo com HIP. Os três dão exatamente o mesmo resultado."
- Aponte os dois números: 197.862 ha perdidos e 64× mais rápido na GPU.

## 2. De onde vêm os dados (1 min), Matheus

- Ao lado do título está a maquete do Sentinel-2: "são dois satélites iguais a
  este, que passam sobre a Amazônia sempre por volta das 10h30 da manhã".
- Os quatro passos: o satélite tira a foto, ela vai para um catálogo na nuvem,
  usamos só duas "cores" (vermelho e infravermelho) e salvamos num arquivo
  simples.
- O quadradinho dos recortes: P cabe dentro de M, M dentro de G (uma foto
  inteira do satélite) e G dentro de XG, que junta 4 fotos e tem 419 milhões
  de pixels.

## 3. Onde buscamos as fotos (1 min), Matheus

- São capturas dos sites de verdade, com o endereço em cima de cada uma.
- Da esquerda para a direita: o programa Copernicus, da ESA, tira a foto; a
  Amazon guarda uma cópia aberta; e o Earth Search é o catálogo onde achamos a
  nossa cena.
- Clique na terceira tela para ampliar e aponte o quadrado azul no mapa: "essa
  é a nossa foto de 13 de julho de 2024, em cima de Ariquemes". Se tiver
  internet, o botão "Abrir o site" mostra a página de verdade. Esc fecha.
- "Não precisa de cadastro: um script em Python procura a foto com menos nuvem
  e baixa sozinho."

## 4. Curiosidades (1 min), Bernardo

- 1 pixel = 10 m × 10 m. Para saber a área, basta contar pixels.
- Feche no destaque: 1.979 km², mais que a cidade de São Paulo inteira.
- Lado direito: "a folha viva devolve muita luz infravermelha; comparando com o
  vermelho, cada pixel ganha uma nota de verde".

## 5. Por que paralelizar (1 min), Bernardo

- "Cada pixel faz as mesmas contas e quase não depende dos outros: dá para
  dividir a imagem."
- A grade 5×5 é o único problema: o filtro olha 2 pixels para cada lado. Isso
  vai aparecer no código do MPI (o halo).
- As três barras: 39,6 s → 6,7 s → 1,03 s no recorte XG.

## 6. Mapa (1 min e 30 s), Bernardo

- Arraste a alça ↔ do meio para comparar 2018 e 2024, com a máscara vermelha
  ligada.
- Dê zoom numa mancha vermelha com os botões + e − do canto superior esquerdo
  (ou Ctrl + roda do mouse) e arraste o mapa: "aqui era floresta em 2018 e
  virou pasto". No recorte P a imagem tem o detalhe real do satélite, 10 m por
  pixel.
- Clique em "Ver recorte inteiro" para voltar e troque o recorte (P → XG) para
  mostrar o tamanho do problema.

## 7. Pipeline (1 min), Matheus

- Passe pelas etapas: nota de verde → suavizar → diferença entre os anos →
  bordas → máscara.
- "Agora vamos ver onde isso está no código."

---

## Momento de código (4 a 5 min)

Mostrem só as linhas abaixo. Não leiam o código: digam o que ele faz.

### A. O cálculo é um só, Matheus

`comum/algoritmo.h`

| Linhas | O que mostrar | O que dizer |
|---|---|---|
| **8 a 12** | macro `HD` | "Com essa marca, a mesma função compila para a CPU e para a GPU. Nenhuma versão reescreve a conta, por isso os resultados batem bit a bit." |
| **24 a 31** | `ndvi` | A nota de verde: infravermelho menos vermelho, dividido pela soma. |
| **33 a 51** | `gaussiano` | Os 25 pesos e o laço de −2 a +2: é a janela 5×5 do slide 5. |
| **71 a 73** | `classificar` | A regra do desmatamento em uma linha: era floresta (≥ 0,6), virou pasto (< 0,4) e caiu pelo menos 0,2. |

### B. Versão sequencial, Matheus

`sequencial/processamento.c`

| Linhas | O que mostrar | O que dizer |
|---|---|---|
| **44 a 57** | os dois laços | "Um núcleo percorre pixel por pixel, linha por linha. É a referência: 39,6 s no XG." |

### C. Versão MPI, Bernardo

`mpi/processamento_mpi.c`

| Linhas | O que mostrar | O que dizer |
|---|---|---|
| **7 a 16** | `dividir_linhas` | A imagem é cortada em faixas horizontais, uma por processo. |
| **95 a 96** | primeiro `MPI_Scatterv` | O processo 0 leu a imagem e entrega a faixa de cada um. |
| **105 a 115** | `trocar_halo` | As duas linhas extras que cada faixa pede ao vizinho de cima e de baixo, por causa do filtro 5×5. `MPI_Sendrecv` envia e recebe de uma vez, sem travar. |
| **184 a 186** | `MPI_Reduce` | Cada processo conta os seus pixels, e o `MPI_SUM` junta tudo no processo 0. |
| **224 a 236** | sequência em `processar_mpi` | Calcula → troca halo → calcula → troca halo. "Essas trocas e a distribuição chegam a 35% do tempo; é por isso que o MPI para em ~6,6×." |

### D. Versão GPU (HIP), Bernardo

`gpu/kernels.hip`

| Linhas | O que mostrar | O que dizer |
|---|---|---|
| **4 a 13** | `k_ndvi` | "Não tem laço: cada thread calcula **um** pixel. A placa roda dezenas de milhares ao mesmo tempo." |
| **29 a 55** | `k_gauss_compartilhada` | Cada bloco copia seu pedaço da imagem (com 2 pixels de borda) para uma memória rápida dentro do chip, e o `__syncthreads()` espera todos terminarem a cópia. |
| **72 a 99** | `k_histograma` | Muitas threads somando no mesmo contador: `atomicAdd` evita que uma apague a soma da outra. Primeiro soma por bloco, depois uma vez só na memória global. |

`gpu/main.hip`

| Linhas | O que mostrar | O que dizer |
|---|---|---|
| **339 a 341** | `dim3 bloco` / `grade` | Quantos blocos de threads cobrem a imagem inteira. |
| **281 a 284** | `hipMemcpy` para a placa | "Este é o gargalo: copiar as imagens para a placa e de volta leva 83 a 87% do tempo. A conta em si é rapidíssima." |

Voltem ao navegador.

---

## 8. Executar ao vivo (2 min), Matheus

- Em cima, os números fixos do PC de desenvolvimento.
- Embaixo, rode no MacBook: sequencial P, depois MPI P com 4 e 8 processos.
  Comente o "X× mais rápido/lento que o PC" e que a área dá a mesma.
- No Mac não tem a versão GPU (HIP é da AMD), por isso ela aparece desativada.

## 9. Desempenho (1,5 min), Bernardo

- Speedup do MPI: cresce até 8 processos (os núcleos físicos) e quase para
  depois disso.
- GPU: a barra de cópia domina o tempo.

## 10. Conclusão (1 min), Matheus e Bernardo

- A placa de vídeo venceu (64×), mas passa a maior parte do tempo copiando.
- Mais processos nem sempre ajudam: a conversa entre eles custa caro.
- Lei de Amdahl: a parte que não paraleliza limita o ganho; o teto para a GPU
  no recorte G é ≈ 73×.
- "Obrigado. Perguntas?"

---

## Perguntas prováveis

- **Por que os três dão o mesmo resultado?** O cálculo por pixel é o mesmo
  arquivo (`algoritmo.h`) e compilamos sem otimizações que mudam a ordem das
  contas (sem `-ffast-math`, com `-ffp-contract=off`).
- **Por que não CUDA?** A placa é AMD; o HIP é o equivalente da AMD e tem quase
  a mesma sintaxe.
- **Por que o MPI não passa de ~6,6×?** São 8 núcleos físicos; com mais
  processos eles disputam o mesmo núcleo, e as trocas de mensagens crescem.
- **O número de área é oficial?** Não; é o nosso método. O oficial é o do INPE
  (PRODES).
