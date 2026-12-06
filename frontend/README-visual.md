# Visual de apresentação

Na raiz, gere os dados com `dados/.venv/Scripts/python.exe analise/exportar_visual.py` e `dados/.venv/Scripts/python.exe analise/resumir_resultados.py`. A exportação acessa os COGs pela internet; o visual gerado funciona offline.

Em um terminal: `cd backend; npm install; npm start`. Em outro: `cd frontend; npm install; npm run dev`. Abra o endereço mostrado pelo Vite. Para produção, rode `npm run build` no frontend.

Roteiro: compare os anos no mapa, alterne as camadas e o recorte; explique as etapas e a divisão do trabalho; execute uma configuração; apresente speedup, eficiência, comunicação e comparação dos tempos.

No Mac, mostre primeiro a referência fixa do PC de desenvolvimento. Depois,
em **Nesta máquina**, execute sequencial e MPI ao vivo e compare os tempos com
a configuração correspondente do PC. HIP aparece como referência quando não
está disponível. Veja a preparação do Mac no README principal.
