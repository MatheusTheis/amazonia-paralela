import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo';
import 'maplibre-gl/dist/maplibre-gl.css';
import './estilos/tokens.css';
import './estilos/base.css';
import './estilos/mapa.css';
import './estilos/pipeline.css';
import './estilos/executar.css';
import './estilos/desempenho.css';
import './estilos/rodape.css';
import './estilos/slides.css';
import './estilos/codigo.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);
