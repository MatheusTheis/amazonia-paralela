#ifndef PROCESSAMENTO_MPI_H
#define PROCESSAMENTO_MPI_H

#include <mpi.h>
#include <stdint.h>
#include "../sequencial/processamento.h"

typedef struct {
    double distribuicao;
    double halo;
    double computacao;
    double reducao;
    double coleta;
    double calculo;
} TemposMPI;

typedef struct {
    int largura;
    int linhas;
    int rank;
    int processos;
    int *contagens;
    int *deslocamentos;
    uint16_t *b04_2018;
    uint16_t *b08_2018;
    uint16_t *b04_2024;
    uint16_t *b08_2024;
    float *ndvi_2018;
    float *ndvi_2024;
    float *suave_2018;
    float *suave_2024;
    float *delta;
    float *bordas;
    uint8_t *mascara;
} BuffersMPI;

int alocar_buffers_mpi(BuffersMPI *buffers, int largura, int altura, MPI_Comm comunicador);
void liberar_buffers_mpi(BuffersMPI *buffers);
void processar_mpi(const uint16_t *b04_2018, const uint16_t *b08_2018,
                   const uint16_t *b04_2024, const uint16_t *b08_2024,
                   MPI_Comm comunicador, BuffersMPI *buffers,
                   float *delta_global, float *sobel_global, uint8_t *mascara_global,
                   Resultado *resultado, TemposMPI *tempos);
#endif
