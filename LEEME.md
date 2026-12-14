# Etxebizitzaren auzia · web

Web estática (sin servidor ni base de datos) sobre la problemática de la vivienda en Donostia y España.

## Contenido de la carpeta

- `index.html`: la página (textos, diseño y código de los gráficos).
- `js/dash.js`: pequeño motor que carga los datos y dibuja los gráficos y el mapa.
- `js/d3.v7.8.5.min.js`: librería de gráficos d3 (incluida para que la web funcione sin conexión a otros servidores).
- `js/propa.js`: la pestaña «Propa», que genera carteles y posts de Instagram. `js/qrcode.js` dibuja los códigos QR y `js/pptxgen.bundle.js` crea el archivo de PowerPoint editable (solo se carga al pulsar ese botón).
- `img/firma/`: los iconos de Kontseilu Sozialista y Etxebizitza Sindikatua en vectores (`bandera.svg`, `llave.svg`) y la firma con los dos logotipos en versión clara y oscura. `js/firma-iconos.js` es la copia que usa Propa. Se vectorizaron a partir de los carteles de `img/carteles`: si hay logotipos originales en SVG, conviene sustituirlos.
- `fonts/`: las tipografías Inter y Source Serif 4, incluidas para que la web y las imágenes de Propa se vean igual sin conexión.
- `datos/hoteles_donostia.csv`: listado de hoteles, pensiones y apartamentos turísticos de Donostia (Open Data Euskadi), con columnas vacías para apuntar el año de apertura. En «año_apertura» puede ir un año o «antes de 2016» (ya existía entonces). Las fuentes que empiezan por «ESTIMACIÓN» son años aproximados, sacados del número de registro y de la fecha de la ficha oficial: conviene confirmarlos. `datos/hoteles.js` es la versión que lee la web.
- `datos/hoteles_precio.js`: lo que cobran de media los hoteles de Donostia por habitación ocupada y noche (INE, tarifa media diaria o ADR; mediana de los 12 meses de cada año, desde 2021). Se actualiza con `python3 herramientas/ine_precio_hoteles.py`.
- `herramientas/`: scripts de apoyo (ver «Cómo hacer cambios»).
- `datos/espana.js` y `datos/donostia.js`: los datos que usa la página.
- `datos/espana.json` y `datos/donostia.json`: los mismos datos, para descargar. Dentro, el apartado `meta` contiene el código con el que se prepararon.

## Verla en tu ordenador

Haz doble clic en `index.html`. Se abre en el navegador y no hace falta conexión.

## Publicarla en internet (gratis)

### Opción 1: Netlify Drop (la más fácil)
1. Entra en https://app.netlify.com/drop y crea una cuenta gratuita.
2. Arrastra la carpeta `etxebizitza-web` entera a la página.
3. En un minuto tendrás un enlace del tipo `https://nombre-aleatorio.netlify.app`. En «Site configuration → Change site name» puedes cambiar el nombre, por ejemplo `etxebizitzarenauzia.netlify.app`.
4. Para actualizarla, vuelve a arrastrar la carpeta en la pestaña «Deploys» del sitio.

### Opción 2: GitHub Pages
1. Crea una cuenta en https://github.com y un repositorio nuevo, por ejemplo `etxebizitza`.
2. Pulsa «Add file → Upload files» y sube todo el contenido de la carpeta (con las carpetas `js` y `datos`).
3. En «Settings → Pages», en «Branch», elige `main` y la carpeta `/ (root)`, y guarda.
4. La web estará en `https://TU-USUARIO.github.io/etxebizitza/` en uno o dos minutos.

### Opción 3: Codeberg Pages (plataforma europea sin ánimo de lucro)
1. Crea una cuenta en https://codeberg.org y un repositorio llamado `pages`.
2. Sube el contenido de la carpeta.
3. La web estará en `https://TU-USUARIO.codeberg.page/`.

### Dominio propio (opcional)
Puedes comprar un dominio (por ejemplo, un `.eus`) en un registrador y conectarlo desde la configuración de dominio de cualquiera de los tres servicios.

## Cómo hacer cambios

