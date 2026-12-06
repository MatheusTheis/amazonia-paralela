#ifndef PROCESSAMENTO_H
#define PROCESSAMENTO_H

#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint64_t pixels_desmatados;
    uint64_t pixels_validos;
    uint64_t histograma[256];
} Resultado;

typedef struct {
    float *ndvi_2018;
    float *ndvi_2024;
    float *suave_2018;
    float *suave_2024;
    float *delta;
    float *bordas;
    uint8_t *mascara;
} Buffers;

int alocar_buffers(Buffers *buffers, size_t quantidade);
void liberar_buffers(Buffers *buffers);
void processar_sequencial(const uint16_t *b04_2018, const uint16_t *b08_2018,
                          const uint16_t *b04_2024, const uint16_t *b08_2024,
                          int largura, int altura, Buffers *buffers,
                          Resultado *resultado);
#endif
