import type { Resultado, Resumo } from "../tipos";
import { formatar } from "../formatacao";
import { melhorSpeedupHip } from "../metricasSlides";

export default function Capa({
  resultado,
  resumo,
}: {
  resultado?: Resultado;
  resumo: Resumo | null;
}) {
  return (
    <section id="capa" className="slide capa">
      <div className="capa-conteudo">
        <p className="capa-local">Ariquemes, Rondônia — 2018 a 2024</p>
        <div className="capa-principal">
          <h1>
            Amazônia
            <br />
            Paralela
          </h1>
          <p>
            Detecção de desmatamento em imagens de satélite, calculada de três formas: C sequencial,
            MPI e HIP na GPU.
          </p>
          <div className="capa-numeros">
            <div>
              <strong>{formatar(resultado?.area_ha ?? 197862, 0)} ha</strong>
              <span>de floresta perdida no maior recorte</span>
            </div>
            <div>
              <strong>{formatar(melhorSpeedupHip(resumo), 0)}×</strong>
              <span>mais rápido na GPU</span>
            </div>
          </div>
        </div>
        <div className="capa-final">
          <p>
            Programação Paralela
            <br />
            Matheus Theis e Bernardo Belmonte, dezembro de 2026
          </p>
          <a href="#dados">
            Começar <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
      <div className="capa-imagem">
        <img
          src="/visual/m/real_2024.webp"
          alt="Imagem Sentinel-2 em cor real de 2024 sobre Ariquemes"
        />
        <img src="/visual/m/mascara.png" alt="" aria-hidden="true" />
        <div className="capa-legenda">
          <i />
          Desmatamento detectado sobre a imagem de 2024 (recorte M, 55 × 55 km)
        </div>
      </div>
    </section>
  );
}
