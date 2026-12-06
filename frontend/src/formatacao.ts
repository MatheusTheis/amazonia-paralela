export function formatar(valor: number, casas = 2): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
}

export function media(valores: number[]): number {
  return valores.length ? valores.reduce((soma, valor) => soma + valor, 0) / valores.length : 0;
}

export function nomeConfiguracao(item: {
  bloco?: string;
  memoria?: string;
  host?: string;
}): string {
  return `${item.bloco?.replace('x', '×')}, ${item.memoria}, ${item.host}`;
}
