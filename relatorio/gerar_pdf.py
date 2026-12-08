import argparse
import html
from pathlib import Path
import re
import subprocess
import sys

import markdown
import yaml

PASTA = Path(__file__).resolve().parent
EDGE = Path(r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')


def ler_fonte(arquivo):
    texto = arquivo.read_text(encoding='utf-8-sig')
    partes = re.split(r'^---\s*$', texto, maxsplit=2, flags=re.MULTILINE)
    if len(partes) != 3 or partes[0].strip():
        raise ValueError('O arquivo deve iniciar com um bloco YAML delimitado por ---')
    metadados = yaml.safe_load(partes[1]) or {}
    if not isinstance(metadados, dict):
        raise ValueError('O bloco YAML deve conter campos nomeados')
    return metadados, partes[2]


LEGENDAS = {
    'tab_sequencial': 'Versão sequencial: leitura, tempo de cálculo e área desmatada por recorte',
    'tab_mpi': 'Versão MPI: tempo, speedup e eficiência por número de processos',
    'tab_mpi_fases': 'Versão MPI: tempo médio de cada fase nos recortes g e xg (s)',
    'tab_hip_config': 'Versão HIP: as 16 configurações testadas no recorte g',
    'tab_hip_melhor': 'Versão HIP: melhor configuração de cada recorte',
    'tab_comparacao': 'Comparação entre as três versões',
    'tab_amdahl': 'Lei de Amdahl: fração sequencial ajustada e speedup máximo teórico',
}


def expandir_tabelas(texto):
    def incluir(encontrado):
        nome = encontrado.group(1)
        arquivo = PASTA / 'tabelas' / f'{nome}.md'
        legenda = LEGENDAS.get(nome, nome.removeprefix('tab_').replace('_', ' ').capitalize())
        return f'\nLEGENDA_TABELA_INICIO{legenda}LEGENDA_TABELA_FIM\n\n{arquivo.read_text(encoding="utf-8")}\n'
    return re.sub(r'^\s*\{\{tabela:([a-zA-Z0-9_-]+)\}\}\s*$', incluir, texto, flags=re.MULTILINE)


def criar_html(arquivo):
    metadados, corpo = ler_fonte(arquivo)
    corpo = expandir_tabelas(corpo)
    conversor = markdown.Markdown(extensions=['tables', 'fenced_code', 'toc', 'attr_list'])
    conteudo = conversor.convert(corpo)
    conteudo = re.sub(r'<p>LEGENDA_TABELA_INICIO(.*?)LEGENDA_TABELA_FIM</p>\s*<table>', r'<table><caption>\1</caption>', conteudo, flags=re.DOTALL)
    def figura(encontrado):
        imagem = encontrado.group(1)
        legenda = encontrado.group(2)
        return f'<figure><img {imagem}alt="{legenda}"{encontrado.group(3)}><figcaption>{legenda}</figcaption></figure>'
    conteudo = re.sub(r'<p><img\s+([^>]*?)alt="([^"]*)"([^>]*?)\s*/?></p>', figura, conteudo)
    def campo(nome):
        return html.escape(str(metadados.get(nome, '')))
    logo = (PASTA / 'figuras' / 'logo_unijui.png').as_uri()
    capa = f'''<section class="capa"><div class="capa-instituicao"><img src="{logo}" alt="Unijuí, Universidade Regional"><p class="capa-universidade">{campo('instituicao')}</p><p>{campo('curso')}</p></div><div><h1>{campo('titulo')}</h1><p class="subtitulo">{campo('subtitulo')}</p></div><div><p>{campo('disciplina')}</p><p>{campo('autor')}</p><p>{campo('data')}</p></div></section>'''
    documento = f'''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>{campo('titulo')}</title><link rel="stylesheet" href="{(PASTA / 'estilo.css').as_uri()}"></head><body>{capa}<nav class="sumario"><h1>Sumário</h1>{conversor.toc}</nav><main>{conteudo}</main></body></html>'''
    saida = arquivo.with_suffix('.html')
    saida.write_text(documento, encoding='utf-8')
    return saida


def main():
    parser = argparse.ArgumentParser(description='Gera HTML e PDF a partir do relatório Markdown.')
    parser.add_argument('arquivo', nargs='?', type=Path, default=PASTA / 'relatorio.md')
    parser.add_argument('--somente-html', action='store_true')
    args = parser.parse_args()
    arquivo = args.arquivo.resolve()
    pagina = criar_html(arquivo)
    print(f'HTML: {pagina}')
    if args.somente_html:
        return
    if not EDGE.exists():
        raise FileNotFoundError(f'Edge não encontrado: {EDGE}')
    pdf = arquivo.with_suffix('.pdf')
    comando = [str(EDGE), '--headless', '--disable-gpu', '--no-pdf-header-footer', f'--print-to-pdf={pdf}', pagina.as_uri()]
    subprocess.run(comando, check=True, timeout=120)
    if not pdf.is_file() or pdf.stat().st_size == 0:
        raise RuntimeError('O Edge não produziu o PDF esperado')
    print(f'PDF: {pdf}')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as erro:
        print(f'Erro: {erro}', file=sys.stderr)
        sys.exit(1)
