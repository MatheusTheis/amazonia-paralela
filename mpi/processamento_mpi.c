#include <limits.h>
#include <stdlib.h>
#include <string.h>
#include "processamento_mpi.h"
#include "../comum/algoritmo.h"

static void dividir_linhas(BuffersMPI *buffers, int altura) {
    int deslocamento = 0;
    buffers->linhas = altura / buffers->processos + (buffers->rank < altura % buffers->processos);
    for (int rank = 0; rank < buffers->processos; rank++) {
        int linhas = altura / buffers->processos + (rank < altura % buffers->processos);
        buffers->contagens[rank] = linhas * buffers->largura;
        buffers->deslocamentos[rank] = deslocamento;
        deslocamento += buffers->contagens[rank];
    }
}

void liberar_buffers_mpi(BuffersMPI *buffers) {
    free(buffers->contagens);
    free(buffers->deslocamentos);
    free(buffers->b04_2018);
    free(buffers->b08_2018);
    free(buffers->b04_2024);
    free(buffers->b08_2024);
    free(buffers->ndvi_2018);
    free(buffers->ndvi_2024);
    free(buffers->suave_2018);
    free(buffers->suave_2024);
    free(buffers->delta);
    free(buffers->bordas);
    free(buffers->mascara);
    memset(buffers, 0, sizeof(*buffers));
}

int alocar_buffers_mpi(BuffersMPI *buffers, int largura, int altura, MPI_Comm comunicador) {
    memset(buffers, 0, sizeof(*buffers));
    MPI_Comm_rank(comunicador, &buffers->rank);
    MPI_Comm_size(comunicador, &buffers->processos);
    buffers->largura = largura;
    /* Cada faixa precisa de duas linhas para a troca do gaussiano. */
    int valido = largura > 0 && altura > 0 && altura / buffers->processos >= 2 &&
                 (size_t)largura * altura <= INT_MAX && largura <= INT_MAX / 2;
    if (valido) {
        int linhas = altura / buffers->processos + (buffers->rank < altura % buffers->processos);
        size_t pixels = (size_t)linhas * largura;
        size_t pixels_ndvi = (size_t)(linhas + 4) * largura;
        size_t pixels_suave = (size_t)(linhas + 2) * largura;
        buffers->contagens = malloc((size_t)buffers->processos * sizeof(int));
        buffers->deslocamentos = malloc((size_t)buffers->processos * sizeof(int));
        buffers->b04_2018 = malloc(pixels * sizeof(uint16_t));
        buffers->b08_2018 = malloc(pixels * sizeof(uint16_t));
        buffers->b04_2024 = malloc(pixels * sizeof(uint16_t));
        buffers->b08_2024 = malloc(pixels * sizeof(uint16_t));
        buffers->ndvi_2018 = malloc(pixels_ndvi * sizeof(float));
        buffers->ndvi_2024 = malloc(pixels_ndvi * sizeof(float));
        buffers->suave_2018 = malloc(pixels * sizeof(float));
        buffers->suave_2024 = malloc(pixels_suave * sizeof(float));
        buffers->delta = malloc(pixels * sizeof(float));
        buffers->bordas = malloc(pixels * sizeof(float));
        buffers->mascara = malloc(pixels * sizeof(uint8_t));
        valido = buffers->contagens && buffers->deslocamentos && buffers->b04_2018 &&
                 buffers->b08_2018 && buffers->b04_2024 && buffers->b08_2024 &&
                 buffers->ndvi_2018 && buffers->ndvi_2024 && buffers->suave_2018 &&
                 buffers->suave_2024 && buffers->delta && buffers->bordas && buffers->mascara;
        if (valido) {
            dividir_linhas(buffers, altura);
            /* Toca as paginas antes da medicao, inclusive as dos halos. */
            memset(buffers->b04_2018, 0, pixels * sizeof(uint16_t));
            memset(buffers->b08_2018, 0, pixels * sizeof(uint16_t));
            memset(buffers->b04_2024, 0, pixels * sizeof(uint16_t));
            memset(buffers->b08_2024, 0, pixels * sizeof(uint16_t));
            memset(buffers->ndvi_2018, 0, pixels_ndvi * sizeof(float));
            memset(buffers->ndvi_2024, 0, pixels_ndvi * sizeof(float));
            memset(buffers->suave_2018, 0, pixels * sizeof(float));
            memset(buffers->suave_2024, 0, pixels_suave * sizeof(float));
            memset(buffers->delta, 0, pixels * sizeof(float));
            memset(buffers->bordas, 0, pixels * sizeof(float));
            memset(buffers->mascara, 0, pixels * sizeof(uint8_t));
        }
    }
    int todos_validos;
    /* Todos precisam ter memoria e faixas validas antes de iniciar as coletivas. */
    MPI_Allreduce(&valido, &todos_validos, 1, MPI_INT, MPI_MIN, comunicador);
    if (!todos_validos) {
        liberar_buffers_mpi(buffers);
    }
    return todos_validos;
}

