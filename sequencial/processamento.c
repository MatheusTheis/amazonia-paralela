#include <stdlib.h>
#include <string.h>
#include "processamento.h"
#include "../comum/algoritmo.h"

void liberar_buffers(Buffers *buffers) {
    free(buffers->ndvi_2018);
    free(buffers->ndvi_2024);
    free(buffers->suave_2018);
    free(buffers->suave_2024);
    free(buffers->delta);
    free(buffers->bordas);
    free(buffers->mascara);
    memset(buffers, 0, sizeof(*buffers));
}

int alocar_buffers(Buffers *buffers, size_t quantidade) {
    memset(buffers, 0, sizeof(*buffers));
    if (quantidade > SIZE_MAX / sizeof(float)) {
        return 0;
    }
    buffers->ndvi_2018 = malloc(quantidade * sizeof(float));
    buffers->ndvi_2024 = malloc(quantidade * sizeof(float));
    buffers->suave_2018 = malloc(quantidade * sizeof(float));
    buffers->suave_2024 = malloc(quantidade * sizeof(float));
    buffers->delta = malloc(quantidade * sizeof(float));
    buffers->bordas = malloc(quantidade * sizeof(float));
    buffers->mascara = malloc(quantidade * sizeof(uint8_t));
    if (!buffers->ndvi_2018 || !buffers->ndvi_2024 || !buffers->suave_2018 ||
        !buffers->suave_2024 || !buffers->delta || !buffers->bordas || !buffers->mascara) {
        liberar_buffers(buffers);
        return 0;
    }
    return 1;
}

void processar_sequencial(const uint16_t *b04_2018, const uint16_t *b08_2018,
                          const uint16_t *b04_2024, const uint16_t *b08_2024,
                          int largura, int altura, Buffers *buffers,
                          Resultado *resultado) {
    size_t quantidade = (size_t)largura * altura;
    memset(resultado, 0, sizeof(*resultado));

    /* Etapa 1: NDVI dos dois anos. */
    for (size_t indice = 0; indice < quantidade; indice++) {
        buffers->ndvi_2018[indice] = ndvi(b04_2018[indice], b08_2018[indice]);
        buffers->ndvi_2024[indice] = ndvi(b04_2024[indice], b08_2024[indice]);
    }

    /* Etapa 2: filtro gaussiano dos dois anos. */
    for (int linha = 0; linha < altura; linha++) {
        for (int coluna = 0; coluna < largura; coluna++) {
            size_t indice = (size_t)linha * largura + coluna;
            buffers->suave_2018[indice] = gaussiano(buffers->ndvi_2018, largura, altura, coluna, linha);
            buffers->suave_2024[indice] = gaussiano(buffers->ndvi_2024, largura, altura, coluna, linha);
        }
    }

    /* Etapas 3 a 5: delta, Sobel e mascara. */
    for (int linha = 0; linha < altura; linha++) {
        for (int coluna = 0; coluna < largura; coluna++) {
            size_t indice = (size_t)linha * largura + coluna;
            int valido = b04_2018[indice] && b08_2018[indice] &&
                         b04_2024[indice] && b08_2024[indice];
            buffers->delta[indice] = buffers->suave_2024[indice] - buffers->suave_2018[indice];
            buffers->bordas[indice] = sobel(buffers->suave_2024, largura, altura, coluna, linha);
            buffers->mascara[indice] = classificar(valido, buffers->suave_2018[indice],
                                                    buffers->suave_2024[indice], buffers->delta[indice]);
        }
    }

    /* Etapas 6 e 7: histograma e contagem para a area. */
    for (size_t indice = 0; indice < quantidade; indice++) {
        int valido = b04_2018[indice] && b08_2018[indice] &&
                     b04_2024[indice] && b08_2024[indice];
        resultado->pixels_desmatados += buffers->mascara[indice];
        if (valido) {
            resultado->pixels_validos++;
            resultado->histograma[faixa_histograma(buffers->suave_2024[indice])]++;
        }
    }
}
