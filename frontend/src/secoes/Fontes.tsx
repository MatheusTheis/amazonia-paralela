const sites = [
  {
    endereco: "sentiwiki.copernicus.eu/web/s2-mission",
    imagem: "/visual/fontes/esa.webp",
    alt: "Página da missão Sentinel-2 no site do programa Copernicus, com o desenho da órbita dos dois satélites",
    titulo: "Quem tira a foto",
    texto:
      "Agência Espacial Europeia, programa Copernicus. Os dois satélites passam por aqui sempre às 10h30 da manhã.",
  },
  {
    endereco: "registry.opendata.aws/sentinel-2-l2a-cogs",
    imagem: "/visual/fontes/aws.webp",
    alt: "Página do acervo Sentinel-2 no Registro de Dados Abertos da Amazon",
    titulo: "Onde as fotos ficam guardadas",
    texto:
      "Uma cópia de todas as fotos na nuvem da Amazon, aberta ao público. Não precisa de conta nem de cadastro.",
  },
  {
    endereco: "earth-search.aws.element84.com",
    imagem: "/visual/fontes/stac.webp",
    alt: "Catálogo Earth Search mostrando a cena de 13 de julho de 2024 sobre Ariquemes, com o contorno no mapa",
    titulo: "Como achamos a nossa cena",
    texto:
      "O catálogo Earth Search mostra cada foto no mapa. Esta é a de 13 de julho de 2024, com o quadrado sobre Ariquemes.",
  },
];

export default function Fontes() {
  return (
    <section id="fontes" className="slide">
      <div className="slide-conteudo fontes-conteudo">
        <div className="slide-cabecalho">
          <h2>
            Onde buscamos
            <br />
            as fotos
          </h2>
          <p>
            Três sites, do satélite até o arquivo no nosso computador. Um script em Python faz a
            busca e o download sozinho.
          </p>
        </div>
        <ol className="fontes-sites">
          {sites.map((site) => (
            <li key={site.endereco}>
              <figure className="fontes-janela">
                <div className="fontes-barra" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <span>{site.endereco}</span>
                </div>
                <img src={site.imagem} alt={site.alt} loading="lazy" />
              </figure>
              <strong>{site.titulo}</strong>
              <p>{site.texto}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
