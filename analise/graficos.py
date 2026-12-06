from dados_relatorio import RAIZ, TAMANHOS, PROCESSOS, carregar, unico, melhor, ajustar_amdahl
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

plt.rcParams.update({'font.size': 10, 'font.family': 'sans-serif', 'text.color': '#1F2A26', 'axes.labelcolor': '#1F2A26', 'xtick.color': '#1F2A26', 'ytick.color': '#1F2A26', 'axes.edgecolor': '#9DAAA4', 'grid.color': '#DDE3DF', 'figure.facecolor': 'white', 'axes.facecolor': 'white', 'savefig.facecolor': 'white', 'svg.fonttype': 'none'})
CORES = ['#A9DDE0', '#70B8BC', '#2E8C93', '#15575D']
DESTINO = RAIZ / 'relatorio/figuras'


def salvar(figura, nome):
    figura.savefig(DESTINO / f'{nome}.svg', bbox_inches='tight')
    figura.savefig(DESTINO / f'{nome}.png', dpi=300, bbox_inches='tight')
    plt.close(figura)


def main():
    DESTINO.mkdir(parents=True, exist_ok=True)
    dados = carregar()
    seq = {t: unico(dados, versao='sequencial', tamanho=t) for t in TAMANHOS}
    mpi = {(t, p): unico(dados, versao='mpi', tamanho=t, processos=p) for t in TAMANHOS for p in PROCESSOS}
    pixels = [seq[t]['largura'] * seq[t]['altura'] for t in TAMANHOS]
    fig, ax = plt.subplots(figsize=(6.3, 3.8), layout='constrained')
    for versao, cor in [('sequencial', '#6B7F75'), ('mpi', '#2E8C93'), ('hip', '#1B5E63')]:
        itens = [seq[t] if versao == 'sequencial' else melhor(dados, versao, t) for t in TAMANHOS]
        ax.errorbar(pixels, [i['tempos']['calculo'] for i in itens], yerr=[i['desvios']['calculo'] for i in itens], marker='o', capsize=3, color=cor, label=versao.upper() if versao != 'sequencial' else 'Sequencial')
    ax.set(xscale='log', yscale='log', xlabel='Pixels do recorte', ylabel='Tempo de cálculo (s)')
    ax.set_xticks(pixels, TAMANHOS)
    ax.grid(True, which='both')
    ax.legend()
    salvar(fig, 'fig_tempos')
    for eficiencia in (False, True):
        fig, ax = plt.subplots(figsize=(6.3, 3.8), layout='constrained')
        for t, cor in zip(TAMANHOS, CORES):
            valores = [seq[t]['tempos']['calculo'] / mpi[t, p]['tempos']['calculo'] for p in PROCESSOS]
            if eficiencia:
                valores = [100 * v / p for v, p in zip(valores, PROCESSOS)]
            ax.plot(PROCESSOS, valores, marker='o', color=cor, label=t)
        if not eficiencia:
            ax.plot(PROCESSOS, PROCESSOS, '--', color='#6B7F75', label='Ideal')
            f = ajustar_amdahl(dados, 'g')
            x = np.linspace(1, 16, 200)
            ax.plot(x, 1 / (f + (1 - f) / x), ':', color='#1F2A26', label=f'Amdahl g (f = {100*f:.1f}%)'.replace('.', ','))
            ax.axvspan(8, 16, color='#DDE3DF', alpha=.6, zorder=0)
            ax.text(12, .97, 'threads SMT', transform=ax.get_xaxis_transform(), ha='center', va='top')
        ax.set(xlabel='Processos', ylabel='Eficiência (%)' if eficiencia else 'Speedup', xticks=PROCESSOS)
        ax.grid(True)
        ax.legend(ncol=2)
        salvar(fig, 'fig_eficiencia_mpi' if eficiencia else 'fig_speedup_mpi')
    fig, ax = plt.subplots(figsize=(6.3, 3.8), layout='constrained')
    comp = np.array([mpi['g', p]['tempos']['computacao'] for p in PROCESSOS])
    comunic = np.array([sum(mpi['g', p]['tempos'][k] for k in ('distribuicao', 'halo', 'reducao', 'coleta')) for p in PROCESSOS])
    percent = 100 * comp / (comp + comunic)
    ax.bar(range(5), percent, color='#2E8C93', label='Computação')
    ax.bar(range(5), 100-percent, bottom=percent, color='#C9A24A', label='Comunicação')
    for x, v in enumerate(percent):
        ax.text(x, v/2, f'{v:.0f}%', ha='center', va='center', color='white')
        ax.text(x, v+(100-v)/2, f'{100-v:.0f}%', ha='center', va='center', fontsize=9)
    ax.set(xticks=range(5), xticklabels=PROCESSOS, xlabel='Processos', ylabel='Participação na soma das fases (%)', ylim=(0, 105))
    ax.legend(ncol=2, loc='lower left')
    salvar(fig, 'fig_composicao_mpi')
    fig, axes = plt.subplots(1, 2, figsize=(6.3, 3.8), layout='constrained')
    blocos = ('8x8', '16x16', '32x8', '32x32')
    configs = [(m, h) for m in ('global', 'compartilhada') for h in ('pageable', 'pinned')]
    valores = [[[1000 * unico(dados, versao='hip', tamanho=t, bloco=b, memoria=m, host=h)['tempos']['kernels'] for m, h in configs] for b in blocos] for t in ('m', 'g')]
    vmax = np.max(valores)
    for ax, t, matriz in zip(axes, ('m', 'g'), valores):
        imagem = ax.imshow(matriz, cmap='YlGnBu', vmin=0, vmax=vmax, aspect='auto')
        ax.set(xticks=range(4), xticklabels=['global\npageable', 'global\npinned', 'comp.\npageable', 'comp.\npinned'], yticks=range(4), yticklabels=blocos, xlabel=f'{t}: memória / host', ylabel='Bloco')
        for i in range(4):
            for j in range(4):
                ax.text(j, i, f'{matriz[i][j]:.1f}', ha='center', va='center', color='white' if matriz[i][j] > vmax*.6 else '#1F2A26', fontsize=9)
    fig.colorbar(imagem, ax=axes, label='Kernels (ms)', shrink=.8)
    salvar(fig, 'fig_hip_blocos')
    fig, axes = plt.subplots(1, 2, figsize=(6.3, 3.6), layout='constrained')
    ax = axes[0]
    inicio = np.zeros(4)
    for fase, cor in [('h2d', '#1B5E63'), ('kernels', '#4FB3B9'), ('d2h', '#A9DDE0')]:
        valores = np.array([melhor(dados, 'hip', t)['tempos'][fase] * 1000 for t in TAMANHOS])
        ax.barh(TAMANHOS, valores, left=inicio, color=cor, label={'h2d': 'Cópia para a GPU', 'kernels': 'Kernels', 'd2h': 'Cópia para o host'}[fase])
        inicio += valores
    for y, t in enumerate(TAMANHOS):
        item = melhor(dados, 'hip', t)['tempos']
        ax.text(inicio[y], y, f" {(item['h2d']+item['d2h'])/item['calculo']*100:.0f}% cópia", va='center', fontsize=9)
    ax.set(xlabel='Tempo das fases (ms)', xlim=(0, max(inicio) * 1.42))
    ax.legend(ncol=3, fontsize=9, loc='upper center', bbox_to_anchor=(.5, 1.16))
    ax = axes[1]
    y = np.arange(4)
    for desloc, host, cor in [(-.18, 'pageable', '#6B7F75'), (.18, 'pinned', '#2E8C93')]:
        valores = [1000 * unico(dados, versao='hip', tamanho=t, bloco='16x16', memoria='global', host=host)['tempos']['calculo'] for t in TAMANHOS]
        ax.barh(y + desloc, valores, height=.36, label=host, color=cor)
    ax.set(yticks=y, yticklabels=TAMANHOS, xlabel='Cálculo 16x16 global (ms)')
    ax.legend(fontsize=9, loc='upper center', bbox_to_anchor=(.5, 1.16), ncol=2)
    salvar(fig, 'fig_hip_copias')
    real = np.asarray(Image.open(RAIZ / 'frontend/public/visual/m/real_2024.webp').convert('RGB'))
    mascara = np.asarray(Image.open(RAIZ / 'frontend/public/visual/m/mascara.png').convert('RGBA'))
    fig, ax = plt.subplots(figsize=(6.3, 6.3), layout='constrained')
    ax.imshow(real)
    ax.imshow(mascara)
    largura = real.shape[1] * 10000 / 54900
    x = real.shape[1] * .06
    y = real.shape[0] * .92
    ax.plot([x, x + largura], [y, y], color='white', linewidth=5, solid_capstyle='butt')
    ax.text(x + largura/2, y - real.shape[0]*.02, '10 km', color='white', ha='center', va='bottom', fontsize=10, bbox={'facecolor': '#1F2A26', 'alpha': .7, 'pad': 2, 'edgecolor': 'none'})
    ax.axis('off')
    fig.savefig(DESTINO / 'fig_mapa.png', dpi=300, bbox_inches='tight')
    plt.close(fig)
    fig, axes = plt.subplots(1, 6, figsize=(6.3, 1.8), layout='constrained')
    for ax, arquivo, titulo in zip(axes, ('ndvi_2018', 'ndvi_2024', 'suave_2024', 'delta', 'sobel', 'mascara'), ('NDVI 2018', 'NDVI 2024', 'Gaussiano', 'ΔNDVI', 'Sobel', 'Máscara')):
        ax.imshow(Image.open(RAIZ / f'frontend/public/visual/pipeline/{arquivo}.png'))
        ax.set_title(titulo, fontsize=10)
        ax.axis('off')
    fig.savefig(DESTINO / 'fig_pipeline.png', dpi=300, bbox_inches='tight')
    plt.close(fig)


if __name__ == '__main__':
    main()