static void distribuir_faixas(const uint16_t *b04_2018, const uint16_t *b08_2018,
                               const uint16_t *b04_2024, const uint16_t *b08_2024,
                               BuffersMPI *buffers, MPI_Comm comunicador) {
    int pixels = buffers->linhas * buffers->largura;
    /* Cada rank precisa das mesmas linhas das quatro bandas para calcular seus pixels. */
    MPI_Scatterv(b04_2018, buffers->contagens, buffers->deslocamentos, MPI_UNSIGNED_SHORT,
                 buffers->b04_2018, pixels, MPI_UNSIGNED_SHORT, 0, comunicador);
    MPI_Scatterv(b08_2018, buffers->contagens, buffers->deslocamentos, MPI_UNSIGNED_SHORT,
                 buffers->b08_2018, pixels, MPI_UNSIGNED_SHORT, 0, comunicador);
    MPI_Scatterv(b04_2024, buffers->contagens, buffers->deslocamentos, MPI_UNSIGNED_SHORT,
                 buffers->b04_2024, pixels, MPI_UNSIGNED_SHORT, 0, comunicador);
    MPI_Scatterv(b08_2024, buffers->contagens, buffers->deslocamentos, MPI_UNSIGNED_SHORT,
                 buffers->b08_2024, pixels, MPI_UNSIGNED_SHORT, 0, comunicador);
}

static void trocar_halo(float *imagem, int halo, const BuffersMPI *buffers, MPI_Comm comunicador) {
    int largura = buffers->largura;
    int linhas = buffers->linhas;
    int vizinho_acima = buffers->rank ? buffers->rank - 1 : MPI_PROC_NULL;
    int vizinho_abaixo = buffers->rank + 1 < buffers->processos ? buffers->rank + 1 : MPI_PROC_NULL;
    /* Os filtros precisam das linhas adjacentes da faixa vizinha. */
    MPI_Sendrecv(imagem + (size_t)halo * largura, halo * largura, MPI_FLOAT, vizinho_acima, 0,
                 imagem + (size_t)(halo + linhas) * largura, halo * largura, MPI_FLOAT,
                 vizinho_abaixo, 0, comunicador, MPI_STATUS_IGNORE);
    MPI_Sendrecv(imagem + (size_t)linhas * largura, halo * largura, MPI_FLOAT, vizinho_abaixo, 1,
                 imagem, halo * largura, MPI_FLOAT, vizinho_acima, 1, comunicador, MPI_STATUS_IGNORE);
    /* Nas bordas globais, repetir a linha extrema reproduz clamp-to-edge. */
    if (vizinho_acima == MPI_PROC_NULL) {
        for (int linha = 0; linha < halo; linha++) {
            memcpy(imagem + (size_t)linha * largura, imagem + (size_t)halo * largura,
                   (size_t)largura * sizeof(float));
        }
    }
    if (vizinho_abaixo == MPI_PROC_NULL) {
        for (int linha = 0; linha < halo; linha++) {
            memcpy(imagem + (size_t)(halo + linhas + linha) * largura,
                   imagem + (size_t)(halo + linhas - 1) * largura, (size_t)largura * sizeof(float));
        }
    }
}

static void calcular_ndvi_local(BuffersMPI *buffers) {
    size_t pixels = (size_t)buffers->linhas * buffers->largura;
    size_t inicio = (size_t)2 * buffers->largura;
    for (size_t indice = 0; indice < pixels; indice++) {
        buffers->ndvi_2018[inicio + indice] = ndvi(buffers->b04_2018[indice], buffers->b08_2018[indice]);
        buffers->ndvi_2024[inicio + indice] = ndvi(buffers->b04_2024[indice], buffers->b08_2024[indice]);
    }
}

static void aplicar_gaussiano_local(BuffersMPI *buffers) {
    int largura = buffers->largura;
    int linhas = buffers->linhas;
    for (int linha = 0; linha < linhas; linha++) {
        for (int coluna = 0; coluna < largura; coluna++) {
            size_t indice = (size_t)linha * largura + coluna;
            buffers->suave_2018[indice] = gaussiano(buffers->ndvi_2018, largura, linhas + 4, coluna, linha + 2);
            buffers->suave_2024[(size_t)largura + indice] = gaussiano(buffers->ndvi_2024, largura, linhas + 4, coluna, linha + 2);
        }
    }
}

static void calcular_delta_sobel_mascara_local(BuffersMPI *buffers) {
    int largura = buffers->largura;
    int linhas = buffers->linhas;
    for (int linha = 0; linha < linhas; linha++) {
        for (int coluna = 0; coluna < largura; coluna++) {
            size_t indice = (size_t)linha * largura + coluna;
            int valido = buffers->b04_2018[indice] && buffers->b08_2018[indice] &&
                         buffers->b04_2024[indice] && buffers->b08_2024[indice];
            buffers->delta[indice] = buffers->suave_2024[(size_t)largura + indice] - buffers->suave_2018[indice];
            buffers->bordas[indice] = sobel(buffers->suave_2024, largura, linhas + 2, coluna, linha + 1);
            buffers->mascara[indice] = classificar(valido, buffers->suave_2018[indice],
                                                   buffers->suave_2024[(size_t)largura + indice], buffers->delta[indice]);
        }
    }
}

