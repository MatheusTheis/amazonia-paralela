import type { Resultado } from "../tipos";
import { formatar } from "../formatacao";

export default function Curiosidades({ resultado }: { resultado?: Resultado }) {
  const area = resultado?.area_ha ?? 197862;
  return (
    <section id="curiosidades" className="slide">
      <div className="slide-conteudo curiosidades-conteudo">
        <div>
          <h2>Curiosidades</h2>
          <div className="curiosidades-grade">
            <div>
              <strong>1 pixel = 100 m²</strong>
              <p>
                o tamanho de um apartamento: 10 m × 10 m. Para saber a área desmatada, basta contar
                pixels.
              </p>
            </div>
            <div>
              <strong>Nuvem é o inimigo</strong>
              <p>
                na Amazônia quase sempre tem nuvem. Só usamos fotos da estação seca, com menos de
                0,01% do céu coberto.
              </p>
            </div>
            <div>
              <strong>1,7 bilhão</strong>
              <p>de números lidos no maior recorte: 419 milhões de pixels, 2 cores, 2 anos.</p>
            </div>
            <div>
              <strong>{formatar(area / 0.714 / 1000, 0)} mil</strong>
              <p>campos de futebol: é o tamanho da área de mata que sumiu.</p>
            </div>
            <div className="curiosidades-area">
              <strong>{formatar(area / 100, 0)} km²</strong>
              <p>
                de mata perdida no maior recorte entre 2018 e 2024. É mais que a cidade de São Paulo
                inteira (<span className="sem-quebra">1.521 km²</span>).
              </p>
            </div>
          </div>
          <p className="curiosidades-nota">
            Área calculada pelo nosso método; não é o número oficial do INPE.
          </p>
        </div>
        <aside>
          <img
            src="/visual/pipeline/ndvi_2024.png"
            alt="Nota de verde de cada pixel em 2024: floresta em verde escuro, pasto em tons claros"
          />
          <h3>Como o computador enxerga a mata</h3>
          <p>
            A folha viva engole a luz vermelha e devolve muita luz infravermelha, que o nosso olho
            não vê. Comparando as duas, cada pixel ganha uma nota de "verde".
          </p>
          <div className="escala-verde" />
          <div className="escala-legenda">
            <span>nota baixa: pasto, solo</span>
            <span>nota alta: floresta</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
