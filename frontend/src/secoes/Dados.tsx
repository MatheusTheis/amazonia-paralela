// Posição de cada recorte dentro do mosaico XG, em % (calculada dos bounds.json):
// nome, x, y, largura, altura e x do rótulo.
const recortes = [
  ["XG", 0, 0, 100, 100, 0],
  ["G", 47.6, 0, 52.4, 52.5, 47.6],
  ["M", 47.6, 25.6, 26.7, 26.8, 47.6],
  ["P", 56, 34, 10, 10, 66],
] as const;

export default function Dados() {
  return (
    <section id="dados" className="slide slide-claro">
      <div className="slide-conteudo dados-conteudo">
        <div className="slide-cabecalho">
          <div className="dados-titulo">
            <h2>
              De onde vêm
              <br />
              os dados
            </h2>
            <figure className="dados-satelite">
              <img
                src="/visual/fontes/sentinel2.webp"
                alt="Maquete do satélite Sentinel-2, com o corpo dourado e o painel solar azul"
              />
              <figcaption>Maquete do Sentinel-2. Foto: Rama, CC BY-SA 2.0 FR</figcaption>
            </figure>
          </div>
          <p>
            Fotos de satélite públicas e gratuitas, da agência espacial europeia, baixadas sem
            cadastro da nuvem da Amazon.
          </p>
        </div>
        <ol className="dados-etapas">
          <li>
            <span>1. Satélite</span>
            <strong>Sentinel-2A e 2B</strong>
            <p>
              Dois satélites gêmeos da Agência Espacial Europeia. As fotos já vêm corrigidas do
              efeito da atmosfera.
            </p>
          </li>
          <li>
            <span>2. Catálogo</span>
            <strong>Earth Search</strong>
            <p>
              Um acervo aberto na nuvem da Amazon. Nosso script procura a foto com menos nuvem entre
              julho e setembro.
            </p>
          </li>
          <li>
            <span>3. Cores</span>
            <strong>Vermelho e infravermelho</strong>
            <p>
              O satélite enxerga 13 "cores", inclusive algumas invisíveis. Usamos só 2, com detalhe
              de 10 metros.
            </p>
          </li>
          <li>
            <span>4. Preparo</span>
            <strong>Arquivo simples</strong>
            <p>
              Recortamos a região e salvamos num formato direto, lido do mesmo jeito pelas três
              versões.
            </p>
          </li>
        </ol>
        <div className="dados-inferior">
          <div>
            <h3>Cenas usadas (tile 20LNQ, Ariquemes)</h3>
            <div className="dados-fotos">
              <figure>
                <img src="/visual/m/real_2018.webp" alt="Cor real em 20 de julho de 2018" />
                <figcaption>
                  <strong>20 jul 2018</strong>, Sentinel-2A
                </figcaption>
              </figure>
              <figure>
                <img src="/visual/m/real_2024.webp" alt="Cor real em 13 de julho de 2024" />
                <figcaption>
                  <strong>13 jul 2024</strong>, Sentinel-2B
                </figcaption>
              </figure>
            </div>
            <p>Menos de 0,01% de nuvens nas duas datas, na estação seca.</p>
          </div>
          <div>
            <h3>Quatro tamanhos de entrada</h3>
            <div className="dados-recortes">
              <figure className="dados-mosaico">
                <img
                  src="/visual/xg/real_2024.webp"
                  alt="Mosaico de 2024 com os recortes P, M e G desenhados dentro do recorte XG"
                />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {recortes.map(([nome, x, y, largura, altura]) => (
                    <rect key={nome} x={x} y={y} width={largura} height={altura} />
                  ))}
                </svg>
                {recortes.map(([nome, , y, , , rotulo]) => (
                  <span key={nome} style={{ left: `${rotulo}%`, top: `${y}%` }}>
                    {nome}
                  </span>
                ))}
              </figure>
              <table>
                <thead>
                  <tr>
                    <th>Recorte</th>
                    <th>Pixels</th>
                    <th>Área</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>P</strong>
                    </td>
                    <td>2048 × 2048</td>
                    <td>419 km²</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>M</strong>
                    </td>
                    <td>5490 × 5490</td>
                    <td>3.014 km²</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>G</strong> <span>(um tile inteiro)</span>
                    </td>
                    <td>10980 × 10980</td>
                    <td>12.056 km²</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>XG</strong> <span>(mosaico de 4 tiles)</span>
                    </td>
                    <td>20480 × 20480</td>
                    <td>41.943 km²</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>3,5 GB baixados; 4,3 GB depois do preparo.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
