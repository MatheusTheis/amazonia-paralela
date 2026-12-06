| Recorte | Sequencial (s) | MPI (s) | HIP (s) | Speedup MPI | Speedup HIP |
| :--- | ---: | ---: | ---: | ---: | ---: |
| p | 0,363 | 0,074 (8 proc.) | 0,008 (32x8 / compartilhada / pinned) | 4,92 | 46,53 |
| m | 2,757 | 0,416 (16 proc.) | 0,045 (8x8 / global / pinned) | 6,63 | 60,93 |
| g | 10,996 | 1,748 (16 proc.) | 0,172 (16x16 / global / pinned) | 6,29 | 63,99 |
| xg | 39,550 | 6,745 (16 proc.) | 1,025 (8x8 / global / pinned) | 5,86 | 38,58 |
