#include "saida_json.h"
#include <inttypes.h>
#include <stdio.h>

int gravar_resultado(const char *caminho, const Resultado *resultado) {
    FILE *arquivo = fopen(caminho, "w");
    if (!arquivo) {
        return 0;
    }
    fprintf(arquivo, "{\"pixels_desmatados\":%" PRIu64 ",\"area_ha\":%.2f,"
            "\"pixels_validos\":%" PRIu64 ",\"histograma\":[",
            resultado->pixels_desmatados, resultado->pixels_desmatados * 0.01,
            resultado->pixels_validos);
    for (int faixa = 0; faixa < 256; faixa++) {
        fprintf(arquivo, "%s%" PRIu64, faixa ? "," : "", resultado->histograma[faixa]);
    }
    fprintf(arquivo, "]}\n");
    return fclose(arquivo) == 0;
}

void imprimir_tempo(const char *tamanho, unsigned largura, unsigned altura, int repeticao,
                    double leitura, double calculo, const Resultado *resultado) {
    printf("{\"versao\":\"sequencial\",\"tamanho\":\"%s\",\"largura\":%u,\"altura\":%u,"
           "\"repeticao\":%d,\"processos\":1,\"bloco\":null,"
           "\"tempos\":{\"leitura\":%.6f,\"calculo\":%.6f,\"total\":%.6f},"
           "\"pixels_desmatados\":%" PRIu64 ",\"area_ha\":%.2f}\n",
           tamanho, largura, altura, repeticao, leitura, calculo, leitura + calculo,
           resultado->pixels_desmatados, resultado->pixels_desmatados * 0.01);
}
