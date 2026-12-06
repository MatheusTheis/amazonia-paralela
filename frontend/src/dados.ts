import { tamanhos, type Limites, type Resultado, type Resumo, type Tamanho } from './tipos';

async function carregar<T>(url: string): Promise<T> {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`Não foi possível carregar ${url}.`);
  return resposta.json() as Promise<T>;
}

export function carregarLimites(tamanho: Tamanho): Promise<Limites> {
  return carregar(`/visual/${tamanho}/bounds.json`);
}

export async function carregarTodosLimites(): Promise<Record<Tamanho, Limites>> {
  const valores = await Promise.all(tamanhos.map(carregarLimites));
  return Object.fromEntries(
    tamanhos.map((tamanho, indice) => [tamanho, valores[indice]]),
  ) as Record<Tamanho, Limites>;
}

export function carregarResultado(tamanho: Tamanho): Promise<Resultado> {
  return carregar(`/visual/${tamanho}/resultado.json`);
}

export async function carregarResumo(): Promise<Resumo> {
  try {
    return await carregar('http://localhost:3001/resumo');
  } catch {
    return carregar('/visual/resumo.json');
  }
}
