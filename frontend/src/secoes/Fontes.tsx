import { useRef, useState } from "react";

const sites = [
  {
    endereco: "sentiwiki.copernicus.eu/web/s2-mission",
    link: "https://sentiwiki.copernicus.eu/web/s2-mission",
    imagem: "/visual/fontes/esa.webp",
    alt: "Página da missão Sentinel-2 no site do programa Copernicus, com o desenho da órbita dos dois satélites",
    titulo: "Quem tira a foto",
    texto:
      "Agência Espacial Europeia, programa Copernicus. Os dois satélites passam por aqui sempre às 10h30 da manhã.",
  },
  {
    endereco: "registry.opendata.aws/sentinel-2-l2a-cogs",
    link: "https://registry.opendata.aws/sentinel-2-l2a-cogs/",
    imagem: "/visual/fontes/aws.webp",
    alt: "Página do acervo Sentinel-2 no Registro de Dados Abertos da Amazon",
    titulo: "Onde as fotos ficam guardadas",
    texto:
      "Uma cópia de todas as fotos na nuvem da Amazon, aberta ao público. Não precisa de conta nem de cadastro.",
  },
  {
    endereco: "earth-search.aws.element84.com",
    link: "https://radiantearth.github.io/stac-browser/#/external/earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20LNQ_20240713_0_L2A",
    imagem: "/visual/fontes/stac.webp",
    alt: "Catálogo Earth Search mostrando a cena de 13 de julho de 2024 sobre Ariquemes, com o contorno no mapa",
    titulo: "Como achamos a nossa cena",
    texto:
      "O catálogo Earth Search mostra cada foto no mapa. Esta é a de 13 de julho de 2024, com o quadrado sobre Ariquemes.",
  },
];

export default function Fontes() {
  const janela = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(0);
  const site = sites[aberto];

  function ampliar(indice: number) {
    setAberto(indice);
    janela.current?.showModal();
  }

  return (
    <section id="fontes" className="slide">
      <div className="slide-conteudo fontes-conteudo">
        <h2>
          Onde buscamos
          <br />
          as fotos
        </h2>
        <ol className="fontes-sites">
          {sites.map((item, indice) => (
            <li key={item.endereco}>
              <button
                type="button"
                className="fontes-janela"
                onClick={() => ampliar(indice)}
                aria-label={`Ampliar a página ${item.endereco}`}
              >
                <span className="fontes-barra" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <span>{item.endereco}</span>
                </span>
                <img src={item.imagem} alt={item.alt} />
                <span className="fontes-ampliar" aria-hidden="true">
                  Clique para ampliar
                </span>
              </button>
              <strong>{item.titulo}</strong>
              <p>{item.texto}</p>
            </li>
          ))}
        </ol>
      </div>
      <dialog
        ref={janela}
        className="fontes-ampliacao"
        aria-label={site.titulo}
        onClick={(evento) => {
          // Clique fora da imagem (no fundo escuro) fecha.
          if (evento.target === evento.currentTarget) janela.current?.close();
        }}
      >
        <div className="fontes-ampliacao-topo">
          <strong>{site.titulo}</strong>
          <a href={site.link} target="_blank" rel="noreferrer">
            Abrir o site
          </a>
          <button type="button" onClick={() => janela.current?.close()} aria-label="Fechar">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <img src={site.imagem} alt={site.alt} />
      </dialog>
    </section>
  );
}
