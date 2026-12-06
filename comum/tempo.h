#ifndef TEMPO_H
#define TEMPO_H

#ifdef _WIN32
#include <windows.h>
static double tempo_atual(void) {
    LARGE_INTEGER contador;
    LARGE_INTEGER frequencia;
    QueryPerformanceCounter(&contador);
    QueryPerformanceFrequency(&frequencia);
    return (double)contador.QuadPart / (double)frequencia.QuadPart;
}
#else
#include <time.h>
static double tempo_atual(void) {
    struct timespec instante;
    clock_gettime(CLOCK_MONOTONIC, &instante);
    return (double)instante.tv_sec + instante.tv_nsec * 1e-9;
}
#endif
#endif
