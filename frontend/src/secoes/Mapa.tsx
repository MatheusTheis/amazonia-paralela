import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { formatar } from '../formatacao';
import { tamanhos, type Limites, type Resultado, type Tamanho } from '../tipos';

interface Props {
  tamanho: Tamanho;
  setTamanho: (valor: Tamanho) => void;
  limites: Partial<Record<Tamanho, Limites>>;
  resultado?: Resultado;
}

const nomesCamadas = {
  mascara: 'Desmatamento',
  delta: 'ΔNDVI',
  ndvi: 'NDVI 2024',
  sobel: 'Bordas',
};

const imagens = {
  ndvi: 'ndvi_2024.png',
  delta: 'delta.png',
  sobel: 'sobel.png',
  mascara: 'mascara.png',
};

export default function Mapa({ tamanho, setTamanho, limites, resultado }: Props) {
  const mapa2018 = useRef<HTMLDivElement>(null);
  const mapa2024 = useRef<HTMLDivElement>(null);
  const mapas = useRef<maplibregl.Map[]>([]);
  const animou = useRef(false);
  const [divisao, setDivisao] = useState(50);
  const [camadas, setCamadas] = useState({
    mascara: true,
    delta: false,
    ndvi: false,
    sobel: false,
  });
  const limitesAtuais = limites[tamanho];
  const estadoAtual = useRef({ tamanho, limites, camadas });
  estadoAtual.current = { tamanho, limites, camadas };
  const atualizarMapas = useRef<() => void>(() => {});
  const verInteiro = useRef<() => void>(() => {});

  useEffect(() => {
    if (!tamanhos.every((item) => limites[item]) || !mapa2018.current || !mapa2024.current) return;
    const inicial = estadoAtual.current.limites[estadoAtual.current.tamanho]!;
    const elementos = [mapa2018.current, mapa2024.current];
    const prontos = [false, false];
    const lista = elementos.map((elemento, indice) => {
      const mapa = new maplibregl.Map({
        container: elemento,
        style: {
          version: 8,
          sources: {},
          layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#0F1D18' } }],
        },
        center: inicial.coordenadas[0],
        zoom: 8,
        attributionControl: false,
        interactive: indice === 1,
        // A roda do mouse continua rolando os slides; Ctrl + roda (ou os botões) dá zoom.
        cooperativeGestures: indice === 1,
        locale: {
          'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl + roda do mouse para dar zoom',
          'CooperativeGesturesHandler.MacHelpText': 'Use ⌘ + rolagem para dar zoom',
          'CooperativeGesturesHandler.MobileHelpText': 'Use dois dedos para mover o mapa',
          'NavigationControl.ZoomIn': 'Aproximar',
          'NavigationControl.ZoomOut': 'Afastar',
        },
        // Mantém o desenho legível para a transição de slides copiar o mapa.
        canvasContextAttributes: { preserveDrawingBuffer: true },
      });
      if (indice === 1) {
        mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
        mapa.addControl(
          new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }),
          'bottom-right',
        );
      }
      return mapa;
    });
    mapas.current = lista;
    const sincronizar = () =>
      lista[0].jumpTo({
        center: lista[1].getCenter(),
        zoom: lista[1].getZoom(),
        bearing: lista[1].getBearing(),
        pitch: lista[1].getPitch(),
      });
    lista[1].on('move', sincronizar);

    const ajustar = () => {
      const atual = estadoAtual.current.limites[estadoAtual.current.tamanho];
      if (!atual) return;
      lista.forEach((mapa) => mapa.resize());
      lista[1].fitBounds(
        [
          [atual.bounds[0], atual.bounds[1]],
          [atual.bounds[2], atual.bounds[3]],
        ],
        {
          padding: 35,
          duration: 0,
        },
      );
      sincronizar();
    };

    const atualizar = () => {
      const { tamanho: selecionado, limites: todos, camadas: visiveis } = estadoAtual.current;
      const atual = todos[selecionado];
      if (!atual) return;
      lista.forEach((mapa, indice) => {
        if (!prontos[indice]) return;
        const adicionarImagem = (id: string, arquivo: string, opacidade = 1) => {
          const url = `/visual/${selecionado}/${arquivo}`;
          const fonte = mapa.getSource(id) as maplibregl.ImageSource | undefined;
          if (fonte) {
            fonte.updateImage({ url, coordinates: atual.coordenadas });
          } else {
            mapa.addSource(id, { type: 'image', url, coordinates: atual.coordenadas });
            mapa.addLayer({
              id,
              type: 'raster',
              source: id,
              paint: { 'raster-opacity': opacidade, 'raster-fade-duration': 0 },
            });
          }
        };
        adicionarImagem('real', `real_${indice === 0 ? '2018' : '2024'}.webp`);
        if (indice === 1) {
          for (const [id, arquivo] of Object.entries(imagens)) {
            adicionarImagem(id, arquivo, visiveis[id as keyof typeof visiveis] ? 1 : 0);
          }
          if (
            !animou.current &&
            visiveis.mascara &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ) {
            animou.current = true;
            mapa.setPaintProperty('mascara', 'raster-opacity-transition', { duration: 1200 });
            mapa.setPaintProperty('mascara', 'raster-opacity', 0);
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                if (mapa.getLayer('mascara'))
                  mapa.setPaintProperty(
                    'mascara',
                    'raster-opacity',
                    estadoAtual.current.camadas.mascara ? 1 : 0,
                  );
              }),
            );
          }
        }
        for (const outro of tamanhos) {
          const contorno = todos[outro]!;
          const id = `contorno-${outro}`;
          const dados: GeoJSON.Feature<GeoJSON.LineString> = {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [...contorno.coordenadas, contorno.coordenadas[0]],
            },
          };
          const fonte = mapa.getSource(id) as maplibregl.GeoJSONSource | undefined;
          if (fonte) fonte.setData(dados);
          else {
            mapa.addSource(id, { type: 'geojson', data: dados });
            mapa.addLayer({
              id,
              type: 'line',
              source: id,
              paint: { 'line-color': '#E7EEE8', 'line-width': 1.3, 'line-opacity': 0.8 },
            });
          }
          mapa.setLayoutProperty(id, 'visibility', outro === selecionado ? 'none' : 'visible');
        }
      });
      ajustar();
    };
    atualizarMapas.current = atualizar;
    verInteiro.current = ajustar;
    lista.forEach((mapa, indice) =>
      mapa.on('load', () => {
        prontos[indice] = true;
        atualizar();
      }),
    );
    const observador = new ResizeObserver(ajustar);
    observador.observe(elementos[1]);
    requestAnimationFrame(ajustar);
    return () => {
      observador.disconnect();
      atualizarMapas.current = () => {};
      verInteiro.current = () => {};
      lista.forEach((mapa) => mapa.remove());
    };
  }, [limites]);

  useEffect(() => {
    atualizarMapas.current();
  }, [tamanho]);

  useEffect(() => {
    const mapa = mapas.current[1];
    if (!mapa) return;
    for (const [id, ligada] of Object.entries(camadas)) {
      if (mapa.getLayer(id)) mapa.setPaintProperty(id, 'raster-opacity', ligada ? 1 : 0);
    }
  }, [camadas]);

  return (
    <section id="mapa" className="hero">
      <div className="mapas">
        <div ref={mapa2024} className="mapa" />
        <div className="recorte" style={{ clipPath: `inset(0 ${100 - divisao}% 0 0)` }}>
          <div ref={mapa2018} className="mapa" />
        </div>
        <div className="linha-divisao" style={{ left: `${divisao}%` }} />
        <input
          className="comparador"
          type="range"
          min="0"
          max="100"
          value={divisao}
          onChange={(evento) => setDivisao(Number(evento.target.value))}
          aria-label="Comparar imagens de 2018 e 2024"
        />
        <span className="ano ano-esq">2018</span>
        <span className="ano ano-dir">2024</span>
      </div>
      <div className="marca">Amazônia Paralela</div>
      <div className="controles-mapa">
        <label>
          Recorte
          <select value={tamanho} onChange={(evento) => setTamanho(evento.target.value as Tamanho)}>
            {tamanhos.map((t) => (
              <option key={t} value={t}>
                {t.toUpperCase()}
                {limites[t]
                  ? ` — ${limites[t]!.largura} × ${limites[t]!.altura} px — ${formatar(limites[t]!.area_km2, 0)} km²`
                  : ''}
              </option>
            ))}
          </select>
        </label>
        {limitesAtuais && (
          <p className="area-recorte">
            Área do recorte: {formatar(limitesAtuais.area_km2)} km² (
            {formatar(limitesAtuais.area_km2 * 100, 0)} ha)
          </p>
        )}
        <button type="button" className="ver-inteiro" onClick={() => verInteiro.current()}>
          Ver recorte inteiro
        </button>
        <div className="camadas">
          {(Object.keys(nomesCamadas) as (keyof typeof nomesCamadas)[]).map((chave) => (
            <label key={chave}>
              <input
                type="checkbox"
                checked={camadas[chave]}
                onChange={(evento) => setCamadas({ ...camadas, [chave]: evento.target.checked })}
              />
              {nomesCamadas[chave]}
            </label>
          ))}
        </div>
      </div>
      <div className="carta">
        <h1>
          Desmatamento 2018–2024
          <br />
          Ariquemes, RO
        </h1>
        <div className="numero">
          {resultado ? formatar(resultado.area_ha, 0) : '—'} <small>ha</small>
        </div>
        <p>{resultado ? formatar(resultado.area_ha / 0.714, 0) : '—'} campos de futebol</p>
        <small>Sentinel-2 L2A, ESA/Copernicus via Earth Search</small>
      </div>
    </section>
  );
}
