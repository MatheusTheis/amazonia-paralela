#ifndef SAIDA_JSON_H
#define SAIDA_JSON_H

#include "../sequencial/processamento.h"

int gravar_resultado(const char *caminho, const Resultado *resultado);
void imprimir_tempo(const char *tamanho, unsigned largura, unsigned altura, int repeticao,
                    double leitura, double calculo, const Resultado *resultado);
#endif
