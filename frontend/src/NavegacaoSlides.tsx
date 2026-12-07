import { useEffect, useState } from "react";
import { derreter } from "./transicaoPixels";

const slides = [
  ["capa", "Capa"],
  ["dados", "Dados"],
  ["fontes", "Onde buscamos"],
  ["curiosidades", "Curiosidades"],
  ["desafio", "Por que paralelizar"],
  ["mapa", "Mapa"],
  ["pipeline", "Pipeline"],
  ["ao-vivo", "Executar ao vivo"],
  ["desempenho", "Desempenho"],
  ["conclusao", "Conclusão"],
  ["codigo-calculo", "Código: o cálculo comum"],
  ["codigo-sequencial", "Código: sequencial"],
  ["codigo-mpi", "Código: MPI"],
  ["codigo-hip", "Código: HIP"],
] as const;

function irPara(indice: number, imediato = false) {
  const slide = slides[Math.max(0, Math.min(slides.length - 1, indice))];
  document.getElementById(slide[0])?.scrollIntoView({
    behavior:
      imediato || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    block: "start",
  });
  // Um salto instantâneo nem sempre dispara "scroll": avisa o contador do slide atual.
  if (imediato) window.dispatchEvent(new Event("scroll"));
}

// Botões e pontos: troca com a transição de derreter (ao contrário quando volta).
function navegar(indice: number) {
  const atual = indiceNaTela();
  const alvo = Math.max(0, Math.min(slides.length - 1, indice));
  if (alvo === atual) return;
  navegou = true;
  const destino = alvo < atual ? document.getElementById(slides[alvo][0]) : null;
  derreter(() => irPara(alvo, true), destino);
}

// Slide atual: o que cruza a linha a 35% da altura da tela.
// Depois que a pessoa troca de slide, o salto inicial não deve mais puxá-la de volta.
let navegou = false;

function indiceNaTela() {
  const linha = innerHeight * 0.35;
  const indice = slides.findIndex(([id]) => {
    const retangulo = document.getElementById(id)?.getBoundingClientRect();
    return retangulo !== undefined && retangulo.top <= linha && retangulo.bottom > linha;
  });
  return Math.max(0, indice);
}

export default function NavegacaoSlides() {
  const [atual, setAtual] = useState(() =>
    Math.max(
      0,
      slides.findIndex(([id]) => `#${id}` === location.hash),
    ),
  );
  useEffect(() => {
    // O navegador não deve restaurar a rolagem antiga: quem manda é o slide do endereço.
    history.scrollRestoration = "manual";
    const inicial = Math.max(
      0,
      slides.findIndex(([id]) => `#${id}` === location.hash),
    );
    requestAnimationFrame(() => irPara(inicial, true));
    // Imagens que terminam de carregar mudam a altura das seções; reposiciona uma vez.
    const aoCarregar = () => {
      if (!navegou) irPara(inicial, true);
    };
    if (document.readyState !== "complete")
      window.addEventListener("load", aoCarregar, { once: true });
    const atualizar = () => setAtual(indiceNaTela());
    window.addEventListener("scroll", atualizar, { passive: true });
    window.addEventListener("resize", atualizar);
    return () => {
      window.removeEventListener("load", aoCarregar);
      window.removeEventListener("scroll", atualizar);
      window.removeEventListener("resize", atualizar);
    };
  }, []);
  useEffect(() => {
    history.replaceState(null, "", `#${slides[atual][0]}`);
  }, [atual]);
  useEffect(() => {
    function teclado(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (
        evento.ctrlKey ||
        evento.altKey ||
        evento.metaKey ||
        alvo?.isContentEditable ||
        alvo?.closest(
          'input, select, textarea, dialog, [contenteditable="true"], .maplibregl-map, .comparador',
        )
      )
        return;
      // Espaço num botão focado deve acionar o botão, não trocar de slide.
      if (evento.key === " " && alvo?.closest("button")) return;
      if (evento.key.toLowerCase() === "f") {
        evento.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
        return;
      }
      const proximo = ["ArrowRight", "ArrowDown", "PageDown", " "].includes(evento.key);
      const anterior = ["ArrowLeft", "ArrowUp", "PageUp"].includes(evento.key);
      if (!proximo && !anterior && evento.key !== "Home" && evento.key !== "End") return;
      evento.preventDefault();
      const secao = document.getElementById(slides[indiceNaTela()][0]);
      const vertical = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", " "].includes(evento.key);
      if (secao && vertical) {
        const limite = secao.offsetTop + secao.offsetHeight - innerHeight;
        if (proximo && scrollY < limite - 2) {
          window.scrollTo({
            top: Math.min(limite, scrollY + innerHeight * 0.8),
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          });
          return;
        }
        if (anterior && scrollY > secao.offsetTop + 2) {
          window.scrollTo({
            top: Math.max(secao.offsetTop, scrollY - innerHeight * 0.8),
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          });
          return;
        }
      }
      // Teclas trocam de slide com a mesma transição dos botões.
      navegar(
        evento.key === "Home"
          ? 0
          : evento.key === "End"
            ? slides.length - 1
            : indiceNaTela() + (proximo ? 1 : -1),
      );
    }
    window.addEventListener("keydown", teclado);
    return () => window.removeEventListener("keydown", teclado);
  }, []);
  return (
    <nav className="navegacao-slides" aria-label="Navegação dos slides">
      <div className="pontos-slides">
        {slides.map(([id, nome], indice) => (
          <button
            key={id}
            type="button"
            aria-label={nome}
            title={nome}
            aria-current={indice === atual ? "true" : undefined}
            onClick={() => navegar(indice)}
          />
        ))}
      </div>
      <div className="botoes-slides">
        <button
          type="button"
          aria-label="Slide anterior"
          disabled={atual === 0}
          onClick={() => navegar(indiceNaTela() - 1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <span>
          {atual + 1} de {slides.length}
        </span>
        <button
          type="button"
          aria-label="Próximo slide"
          disabled={atual === slides.length - 1}
          onClick={() => navegar(indiceNaTela() + 1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>
    </nav>
  );
}
