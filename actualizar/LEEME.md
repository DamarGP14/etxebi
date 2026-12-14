# Actualizar los datos

Scripts que descargan los datos oficiales, rehacen las tablas de la web y generan
las descargas de la pestaña «Datos y descargas» (Excel, CSV y los dos PDF).

## Sin hacer nada
GitHub lo ejecuta solo el día 2 de cada mes (`.github/workflows/actualizar.yml`)
y sube los cambios. No hace falta Claude ni ningún ordenador encendido.

## A mano, desde GitHub
Pestaña **Actions** → **Actualizar datos** → **Run workflow**. Tarda unos 5 minutos.

## A mano, en un ordenador
    pip install -r actualizar/requirements.txt
    python -m playwright install chromium
    python actualizar/actualizar.py            # todo
    python actualizar/actualizar.py --sin-pdf  # sin los PDF
    python actualizar/informe.py es            # solo el PDF en castellano (eu: euskera)

## Qué se actualiza solo y qué no
- **Solo:** tablas del INE, Eurostat y la OCDE (tienen API pública), y las de alojamiento turístico de Donostia (Open Data Euskadi y el censo municipal de viviendas turísticas; el portal del Ayuntamiento a veces responde «429, demasiadas peticiones»: el script espera y reintenta, y si falla conserva la tabla anterior).
- **A mano:** datos del Gobierno Vasco (EMAL, REATE), Ayuntamiento, Inside Airbnb y
  las cifras sacadas de informes y noticias. `catalogo.json` marca cada tabla.

Antes de guardar, el script comprueba cada tabla (no puede perder filas ni columnas);
si algo falla, deja la tabla anterior y lo apunta en `datos/estado.json`.

## Archivos
- `descargar.py` fuentes y direcciones de las API · `transformar.py` paso a tablas de la web
- `catalogo.json` título, descripción, fuente y columnas de cada tabla
- `exportar.py` Excel, CSV y `datos/estado.js`
- `informe.py`, `informe.js`, `informe.css` PDF · `textos.json` textos propios del PDF
- `eu.json` traducción al euskera de las frases de la web (frase en castellano → euskera;
  `#` es una cifra). Si se cambia un texto de la web, el PDF en euskera lo deja en
  castellano y lo apunta en `eu_faltan.json` hasta que se añada aquí.