- **Textos:** abre `index.html` con un editor de texto (por ejemplo, el Editor de texto de Ubuntu o VS Code) y cambia las frases. Las cifras aparecen como `—` dentro de etiquetas con `data-draw="num"`: no las cambies a mano, se rellenan solas desde los datos.
- **Colores, tipografía y tamaños:** al principio de `index.html` hay un bloque `:root { ... }` con los colores del cartel (`--color-bg`, `--color-fg`, `--chart-1`…), las fuentes (`--font-anthropic-sans` y `--font-anthropic-serif`) y los tamaños (`--cds-font-size-...`). Debajo está la versión para modo oscuro. La cabecera azul usa `--poster-blue`, `--poster-cream` y `--poster-orange`.
- **Datos:** sustituye los archivos de la carpeta `datos/` por versiones nuevas con la misma estructura.
- **Fecha de apertura de los hoteles:** rellena la columna `año_apertura` de `datos/hoteles_donostia.csv` (con LibreOffice Calc, guardando como CSV UTF-8) y ejecuta `python3 herramientas/hoteles_csv_a_js.py`. Los mapas por etapas de Propa mostrarán cada hotel solo desde ese año. La columna `codigo_registro` (HSS00001, HSS00002…) sigue el orden de inscripción en el registro, y sirve de pista sobre la antigüedad.
- **Anuncios de idealista:** `herramientas/idealista_api.py` los descarga con la API oficial (hace falta pedir una clave). Los resultados se guardan en `datos_idealista/`, que no se sube a internet.

## La pestaña Propa

- **Instagram** y **Carteles** tienen las mismas plantillas: Dato, Mapa por etapas, Antes y ahora, Barrio y Lema. En Instagram, el mapa sale como carrusel.
- **Editar el diseño** (en un ordenador): se marca la casilla bajo la vista previa y se puede arrastrar cada elemento, cambiar su tamaño desde las esquinas, quitarlo (× roja o tecla Supr), cambiar letra, tamaño, alineación y color, añadir cuadros de texto e imágenes, o poner un elemento delante o detrás de otro («Pasar adelante» / «Pasar atrás», o las teclas Re Pág y Av Pág). Lo quitado se recupera con deshacer (↺), con «Ver lo quitado» o con «Volver a la plantilla». Los cambios se mantienen aunque cambies el texto, el idioma o el dato, y se guardan solo como borrador en esa pestaña del navegador: siguen ahí si recargas la página, pero se borran al cerrar la pestaña (las imágenes añadidas y la foto de fondo no entran en el borrador).
- **Páginas del carrusel** (Instagram): el + al final de las miniaturas añade una página en blanco (con el marco de la plantilla y un título y un texto para escribir); las miniaturas se arrastran para cambiar el orden (o Alt y las flechas), y la × de su esquina superior derecha la quita. Lo quitado se recupera con ↺ o con «Recuperar las páginas quitadas».
- **Gráfico del mapa**: puede enseñar el precio medio de los hoteles (INE) o la evolución del dato del mapa.
- **Guardar plantilla** guarda el diseño (textos, colores y cambios) con un nombre y una descripción en ese navegador. **Exportar** lo descarga como archivo para pasárselo a otra persona, que lo carga con **Importar plantilla**. Las imágenes añadidas y la foto de fondo no se guardan.
- **Descargar editable (PowerPoint)** crea un .pptx que se abre en PowerPoint, Google Slides, Canva, LibreOffice o Keynote. Los textos siguen siendo texto; mapas, gráficos, QR y logotipos van como imagen.

## Licencias y créditos

Datos públicos de INE, Eurostat, OCDE, Banco de España, CGPJ, Ministerio de Consumo, Gobierno Vasco, Eustat y Ayuntamiento de Donostia, reutilizados citando la fuente. Anuncios de Airbnb: Inside Airbnb (CC BY 4.0). Gráficos con d3.js (licencia ISC). Hoteles: Open Data Euskadi. Tipografías Inter y Source Serif 4 (SIL Open Font License). Códigos QR con qrcode-generator de Kazuhiko Arase (licencia MIT). Archivos de PowerPoint con PptxGenJS (licencia MIT).
