#include "kernels.h"
#include "../comum/algoritmo.h"

__global__ void k_ndvi(DadosGPU dados, int largura, int altura) {
    int coluna = blockIdx.x * blockDim.x + threadIdx.x;
    int linha = blockIdx.y * blockDim.y + threadIdx.y;
    if (coluna >= largura || linha >= altura) {
        return;
    }
    size_t indice = (size_t)linha * largura + coluna;
    dados.ndvi_2018[indice] = ndvi(dados.b04_2018[indice], dados.b08_2018[indice]);
    dados.ndvi_2024[indice] = ndvi(dados.b04_2024[indice], dados.b08_2024[indice]);
}

__global__ void k_gauss(DadosGPU dados, int largura, int altura) {
    int coluna = blockIdx.x * blockDim.x + threadIdx.x;
    int linha = blockIdx.y * blockDim.y + threadIdx.y;
    if (coluna >= largura || linha >= altura) {
        return;
    }
    size_t indice = (size_t)linha * largura + coluna;
    for (int ano = 0; ano < 2; ano++) {
        const float *entrada = ano == 0 ? dados.ndvi_2018 : dados.ndvi_2024;
        float *saida = ano == 0 ? dados.suave_2018 : dados.suave_2024;
        saida[indice] = gaussiano(entrada, largura, altura, coluna, linha);
    }
}

__global__ void k_gauss_compartilhada(DadosGPU dados, int largura, int altura) {
    /* Cada pixel pode ser lido por ate 25 threads vizinhas.
       O tile com halo evita buscar cada leitura na memoria global. */
    extern __shared__ float tile[];
    int coluna_local = threadIdx.x;
    int linha_local = threadIdx.y;
    int coluna = blockIdx.x * blockDim.x + coluna_local;
    int linha = blockIdx.y * blockDim.y + linha_local;
    int largura_tile = blockDim.x + 4;
    int altura_tile = blockDim.y + 4;
    int indice_thread = linha_local * blockDim.x + coluna_local;
    int total_threads = blockDim.x * blockDim.y;
    for (int ano = 0; ano < 2; ano++) {
        const float *entrada = ano == 0 ? dados.ndvi_2018 : dados.ndvi_2024;
        float *saida = ano == 0 ? dados.suave_2018 : dados.suave_2024;
        for (int indice = indice_thread; indice < largura_tile * altura_tile; indice += total_threads) {
            int coluna_global = limitar((int)(blockIdx.x * blockDim.x) + indice % largura_tile - 2, largura);
            int linha_global = limitar((int)(blockIdx.y * blockDim.y) + indice / largura_tile - 2, altura);
            tile[indice] = entrada[(size_t)linha_global * largura + coluna_global];
        }
        __syncthreads();
        if (coluna < largura && linha < altura) {
            saida[(size_t)linha * largura + coluna] = gaussiano(tile, largura_tile, altura_tile, coluna_local + 2, linha_local + 2);
        }
        __syncthreads();
    }
}

__global__ void k_delta_sobel_mascara(DadosGPU dados, int largura, int altura) {
    int coluna = blockIdx.x * blockDim.x + threadIdx.x;
    int linha = blockIdx.y * blockDim.y + threadIdx.y;
    if (coluna >= largura || linha >= altura) {
        return;
    }
    size_t indice = (size_t)linha * largura + coluna;
    int valido = dados.b04_2018[indice] && dados.b08_2018[indice] && dados.b04_2024[indice] && dados.b08_2024[indice];
    float delta = dados.suave_2024[indice] - dados.suave_2018[indice];
    /* Reusar os buffers de NDVI para delta e Sobel faz o xg caber em 16 GB. */
    dados.ndvi_2018[indice] = delta;
    dados.ndvi_2024[indice] = sobel(dados.suave_2024, largura, altura, coluna, linha);
    dados.mascara[indice] = classificar(valido, dados.suave_2018[indice], dados.suave_2024[indice], delta);
}

__global__ void k_histograma(DadosGPU dados, int largura, int altura) {
    /* O histograma por bloco reduz a disputa nos atomicos globais. */
    __shared__ unsigned int contagens[258];
    int indice_thread = threadIdx.y * blockDim.x + threadIdx.x;
    int total_threads = blockDim.x * blockDim.y;
    for (int indice = indice_thread; indice < 258; indice += total_threads) {
        contagens[indice] = 0;
    }
    __syncthreads();
    int coluna = blockIdx.x * blockDim.x + threadIdx.x;
    int linha = blockIdx.y * blockDim.y + threadIdx.y;
    if (coluna < largura && linha < altura) {
        size_t indice = (size_t)linha * largura + coluna;
        int valido = dados.b04_2018[indice] && dados.b08_2018[indice] && dados.b04_2024[indice] && dados.b08_2024[indice];
        if (valido) {
            atomicAdd(&contagens[faixa_histograma(dados.suave_2024[indice])], 1U);
            atomicAdd(&contagens[256], 1U);
        }
        if (dados.mascara[indice]) {
            atomicAdd(&contagens[257], 1U);
        }
    }
    __syncthreads();
    for (int indice = indice_thread; indice < 258; indice += total_threads) {
        if (contagens[indice]) {
            atomicAdd(&dados.contagens[indice], (unsigned long long)contagens[indice]);
        }
    }
}
void executar_ndvi(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco) {
    hipLaunchKernelGGL(k_ndvi, grade, bloco, 0, 0, *dados, largura, altura);
}
void executar_gauss(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco, int compartilhada) {
    if (compartilhada) {
        hipLaunchKernelGGL(k_gauss_compartilhada, grade, bloco, (bloco.x + 4) * (bloco.y + 4) * sizeof(float), 0, *dados, largura, altura);
    } else {
        hipLaunchKernelGGL(k_gauss, grade, bloco, 0, 0, *dados, largura, altura);
    }
}
void executar_delta(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco) {
    hipLaunchKernelGGL(k_delta_sobel_mascara, grade, bloco, 0, 0, *dados, largura, altura);
}
void executar_histograma(DadosGPU *dados, int largura, int altura, dim3 grade, dim3 bloco) {
    hipLaunchKernelGGL(k_histograma, grade, bloco, 0, 0, *dados, largura, altura);
}
