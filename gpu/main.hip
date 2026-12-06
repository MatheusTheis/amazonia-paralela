#include <hip/hip_runtime.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <direct.h>
#define CRIAR_DIRETORIO(caminho) _mkdir(caminho)
extern "C" {
#include "../comum/imagem.h"
#include "../comum/saida_json.h"
}
#include "../comum/tempo.h"
#include "kernels.h"
#define VERIFICAR_HIP(chamada) do { \
    hipError_t erro = (chamada); \
    if (erro != hipSuccess) { \
        fprintf(stderr, "HIP: %s (%s:%d)\n", hipGetErrorString(erro), __FILE__, __LINE__); \
        exit(1); \
    } \
} while (0)
typedef struct {
    Imagem b04_2018;
    Imagem b08_2018;
    Imagem b04_2024;
    Imagem b08_2024;
} Entradas;
typedef struct {
    float *delta;
    float *bordas;
    uint8_t *mascara;
} Saidas;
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
                         const Saidas *buffers, const Resultado *resultado) {
    if (!criar_diretorios(diretorio)) {
        return 0;
    }
    const char *nomes[] = {"delta.bin", "sobel.bin", "mascara.bin"};
    void *pixels[] = {buffers->delta, buffers->bordas, buffers->mascara};
    for (int indice = 0; indice < 3; indice++) {
        char caminho[4096];
        Imagem imagem = {entradas->b04_2018.largura, entradas->b04_2018.altura,
                         (uint32_t)(indice == 2 ? 3 : 2), pixels[indice]};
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


typedef struct {
    const char *entrada;
    const char *saida;
    const char *memoria;
    const char *host;
    int largura_bloco;
    int altura_bloco;
    int repeticoes;
    int sem_saida;
} OpcoesGPU;

typedef struct {
    void *fixos[7];
    Saidas saidas;
} MemoriaHost;

static int ler_argumentos(int quantidade, char **argumentos, OpcoesGPU *opcoes) {
    if (quantidade < 3) {
        fprintf(stderr, "Uso: %s entrada saida [--repeticoes N] [--sem-saida] "
                "[--bloco LxA] [--memoria global|compartilhada] [--host pageable|pinned]\n", argumentos[0]);
        return 0;
    }
    opcoes->entrada = argumentos[1];
    opcoes->saida = argumentos[2];
    opcoes->memoria = "global";
    opcoes->host = "pageable";
    opcoes->largura_bloco = 16;
    opcoes->altura_bloco = 16;
    opcoes->repeticoes = 1;
    opcoes->sem_saida = 0;
    for (int indice = 3; indice < quantidade; indice++) {
        const char *opcao = argumentos[indice];
        if (!strcmp(opcao, "--sem-saida")) {
            opcoes->sem_saida = 1;
            continue;
        }
        if (strcmp(opcao, "--repeticoes") && strcmp(opcao, "--bloco") &&
            strcmp(opcao, "--memoria") && strcmp(opcao, "--host")) {
            fprintf(stderr, "Opcao desconhecida: %s\n", opcao);
            return 0;
        }
        if (indice + 1 >= quantidade) {
            fprintf(stderr, "Falta valor para %s\n", opcao);
            return 0;
        }
        const char *valor = argumentos[++indice];
        if (!strcmp(opcao, "--repeticoes")) {
            char *fim;
            long numero = strtol(valor, &fim, 10);
            if (fim == valor || *fim || numero < 1 || numero > INT_MAX) {
                fprintf(stderr, "Repeticoes invalido: %s\n", valor);
                return 0;
            }
            opcoes->repeticoes = (int)numero;
        } else if (!strcmp(opcao, "--bloco")) {
            char extra;
            int largura;
            int altura;
            if (sscanf(valor, "%dx%d%c", &largura, &altura, &extra) != 2 ||
                largura < 1 || altura < 1 || largura > 1024 || altura > 1024 ||
                largura * altura > 1024) {
                fprintf(stderr, "Bloco invalido: %s (use LxA, ate 1024 threads)\n", valor);
                return 0;
            }
            opcoes->largura_bloco = largura;
            opcoes->altura_bloco = altura;
        } else if (!strcmp(opcao, "--memoria")) {
            if (strcmp(valor, "global") && strcmp(valor, "compartilhada")) {
                fprintf(stderr, "Memoria invalida: %s (use global ou compartilhada)\n", valor);
                return 0;
            }
            opcoes->memoria = valor;
        } else {
            if (strcmp(valor, "pageable") && strcmp(valor, "pinned")) {
                fprintf(stderr, "Host invalido: %s (use pageable ou pinned)\n", valor);
                return 0;
            }
            opcoes->host = valor;
        }
    }
    return 1;
}

static int alocar_host(Entradas *entradas, MemoriaHost *host, OpcoesGPU *opcoes, size_t pixels) {
    Imagem *imagens[] = {&entradas->b04_2018, &entradas->b08_2018,
                         &entradas->b04_2024, &entradas->b08_2024};
    size_t tamanhos[] = {pixels * 2, pixels * 2, pixels * 2, pixels * 2,
                         pixels * 4, pixels * 4, pixels};
    /* Pinned evita a copia intermediaria do driver e pode acelerar o DMA. */
    if (!strcmp(opcoes->host, "pinned")) {
        int sucesso = 1;
        for (int indice = 0; indice < 7; indice++) {
            hipError_t erro = hipHostMalloc(&host->fixos[indice], tamanhos[indice]);
            if (erro != hipSuccess) {
                fprintf(stderr, "Memoria pinned indisponivel: %s; usando pageable.\n", hipGetErrorString(erro));
                sucesso = 0;
                break;
            }
        }
        if (!sucesso) {
            for (int indice = 0; indice < 7; indice++) {
                if (host->fixos[indice]) {
                    VERIFICAR_HIP(hipHostFree(host->fixos[indice]));
                }
            }
            memset(host->fixos, 0, sizeof(host->fixos));
            opcoes->host = "pageable";
        } else {
            for (int indice = 0; indice < 4; indice++) {
                memcpy(host->fixos[indice], imagens[indice]->pixels, tamanhos[indice]);
                free(imagens[indice]->pixels);
                imagens[indice]->pixels = host->fixos[indice];
            }
        }
    }
    host->saidas.delta = (float *)(host->fixos[4] ? host->fixos[4] : malloc(tamanhos[4]));
    host->saidas.bordas = (float *)(host->fixos[5] ? host->fixos[5] : malloc(tamanhos[5]));
    host->saidas.mascara = (uint8_t *)(host->fixos[6] ? host->fixos[6] : malloc(tamanhos[6]));
    if (!host->saidas.delta || !host->saidas.bordas || !host->saidas.mascara) {
        fprintf(stderr, "Memoria insuficiente para as saidas\n");
        return 0;
    }
    return 1;
}

static void liberar_host(Entradas *entradas, MemoriaHost *host, const OpcoesGPU *opcoes) {
    if (!strcmp(opcoes->host, "pinned")) {
        for (int indice = 0; indice < 7; indice++) {
            VERIFICAR_HIP(hipHostFree(host->fixos[indice]));
        }
    } else {
        liberar_entradas(entradas);
        free(host->saidas.delta);
        free(host->saidas.bordas);
        free(host->saidas.mascara);
    }
}

static void alocar_gpu(DadosGPU *dados, size_t pixels) {
    /* As alocacoes ficam fora das repeticoes para nao entrar na medicao. */
    VERIFICAR_HIP(hipMalloc((void **)&dados->b04_2018, pixels * 2));
    VERIFICAR_HIP(hipMalloc((void **)&dados->b08_2018, pixels * 2));
    VERIFICAR_HIP(hipMalloc((void **)&dados->b04_2024, pixels * 2));
    VERIFICAR_HIP(hipMalloc((void **)&dados->b08_2024, pixels * 2));
    VERIFICAR_HIP(hipMalloc((void **)&dados->ndvi_2018, pixels * sizeof(float)));
    VERIFICAR_HIP(hipMalloc((void **)&dados->suave_2018, pixels * sizeof(float)));
    VERIFICAR_HIP(hipMalloc((void **)&dados->ndvi_2024, pixels * sizeof(float)));
    VERIFICAR_HIP(hipMalloc((void **)&dados->suave_2024, pixels * sizeof(float)));
    VERIFICAR_HIP(hipMalloc((void **)&dados->mascara, pixels));
    VERIFICAR_HIP(hipMalloc((void **)&dados->contagens, 258 * sizeof(unsigned long long)));
}

static void liberar_gpu(DadosGPU *dados) {
    VERIFICAR_HIP(hipFree(dados->b04_2018));
    VERIFICAR_HIP(hipFree(dados->b08_2018));
    VERIFICAR_HIP(hipFree(dados->b04_2024));
    VERIFICAR_HIP(hipFree(dados->b08_2024));
    VERIFICAR_HIP(hipFree(dados->ndvi_2018));
    VERIFICAR_HIP(hipFree(dados->suave_2018));
    VERIFICAR_HIP(hipFree(dados->ndvi_2024));
    VERIFICAR_HIP(hipFree(dados->suave_2024));
    VERIFICAR_HIP(hipFree(dados->mascara));
    VERIFICAR_HIP(hipFree(dados->contagens));
}

static void copiar_entradas_para_gpu(const Entradas *entradas, DadosGPU *dados, size_t pixels) {
    /* As quatro bandas sao necessarias para o NDVI e a validade dos pixels. */
    VERIFICAR_HIP(hipMemcpy(dados->b04_2018, entradas->b04_2018.pixels, pixels * 2, hipMemcpyHostToDevice));
    VERIFICAR_HIP(hipMemcpy(dados->b08_2018, entradas->b08_2018.pixels, pixels * 2, hipMemcpyHostToDevice));
    VERIFICAR_HIP(hipMemcpy(dados->b04_2024, entradas->b04_2024.pixels, pixels * 2, hipMemcpyHostToDevice));
    VERIFICAR_HIP(hipMemcpy(dados->b08_2024, entradas->b08_2024.pixels, pixels * 2, hipMemcpyHostToDevice));
}

static void executar_kernels(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco,
                             const OpcoesGPU *opcoes, hipEvent_t *eventos) {
    /* Os eventos delimitam cada etapa sem alterar a ordem dos kernels. */
    executar_ndvi(dados, largura, altura, grade, bloco);
    VERIFICAR_HIP(hipGetLastError());
    VERIFICAR_HIP(hipEventRecord(eventos[2]));
    executar_gauss(dados, largura, altura, grade, bloco, !strcmp(opcoes->memoria, "compartilhada"));
    VERIFICAR_HIP(hipGetLastError());
    VERIFICAR_HIP(hipEventRecord(eventos[3]));
    executar_delta(dados, largura, altura, grade, bloco);
    VERIFICAR_HIP(hipGetLastError());
    VERIFICAR_HIP(hipEventRecord(eventos[4]));
    VERIFICAR_HIP(hipMemsetAsync(dados->contagens, 0, 258 * sizeof(unsigned long long)));
    executar_histograma(dados, largura, altura, grade, bloco);
    VERIFICAR_HIP(hipGetLastError());
    VERIFICAR_HIP(hipEventRecord(eventos[5]));
}

static void copiar_saidas_para_cpu(const DadosGPU *dados, Saidas *saidas, size_t pixels,
                                   unsigned long long *contagens) {
    /* A sincronizacao garante que os kernels terminaram antes de ler os resultados. */
    VERIFICAR_HIP(hipDeviceSynchronize());
    VERIFICAR_HIP(hipMemcpy(saidas->delta, dados->ndvi_2018, pixels * 4, hipMemcpyDeviceToHost));
    VERIFICAR_HIP(hipMemcpy(saidas->bordas, dados->ndvi_2024, pixels * 4, hipMemcpyDeviceToHost));
    VERIFICAR_HIP(hipMemcpy(saidas->mascara, dados->mascara, pixels, hipMemcpyDeviceToHost));
    VERIFICAR_HIP(hipMemcpy(contagens, dados->contagens, 258 * sizeof(unsigned long long), hipMemcpyDeviceToHost));
}

static void imprimir_tempos_gpu(const OpcoesGPU *opcoes, const hipDeviceProp_t *dispositivo,
                                int largura, int altura, int repeticao, double leitura,
                                const float *tempos, float total, const Resultado *resultado) {
    double kernels = (tempos[1] + tempos[2] + tempos[3] + tempos[4]) / 1000.0;
    printf("{\"versao\":\"hip\",\"tamanho\":\"%s\",\"largura\":%d,\"altura\":%d,"
           "\"repeticao\":%d,\"processos\":1,\"bloco\":\"%dx%d\",\"memoria\":\"%s\","
           "\"host\":\"%s\",\"gpu\":\"%s\",\"tempos\":{\"leitura\":%.6f,\"h2d\":%.6f,"
           "\"k_ndvi\":%.6f,\"k_gauss\":%.6f,\"k_delta_sobel_mascara\":%.6f,"
           "\"k_histograma\":%.6f,\"kernels\":%.6f,\"d2h\":%.6f,\"calculo\":%.6f,"
           "\"total\":%.6f},\"pixels_desmatados\":%llu,\"area_ha\":%.2f}\n",
           nome_tamanho(opcoes->entrada), largura, altura, repeticao, opcoes->largura_bloco,
           opcoes->altura_bloco, opcoes->memoria, opcoes->host, dispositivo->name, leitura,
           tempos[0] / 1000.0, tempos[1] / 1000.0, tempos[2] / 1000.0,
           tempos[3] / 1000.0, tempos[4] / 1000.0, kernels, tempos[5] / 1000.0,
           total / 1000.0, leitura + total / 1000.0,
           (unsigned long long)resultado->pixels_desmatados, resultado->pixels_desmatados * 0.01);
}

static void processar_gpu(const Entradas *entradas, MemoriaHost *host, DadosGPU *dados,
                          const OpcoesGPU *opcoes, const hipDeviceProp_t *dispositivo,
                          double leitura, Resultado *resultado) {
    int largura = (int)entradas->b04_2018.largura;
    int altura = (int)entradas->b04_2018.altura;
    size_t pixels = (size_t)largura * altura;
    dim3 bloco(opcoes->largura_bloco, opcoes->altura_bloco);
    dim3 grade((largura + opcoes->largura_bloco - 1) / opcoes->largura_bloco,
               (altura + opcoes->altura_bloco - 1) / opcoes->altura_bloco);
    hipEvent_t eventos[7];
    for (int indice = 0; indice < 7; indice++) {
        VERIFICAR_HIP(hipEventCreate(&eventos[indice]));
    }
    unsigned long long contagens[258];
    for (int repeticao = 1; repeticao <= opcoes->repeticoes; repeticao++) {
        VERIFICAR_HIP(hipEventRecord(eventos[0]));
        copiar_entradas_para_gpu(entradas, dados, pixels);
        VERIFICAR_HIP(hipEventRecord(eventos[1]));
        executar_kernels(dados, largura, altura, grade, bloco, opcoes, eventos);
        copiar_saidas_para_cpu(dados, &host->saidas, pixels, contagens);
        VERIFICAR_HIP(hipEventRecord(eventos[6]));
        VERIFICAR_HIP(hipEventSynchronize(eventos[6]));
        float tempos[6];
        float total;
        for (int indice = 0; indice < 6; indice++) {
            VERIFICAR_HIP(hipEventElapsedTime(&tempos[indice], eventos[indice], eventos[indice + 1]));
        }
        VERIFICAR_HIP(hipEventElapsedTime(&total, eventos[0], eventos[6]));
        for (int indice = 0; indice < 256; indice++) {
            resultado->histograma[indice] = contagens[indice];
        }
        resultado->pixels_validos = contagens[256];
        resultado->pixels_desmatados = contagens[257];
        imprimir_tempos_gpu(opcoes, dispositivo, largura, altura, repeticao, leitura, tempos, total, resultado);
    }
    for (int indice = 0; indice < 7; indice++) {
        VERIFICAR_HIP(hipEventDestroy(eventos[indice]));
    }
}

int main(int quantidade, char **argumentos) {
    OpcoesGPU opcoes;
    Entradas entradas = {};
    MemoriaHost host = {};
    DadosGPU dados = {};
    Resultado resultado = {};
    if (!ler_argumentos(quantidade, argumentos, &opcoes)) {
        return 1;
    }
    double inicio = tempo_atual();
    if (!ler_entradas(opcoes.entrada, &entradas)) {
        liberar_entradas(&entradas);
        return 1;
    }
    double leitura = tempo_atual() - inicio;
    size_t pixels = (size_t)entradas.b04_2018.largura * entradas.b04_2018.altura;
    if (!alocar_host(&entradas, &host, &opcoes, pixels)) {
        liberar_host(&entradas, &host, &opcoes);
        return 1;
    }
    alocar_gpu(&dados, pixels);
    hipDeviceProp_t dispositivo;
    int numero;
    VERIFICAR_HIP(hipGetDevice(&numero));
    VERIFICAR_HIP(hipGetDeviceProperties(&dispositivo, numero));
    if (opcoes.largura_bloco > dispositivo.maxThreadsDim[0] ||
        opcoes.altura_bloco > dispositivo.maxThreadsDim[1] ||
        opcoes.largura_bloco * opcoes.altura_bloco > dispositivo.maxThreadsPerBlock) {
        fprintf(stderr, "Bloco %dx%d excede os limites da GPU\n", opcoes.largura_bloco, opcoes.altura_bloco);
        liberar_gpu(&dados);
        liberar_host(&entradas, &host, &opcoes);
        return 1;
    }
    processar_gpu(&entradas, &host, &dados, &opcoes, &dispositivo, leitura, &resultado);
    int sucesso = opcoes.sem_saida || gravar_saidas(opcoes.saida, &entradas, &host.saidas, &resultado);
    if (!sucesso) {
        fprintf(stderr, "Falha ao gravar saidas\n");
    }
    liberar_gpu(&dados);
    liberar_host(&entradas, &host, &opcoes);
    return sucesso ? 0 : 1;
}
