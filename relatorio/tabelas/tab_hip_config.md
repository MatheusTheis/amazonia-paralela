| Bloco | Memória | Host | H2D (ms) | Kernels (ms) | D2H (ms) | Cálculo (ms) | Speedup |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 16x16 | compartilhada | pageable | 73,44 | 23,34 | 103,18 | 199,96 | 54,99 |
| 16x16 | compartilhada | pinned | 70,87 | 26,85 | 79,57 | 177,29 | 62,02 |
| 16x16 | global | pageable | 72,00 | 23,12 | 105,58 | 200,70 | 54,79 |
| 16x16 | global | pinned | 70,68 | 22,00 | 79,17 | 171,84 | 63,99 |
| 32x32 | compartilhada | pageable | 77,30 | 34,46 | 117,72 | 229,47 | 47,92 |
| 32x32 | compartilhada | pinned | 71,37 | 49,76 | 79,19 | 200,33 | 54,89 |
| 32x32 | global | pageable | 72,99 | 39,44 | 117,21 | 229,64 | 47,89 |
| 32x32 | global | pinned | 71,25 | 41,31 | 78,87 | 191,42 | 57,45 |
| 32x8 | compartilhada | pageable | 64,91 | 22,40 | 99,94 | 187,25 | 58,73 |
| 32x8 | compartilhada | pinned | 70,76 | 26,48 | 79,25 | 176,49 | 62,31 |
| 32x8 | global | pageable | 66,60 | 20,99 | 102,88 | 190,48 | 57,73 |
| 32x8 | global | pinned | 70,56 | 22,65 | 78,75 | 171,97 | 63,95 |
| 8x8 | compartilhada | pageable | 69,48 | 27,59 | 103,99 | 201,06 | 54,69 |
| 8x8 | compartilhada | pinned | 71,14 | 24,67 | 81,09 | 176,91 | 62,16 |
| 8x8 | global | pageable | 64,39 | 23,69 | 108,34 | 196,42 | 55,98 |
| 8x8 | global | pinned | 70,65 | 22,96 | 78,85 | 172,45 | 63,76 |
