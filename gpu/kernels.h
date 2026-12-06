#ifndef KERNELS_H
#define KERNELS_H
#include <hip/hip_runtime.h>
#include <stdint.h>
struct DadosGPU {
    uint16_t *b04_2018;
    uint16_t *b08_2018;
    uint16_t *b04_2024;
    uint16_t *b08_2024;
    float *ndvi_2018;
    float *ndvi_2024;
    float *suave_2018;
    float *suave_2024;
    uint8_t *mascara;
    unsigned long long *contagens;
};
void executar_ndvi(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco);
void executar_gauss(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco, int compartilhada);
void executar_delta(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco);
void executar_histograma(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco);
#endif
