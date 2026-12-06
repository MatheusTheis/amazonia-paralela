#ifndef ALGORITMO_H
#define ALGORITMO_H

#include <math.h>
#include <stddef.h>
#include <stdint.h>

#if defined(__CUDACC__) || defined(__HIPCC__)
#define HD __host__ __device__
#else
#define HD
#endif

HD static inline int limitar(int coordenada, int limite) {
    if (coordenada < 0) {
        return 0;
    }
    if (coordenada >= limite) {
        return limite - 1;
    }
    return coordenada;
}

HD static inline float ndvi(uint16_t b04, uint16_t b08) {
    if (!b04 || !b08) {
        return 0.0f;
    }
    float vermelho = b04 * 1e-4f;
    float infravermelho = b08 * 1e-4f;
    return (infravermelho - vermelho) / (infravermelho + vermelho + 1e-6f);
}

HD static inline float gaussiano(const float *imagem, int largura, int altura, int coluna, int linha) {
    const int pesos[25] = {
        1, 4, 7, 4, 1,
        4, 16, 26, 16, 4,
        7, 26, 41, 26, 7,
        4, 16, 26, 16, 4,
        1, 4, 7, 4, 1
    };
    float soma = 0.0f;
    for (int deslocamento_y = -2; deslocamento_y <= 2; deslocamento_y++) {
        for (int deslocamento_x = -2; deslocamento_x <= 2; deslocamento_x++) {
            int vizinho_y = limitar(linha + deslocamento_y, altura);
            int vizinho_x = limitar(coluna + deslocamento_x, largura);
            int indice_peso = (deslocamento_y + 2) * 5 + deslocamento_x + 2;
            soma += imagem[(size_t)vizinho_y * largura + vizinho_x] * pesos[indice_peso];
        }
    }
    return soma / 273.0f;
}

HD static inline float sobel(const float *imagem, int largura, int altura, int coluna, int linha) {
    const int pesos_x[9] = {-1, 0, 1, -2, 0, 2, -1, 0, 1};
    const int pesos_y[9] = {-1, -2, -1, 0, 0, 0, 1, 2, 1};
    float gradiente_x = 0.0f;
    float gradiente_y = 0.0f;
    for (int deslocamento_y = -1; deslocamento_y <= 1; deslocamento_y++) {
        for (int deslocamento_x = -1; deslocamento_x <= 1; deslocamento_x++) {
            int vizinho_y = limitar(linha + deslocamento_y, altura);
            int vizinho_x = limitar(coluna + deslocamento_x, largura);
            int indice_peso = (deslocamento_y + 1) * 3 + deslocamento_x + 1;
            float valor = imagem[(size_t)vizinho_y * largura + vizinho_x];
            gradiente_x += valor * pesos_x[indice_peso];
            gradiente_y += valor * pesos_y[indice_peso];
        }
    }
    return sqrtf(gradiente_x * gradiente_x + gradiente_y * gradiente_y);
}

HD static inline uint8_t classificar(int valido, float suave_2018, float suave_2024, float delta) {
    return (uint8_t)(valido && suave_2018 >= 0.6f && suave_2024 < 0.4f && delta <= -0.2f);
}

HD static inline int faixa_histograma(float valor) {
    int faixa = (int)((valor + 1.0f) * 128.0f);
    if (faixa < 0) {
        return 0;
    }
    if (faixa > 255) {
        return 255;
    }
    return faixa;
}
#endif
