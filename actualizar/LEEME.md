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
- **Solo, desde Excel:** los alquileres del Gobierno Vasco (EMAL): Donostia y sus barrios, los municipios
  de alrededor, las capitales y las áreas funcionales. El nombre del archivo cambia cada año, así que se busca
  en la página de las tablas. Cuando sale un año nuevo, la tabla de contratos en curso por barrio añade ese año
  y conserva los anteriores.
- **Solo, desde otros archivos abiertos:** compraventas de Donostia y sus barrios (Excel anual de la ECVI),
  renta y padrón por barrio (CSV del portal del Ayuntamiento), desahucios (Excel del CGPJ por partido judicial),
  VPO terminadas (CSV de Udalmap) e Inside Airbnb (última copia de Euskadi). Los pisos del registro vasco se
  sitúan solos en el mapa con el callejero de portales del Ayuntamiento (los que ya estaban conservan su
  posición), y el cruce con las licencias municipales se recalcula cada mes.
- **A mano:** la encuesta de viviendas vacías (EUV, cada dos años, con aviso), los años de apertura de los
  hoteles y las cifras sacadas de informes puntuales. `catalogo.json` marca cada tabla.

## Avisos de datos manuales nuevos
`vigilar.py` mira cada mes (en el mismo proceso de GitHub) si ha salido una edición nueva de las fuentes
de `vigilancia.json`. Si la hay, abre un aviso (issue) en GitHub, que llega por correo, con la fuente, las
tablas afectadas y qué hay que hacer. Con ese aviso se le pide a Claude «actualiza con…»; después se pone la
edición nueva en `"edicion_en_la_web"` y se cierra el aviso. `datos/vigilancia.json` guarda lo último que vio,
para no avisar dos veces. Los informes puntuales (memoria de zona tensionada, respuesta parlamentaria…) no se
vigilan: están en `vigilancia.json`, en «sin_aviso», con el motivo.

    python actualizar/vigilar.py            # solo dice lo que ve, sin abrir avisos

Antes de guardar, el script comprueba cada tabla (no puede perder filas ni columnas);
si algo falla, deja la tabla anterior y lo apunta en `datos/estado.json`.

## Archivos
- `vigilar.py`, `vigilancia.json` avisos de informes nuevos para los datos manuales
- `descargar.py` fuentes y direcciones de las API · `transformar.py` paso a tablas de la web
- `catalogo.json` título, descripción, fuente y columnas de cada tabla
- `exportar.py` Excel, CSV y `datos/estado.js`
- `informe.py`, `informe.js`, `informe.css` PDF · `textos.json` textos propios del PDF
- `eu.json` traducción al euskera de las frases de la web (frase en castellano → euskera;
  `#` es una cifra). Si se cambia un texto de la web, el PDF en euskera lo deja en
  castellano y lo apunta en `eu_faltan.json` hasta que se añada aquí.
