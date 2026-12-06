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
#include "processamento_mpi.h"
#include <mpi.h>
#include <inttypes.h>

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
    int rank;
    int processos;
    int sucesso = 1;
    MPI_Init(&quantidade, &argumentos);
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &processos);

    Opcoes opcoes;
    Entradas entradas = {0};
    Buffers buffers = {0};
    BuffersMPI buffers_locais = {0};
    Resultado resultado = {0};
    double leitura = 0;
    if (!ler_opcoes(quantidade, argumentos, &opcoes)) {
        if (!rank) {
            fprintf(stderr, "Uso: %s entrada saida [--repeticoes N] [--sem-saida]\n", argumentos[0]);
        }
        MPI_Finalize();
        return 1;
    }
    if (!rank) {
        double inicio = MPI_Wtime();
        sucesso = ler_entradas(opcoes.entrada, &entradas);
        leitura = MPI_Wtime() - inicio;
    }
    /* Os outros ranks precisam saber se podem continuar apos a leitura. */
    MPI_Bcast(&sucesso, 1, MPI_INT, 0, MPI_COMM_WORLD);
    if (!sucesso) {
        liberar_entradas(&entradas);
        MPI_Finalize();
        return 1;
    }
    unsigned dimensoes[2];
    if (!rank) {
        dimensoes[0] = entradas.b04_2018.largura;
        dimensoes[1] = entradas.b04_2018.altura;
    }
    /* Cada rank precisa das dimensoes para dividir as linhas e alocar suas faixas. */
    MPI_Bcast(dimensoes, 2, MPI_UNSIGNED, 0, MPI_COMM_WORLD);
    if (!rank) {
        size_t pixels = (size_t)dimensoes[0] * dimensoes[1];
        buffers.delta = malloc(pixels * sizeof(float));
        buffers.bordas = malloc(pixels * sizeof(float));
        buffers.mascara = malloc(pixels * sizeof(uint8_t));
        sucesso = buffers.delta && buffers.bordas && buffers.mascara;
    }
    /* Sem as imagens completas no rank 0, a coleta nao pode ocorrer. */
    MPI_Bcast(&sucesso, 1, MPI_INT, 0, MPI_COMM_WORLD);
    if (!sucesso) {
        if (!rank) {
            fprintf(stderr, "Memoria insuficiente\n");
        }
        MPI_Abort(MPI_COMM_WORLD, 1);
    }
    if (!alocar_buffers_mpi(&buffers_locais, (int)dimensoes[0], (int)dimensoes[1], MPI_COMM_WORLD)) {
        if (!rank) {
            fprintf(stderr, "Memoria insuficiente ou dimensoes/processos invalidos\n");
        }
        MPI_Abort(MPI_COMM_WORLD, 1);
    }
    for (int repeticao = 1; repeticao <= opcoes.repeticoes; repeticao++) {
        TemposMPI tempos;
        processar_mpi(entradas.b04_2018.pixels, entradas.b08_2018.pixels,
                      entradas.b04_2024.pixels, entradas.b08_2024.pixels,
                      MPI_COMM_WORLD, &buffers_locais, buffers.delta, buffers.bordas,
                      buffers.mascara, &resultado, &tempos);
        if (!rank) {
            printf("{\"versao\":\"mpi\",\"tamanho\":\"%s\",\"largura\":%u,\"altura\":%u,"
                   "\"repeticao\":%d,\"processos\":%d,\"bloco\":null,"
                   "\"tempos\":{\"leitura\":%.6f,\"distribuicao\":%.6f,\"halo\":%.6f,"
                   "\"computacao\":%.6f,\"reducao\":%.6f,\"coleta\":%.6f,\"calculo\":%.6f,\"total\":%.6f},"
                   "\"pixels_desmatados\":%" PRIu64 ",\"area_ha\":%.2f}\n",
                   nome_tamanho(opcoes.entrada), dimensoes[0], dimensoes[1], repeticao, processos,
                   leitura, tempos.distribuicao, tempos.halo, tempos.computacao, tempos.reducao,
                   tempos.coleta, tempos.calculo, leitura + tempos.calculo,
                   resultado.pixels_desmatados, resultado.pixels_desmatados * 0.01);
            fflush(stdout);
        }
    }
    liberar_buffers_mpi(&buffers_locais);
    if (!rank) {
        sucesso = opcoes.sem_saida || gravar_saidas(opcoes.saida, &entradas, &buffers, &resultado);
        if (!sucesso) {
            fprintf(stderr, "Falha ao gravar saidas\n");
        }
        free(buffers.delta);
        free(buffers.bordas);
        free(buffers.mascara);
        liberar_entradas(&entradas);
    }
    /* Todos retornam o estado da gravacao realizada pelo rank 0. */
    MPI_Bcast(&sucesso, 1, MPI_INT, 0, MPI_COMM_WORLD);
    MPI_Finalize();
    return sucesso ? 0 : 1;
}