static void contar_resultados_local(const BuffersMPI *buffers, Resultado *local) {
    size_t pixels = (size_t)buffers->linhas * buffers->largura;
    for (size_t indice = 0; indice < pixels; indice++) {
        int valido = buffers->b04_2018[indice] && buffers->b08_2018[indice] &&
                     buffers->b04_2024[indice] && buffers->b08_2024[indice];
        local->pixels_desmatados += buffers->mascara[indice];
        if (valido) {
            local->pixels_validos++;
            local->histograma[faixa_histograma(buffers->suave_2024[(size_t)buffers->largura + indice])]++;
        }
    }
}

static void reduzir_resultados(const Resultado *local, Resultado *resultado, TemposMPI *tempos,
                               MPI_Comm comunicador) {
    /* As somas reunem no rank 0 as contagens e o histograma de todas as faixas. */
    MPI_Reduce(&local->pixels_desmatados, &resultado->pixels_desmatados, 1, MPI_UINT64_T, MPI_SUM, 0, comunicador);
    MPI_Reduce(&local->pixels_validos, &resultado->pixels_validos, 1, MPI_UINT64_T, MPI_SUM, 0, comunicador);
    MPI_Reduce(local->histograma, resultado->histograma, 256, MPI_UINT64_T, MPI_SUM, 0, comunicador);
    double computacao_maxima = 0;
    /* O maior tempo representa a computacao do rank mais lento. */
    MPI_Reduce(&tempos->computacao, &computacao_maxima, 1, MPI_DOUBLE, MPI_MAX, 0, comunicador);
    tempos->computacao = computacao_maxima;
}

static void coletar_saidas(const BuffersMPI *buffers, float *delta_global, float *sobel_global,
                           uint8_t *mascara_global, MPI_Comm comunicador) {
    int pixels = buffers->linhas * buffers->largura;
    /* O rank 0 precisa reunir as faixas para gravar as tres imagens completas. */
    MPI_Gatherv(buffers->delta, pixels, MPI_FLOAT, delta_global, buffers->contagens,
                buffers->deslocamentos, MPI_FLOAT, 0, comunicador);
    MPI_Gatherv(buffers->bordas, pixels, MPI_FLOAT, sobel_global, buffers->contagens,
                buffers->deslocamentos, MPI_FLOAT, 0, comunicador);
    MPI_Gatherv(buffers->mascara, pixels, MPI_UNSIGNED_CHAR, mascara_global, buffers->contagens,
                buffers->deslocamentos, MPI_UNSIGNED_CHAR, 0, comunicador);
}

void processar_mpi(const uint16_t *b04_2018, const uint16_t *b08_2018,
                   const uint16_t *b04_2024, const uint16_t *b08_2024,
                   MPI_Comm comunicador, BuffersMPI *buffers,
                   float *delta_global, float *sobel_global, uint8_t *mascara_global,
                   Resultado *resultado, TemposMPI *tempos) {
    Resultado local = {0};
    memset(tempos, 0, sizeof(*tempos));
    /* Todos iniciam a repeticao antes de medir a distribuicao. */
    MPI_Barrier(comunicador);
    double inicio_total = MPI_Wtime();
    double inicio = inicio_total;
    distribuir_faixas(b04_2018, b08_2018, b04_2024, b08_2024, buffers, comunicador);
    tempos->distribuicao = MPI_Wtime() - inicio;

    inicio = MPI_Wtime();
    /* Etapa 1: NDVI dos dois anos. */
    calcular_ndvi_local(buffers);
    tempos->computacao += MPI_Wtime() - inicio;
    inicio = MPI_Wtime();
    /* O gaussiano 5x5 precisa de duas linhas de NDVI do vizinho. */
    trocar_halo(buffers->ndvi_2018, 2, buffers, comunicador);
    trocar_halo(buffers->ndvi_2024, 2, buffers, comunicador);
    tempos->halo += MPI_Wtime() - inicio;

    inicio = MPI_Wtime();
    /* Etapa 2: filtro gaussiano dos dois anos. */
    aplicar_gaussiano_local(buffers);
    tempos->computacao += MPI_Wtime() - inicio;
    inicio = MPI_Wtime();
    /* O Sobel 3x3 precisa de uma linha suavizada de 2024 do vizinho. */
    trocar_halo(buffers->suave_2024, 1, buffers, comunicador);
    tempos->halo += MPI_Wtime() - inicio;

    inicio = MPI_Wtime();
    /* Etapas 3 a 5: delta, Sobel e mascara. */
    calcular_delta_sobel_mascara_local(buffers);
    /* Etapas 6 e 7: histograma e contagem para a area. */
    contar_resultados_local(buffers, &local);
    tempos->computacao += MPI_Wtime() - inicio;
    inicio = MPI_Wtime();
    reduzir_resultados(&local, resultado, tempos, comunicador);
    tempos->reducao = MPI_Wtime() - inicio;
    inicio = MPI_Wtime();
    coletar_saidas(buffers, delta_global, sobel_global, mascara_global, comunicador);
    tempos->coleta = MPI_Wtime() - inicio;
    tempos->calculo = MPI_Wtime() - inicio_total;
}
