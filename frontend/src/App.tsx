import { useEffect, useState } from "react";
import { carregarTodosLimites, carregarResultado, carregarResumo } from "./dados";
import type { Limites, Resultado, Resumo, Tamanho } from "./tipos";
import { tamanhos } from "./tipos";
import Mapa from "./secoes/Mapa";
import Pipeline from "./secoes/Pipeline";
import ExecutarAoVivo from "./secoes/ExecutarAoVivo";
import Desempenho from "./secoes/Desempenho";
import Capa from "./secoes/Capa";
import Dados from "./secoes/Dados";
import Fontes from "./secoes/Fontes";
import Curiosidades from "./secoes/Curiosidades";
import Desafio from "./secoes/Desafio";
import Conclusao from "./secoes/Conclusao";
import Codigo from "./secoes/Codigo";
import NavegacaoSlides from "./NavegacaoSlides";

export default function App() {
  const [tamanho, setTamanho] = useState<Tamanho>("p");
  const [limites, setLimites] = useState<Partial<Record<Tamanho, Limites>>>({});
  const [resultados, setResultados] = useState<Partial<Record<Tamanho, Resultado>>>({});
  const [resumo, setResumo] = useState<Resumo | null>(null);

  // Os slides foram desenhados para 1366 × 768; em telas maiores, crescem na mesma proporção.
  useEffect(() => {
    const ajustarEscala = () => {
      const escala = Math.min(2, Math.max(1, Math.min(innerWidth / 1366, innerHeight / 768)));
      document.documentElement.style.setProperty("--escala-slide", escala.toFixed(3));
    };
    ajustarEscala();
    window.addEventListener("resize", ajustarEscala);
    return () => window.removeEventListener("resize", ajustarEscala);
  }, []);

  useEffect(() => {
    tamanhos.forEach((t) => {
      carregarResultado(t)
        .then((valor) => setResultados((atual) => ({ ...atual, [t]: valor })))
        .catch(console.error);
    });
    carregarTodosLimites().then(setLimites).catch(console.error);
    carregarResumo().then(setResumo).catch(console.error);
  }, []);

  return (
    <>
      <main>
        <Capa resultado={resultados.xg} resumo={resumo} />
        <Dados />
        <Fontes />
        <Curiosidades resultado={resultados.xg} />
        <Desafio resumo={resumo} />
        <Mapa
          tamanho={tamanho}
          setTamanho={setTamanho}
          limites={limites}
          resultado={resultados[tamanho]}
        />
        <Pipeline resultado={resultados.p} />
        <ExecutarAoVivo
          tamanho={tamanho}
          setTamanho={setTamanho}
          resultados={resultados}
          resumo={resumo}
        />
        <Desempenho tamanho={tamanho} setTamanho={setTamanho} resumo={resumo} />
        <Conclusao resumo={resumo} />
        <Codigo />
      </main>
      <NavegacaoSlides />
    </>
  );
}
