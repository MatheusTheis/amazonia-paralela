# Instruções para agentes

Trabalho da disciplina de Programação Paralela: detecção de desmatamento em
imagens Sentinel-2 com versões **sequencial (C)**, **MPI (C + MS-MPI)**
e **HIP** (GPU AMD Radeon RX 9070 XT; não há versão CUDA). A especificação completa está em `docs/ESPECIFICACAO.md` —
siga-a à risca; ela é o contrato entre as versões.

## Convenções

- Nomes de arquivos, funções, variáveis e comentários **em português**, sem
  acentos em identificadores (ex.: `processar_sequencial`, `ler_imagem`).
- C11, sem bibliotecas externas além do MPI/HIP. Código simples de
  apresentar em sala: funções curtas, a diferença entre as versões visível.
- Cálculo por pixel **somente** em `comum/algoritmo.h` (macro `HD`). Nenhuma
  versão reimplementa NDVI, gaussiano, Sobel ou limiares.
- Compilar com `-O2 -Wall -Wextra`, **sem** `-ffast-math`.
- Não versionar dados nem saídas (`dados/brutos/`, `dados/bin/`, `saidas/`).

## Ambiente (Windows 11)

- GCC: WinLibs (MinGW-w64, UCRT) no PATH (`gcc`).
- Python 3.13 em `C:\Python313\python.exe`; use o venv `dados/.venv`
  (`requirements.txt` em `dados/`).
- Shell: PowerShell. Scripts de build/execução em `.ps1`.
- MS-MPI e HIP SDK podem ainda não estar instalados; não tente instalá-los.

## Estrutura

```
dados/       scripts Python de download/conversão (+ .venv, brutos/, bin/ ignorados)
comum/       imagem.h/.c (ler/gravar .bin), algoritmo.h, tempo.h, saida_json.h/.c
sequencial/  main.c, processamento.c
mpi/         main.c, processamento_mpi.c
gpu/         HIP: main.hip, kernels.hip (compilados com hipcc)
analise/     verificar.py, benchmark.ps1, graficos.py, resultados/
relatorio/   fonte do relatório e PDF
docs/        especificação e ADR
```
