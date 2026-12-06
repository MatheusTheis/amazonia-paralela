#include "imagem.h"
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int bytes_por_pixel(uint32_t tipo) {
    if (tipo == 1) {
        return 2;
    }
    if (tipo == 2) {
        return 4;
    }
    if (tipo == 3) {
        return 1;
    }
    return 0;
}

static uint32_t decodificar(const unsigned char *bytes) {
    return (uint32_t)bytes[0] | (uint32_t)bytes[1] << 8 |
           (uint32_t)bytes[2] << 16 | (uint32_t)bytes[3] << 24;
}

static void codificar(unsigned char *bytes, uint32_t valor) {
    for (int indice = 0; indice < 4; indice++) {
        bytes[indice] = (unsigned char)(valor >> (8 * indice));
    }
}

int ler_imagem(const char *caminho, Imagem *imagem) {
    unsigned char cabecalho[16];
    FILE *arquivo = fopen(caminho, "rb");
    if (!arquivo) {
        return 0;
    }
    if (fread(cabecalho, 1, sizeof(cabecalho), arquivo) != sizeof(cabecalho) ||
        memcmp(cabecalho, "APB1", 4) != 0) {
        fclose(arquivo);
        return 0;
    }
    imagem->largura = decodificar(cabecalho + 4);
    imagem->altura = decodificar(cabecalho + 8);
    imagem->tipo = decodificar(cabecalho + 12);
    int bytes = bytes_por_pixel(imagem->tipo);
    size_t quantidade = (size_t)imagem->largura * imagem->altura;
    if (!bytes || !imagem->largura || !imagem->altura || quantidade > SIZE_MAX / (size_t)bytes) {
        fclose(arquivo);
        return 0;
    }
    imagem->pixels = malloc(quantidade * bytes);
    if (!imagem->pixels) {
        fclose(arquivo);
        return 0;
    }
    if (fread(imagem->pixels, bytes, quantidade, arquivo) != quantidade || fgetc(arquivo) != EOF) {
        free(imagem->pixels);
        imagem->pixels = NULL;
        fclose(arquivo);
        return 0;
    }
    fclose(arquivo);
    return 1;
}

int gravar_imagem(const char *caminho, const Imagem *imagem) {
    int bytes = bytes_por_pixel(imagem->tipo);
    size_t quantidade = (size_t)imagem->largura * imagem->altura;
    if (!bytes || !imagem->largura || !imagem->altura || !imagem->pixels ||
        quantidade > SIZE_MAX / (size_t)bytes) {
        return 0;
    }
    unsigned char cabecalho[16] = {'A', 'P', 'B', '1'};
    codificar(cabecalho + 4, imagem->largura);
    codificar(cabecalho + 8, imagem->altura);
    codificar(cabecalho + 12, imagem->tipo);
    FILE *arquivo = fopen(caminho, "wb");
    if (!arquivo) {
        return 0;
    }
    int sucesso = fwrite(cabecalho, 1, sizeof(cabecalho), arquivo) == sizeof(cabecalho) &&
                  fwrite(imagem->pixels, bytes, quantidade, arquivo) == quantidade;
    if (fclose(arquivo)) {
        sucesso = 0;
    }
    return sucesso;
}
