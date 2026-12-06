export const tamanhos = ['p', 'm', 'g', 'xg'] as const;
export type Tamanho = (typeof tamanhos)[number];
export type Versao = 'sequencial' | 'mpi' | 'hip';

export interface Maquina {
  sistema: string;
  cpu: string;
  nucleos: number;
  memoria_gb: number;
  versoes: Record<Versao, { disponivel: boolean; motivo: string }>;
  tamanhos: Tamanho[];
}

export interface Estatistica {
  media: number;
  desvio: number;
}

export interface Medicao {
  tempos: Record<string, Estatistica>;
  amostras: number;
  speedup?: number;
  eficiencia?: number;
  bloco?: string;
  memoria?: string;
  host?: string;
}

export interface Resumo {
  hardware: { cpu: string; ram: string; gpu: string };
  sequencial: Record<string, Medicao>;
  mpi: Record<string, Record<string, Medicao>>;
  hip: Record<string, Medicao[]>;
  amdahl: Record<string, number>;
}

export interface Resultado {
  area_ha: number;
  pixels_desmatados: number;
  pixels_validos: number;
  histograma: number[];
}

export interface Limites {
  coordenadas: [[number, number], [number, number], [number, number], [number, number]];
  bounds: [number, number, number, number];
  largura: number;
  altura: number;
  area_km2: number;
}

export interface LinhaExecucao {
  versao: Versao;
  tamanho: Tamanho;
  tempos: Record<string, number>;
  area_ha: number;
  pixels_desmatados: number;
  repeticao: number;
  processos: number;
}

export interface Configuracao {
  versao: Versao;
  tamanho: Tamanho;
  processos: string;
  bloco: string;
  memoria: string;
  host: string;
  repeticoes: string;
}

export interface Execucao {
  id: number;
  configuracao: Configuracao;
  linhas: LinhaExecucao[];
  referencia: Resultado | null;
  estado: 'executando' | 'concluido' | 'erro';
}
