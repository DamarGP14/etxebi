# Etxebizitzaren auzia · contexto para Claude

Web estática sobre el problema de la vivienda en Donostia, Gipuzkoa, Euskadi y el Estado español, para colectivos de vivienda (sindicatos de inquilinas, Saretxe, etc.). Repositorio público `mariandbt/etxebi`, publicado con GitHub Pages en https://mariandbt.github.io/etxebi/.

## Cómo trabajar

- Responder en castellano. Los textos de la web, en castellano claro y sin jerga; el euskera va en `actualizar/eu.json` (lo tradujo Claude y falta que lo revise un hablante nativo).
- Leer el mensaje entero antes de actuar. Si es una pregunta («¿se podría…?», «dame info»), contestar sin tocar código. Los cambios grandes se proponen primero y se espera un «sí».
- Cada `git push` lo aprueba Marian, a veces por adelantado («súbelo a github»). Commits en `main`.
- En los textos se dice «Estado» o «Estado español», no «España», salvo en nombres propios («Banco de España»). En las etiquetas de los gráficos y tablas que comparan países se pone «España», para que sean cortas. Las pestañas son: Estado español, Hego Euskal Herria, Donostia, Mapas, Fuentes útiles, Datos y descargas y Propa. Hego Euskal Herria (Araba, Bizkaia, Gipuzkoa y Nafarroa) sigue el estilo de los gráficos de El Salto: titulares que dicen la conclusión, rankings en barras horizontales y cifras grandes arriba; sus tablas empiezan por `heh_` y van en `datos/espana.*`.
- Grandes tenedores: a los particulares nunca se les nombra; solo cifras agregadas (recuentos, tramos, porcentajes). Las empresas sí se nombran, y su pertenencia a un fondo solo con una fuente pública citada.
- En «Fuentes útiles» van las fuentes primarias y los estudios, no artículos de prensa sueltos. Cada dato lleva su fuente con enlace; ir siempre a la fuente primaria de una noticia.
- idealista solo mediante su API oficial. La clave está en `herramientas/idealista_clave.py`, que está fuera de git y nunca debe subirse.
- Propa: la firma y los logotipos van en los carteles y solo en la primera imagen de los carruseles. Los años de apertura de hoteles que Marian pone a mano en `datos/hoteles_donostia.csv` se respetan.
- Mejor menos mapas y gráficos, pero que se entiendan, que muchos poco ilustrativos.

## Estructura

- `index.html`: toda la página (CSS y JS en línea). Los gráficos se registran con `dash.draw('<id>', (el) => …)` y usan `HS.hbar`, `HS.vbar`, `HS.lines`, `HS.stack` y `HS.dumbbell`. Las cifras dentro del texto son `<b data-draw="num" data-source=… data-field=… data-where=… data-fmt=…>`. Las capas del mapa están en `LAYERS` (bloque «Mapa de Donostia»).
- `js/dash.js`: motor de datos y gráficos. `js/propa.js`: generador de carteles.
- `datos/espana.json|js` y `datos/donostia.json|js`: `{datasets, meta}`. Los `.js` son lo que carga la web (`window.HS_DATA_ES`, `window.HS_DATA_DSS`). `dss_referencia` guarda cifras sueltas de informes (id, figure, value, unit, source, url).
- `actualizar/`: actualización de datos y descargas.
  - `descargar.py`: INE, Eurostat, OCDE, Open Data Euskadi y el censo municipal de pisos turísticos.
  - `transformar.py`: convierte las descargas en tablas.
  - `actualizar.py`: lo orquesta todo.
  - `exportar.py`: genera el Excel y los CSV.
  - `informe.py`, `informe.js` e `informe.css`: generan los PDF en castellano y euskera con Playwright.
  - `catalogo.json`: título, fuente y frecuencia de cada tabla.
  - `textos.json` y `eu.json`: textos y traducciones del PDF.
  - Se explica en `actualizar/LEEME.md`.
- `.github/workflows/actualizar.yml`: el día 2 de cada mes (o desde el botón «Run workflow») ejecuta `actualizar.py` y sube `datos/` si algo ha cambiado.
- `herramientas/`: scripts sueltos (precio de los hoteles del INE, CSV de hoteles a JS, API de idealista).

## Comandos

En este ordenador no hay venv: las librerías (playwright, pypdf, openpyxl) se cargan con `PYTHONPATH` apuntando a una carpeta temporal de la sesión, o se instalan con `pip install -r actualizar/requirements.txt`.

- `python3 actualizar/actualizar.py`: actualiza los datos. Con `--sin-pdf` no genera los PDF; con `--todo`, rehace todas las descargas aunque nada haya cambiado.
- `python3 actualizar/informe.py es|eu`: genera un PDF. En euskera, `actualizar/eu_faltan.json` lista las frases sin traducir, que deben quedar en 0.
- `python3 actualizar/exportar.py`: genera el Excel, los CSV y `datos/estado.json`.
- Comprobar en un navegador sin ventana (Playwright) que la web no da errores de JS y que los gráficos nuevos se dibujan, antes de subir.

## Datos que se añaden a mano

Las tablas con `"actualizacion": "manual"` en `catalogo.json` salen de informes: la memoria municipal de zona tensionada (2025), la EUV 2023, Haritik Hirira y la respuesta parlamentaria sobre fianzas (2025). Son automáticos: alquileres (EMAL) y compraventas (ECVI) del Gobierno Vasco, renta y padrón por barrio, desahucios (CGPJ), Udalmap, Inside Airbnb y el registro de pisos turísticos situado con el callejero (más su cruce con las licencias). El portal del Ayuntamiento responde a menudo «429»: las descargas esperan y reintentan, y si fallan se conserva la tabla anterior. `actualizar/vigilar.py` abre un aviso (issue) en GitHub cuando sale una edición nueva de una fuente manual (lista en `actualizar/vigilancia.json`). Al atender un aviso: actualizar la tabla, poner la edición en `"edicion_en_la_web"` y decirle a Marian que cierre el aviso. Al añadir una tabla:

1. Meterla en el `.json` y el `.js` del bundle con `guardar_bundle` de `actualizar.py`.
2. Darla de alta en `catalogo.json`, con sus columnas.
3. Traducir los textos nuevos en `eu.json`.
4. Regenerar los PDF y las descargas.
