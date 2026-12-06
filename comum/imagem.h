#ifndef IMAGEM_H
#define IMAGEM_H

#include <stdint.h>

typedef struct {
    uint32_t largura;
    uint32_t altura;
    uint32_t tipo;
    void *pixels;
} Imagem;

int ler_imagem(const char *caminho, Imagem *imagem);
int gravar_imagem(const char *caminho, const Imagem *imagem);
#endif
