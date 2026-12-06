#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#ifdef _WIN32
#include <direct.h>
#define CRIAR_DIRETORIO(caminho) _mkdir(caminho)
#else
#define CRIAR_DIRETORIO(caminho) mkdir(caminho, 0777)
#endif
#include "../comum/imagem.h"
#include "../comum/saida_json.h"
#include "../comum/tempo.h"
#include "processamento.h"

typedef struct {
    const char *entrada;
    const char *saida;
    int repeticoes;
    int sem_saida;
} Opcoes;

typedef struct {
    Imagem b04_2018;
    Imagem b08_2018;
    Imagem b04_2024;
    Imagem b08_2024;
} Entradas;

static int ler_opcoes(int quantidade, char **argumentos, Opcoes *opcoes) {
    if (quantidade < 3) {
        return 0;
    }
    opcoes->entrada = argumentos[1];
    opcoes->saida = argumentos[2];
    opcoes->repeticoes = 1;
    opcoes->sem_saida = 0;
    for (int indice = 3; indice < quantidade; indice++) {
        if (strcmp(argumentos[indice], "--sem-saida") == 0) {
            opcoes->sem_saida = 1;
        } else if (strcmp(argumentos[indice], "--repeticoes") == 0 && indice + 1 < quantidade) {
            char *fim;
            long valor = strtol(argumentos[++indice], &fim, 10);
            if (*fim || valor < 1 || valor > INT_MAX) {
                return 0;
            }
            opcoes->repeticoes = (int)valor;
        } else {
            return 0;
        }
    }
    return 1;
}

static int montar_caminho(char *caminho, size_t capacidade, const char *diretorio, const char *nome) {
    int comprimento = snprintf(caminho, capacidade, "%s/%s", diretorio, nome);
    return comprimento >= 0 && (size_t)comprimento < capacidade;
}

static int criar_diretorios(const char *diretorio) {
    char caminho[4096];
    size_t comprimento = strlen(diretorio);
    if (comprimento >= sizeof(caminho)) {
        return 0;
    }
    memcpy(caminho, diretorio, comprimento + 1);
    for (size_t indice = 1; indice < comprimento; indice++) {
        if ((caminho[indice] == '/' || caminho[indice] == '\\') && caminho[indice - 1] != ':') {
            char separador = caminho[indice];
            caminho[indice] = '\0';
            CRIAR_DIRETORIO(caminho);
            caminho[indice] = separador;
        }
    }
    CRIAR_DIRETORIO(caminho);
    struct stat informacao;
    return stat(caminho, &informacao) == 0 && (informacao.st_mode & S_IFDIR);
}

static void liberar_entradas(Entradas *entradas) {
    free(entradas->b04_2018.pixels);
    free(entradas->b08_2018.pixels);
    free(entradas->b04_2024.pixels);
    free(entradas->b08_2024.pixels);
}

static int ler_entradas(const char *diretorio, Entradas *entradas) {
    const char *nomes[] = {"b04_2018.bin", "b08_2018.bin", "b04_2024.bin", "b08_2024.bin"};
    Imagem *imagens[] = {&entradas->b04_2018, &entradas->b08_2018,
                         &entradas->b04_2024, &entradas->b08_2024};
    for (int indice = 0; indice < 4; indice++) {
        char caminho[4096];
        if (!montar_caminho(caminho, sizeof(caminho), diretorio, nomes[indice]) ||
            !ler_imagem(caminho, imagens[indice]) || imagens[indice]->tipo != 1 ||
            imagens[indice]->largura != entradas->b04_2018.largura ||
            imagens[indice]->altura != entradas->b04_2018.altura) {
            fprintf(stderr, "Entrada invalida: %s\n", nomes[indice]);
            return 0;
        }
    }
    return entradas->b04_2018.largura <= INT_MAX && entradas->b04_2018.altura <= INT_MAX;
}

static int gravar_saidas(const char *diretorio, const Entradas *entradas,
                         const Buffers *buffers, const Resultado *resultado) {
    if (!criar_diretorios(diretorio)) {
        return 0;
    }
    const char *nomes[] = {"delta.bin", "sobel.bin", "mascara.bin"};
    void *pixels[] = {buffers->delta, buffers->bordas, buffers->mascara};
    for (int indice = 0; indice < 3; indice++) {
        char caminho[4096];
        Imagem imagem = {entradas->b04_2018.largura, entradas->b04_2018.altura,
                         indice == 2 ? 3 : 2, pixels[indice]};
        if (!montar_caminho(caminho, sizeof(caminho), diretorio, nomes[indice]) ||
            !gravar_imagem(caminho, &imagem)) {
            return 0;
        }
    }
    char caminho[4096];
    return montar_caminho(caminho, sizeof(caminho), diretorio, "resultado.json") &&
           gravar_resultado(caminho, resultado);
}

static const char *nome_tamanho(const char *diretorio) {
    const char *nome = diretorio;
    for (const char *caractere = diretorio; *caractere; caractere++) {
        if ((*caractere == '/' || *caractere == '\\') && caractere[1]) {
            nome = caractere + 1;
        }
    }
    return nome;
}

int main(int quantidade, char **argumentos) {
    Opcoes opcoes;
    Entradas entradas = {0};
    Buffers buffers = {0};
    Resultado resultado;
    if (!ler_opcoes(quantidade, argumentos, &opcoes)) {
        fprintf(stderr, "Uso: %s entrada saida [--repeticoes N] [--sem-saida]\n", argumentos[0]);
        return 1;
    }
    double inicio = tempo_atual();
    if (!ler_entradas(opcoes.entrada, &entradas)) {
        liberar_entradas(&entradas);
        return 1;
    }
    double leitura = tempo_atual() - inicio;
    size_t pixels = (size_t)entradas.b04_2018.largura * entradas.b04_2018.altura;
    if (!alocar_buffers(&buffers, pixels)) {
        fprintf(stderr, "Memoria insuficiente\n");
        liberar_entradas(&entradas);
        return 1;
    }
    for (int repeticao = 1; repeticao <= opcoes.repeticoes; repeticao++) {
        inicio = tempo_atual();
        processar_sequencial(entradas.b04_2018.pixels, entradas.b08_2018.pixels,
                             entradas.b04_2024.pixels, entradas.b08_2024.pixels,
                             (int)entradas.b04_2018.largura, (int)entradas.b04_2018.altura,
                             &buffers, &resultado);
        double calculo = tempo_atual() - inicio;
        imprimir_tempo(nome_tamanho(opcoes.entrada), entradas.b04_2018.largura,
                       entradas.b04_2018.altura, repeticao, leitura, calculo, &resultado);
    }
    int sucesso = opcoes.sem_saida || gravar_saidas(opcoes.saida, &entradas, &buffers, &resultado);
    if (!sucesso) {
        fprintf(stderr, "Falha ao gravar saidas\n");
    }
    liberar_buffers(&buffers);
    liberar_entradas(&entradas);
    return sucesso ? 0 : 1;
}
