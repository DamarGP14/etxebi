/*
 * Pestaña «Propa»: generador de carteles y posts de Instagram con los datos de la web.
 * Todo se dibuja en <canvas> y se descarga como PNG; no se envía nada a ningún servidor.
 *
 * Estructura:
 *  - MEDIOS, TEMAS, L (textos en castellano y euskera).
 *  - Datos: cifras destacadas de las otras pestañas, comparaciones «antes y ahora», barrios y mapa.
 *  - Elementos: cada imagen es una lista de elementos (textos y gráficos) con su caja, que se pueden
 *    mover, cambiar de tamaño u ocultar. Los ajustes viven en memoria (ED) y se pierden al recargar,
 *    salvo que se use «Guardar plantilla» (este navegador) o «Copiar enlace a este diseño».
 *  - Plantillas: marco común (logotipo, firma, QR, pie, fuente) y una función por plantilla.
 *  - Exportar: PNG, y PowerPoint (.pptx) editable con PptxGenJS, que se carga solo al usarlo.
 *  - Interfaz: subpestañas, plantillas, formulario, vista previa, edición, plantillas guardadas.
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const panel = $('propa');
  if (!panel || !window.dash) return;

  /* ---------- Constantes ---------- */
  const MEDIOS = {
    insta: {post: [1080, 1350, 'Post 4:5'], cuadrado: [1080, 1080, 'Cuadrado 1:1'], story: [1080, 1920, 'Story 9:16']},
    cartel: {a4: [2480, 3508, 'A4 vertical'], a3: [3508, 4961, 'A3 vertical'], a4h: [3508, 2480, 'A4 horizontal']},
  };
  const TEMAS = {
    azul: {bg: '#4a5e9b', fg: '#f4eedf', accent: '#f7ab45', muted: 'rgba(244,238,223,.8)', noise: 1,
      mar: '#3f5189', tierra: '#5b6da7', linea: 'rgba(244,238,223,.38)', punto: '#f7ab45', estrella: '#f4eedf', borde: '#1c2a55', panel: 'rgba(28,42,85,.28)'},
    crema: {bg: '#f4eedf', fg: '#1c2a55', accent: '#c2620a', muted: '#5b6488', noise: .5,
      mar: '#dfe3ee', tierra: '#fbf7ee', linea: 'rgba(28,42,85,.28)', punto: '#c2620a', estrella: '#1c2a55', borde: '#f4eedf', panel: 'rgba(28,42,85,.06)'},
    naranja: {bg: '#f7ab45', fg: '#1c2a55', accent: '#1c2a55', muted: 'rgba(28,42,85,.82)', noise: .7,
      mar: '#e79a33', tierra: '#fbc77f', linea: 'rgba(28,42,85,.35)', punto: '#1c2a55', estrella: '#f4eedf', borde: '#1c2a55', panel: 'rgba(28,42,85,.08)'},
    noche: {bg: '#1c2a55', fg: '#f4eedf', accent: '#f39a2e', muted: 'rgba(244,238,223,.75)', noise: 1,
      mar: '#141f40', tierra: '#2a3765', linea: 'rgba(244,238,223,.3)', punto: '#f39a2e', estrella: '#f4eedf', borde: '#141f40', panel: 'rgba(244,238,223,.06)'},
  };
  const SANS = "'Inter', system-ui, sans-serif", SERIF = "'Source Serif 4', Georgia, serif";
  const HASHTAGS = {es: '#etxebizitza #vivienda #donostia #etxebizitzarenauzia', eu: '#etxebizitza #alokairua #donostia #etxebizitzarenauzia'};

  /* Textos fijos de las imágenes. Las traducciones al euskera conviene revisarlas. */
  const L = {
    es: {
      fuente: 'Fuente', masDatos: 'Más datos, el mapa por barrios y todas las fuentes', desliza: 'Desliza', evolucion: 'Evolución',
      precioHot: 'Lo que cobra un hotel por una habitación y noche (mediana del año)', precioFuente: 'precio de los hoteles: INE', precioCorto: 'Hotel: precio por noche',
      precioNota: 'Precio de los hoteles: tarifa media por habitación ocupada y noche (ADR), mediana de los 12 meses. El INE solo la da para Donostia desde 2021.',
      lema: 'La vivienda es un derecho, no un negocio', lemaDet: 'Etxebizitza eskubidea da, ez negozioa',
      hoteles: 'hoteles', alojamientos: 'alojamientos turísticos', hotel: 'Hotel: más grande cuantas más estrellas', hotelesHoy: 'Hoteles: todos los que existen hoy, sin fecha de apertura.',
      hotelesAnio: 'Hoteles: según su año de apertura (en algunos, aproximado).', alt: 'Imagen', mapaDe: 'Mapa de Donostia en', comoPuntos: 'marcados como puntos', yHoteles: 'y', comoEstrellas: 'alojamientos como estrellas',
      cambio: 'Cambio', barrioFuente: 'Gobierno Vasco (EMAL), Eustat y registro turístico vasco', barrioKicker: 'Donostia · barrio',
      alquilerNuevo: 'Alquiler medio de un contrato nuevo', renta: 'Renta disponible por persona, al año', esfuerzo: 'De la renta media se iría en alquilar un piso nuevo',
      turisticos: 'Pisos y habitaciones turísticas registradas', venta: 'Precio del m² de las viviendas vendidas', alMes: '€ al mes', datoDe: 'Dato de',
    },
    eu: {
      fuente: 'Iturria', masDatos: 'Datu gehiago, auzoen mapa eta iturri guztiak', desliza: 'Pasatu', evolucion: 'Bilakaera',
      precioHot: 'Hotel batek logela bat gau batez kobratzen duena (urteko mediana)', precioFuente: 'hotelen prezioa: INE', precioCorto: 'Hotela: gaueko prezioa',
      precioNota: 'Hotelen prezioa: okupatutako logelako eta gaueko batez besteko tarifa (ADR), 12 hilabeteen mediana. INEk 2021etik aurrera bakarrik ematen du Donostiarako.',
      lema: 'Etxebizitza eskubidea da, ez negozioa', lemaDet: 'La vivienda es un derecho, no un negocio',
      hoteles: 'hotel', alojamientos: 'turismo-ostatu', hotel: 'Hotela: zenbat eta izar gehiago, handiagoa', hotelesHoy: 'Hotelak: gaur egun daudenak, irekitze-datarik gabe.',
      hotelesAnio: 'Hotelak: irekitze-urtearen arabera (batzuetan, gutxi gorabehera).', alt: 'Irudia', mapaDe: 'Donostiako mapa,', comoPuntos: 'puntu gisa', yHoteles: 'eta', comoEstrellas: 'ostatu izar gisa',
      cambio: 'Aldaketa', barrioFuente: 'Eusko Jaurlaritza (EMAL), Eustat eta Euskadiko turismo-erregistroa', barrioKicker: 'Donostia · auzoa',
      alquilerNuevo: 'Kontratu berri baten batez besteko alokairua', renta: 'Pertsona bakoitzeko errenta erabilgarria, urtean', esfuerzo: 'Batez besteko errentatik pisu berri bat alokatzera joango litzatekeena',
      turisticos: 'Erregistratutako turismo-etxebizitza eta -logelak', venta: 'Saldutako etxebizitzen m²-aren prezioa', alMes: '€ hilean', datoDe: 'Datua:',
    },
  };
  const CAPAS = {
    reg: {src: 'dss_vut_registro', y: (r) => r.year, f: () => true,
      es: {u: 'pisos y habitaciones turísticas', punto: 'Cada punto: un piso o una habitación turística', tit: 'Así han crecido los pisos turísticos en Donostia', nota: 'Registro vasco: solo los que siguen dados de alta hoy, por su año de alta; los que cerraron no aparecen.', fuente: 'Gobierno Vasco, registro de empresas y actividades turísticas'},
      eu: {u: 'turismo-etxebizitza eta -logela', punto: 'Puntu bakoitza: turismo-etxebizitza edo -logela bat', tit: 'Horrela hazi dira turismo-etxebizitzak Donostian', nota: 'Euskadiko erregistroa: gaur egun alta emanda daudenak bakarrik, alta-urtearen arabera; itxi zirenak ez dira agertzen.', fuente: 'Eusko Jaurlaritza, turismo-enpresa eta -jardueren erregistroa'}},
    regPiso: {src: 'dss_vut_registro', y: (r) => r.year, f: (r) => r.type === 'Vivienda',
      es: {u: 'pisos turísticos', punto: 'Cada punto: un piso turístico', tit: 'Así han crecido los pisos turísticos en Donostia'},
      eu: {u: 'turismo-etxebizitza', punto: 'Puntu bakoitza: turismo-etxebizitza bat', tit: 'Horrela hazi dira turismo-etxebizitzak Donostian'}},
    regHab: {src: 'dss_vut_registro', y: (r) => r.year, f: (r) => r.type === 'Habitación',
      es: {u: 'habitaciones turísticas', punto: 'Cada punto: una habitación turística', tit: 'Así han crecido las habitaciones turísticas en Donostia'},
      eu: {u: 'turismo-logela', punto: 'Puntu bakoitza: turismo-logela bat', tit: 'Horrela hazi dira turismo-logelak Donostian'}},
    airbnb: {src: 'dss_airbnb', y: (r) => r.first_review_year, f: () => true,
      es: {u: 'anuncios en Airbnb', punto: 'Cada punto: un anuncio de Airbnb', tit: 'Así ha crecido Airbnb en Donostia', nota: 'Anuncios activos en septiembre de 2026, por el año de su primera reseña; los que cerraron no aparecen. Airbnb desplaza la ubicación hasta unos 150 m.', fuente: 'Inside Airbnb (CC BY 4.0)'},
      eu: {u: 'Airbnb iragarki', punto: 'Puntu bakoitza: Airbnb iragarki bat', tit: 'Horrela hazi da Airbnb Donostian', nota: '2026ko irailean aktibo zeuden iragarkiak, lehen iruzkinaren urtearen arabera; itxi zirenak ez dira agertzen. Airbnb-k kokapena 150 m inguru mugitzen du.', fuente: 'Inside Airbnb (CC BY 4.0)'}},
    airbnbHab: {src: 'dss_airbnb', y: (r) => r.first_review_year, f: (r) => r.room_type === 'Private room' || r.room_type === 'Shared room',
      es: {u: 'habitaciones en Airbnb', punto: 'Cada punto: una habitación anunciada en Airbnb', tit: 'Así han crecido las habitaciones de Airbnb en Donostia'},
      eu: {u: 'Airbnb logela', punto: 'Puntu bakoitza: Airbnb-n iragarritako logela bat', tit: 'Horrela hazi dira Airbnb logelak Donostian'}},
  };
  ['regPiso', 'regHab'].forEach((k) => ['es', 'eu'].forEach((l) => { CAPAS[k][l].nota = CAPAS.reg[l].nota; CAPAS[k][l].fuente = CAPAS.reg[l].fuente; }));
  ['es', 'eu'].forEach((l) => { CAPAS.airbnbHab[l].nota = CAPAS.airbnb[l].nota; CAPAS.airbnbHab[l].fuente = CAPAS.airbnb[l].fuente; });
  const HOTEL_FUENTE = {es: 'hoteles: Open Data Euskadi', eu: 'hotelak: Open Data Euskadi'};

  /* ---------- Estado ---------- */
  const st = {medio: 'insta', plantilla: 'dato', formato: {insta: 'post', cartel: 'a4'}, slide: 0, fondo: null};
  const idioma = () => $('pr-idioma').value;
  const t = (k) => L[idioma()][k];
  const val = (id) => $(id).value.trim();
  const tema = () => TEMAS[$('pr-tema').value] || TEMAS.azul;
  const dims = () => { const f = MEDIOS[st.medio][st.formato[st.medio]]; return [f[0], f[1]]; };
  const rows = (id) => { const r = dash.data(id); return r && r.status === 'ok' && Array.isArray(r.data) ? r.data : []; };

  /* ---------- Formato de números ---------- */
  const nf = (v, d = 0) => {
    if (v == null || !isFinite(v)) return '—';
    const [i, f] = Math.abs(v).toFixed(d).split('.');
    return (v < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : '');
  };
  const pct = (v, d = 0, sign = false) => { const s = (sign && v > 0 ? '+' : '') + nf(v, d); return idioma() === 'eu' ? '% ' + s : s + ' %'; };
  const parseNum = (s) => {
    const m = String(s).replace(/−/g, '-').match(/-?[\d.,]+/);
    if (!m) return NaN;
    return parseFloat(m[0].replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  };
  /* Atzizkia urteari: 2025eko, 2026ko (bat, bost eta hamar(r)-ekin amaitzen direnak: -eko) */
  const urtekoa = (y) => { const s = String(y); return /[15]$/.test(s) || /[13579]0$/.test(s) ? 'eko' : 'ko'; };
  /* «12,5 %» de la web pasa a «% 12,5» en euskera */
  const localiza = (txt) => {
    if (idioma() !== 'eu') return txt;
    return txt.replace(/^([+−-]?[\d.,]+)\s*%$/, '% $1').replace(/\saños$/, ' urte')
      .replace(/(\d)\.º trimestre de (\d{4})/g, (_, q, y) => y + urtekoa(y) + ' ' + q + '. hiruhilekoa');
  };

  /* ---------- Utilidades de dibujo ---------- */
  const noiseTile = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), im = g.createImageData(256, 256);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 22; }
    g.putImageData(im, 0, 0); return c;
  })();

  function wrap(c, text, maxW) {
    const out = [];
    String(text || '').split('\n').forEach((par) => {
      let line = '';
      par.split(/\s+/).filter(Boolean).forEach((w) => {
        const tt = line ? line + ' ' + w : w;
        if (line && c.measureText(tt).width > maxW) { out.push(line); line = w; } else line = tt;
      });
      if (line) out.push(line);
    });
    return out;
  }

  /* Ajusta un grupo de bloques de texto a una caja, reduciéndolos a la vez hasta que caben.
     Cada bloque: {text, size, weight, family, color, lh, gap, upper, oneLine} */
  function fitBlocks(c, specs, w, h) {
    let k = 1, out;
    for (let it = 0; it < 40; it++) {
      out = []; let tot = 0;
      specs.filter((b) => b.text).forEach((b, i, arr) => {
        let fs = b.size * k;
        const txt = b.upper ? b.text.toUpperCase() : b.text;
        c.font = `${b.weight} ${fs}px ${b.family}`;
        if (b.oneLine) { const mw = c.measureText(txt).width; if (mw > w) { fs *= w / mw; c.font = `${b.weight} ${fs}px ${b.family}`; } }
        const lines = b.oneLine ? [txt] : wrap(c, txt, w);
        const lh = fs * (b.lh || 1.2), gap = i < arr.length - 1 ? (b.gap || 0) * k : 0;
        out.push({font: c.font, color: b.color, lines, lh, gap, fs});
        tot += lines.length * lh + gap;
      });
      out.h = tot;
      if (tot <= h || k < .25) break;
      k *= .94;
    }
    return out;
  }
  function star(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  }
  function drawImageCover(c, img, x, y, w, h) {
    const k = Math.max(w / img.width, h / img.height), iw = img.width * k, ih = img.height * k;
    c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  function drawQR(c, text, x, y, size) {
    if (!window.qrcode) return;
    const qr = window.qrcode(0, 'M');
    qr.addData(text); qr.make();
    const n = qr.getModuleCount(), q = 2, cell = size / (n + 2 * q);
    c.fillStyle = '#fbf7ee'; c.fillRect(x, y, size, size);
    c.fillStyle = '#1c2a55';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) {
      if (qr.isDark(r, col)) c.fillRect(x + (col + q) * cell, y + (r + q) * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }


  /* ---------- Firma: contactos y logotipos ----------
     Va siempre en los carteles y, en Instagram, solo en la primera imagen del carrusel. */
  let conFirma = false;  // lo fija pinta() para cada imagen
  const colorFirma = () => {
    const m = $('pr-firma-modo').value;
    return m === 'clara' ? '#ffffff' : m === 'oscura' ? '#1c2a55' : tema().fg;
  };
  const ICON = {};
  function icono(n) {
    if (!ICON[n] && window.FIRMA_ICONOS && window.FIRMA_ICONOS[n]) {
      const d = window.FIRMA_ICONOS[n];
      ICON[n] = {p: new Path2D(d.d), w: d.w, h: d.h};
    }
    return ICON[n];
  }
  function drawIcono(c, n, x, y, h, col) {
    const ic = icono(n); if (!ic) return;
    const k = h / ic.h;
    c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = col; c.fill(ic.p); c.restore();
  }
  const anchoIcono = (n, h) => { const ic = icono(n); return ic ? ic.w * h / ic.h : 0; };
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  const TEL = new Path2D('M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z');
  function iconoContacto(c, tipo, x, y, z, col) {
    c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = z * .1; c.lineCap = 'round'; c.lineJoin = 'round';
    if (tipo === 'tel') { c.translate(x, y); c.scale(z / 24, z / 24); c.fill(TEL); }
    else if (tipo === 'x') {
      const p = z * .16;
      c.beginPath(); c.moveTo(x + p, y + p); c.lineTo(x + z - p, y + z - p); c.stroke();
      c.lineWidth = z * .06; c.beginPath(); c.moveTo(x + z - p, y + p); c.lineTo(x + p, y + z - p); c.stroke();
    } else if (tipo === 'ig') {
      const p = z * .1; rrect(c, x + p, y + p, z - 2 * p, z - 2 * p, z * .24); c.stroke();
      c.beginPath(); c.arc(x + z / 2, y + z / 2, z * .19, 0, 7); c.stroke();
      c.beginPath(); c.arc(x + z * .71, y + z * .29, z * .05, 0, 7); c.fill();
    } else if (tipo === 'mail') {
      const p = z * .08; c.strokeRect(x + p, y + z * .2, z - 2 * p, z * .6);
      c.beginPath(); c.moveTo(x + p, y + z * .22); c.lineTo(x + z / 2, y + z * .56); c.lineTo(x + z - p, y + z * .22); c.stroke();
    }
    c.restore();
  }
  const contactos = () => [['tel', val('pr-c-tel')], ['x', val('pr-c-x')], ['ig', val('pr-c-ig')], ['mail', val('pr-c-mail')]].filter((d) => d[1]);
  /* Dibuja la firma con su borde inferior en yb. Devuelve la altura. Con dry = true solo mide. */
  function drawFirma(c, x, yb, w, s, dry) {
    const col = colorFirma(), ih = 64 * s, fT = 23 * s, fC = 21 * s, lhC = 34 * s, z = 23 * s;
    const bh = ih * .78, bw = anchoIcono('bandera', bh), lw = anchoIcono('llave', ih);
    c.font = `700 ${fT}px ${SANS}`;
    const tK = Math.max(c.measureText('KONTSEILU').width, c.measureText('SOZIALISTA').width);
    c.font = `600 ${fT}px ${SANS}`;
    const tE = Math.max(c.measureText('Etxebizitza').width, c.measureText('Sindikatua').width);
    const g1 = 14 * s, g2 = 26 * s;
    const logosW = bw + g1 + tK + g2 + 2 * s + g2 + lw + g1 + tE, logosH = ih;
    const cs = contactos();
    c.font = `400 ${fC}px ${SANS}`;
    const anchoCol = (arr) => Math.max(0, ...arr.map((d) => z + 12 * s + c.measureText(d[1]).width));
    const mitad = Math.ceil(cs.length / 2), dos = [cs.slice(0, mitad), cs.slice(mitad)].filter((a) => a.length);
    const wDos = dos.reduce((a, col2, i) => a + anchoCol(col2) + (i ? 34 * s : 0), 0), wUna = anchoCol(cs);
    let cols, lado = true;
    if (!cs.length) cols = [];
    else if (wDos + 50 * s + logosW <= w) cols = dos;
    else if (wUna + 50 * s + logosW <= w) cols = [cs];
    else { lado = false; cols = wDos <= w ? dos : [cs]; }
    const filas = Math.max(0, ...cols.map((a) => a.length)), hC = filas * lhC;
    const H = lado ? Math.max(logosH, hC) : logosH + (hC ? 26 * s + hC : 0);
    if (dry) return H;
    // contactos
    let cx = x;
    const cTop = lado ? yb - H + (H - hC) / 2 : yb - H;
    c.font = `400 ${fC}px ${SANS}`;
    cols.forEach((col2) => {
      col2.forEach((d, i) => {
        const ly = cTop + i * lhC;
        iconoContacto(c, d[0], cx, ly + (lhC - z) / 2, z, col);
        c.fillStyle = col; c.fillText(d[1], cx + z + 12 * s, ly + lhC * .68);
      });
      cx += anchoCol(col2) + 34 * s;
    });
    // logotipos
    let lx = lado ? x + w - logosW : x;
    const ly = yb - logosH;
    drawIcono(c, 'bandera', lx, ly + (ih - bh) / 2, bh, col);
    lx += bw + g1;
    c.fillStyle = col; c.font = `700 ${fT}px ${SANS}`;
    c.fillText('KONTSEILU', lx, ly + ih * .38); c.fillText('SOZIALISTA', lx, ly + ih * .74);
    c.font = `400 ${11 * s}px ${SANS}`; c.fillText('DONOSTIA', lx, ly + ih * .97);
    lx += tK + g2;
    c.save(); c.globalAlpha = .75; c.fillRect(lx, ly, 2 * s, ih); c.restore();
    lx += 2 * s + g2;
    drawIcono(c, 'llave', lx, ly, ih, col);
    lx += lw + g1;
    c.font = `600 ${fT}px ${SANS}`; c.fillStyle = col;
    c.fillText('Etxebizitza', lx, ly + ih * .46); c.fillText('Sindikatua', lx, ly + ih * .84);
    return H;
  }

  /* ---------- Elementos ----------
     Cada imagen es una lista de elementos con su caja {x, y, w, h} en píxeles de la imagen final.
     Texto: se ajusta dentro de su caja (el tamaño es el máximo; si no cabe, se reduce).
     Gráfico: «adapta» se vuelve a dibujar en la caja nueva (mapas, gráficos, fondos de recuadro);
     «escala» se amplía o reduce sin deformarse (firma, QR, leyenda, logotipo). */
  const MC = document.createElement('canvas').getContext('2d');  // solo para medir textos
  const fontDe = (e, fs) => `${e.weight} ${fs}px ${e.family === 'serif' ? SERIF : SANS}`;
  const colorDe = (v) => tema()[v] || v;
  const TX = (id, nombre, text, box, o = {}) => ({
    id, nombre, tipo: 'texto', text, box, size: o.size, weight: o.weight || 400, family: o.family || 'sans', color: o.color || 'fg',
    align: o.align || 'left', valign: o.valign || 'top', upper: !!o.upper, lh: o.lh || 1.2, oneLine: !!o.oneLine,
  });
  const GR = (id, nombre, box, draw, modo = 'adapta') => ({id, nombre, tipo: 'grafico', box, draw, modo});

  function fitText(c, e, box) {
    const txt = e.upper ? String(e.text).toUpperCase() : String(e.text);
    let fs = e.size, lines = [txt];
    for (let i = 0; i < 60; i++) {
      c.font = fontDe(e, fs);
      if (e.oneLine) { const mw = c.measureText(txt).width; if (mw > box.w && mw > 0) { fs *= box.w / mw; c.font = fontDe(e, fs); } lines = [txt]; }
      else lines = wrap(c, txt, box.w);
      if (lines.length * fs * e.lh <= box.h + 1 || fs < e.size * .15) break;
      fs *= .95;
    }
    return {fs, lines, txt};
  }
  function drawText(c, e, box) {
    if (!e.text) return;
    const {fs, lines} = fitText(c, e, box), lh = fs * e.lh, tot = lines.length * lh;
    let y = box.y + (e.valign === 'middle' ? (box.h - tot) / 2 : e.valign === 'bottom' ? box.h - tot : 0);
    c.font = fontDe(e, fs); c.fillStyle = colorDe(e.color); c.textAlign = e.align;
    const x = e.align === 'center' ? box.x + box.w / 2 : e.align === 'right' ? box.x + box.w : box.x;
    lines.forEach((l) => { y += lh; c.fillText(l, x, y - lh * .2); });
    c.textAlign = 'left';
  }
  function dibujaEl(c, e, forzar) {
    if (e.hidden && !forzar) return;
    if (e.tipo === 'texto') { drawText(c, e, e.box); return; }
    if (e.modo === 'escala' && e.def) {
      const d = e.def, k = Math.min(e.box.w / d.w, e.box.h / d.h);
      c.save(); c.translate(e.box.x, e.box.y); c.scale(k, k); c.translate(-d.x, -d.y);
      e.draw(c, d); c.restore();
    } else e.draw(c, e.box);
  }
  /* Apila bloques de texto (como antes fitBlocks) y devuelve un elemento por bloque */
  function apilar(specs, x, y, w, h, centrar) {
    const usados = specs.filter((sp) => sp.text);
    const b = fitBlocks(MC, usados.map((sp) => ({...sp, family: sp.family === 'serif' ? SERIF : SANS})), w, h);
    let yy = y + (centrar ? Math.max(0, (h - b.h) / 2) : 0);
    const out = [];
    usados.forEach((sp, i) => {
      const bl = b[i], hh = bl.lines.length * bl.lh;
      out.push(TX(sp.id, sp.nombre, sp.text, {x, y: yy, w, h: hh}, {...sp, size: bl.fs}));
      yy += hh + bl.gap;
    });
    out.bottom = yy;
    return out;
  }

  /* ---------- Fondo y marco común ---------- */
  function drawFondo(c, W, H, conFoto) {
    const T = tema();
    c.fillStyle = T.bg; c.fillRect(0, 0, W, H);
    if (conFoto && st.fondo) {
      drawImageCover(c, st.fondo, 0, 0, W, H);
      c.save(); c.globalAlpha = .62; c.fillStyle = T.bg; c.fillRect(0, 0, W, H); c.restore();
    }
    c.save(); c.globalAlpha = T.noise; c.globalCompositeOperation = 'multiply';
    c.fillStyle = c.createPattern(noiseTile, 'repeat'); c.fillRect(0, 0, W, H); c.restore();
  }
  /* Logotipo propio, firma, QR, pie, fuente y línea. Devuelve la caja libre y los elementos. */
  function marco(W, H, o = {}) {
    const c = MC, T = tema(), s = Math.min(W, H) / 1080, m = 80 * s;
    const story = st.medio === 'insta' && st.formato.insta === 'story';
    const safeT = story ? 220 * W / 1080 : 0, safeB = story ? 300 * W / 1080 : 0;
    const els = [];
    const top = m + safeT;
    const logoW = 0;
    let base = H - m - safeB;
    if (conFirma && $('pr-firma').checked) {
      const fh = drawFirma(c, m, base, W - 2 * m, s, true);
      els.push(GR('firma', 'Firma (contactos y logotipos)', {x: m, y: base - fh, w: W - 2 * m, h: fh},
        (cc, b) => drawFirma(cc, b.x, b.y + b.h, b.w, s), 'escala'));
      base -= fh + 40 * s;
    }
    let b = base;
    const url = val('pr-url');
    const conQR = o.qr !== undefined ? o.qr : ($('pr-qr').checked && !!url);
    const qrS = conQR ? 150 * s : 0;
    const textW = W - 2 * m - (conQR ? qrS + 34 * s : 0);
    if (conQR) els.push(GR('qr', 'Código QR', {x: W - m - qrS, y: b - qrS, w: qrS, h: qrS}, (cc, bx) => drawQR(cc, val('pr-url'), bx.x, bx.y, bx.w), 'escala'));
    const pie = val('pr-pie');
    if (pie) {
      const fs = 44 * s, lh = 1.15;
      els.push(TX('pie', 'Pie', pie, {x: m, y: b - 4 * s - fs * lh * .8, w: textW, h: fs * lh}, {size: fs, weight: 800, family: 'serif', upper: true, lh, oneLine: true}));
      b -= fs + 24 * s;
    }
    const pieTxt = [o.nota, val('pr-fuente') && o.fuente !== false ? `${t('fuente')}: ${val('pr-fuente')}` : ''].filter(Boolean).join(' ');
    if (pieTxt) {
      const fs = 23 * s, lh = 31 / 23;
      c.font = `400 ${fs}px ${SANS}`;
      const n = Math.min(5, wrap(c, pieTxt, textW).length), hh = n * fs * lh;
      const y = b - hh + fs * lh * .2;
      els.push(TX('fuente', 'Fuente y notas', pieTxt, {x: m, y, w: textW, h: hh}, {size: fs, color: 'muted', lh}));
      b = y - 6 * s;
    }
    const lineY = Math.min(b - 18 * s, conQR ? base - qrS - 26 * s : Infinity);
    els.push(GR('linea', 'Línea', {x: m, y: lineY - 6 * s, w: W - 2 * m, h: 6 * s}, (cc, bx) => { cc.fillStyle = tema().accent; cc.fillRect(bx.x, bx.y, bx.w, bx.h); }));
    return {x: m, y: top, w: W - 2 * m, h: lineY - 36 * s - top, s, T, m, logoW, W, H, els};
  }
  function kickerEls(f, text) {
    if (!text) return {els: [], y: f.y};
    const fs = 40 * f.s, lh = 46 / 40, w = f.w - f.logoW;
    MC.font = `700 ${fs}px ${SANS}`;
    const n = Math.min(2, wrap(MC, text, w).length);
    return {els: [TX('kicker', 'Antetítulo', text, {x: f.x, y: f.y, w, h: n * fs * lh}, {size: fs, weight: 700, color: 'accent', lh})], y: f.y + n * fs * lh + 34 * f.s};
  }
  function zonasStory(c, W, H) {
    const a = 220 * W / 1080, b = 300 * W / 1080;
    c.save(); c.fillStyle = 'rgba(200,40,60,.22)';
    c.fillRect(0, 0, W, a); c.fillRect(0, H - b, W, b);
    c.restore();
  }

  /* ---------- Cifras de la web ---------- */
  const tiles = [];
  function leerTiles() {
    const sel = $('pr-dato'); sel.innerHTML = '';
    document.querySelectorAll('.hs-panel:not(#propa)').forEach((p) => {
      const ts = p.querySelectorAll('.hs-tile');
      if (!ts.length) return;
      const og = document.createElement('optgroup'); og.label = p.getAttribute('aria-label') || p.id;
      ts.forEach((tile) => {
        const k = tile.querySelector('.hs-tile-k'); if (!k) return;
        const o = document.createElement('option'); o.value = String(tiles.length); o.textContent = k.textContent.trim();
        og.appendChild(o); tiles.push({panel: p, tile});
      });
      sel.appendChild(og);
    });
  }
  const clean = (x) => (x || '').replace(/\s+/g, ' ').trim();
  /* Nombres de fuentes y barrios en euskera */
  const FUENTES_EU = [
    ['Gobierno Vasco, Estadística del Mercado de Alquiler (EMAL)', 'Eusko Jaurlaritza, Alokairu Merkatuaren Estatistika (EMAL)'],
    ['Gobierno Vasco, con datos del Colegio de Registradores', 'Eusko Jaurlaritza, Erregistratzaileen Elkargoaren datuekin'],
    ['Encuesta de Ocupación Hotelera', 'Hotel-okupazioaren inkesta'], ['Encuesta de Estructura Salarial', 'Soldata-egituraren inkesta'],
    ['Estadística del Mercado de Alquiler', 'Alokairu Merkatuaren Estatistika'], ['Colegio de Registradores', 'Erregistratzaileen Elkargoa'],
    ['Observatorio Vasco de la Juventud', 'Gazteriaren Euskal Behatokia'], ['Ministerio de Consumo', 'Kontsumo Ministerioa'],
    ['Banco de España', 'Espainiako Bankua'], ['Gobierno Vasco', 'Eusko Jaurlaritza'], ['Ayuntamiento de Donostia', 'Donostiako Udala'],
    ['(precios)', '(prezioak)'], ['(renta)', '(errenta)'], [' y ', ' eta '], [' e ', ' eta '], ['noticia', 'albistea'],
  ];
  const fuenteEu = (x) => (idioma() === 'eu' && x ? FUENTES_EU.reduce((acc, [a, b]) => acc.split(a).join(b), x) : x);
  const BARRIOS_EU = {Centro: 'Erdialdea', Antiguo: 'Antigua'};
  const barrioEu = (x) => (idioma() === 'eu' && BARRIOS_EU[x]) || x;
  /* Nota del recuadro en euskera: data-eu con {0}, {1}… en lugar de las cifras de la web */
  function notaEu(tile) {
    const n = tile.querySelector('.hs-tile-n'); if (!n || !n.dataset.eu) return '';
    const v = Array.from(n.querySelectorAll('[data-draw]')).map((x) => localiza(clean(x.textContent)));
    return n.dataset.eu.replace(/\{(\d)\}/g, (_, k) => v[+k] || '');
  }
  function datoTile(i) {
    const d = tiles[+i]; if (!d) return null;
    const tile = d.tile;
    let nota = clean(tile.querySelector('.hs-tile-n') && tile.querySelector('.hs-tile-n').textContent);
    let fuente = tile.dataset.fuente || '';
    const par = nota.match(/\s*\(([^()]+)\)\.?$/);
    if (par) { if (!fuente) fuente = par[1]; nota = nota.slice(0, par.index).trim(); }
    if (!fuente) {
      const src = tile.closest('section') && tile.closest('section').querySelector('.hs-srcline');
      fuente = src ? clean(src.textContent).replace(/^Fuentes?:\s*/, '').replace(/\.$/, '') : '';
    }
    const eu = idioma() === 'eu';
    return {
      kicker: eu && d.panel.id === 'espana' ? 'Espainiar Estatua' : (d.panel.getAttribute('aria-label') || ''),
      cifra: localiza(clean(tile.querySelector('.hs-tile-v') && tile.querySelector('.hs-tile-v').textContent).replace(/^—$/, '')),
      titulo: (eu && tile.dataset.eu) || clean(tile.querySelector('.hs-tile-k').textContent),
      detalle: eu ? notaEu(tile) : nota,
      fuente: fuenteEu(fuente),
    };
  }

  /* ---------- Antes y ahora ---------- */
  let presets = [];
  function leerPresets() {
    presets = [];
    const h = rows('dss_hoteles_ine');
    if (h.length > 1) {
      const a = h[0], b = h[h.length - 1];
      presets.push({es: 'Plazas en hoteles (media del año)', eu: 'Hoteletako plazak (urteko batez bestekoa)', a: [a.year, a.hotel_beds_avg], b: [b.year, b.hotel_beds_avg], u: '', fuente: 'INE, Encuesta de Ocupación Hotelera'});
      presets.push({es: 'Hoteles y hostales abiertos (media del año)', eu: 'Irekita dauden hotel eta ostatuak (urteko batez bestekoa)', a: [a.year, a.hotel_establishments_avg], b: [b.year, b.hotel_establishments_avg], u: '', fuente: 'INE, Encuesta de Ocupación Hotelera'});
    }
    const al = rows('dss_alquiler_ciudad').filter((r) => r.kind === 'año');
    if (al.length > 1) {
      const a = al[0], b = al[al.length - 1];
      presets.push({es: 'Alquiler medio de un contrato nuevo, al mes', eu: 'Kontratu berri baten batez besteko alokairua, hilean', a: [a.period, a.new_rent_eur_month], b: [b.period, b.new_rent_eur_month], u: ' €', fuente: 'Gobierno Vasco, Estadística del Mercado de Alquiler (EMAL)'});
    }
    const cv = rows('dss_compraventa_ciudad');
    if (cv.length > 1) {
      const a = cv[0], b = cv[cv.length - 1];
      presets.push({es: 'Precio del metro cuadrado de las viviendas vendidas', eu: 'Saldutako etxebizitzen metro karratuaren prezioa', a: [a.period, a.price_eur_m2], b: [b.period, b.price_eur_m2], u: ' €', fuente: 'Gobierno Vasco, con datos del Colegio de Registradores'});
    }
    const ct = rows('dss_contratos_nuevos');
    if (ct.length > 1) {
      const a = ct[0], b = ct[ct.length - 1];
      presets.push({es: 'Contratos de alquiler nuevos firmados en el año', eu: 'Urtean sinatutako alokairu-kontratu berriak', a: [a.year, a.contratos_nuevos], b: [b.year, b.contratos_nuevos], u: '', fuente: 'Gobierno Vasco, Estadística del Mercado de Alquiler (EMAL)'});
    }
    const sel = $('pr-antes-preset'); sel.innerHTML = '';
    presets.forEach((p, i) => { const o = document.createElement('option'); o.value = i; o.textContent = p.es; sel.appendChild(o); });
    const o = document.createElement('option'); o.value = 'libre'; o.textContent = 'Personalizada (escribe tus cifras)'; sel.appendChild(o);
  }
  function aplicarPreset(force) {
    const p = presets[+$('pr-antes-preset').value];
    if (!p) return;
    $('pr-a-etiq').value = String(p.a[0]); $('pr-a-cifra').value = nf(p.a[1]) + p.u;
    $('pr-b-etiq').value = String(p.b[0]); $('pr-b-cifra').value = nf(p.b[1]) + p.u;
    setDefaults({kicker: 'Donostia', titulo: p[idioma()], detalle: '', fuente: fuenteEu(p.fuente)}, force);
  }

  /* ---------- Barrios ---------- */
  function leerBarrios() {
    const sel = $('pr-barrio'); sel.innerHTML = '';
    const seen = new Set();
    rows('dss_barrios_geo').filter((b) => b.code > 0).sort((a, b) => a.barrio.localeCompare(b.barrio, 'es')).forEach((b) => {
      if (seen.has(b.code)) return; seen.add(b.code);
      const o = document.createElement('option'); o.value = b.code; o.textContent = b.barrio; sel.appendChild(o);
    });
    const centro = Array.from(sel.options).find((o) => o.textContent === 'Centro');
    if (centro) sel.value = centro.value;
  }
  function cifrasBarrio(code) {
    const last = (arr, key) => arr.filter((r) => r.code === code && r[key] != null).sort((a, b) => (a.year || a.t) - (b.year || b.t)).pop();
    const nuevo = last(rows('dss_alquiler_nuevos_barrio'), 'new_rent_eur_month');
    const renta = last(rows('dss_renta_barrio'), 'renta_persona');
    const venta = last(rows('dss_compraventa_barrio'), 'price_eur_m2');
    const vut = rows('dss_vut_registro').filter((r) => r.code === code).length;
    const out = [];
    if (nuevo) out.push({k: t('alquilerNuevo'), v: nf(nuevo.new_rent_eur_month) + ' €', n: `${nuevo.year} · ${t('alMes')}`});
    if (renta) out.push({k: t('renta'), v: nf(renta.renta_persona) + ' €', n: String(renta.year)});
    if (nuevo && renta) out.push({k: t('esfuerzo'), v: pct(nuevo.new_rent_eur_month * 12 / renta.renta_persona * 100), n: `${nuevo.year} / ${renta.year}`});
    out.push({k: t('turisticos'), v: nf(vut), n: idioma() === 'eu' ? 'Gaur egun' : 'Hoy'});
    if (venta && out.length < 4) out.push({k: t('venta'), v: nf(venta.price_eur_m2) + ' €', n: venta.period});
    return out.slice(0, 4);
  }

  /* ---------- Mapa ---------- */
  let GEO = null;
  function geom() {
    if (GEO) return GEO;
    const G = rows('dss_barrios_geo').filter((b) => typeof b.path === 'string' && b.path.length);
    if (!G.length) return null;
    const P = G[0];
    const pt = (lon, lat) => [+P.pad + (lon - P.lon0) * P.kx * P.s, +P.pad + (P.lat1 - lat) * P.s];
    // Encuadre: donde están los pisos turísticos y Airbnb (percentiles 1–99), con margen
    const xs = [], ys = [];
    rows('dss_vut_registro').concat(rows('dss_airbnb')).forEach((r) => { if (r.lon != null) { const p = pt(+r.lon, +r.lat); xs.push(p[0]); ys.push(p[1]); } });
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (a, f) => a[Math.floor(f * (a.length - 1))];
    let x0 = q(xs, .01), x1 = q(xs, .99), y0 = q(ys, .01), y1 = q(ys, .99);
    const px = (x1 - x0) * .1, py = (y1 - y0) * .1;
    GEO = {paths: G.map((b) => ({p: new Path2D(b.path), urban: b.urban})), pt, bbox: [x0 - px, y0 - py, x1 + px, y1 + py], vw: +P.vw, vh: +P.vh};
    return GEO;
  }
  const capa = () => CAPAS[$('pr-capa').value] || CAPAS.reg;
  const capaTxt = () => capa()[idioma()];
  const puntos = () => { const C = capa(); return rows(C.src).filter((r) => r.lon != null && C.y(r) != null && C.f(r)); };
  function rango() { const ys = puntos().map(capa().y); return [Math.min(...ys), Math.max(...ys)]; }
  function aniosDefecto(n) {
    const [a, b] = rango(); if (!isFinite(a)) return [];
    return Array.from({length: n}, (_, i) => Math.round(a + i * (b - a) / (n - 1)));
  }
  function anios() {
    const [a, b] = rango();
    const v = (val('pr-anios').match(/\d{4}/g) || []).map(Number).filter((y) => y >= a && y <= b);
    const u = Array.from(new Set(v)).sort((x, y) => x - y);
    return u.length ? u : aniosDefecto(+$('pr-etapas').value);
  }
  function hoteles(year) {
    const modo = $('pr-hoteles').value;
    if (modo === 'no') return [];
    return rows('dss_hoteles_geo').filter((h) => (modo === 'todos' || h.tipo === 'Hoteles' || h.tipo === 'Hotel-Apartamento') && (h.apertura == null || year == null || h.apertura <= year));
  }
  const hotLabel = () => ($('pr-hoteles').value === 'todos' ? t('alojamientos') : t('hoteles'));
  const hotelesSinFecha = () => hoteles(null).some((h) => h.apertura == null && !h.previo);
  const cuenta = (year) => puntos().filter((r) => capa().y(r) <= year).length;

  function drawMap(c, x, y, w, h, year) {
    const g = geom(), T = tema();
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = T.mar; c.fillRect(x, y, w, h);
    if (!g) { c.restore(); return; }
    let [x0, y0, x1, y1] = g.bbox; let bw = x1 - x0, bh = y1 - y0;
    const asp = w / h;
    if (bw / bh < asp) { const nw = bh * asp; x0 -= (nw - bw) / 2; bw = nw; } else { const nh = bw / asp; y0 -= (nh - bh) / 2; bh = nh; }
    const k = w / bw;
    c.translate(x - x0 * k, y - y0 * k); c.scale(k, k);
    g.paths.forEach((p) => { c.fillStyle = T.tierra; c.fill(p.p); });
    c.strokeStyle = T.linea; c.lineWidth = Math.max(1, w / 700) / k; c.lineJoin = 'round';
    g.paths.forEach((p) => c.stroke(p.p));
    const r = Math.max(1.6, w / 210) / k;
    c.fillStyle = T.punto; c.globalAlpha = .85;
    puntos().forEach((d) => {
      if (capa().y(d) > year) return;
      const p = g.pt(+d.lon, +d.lat);
      c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill();
    });
    c.globalAlpha = 1;
    const hs = hoteles(year).slice().sort((a, b) => a.categoria - b.categoria);
    c.lineWidth = Math.max(1, w / 520) / k;
    hs.forEach((hh) => {
      const p = g.pt(hh.lon, hh.lat), R = (w / 1000) * (6 + 3.6 * Math.min(5, Math.max(1, hh.categoria))) / k;
      star(c, p[0], p[1], R); c.fillStyle = T.estrella; c.fill(); c.strokeStyle = T.borde; c.stroke();
    });
    c.restore();
  }
  /* Leyenda: con dry = true solo mide (devuelve la altura que ocupa) */
  function drawLeyenda(c, x, y, w, s, dry) {
    const T = tema(), y0 = y;
    c.font = `400 ${24 * s}px ${SANS}`; c.fillStyle = T.fg;
    y += 24 * s;
    let cx = x;
    const items = [['punto', capaTxt().punto]];
    if ($('pr-hoteles').value !== 'no') items.push(['estrella', t('hotel')]);
    items.forEach(([tipo, txt]) => {
      const tw = c.measureText(txt).width;
      if (cx > x && cx + 40 * s + tw > x + w) { cx = x; y += 36 * s; }
      if (dry) { cx += 32 * s + tw + 34 * s; return; }
      if (tipo === 'punto') { c.fillStyle = T.punto; c.beginPath(); c.arc(cx + 9 * s, y - 8 * s, 8 * s, 0, Math.PI * 2); c.fill(); }
      else { star(c, cx + 11 * s, y - 9 * s, 15 * s); c.fillStyle = T.estrella; c.fill(); c.strokeStyle = T.borde; c.lineWidth = 2 * s; c.stroke(); }
      c.fillStyle = T.fg; c.fillText(txt, cx + 32 * s, y);
      cx += 32 * s + tw + 34 * s;
    });
    return dry ? y + 14 * s - y0 : y + 14 * s;
  }
  /* Qué enseña el gráfico del mapa: el precio de los hoteles (INE) o la evolución del dato del mapa */
  const PRECIO = (window.HS_HOTELES_PRECIO && window.HS_HOTELES_PRECIO.anual) || [];
  function plotModo() {
    const v = $('pr-plot').value;
    return v === 'precio' && !PRECIO.length ? 'evolucion' : v;
  }
  function plotDatos() {
    if (plotModo() === 'precio') {
      const serie = PRECIO.map((d) => [d.year, d.adr_eur]);
      return {serie, marcas: serie.map((d) => d[0]), fmt: (v) => `${nf(Math.round(v))} €`, titulo: t('precioHot'), corto: t('precioCorto')};
    }
    const [a, b] = rango(), serie = [];
    for (let yy = a; yy <= b; yy++) serie.push([yy, cuenta(yy)]);
    return {serie, marcas: anios(), fmt: nf, titulo: `${t('evolucion')}: ${capaTxt().u}`, corto: t('evolucion')};
  }
  function drawPlot(c, x, y, w, h, s) {
    const T = tema(), P = plotDatos(), serie = P.serie, ys = P.marcas;
    if (!serie.length) return;
    const a = serie[0][0], b = serie[serie.length - 1][0], valor = new Map(serie);
    const cuenta = (yy) => valor.get(yy) || 0;
    const max = Math.max(1, ...serie.map((d) => d[1]));
    const fs = 24 * s, padB = fs * 2, padT = fs * 2.2, padL = 8 * s, padR = 8 * s;
    const X = (yy) => x + padL + (b === a ? 0 : (yy - a) / (b - a)) * (w - padL - padR);
    const Y = (v) => y + h - padB - (v / max) * (h - padB - padT);
    c.save();
    c.fillStyle = T.panel; c.fillRect(x, y, w, h);
    c.beginPath(); c.moveTo(X(a), Y(0)); serie.forEach(([yy, v]) => c.lineTo(X(yy), Y(v))); c.lineTo(X(b), Y(0)); c.closePath();
    c.globalAlpha = .16; c.fillStyle = T.fg; c.fill(); c.globalAlpha = 1;
    c.beginPath(); serie.forEach(([yy, v], i) => (i ? c.lineTo(X(yy), Y(v)) : c.moveTo(X(yy), Y(v))));
    c.strokeStyle = T.punto; c.lineWidth = 5 * s; c.lineJoin = 'round'; c.stroke();
    c.strokeStyle = T.linea; c.lineWidth = 2 * s; c.beginPath(); c.moveTo(x + padL, Y(0)); c.lineTo(x + w - padR, Y(0)); c.stroke();
    c.font = `600 ${fs}px ${SANS}`;
    /* Si no caben todas las etiquetas, solo la primera y la última */
    const caben = ys.length < 3 || (X(ys[ys.length - 1]) - X(ys[0])) / (ys.length - 1) > fs * 3.4;
    ys.forEach((yy, i) => {
      const v = cuenta(yy), px = X(yy), py = Y(v);
      if (!caben && i > 0 && i < ys.length - 1) { c.fillStyle = T.fg; c.beginPath(); c.arc(px, py, 7 * s, 0, Math.PI * 2); c.fill(); return; }
      c.fillStyle = T.fg; c.beginPath(); c.arc(px, py, 9 * s, 0, Math.PI * 2); c.fill();
      c.textAlign = i === 0 ? 'left' : i === ys.length - 1 ? 'right' : 'center';
      c.fillText(P.fmt(v), px, py - 18 * s);
      c.fillStyle = T.muted; c.fillText(String(yy), px, y + h - fs * .6);
    });
    c.textAlign = 'left';
    c.restore();
  }
  /* Rejilla que deja los mapas lo más grandes posible */
  function rejilla(n, w, h, gap, head) {
    let best = null;
    for (let cols = 1; cols <= n; cols++) {
      const rws = Math.ceil(n / cols), cw = (w - (cols - 1) * gap) / cols, ch = (h - (rws - 1) * gap) / rws - head;
      if (cw <= 0 || ch <= 0) continue;
      const asp = cw / ch, pen = asp < .75 ? asp / .75 : asp > 2.2 ? 2.2 / asp : 1;
      const score = cw * ch * pen * pen;
      if (!best || score > best.score) best = {cols, rws, cw, ch, score};
    }
    return best;
  }
  function notaMapa() {
    const tx = capaTxt();
    const h = $('pr-hoteles').value !== 'no' ? (hotelesSinFecha() ? ' ' + t('hotelesHoy') : ' ' + t('hotelesAnio')) : '';
    return tx.nota + h;
  }
  /* Cabecera de cada etapa del mapa: año y recuento */
  function etapaEls(x, y, w, year, s, big, suf = '') {
    const fy = (big ? 120 : 64) * s;
    MC.font = `800 ${fy}px ${SERIF}`;
    const yw = MC.measureText(String(year)).width + 4 * s;
    const txt = `${nf(cuenta(year))} ${capaTxt().u}` + ($('pr-hoteles').value !== 'no' ? ` · ${nf(hoteles(year).length)} ${hotLabel()}` : '');
    const fs = (big ? 34 : 24) * s, lh = 1.22;
    const els = [TX('anio' + suf, `Año ${year}`, String(year), {x, y, w: yw, h: fy}, {size: fy, weight: 800, family: 'serif', color: 'accent', lh: 1, oneLine: true})];
    if (big) {
      els.push(TX('cuenta' + suf, `Recuento de ${year}`, txt, {x: x + yw + 20 * s, y, w: w - yw - 20 * s, h: fy * .82}, {size: fs, weight: 600, lh, valign: 'bottom'}));
      return {els, h: fy};
    }
    els.push(TX('cuenta' + suf, `Recuento de ${year}`, txt, {x, y: y + fy + 6 * s, w, h: 2 * fs * lh}, {size: fs, weight: 600, lh}));
    return {els, h: fy + 6 * s + 2 * fs * lh};
  }

  /* ---------- Plantillas ----------
     Cada una devuelve una lista de imágenes: {id, alt, fondo, build(W, H) → elementos} */
  /* En Instagram, si hay imagen final, el QR va solo en ella */
  const qrEn = () => (st.medio === 'insta' && $('pr-final').checked ? false : undefined);

  function slidesDato() {
    const cifra = val('pr-cifra'), tit = val('pr-titulo'), det = val('pr-detalle');
    return [{
      id: 'main', fondo: true,
      alt: `${t('alt')}: ${val('pr-kicker')}. ${tit}${cifra ? ': ' + cifra : ''}. ${det}`.trim(),
      build(W, H) {
        const f = marco(W, H, {qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        return f.els.concat(k.els, apilar([
          {id: 'cifra', nombre: 'Cifra', text: cifra, size: (tit ? 290 : 360) * s, weight: 800, family: 'serif', color: 'accent', lh: .98, gap: 30 * s, oneLine: true},
          {id: 'titulo', nombre: 'Texto principal', text: tit, size: (cifra ? 66 : 110) * s, weight: 800, family: 'serif', lh: 1.1, gap: 28 * s, upper: !cifra},
          {id: 'detalle', nombre: 'Detalle', text: det, size: 36 * s, color: 'muted', lh: 1.35},
        ], f.x, k.y, f.w, f.y + f.h - k.y, true));
      },
    }];
  }
  function slidesAntes() {
    const A = [val('pr-a-etiq'), val('pr-a-cifra')], B = [val('pr-b-etiq'), val('pr-b-cifra')];
    const na = parseNum(A[1]), nb = parseNum(B[1]);
    const cambio = isFinite(na) && isFinite(nb) && na !== 0 ? pct((nb - na) / Math.abs(na) * 100, 0, true) : '';
    return [{
      id: 'main',
      alt: `${t('alt')}: ${val('pr-titulo')}. ${A[0]}: ${A[1]}. ${B[0]}: ${B[1]}.${cambio ? ' ' + t('cambio') + ': ' + cambio + '.' : ''}`,
      build(W, H) {
        const f = marco(W, H, {qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        const els = f.els.concat(k.els);
        const tt = apilar([{id: 'titulo', nombre: 'Texto principal', text: val('pr-titulo'), size: 68 * s, weight: 800, family: 'serif', lh: 1.1}], f.x, k.y, f.w, f.h * .3);
        els.push(...tt);
        const y = (tt.length ? tt.bottom : k.y) + 40 * s, bottom = f.y + f.h, det = val('pr-detalle');
        let dh = 0;
        if (det) {
          const d = apilar([{id: 'detalle', nombre: 'Detalle', text: det, size: 34 * s, color: 'muted', lh: 1.35}], f.x, 0, f.w, (bottom - y) * .25);
          dh = d.bottom;
          d.forEach((e) => { e.box.y += bottom - dh; });
          els.push(...d);
        }
        const zona = bottom - y - (det ? dh + 30 * s : 0);
        const vertical = H / W > 1.5;
        const cols = vertical ? [[f.x, y, f.w, zona * .42], [f.x, y + zona * .5, f.w, zona * .42]]
          : [[f.x, y, f.w * .44, zona], [f.x + f.w * .56, y, f.w * .44, zona]];
        let flechaY = y + zona / 2;
        [[A, 'muted', 'antes', 'Antes'], [B, 'accent', 'ahora', 'Ahora']].forEach(([d, col, id, nom], i) => {
          const [cx, cy, cw, ch] = cols[i];
          const b = apilar([
            {id: 'cuando-' + id, nombre: `${nom}: cuándo`, text: d[0], size: 46 * s, weight: 700, lh: 1.2, gap: 10 * s, oneLine: true},
            {id: 'cifra-' + id, nombre: `${nom}: cifra`, text: d[1], size: 230 * s, weight: 800, family: 'serif', color: col, lh: 1, oneLine: true},
          ], cx, cy, cw * .94, ch, true);
          els.push(...b);
          const num = b.find((e) => e.id === 'cifra-' + id);
          if (i === 0 && num) flechaY = num.box.y + num.box.h * .55;
        });
        const fa = 90 * s;
        if (vertical) els.push(TX('flecha', 'Flecha', '↓', {x: f.x + f.w / 2 - fa, y: y + zona * .46 - fa * .6, w: fa * 2, h: fa * 1.2}, {size: fa, weight: 800, align: 'center', oneLine: true}));
        else els.push(TX('flecha', 'Flecha', '→', {x: f.x + f.w * .5 - fa * .7, y: flechaY - fa * .6, w: fa * 1.4, h: fa * 1.2}, {size: fa, weight: 800, align: 'center', oneLine: true}));
        if (cambio) {
          const fs = 44 * s, txt = `${t('cambio')}: ${cambio}`;
          const by = vertical ? y + zona + 10 * s : y + zona * .82;
          els.push(TX('cambio', 'Cambio', txt, {x: f.x, y: by - fs * 1.2 * .8, w: f.w, h: fs * 1.2}, {size: fs, weight: 700, color: 'accent', align: vertical ? 'left' : 'right', oneLine: true}));
        }
        return els;
      },
    }];
  }
  function slidesBarrio() {
    const cf = cifrasBarrio(+$('pr-barrio').value);
    return [{
      id: 'main',
      alt: `${t('alt')}: ${val('pr-titulo')}. ` + cf.map((d) => `${d.k}: ${d.v} (${d.n})`).join('. ') + '.',
      build(W, H) {
        const f = marco(W, H, {qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        const els = f.els.concat(k.els);
        let y = k.y;
        const tb = apilar([{id: 'titulo', nombre: 'Barrio', text: val('pr-titulo'), size: 130 * s, weight: 800, family: 'serif', lh: 1, upper: true, oneLine: true}], f.x, y, f.w, 160 * s);
        els.push(...tb); if (tb.length) y = tb.bottom + 20 * s;
        const db = apilar([{id: 'detalle', nombre: 'Detalle', text: val('pr-detalle'), size: 34 * s, color: 'muted', lh: 1.35}], f.x, y, f.w, 140 * s);
        els.push(...db); if (db.length) y = db.bottom + 20 * s;
        y += 20 * s;
        const n = cf.length, cols = W > H * 1.2 ? Math.min(4, n) : 2, rws = Math.ceil(n / cols), gap = 24 * s;
        const cw = (f.w - (cols - 1) * gap) / cols, ch = Math.min((f.y + f.h - y - (rws - 1) * gap) / rws, cw * 1.1);
        cf.forEach((d, i) => {
          const cx = f.x + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (ch + gap), p = 26 * s;
          els.push(GR(`recuadro${i}`, `Recuadro ${i + 1}`, {x: cx, y: cy, w: cw, h: ch}, (cc, b) => {
            cc.fillStyle = tema().panel; cc.fillRect(b.x, b.y, b.w, b.h);
            cc.fillStyle = tema().accent; cc.fillRect(b.x, b.y, b.w, 6 * s);
          }));
          els.push(...apilar([
            {id: `r${i}-cifra`, nombre: `Recuadro ${i + 1}: cifra`, text: d.v, size: 110 * s, weight: 800, family: 'serif', color: 'accent', lh: 1, gap: 16 * s, oneLine: true},
            {id: `r${i}-texto`, nombre: `Recuadro ${i + 1}: texto`, text: d.k, size: 30 * s, weight: 600, lh: 1.25, gap: 10 * s},
            {id: `r${i}-nota`, nombre: `Recuadro ${i + 1}: nota`, text: d.n, size: 24 * s, color: 'muted', lh: 1.3},
          ], cx + p, cy + p, cw - 2 * p, ch - 2 * p));
        });
        return els;
      },
    }];
  }
  function slidesLema() {
    return [{
      id: 'main', fondo: true,
      alt: `${t('alt')}: ${val('pr-titulo')}. ${val('pr-detalle')}`.trim(),
      build(W, H) {
        const f = marco(W, H, {qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        return f.els.concat(k.els, apilar([
          {id: 'titulo', nombre: 'Lema', text: val('pr-titulo'), size: 150 * s, weight: 800, family: 'serif', lh: 1, gap: 40 * s, upper: true},
          {id: 'detalle', nombre: 'Detalle', text: val('pr-detalle'), size: 44 * s, color: 'accent', lh: 1.3},
        ], f.x, k.y, f.w, f.y + f.h - k.y, true));
      },
    }];
  }
  function slidesMapa() {
    const ys = anios(), plot = plotModo() !== 'no', portada = $('pr-portada').checked;
    const precio = plotModo() === 'precio', P = plot ? plotDatos() : null;
    const nota = notaMapa() + (precio ? ' ' + t('precioNota') : '');
    const conHot = $('pr-hoteles').value !== 'no';
    const altEtapa = (yy) => `${t('mapaDe')} ${yy}: ${nf(cuenta(yy))} ${capaTxt().u} ${t('comoPuntos')}` + (conHot ? ` ${t('yHoteles')} ${nf(hoteles(yy).length)} ${t('comoEstrellas')}.` : '.');
    const leyenda = (x, y, w, s) => {
      const h = drawLeyenda(MC, x, 0, w, s, true);
      return GR('leyenda', 'Leyenda', {x, y, w, h}, (cc, b) => drawLeyenda(cc, b.x, b.y, b.w, s), 'escala');
    };
    if (st.medio === 'cartel') {
      return [{
        id: 'main',
        alt: `${t('alt')}: ${val('pr-titulo')}. ` + ys.map(altEtapa).join(' '),
        build(W, H) {
          const f = marco(W, H, {nota}), s = f.s, k = kickerEls(f, val('pr-kicker'));
          const els = f.els.concat(k.els);
          let y = k.y;
          if (portada) {
            const tb = apilar([
              {id: 'titulo', nombre: 'Título', text: val('pr-titulo'), size: 120 * s, weight: 800, family: 'serif', lh: 1, gap: 24 * s, upper: true},
              {id: 'detalle', nombre: 'Detalle', text: val('pr-detalle'), size: 36 * s, color: 'muted', lh: 1.35},
            ], f.x, y, f.w - f.logoW, f.h * .22);
            els.push(...tb); if (tb.length) y = tb.bottom + 26 * s;
          }
          const ley = leyenda(f.x, y, f.w, s);
          els.push(ley); y += ley.box.h + 26 * s;
          /* Los mapas en rejilla y, debajo, el gráfico a todo el ancho */
          /* Si no cabe debajo (formatos apaisados), el gráfico va como una celda más */
          const gap = 34 * s, head = 64 * s + 6 * s + 2 * 24 * s * 1.22 + 14 * s;
          const total = f.y + f.h - y, ptit = 62 * s, plotH = Math.max(200 * s, total * .34);
          let g = plot ? rejilla(ys.length, f.w, total - plotH - gap, gap, head) : null;
          const abajo = !!(plot && g && g.ch >= 80 * s);
          const n = ys.length + (plot && !abajo ? 1 : 0);
          if (!abajo) g = rejilla(n, f.w, total, gap, head);
          if (!g) return els;
          for (let i = 0; i < n; i++) {
            const cx = f.x + (i % g.cols) * (g.cw + gap), cy = y + Math.floor(i / g.cols) * (g.ch + head + gap);
            if (i < ys.length) {
              const yy = ys[i];
              els.push(...etapaEls(cx, cy, g.cw, yy, s, false, '-' + i).els);
              els.push(GR('mapa-' + i, `Mapa de ${yy}`, {x: cx, y: cy + head, w: g.cw, h: g.ch}, (cc, b) => drawMap(cc, b.x, b.y, b.w, b.h, yy)));
            } else {
              els.push(TX('plot-titulo', 'Título del gráfico', P.corto, {x: cx, y: cy, w: g.cw, h: 60 * s}, {size: 52 * s, weight: 800, family: 'serif', lh: 1.15, oneLine: true}));
              els.push(GR('plot', 'Gráfico', {x: cx, y: cy + head, w: g.cw, h: g.ch}, (cc, b) => drawPlot(cc, b.x, b.y, b.w, b.h, s)));
            }
          }
          if (abajo) {
            const py = y + g.rws * (g.ch + head) + g.rws * gap, ph = f.y + f.h - py;
            els.push(TX('plot-titulo', 'Título del gráfico', P.titulo, {x: f.x, y: py, w: f.w, h: ptit}, {size: 52 * s, weight: 800, family: 'serif', lh: 1.15, oneLine: true}));
            els.push(GR('plot', 'Gráfico', {x: f.x, y: py + ptit + 10 * s, w: f.w, h: ph - ptit - 10 * s}, (cc, b) => drawPlot(cc, b.x, b.y, b.w, b.h, s)));
          }
          return els;
        },
      }];
    }
    const out = [];
    if (portada) out.push({
      id: 'portada',
      alt: `${t('alt')}: ${val('pr-titulo')}. ${val('pr-detalle')}`,
      build(W, H) {
        const f = marco(W, H, {qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        const els = f.els.concat(k.els);
        const tb = apilar([
          {id: 'titulo', nombre: 'Título', text: val('pr-titulo'), size: 112 * s, weight: 800, family: 'serif', lh: 1, gap: 26 * s, upper: true},
          {id: 'detalle', nombre: 'Detalle', text: val('pr-detalle'), size: 36 * s, color: 'muted', lh: 1.35},
        ], f.x, k.y, f.w - f.logoW, f.h * .45);
        els.push(...tb);
        const y = (tb.length ? tb.bottom : k.y) + 34 * s;
        const mh = f.y + f.h - y - 60 * s, ultimo = ys[ys.length - 1];
        if (mh > 120 * s) els.push(GR('mapa', `Mapa de ${ultimo}`, {x: f.x, y, w: f.w, h: mh}, (cc, b) => drawMap(cc, b.x, b.y, b.w, b.h, ultimo)));
        const fs = 34 * s;
        els.push(TX('desliza', 'Desliza', `${t('desliza')} →`, {x: f.x, y: f.y + f.h - fs * 1.2 * .8, w: f.w, h: fs * 1.2}, {size: fs, weight: 700, color: 'accent', align: 'right', oneLine: true}));
        return els;
      },
    });
    ys.forEach((yy, i) => out.push({
      id: 'etapa-' + i,
      alt: altEtapa(yy),
      build(W, H) {
        const f = marco(W, H, {nota, qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        const els = f.els.concat(k.els);
        const e = etapaEls(f.x, k.y, f.w, yy, s, true);
        els.push(...e.els);
        const y = k.y + e.h + 26 * s;
        const ley = leyenda(f.x, 0, f.w, s);
        ley.box.y = f.y + f.h - ley.box.h;
        els.push(GR('mapa', `Mapa de ${yy}`, {x: f.x, y, w: f.w, h: ley.box.y - 16 * s - y}, (cc, b) => drawMap(cc, b.x, b.y, b.w, b.h, yy)));
        els.push(ley);
        return els;
      },
    }));
    if (plot) out.push({
      id: 'grafico',
      alt: `${P.titulo}: ` + P.marcas.map((yy) => `${yy}, ${P.fmt(new Map(P.serie).get(yy) || 0)}`).join('; ') + '.',
      build(W, H) {
        const f = marco(W, H, {nota: precio ? t('precioNota') : nota, qr: qrEn()}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        const els = f.els.concat(k.els);
        const tb = apilar([{id: 'plot-titulo', nombre: 'Título del gráfico', text: P.titulo, size: 70 * s, weight: 800, family: 'serif', lh: 1.1}], f.x, k.y, f.w, 200 * s);
        els.push(...tb);
        const y = (tb.length ? tb.bottom : k.y) + 40 * s;
        els.push(GR('plot', 'Gráfico', {x: f.x, y, w: f.w, h: f.y + f.h - y}, (cc, b) => drawPlot(cc, b.x, b.y, b.w, b.h, s)));
        return els;
      },
    });
    return out;
  }
  function slideFinal() {
    return {
      id: 'final',
      alt: `${t('masDatos')}: ${val('pr-url')}`,
      build(W, H) {
        const f = marco(W, H, {qr: false, fuente: false}), s = f.s, k = kickerEls(f, val('pr-kicker'));
        const els = f.els.concat(k.els);
        const tb = apilar([{id: 'titulo', nombre: 'Título', text: t('masDatos'), size: 84 * s, weight: 800, family: 'serif', lh: 1.05}], f.x, k.y, f.w, f.h * .35);
        els.push(...tb);
        const y = (tb.length ? tb.bottom : k.y) + 40 * s;
        const url = val('pr-url'), corta = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
        const qs = Math.min(f.w * .6, f.y + f.h - y - 90 * s);
        if ($('pr-qr').checked && url && qs > 100 * s) els.push(GR('qr-grande', 'Código QR', {x: f.x + (f.w - qs) / 2, y, w: qs, h: qs}, (cc, b) => drawQR(cc, val('pr-url'), b.x, b.y, b.w), 'escala'));
        const fs = 38 * s, by = Math.min(f.y + f.h, y + Math.max(0, qs) + 64 * s);
        if (corta) els.push(TX('url', 'Dirección web', corta, {x: f.x, y: by - fs * 1.2 * .8, w: f.w, h: fs * 1.2}, {size: fs, weight: 700, color: 'accent', align: 'center', oneLine: true}));
        return els;
      },
    };
  }
  /* Página añadida: el marco de la plantilla (antetítulo, pie, línea) sin contenido;
     su título y su texto son cuadros de texto que se rellenan al editar */
  function slideBlanco(id) {
    return {
      id, blanco: true,
      alt: idioma() === 'eu' ? 'Orri gehigarria' : 'Página añadida',
      build(W, H) {
        const f = marco(W, H, {qr: false, fuente: false}), k = kickerEls(f, val('pr-kicker'));
        return f.els.concat(k.els);
      },
    };
  }
  /* Páginas añadidas y quitadas: ED[clave]._paginas = {quitadas: [id], extra: [{id, tras}]} */
  const paginas = (crear) => {
    const k = claveEd();
    if (!ED[k]) { if (!crear) return null; ED[k] = {}; }
    if (!ED[k]._paginas) { if (!crear) return null; ED[k]._paginas = {ov: {}, extra: [], quitadas: []}; }
    return ED[k]._paginas;
  };
  function slides() {
    const f = {dato: slidesDato, antes: slidesAntes, barrio: slidesBarrio, lema: slidesLema, mapa: slidesMapa}[st.plantilla];
    let out = f ? f() : [];
    if (st.medio === 'insta' && $('pr-final').checked) out.push(slideFinal());
    const pg = st.medio === 'insta' && paginas(false);
    if (pg) {
      pg.extra.forEach((x) => {
        const i = out.findIndex((sl) => sl.id === x.tras);
        out.splice(i < 0 ? out.length : i + 1, 0, slideBlanco(x.id));
      });
      const quedan = out.filter((sl) => !pg.quitadas.includes(sl.id));
      out = quedan.length ? quedan : out.slice(0, 1);
      /* Orden elegido a mano; las páginas que no están en él siguen a su vecina anterior */
      if (pg.orden && pg.orden.length) {
        let ult = -1, n = 0;
        const clave = new Map(out.map((sl) => {
          const i = pg.orden.indexOf(sl.id);
          if (i >= 0) { ult = i; n = 0; return [sl.id, i]; }
          return [sl.id, ult + (++n) / 1000];
        }));
        out = out.slice().sort((a, b) => clave.get(a.id) - clave.get(b.id));
      }
    }
    if (out.length) out[0].firma = true;
    return out;
  }

  /* ---------- Textos por defecto ----------
     Un campo se sustituye solo si el usuario no lo ha cambiado (o si force). */
  const AUTO = {};
  const TEXTOS = ['pr-kicker', 'pr-titulo', 'pr-detalle', 'pr-fuente'];
  function setDefaults(d, force) {
    const map = {'pr-kicker': d.kicker, 'pr-titulo': d.titulo, 'pr-detalle': d.detalle, 'pr-fuente': d.fuente, 'pr-cifra': d.cifra};
    Object.keys(map).forEach((id) => {
      if (map[id] === undefined) return;
      const el = $(id);
      if (force || el.value === '' || el.value === AUTO[id]) el.value = map[id];
      AUTO[id] = map[id];
    });
  }
  function defaults(force) {
    const eu = idioma() === 'eu';
    if (st.plantilla === 'dato') { const d = datoTile($('pr-dato').value); if (d) setDefaults(d, force); }
    else if (st.plantilla === 'lema') setDefaults({kicker: 'Donostia', titulo: t('lema'), detalle: t('lemaDet'), fuente: ''}, force);
    else if (st.plantilla === 'antes') aplicarPreset(force);
    else if (st.plantilla === 'barrio') {
      const o = $('pr-barrio').selectedOptions[0];
      setDefaults({kicker: t('barrioKicker'), titulo: o ? barrioEu(o.textContent) : '', detalle: '', fuente: t('barrioFuente')}, force);
    } else if (st.plantilla === 'mapa') {
      const tx = capaTxt();
      const fuente = tx.fuente + ($('pr-hoteles').value !== 'no' ? '; ' + HOTEL_FUENTE[eu ? 'eu' : 'es'] : '') + (plotModo() === 'precio' ? '; ' + t('precioFuente') : '');
      setDefaults({kicker: 'Donostia', titulo: tx.tit, detalle: `${anios().join(' · ')}. ${tx.punto}.`, fuente}, force);
    }
  }

  /* ---------- Texto del post ---------- */
  let captionTocado = false;
  function caption() {
    if (captionTocado) return;
    const eu = idioma() === 'eu', p = [];
    const tit = val('pr-titulo'), det = val('pr-detalle');
    if (st.plantilla === 'dato') p.push(val('pr-cifra') ? `${tit}: ${val('pr-cifra')}.` : tit, det);
    else if (st.plantilla === 'antes') p.push(tit, `${val('pr-a-etiq')}: ${val('pr-a-cifra')} → ${val('pr-b-etiq')}: ${val('pr-b-cifra')}`, det);
    else if (st.plantilla === 'barrio') p.push(tit, cifrasBarrio(+$('pr-barrio').value).map((d) => `· ${d.k}: ${d.v} (${d.n})`).join('\n'), det);
    else if (st.plantilla === 'mapa') p.push(tit, anios().map((yy) => `· ${yy}: ${nf(cuenta(yy))} ${capaTxt().u}` + ($('pr-hoteles').value !== 'no' ? `, ${nf(hoteles(yy).length)} ${hotLabel()}` : '')).join('\n'), notaMapa());
    else p.push(tit, det);
    if (val('pr-fuente')) p.push(`${t('fuente')}: ${val('pr-fuente')}`);
    if (val('pr-url')) p.push(`${eu ? 'Datu gehiago' : 'Más datos'}: ${val('pr-url')}`);
    p.push(HASHTAGS[eu ? 'eu' : 'es']);
    $('pr-caption').value = p.filter(Boolean).join('\n\n');
  }

  /* ---------- Ajustes a mano (no se guardan en ningún sitio salvo que se pida) ----------
     ED[plantilla|medio|formato][imagen] = {ov: {elemento: {x, y, w, h, size, ...}}, extra: [cuadros de texto]} */
  const ED = {};
  const claveEd = () => `${st.plantilla}|${st.medio}|${st.formato[st.medio]}`;
  function edSlide(id, crear) {
    const k = claveEd();
    if (!ED[k]) { if (!crear) return null; ED[k] = {}; }
    if (!ED[k][id]) { if (!crear) return null; ED[k][id] = {ov: {}, extra: []}; }
    return ED[k][id];
  }
  const CAJA = ['x', 'y', 'w', 'h'];
  /* Imágenes añadidas: el archivo vive solo en memoria (IMGS); en ED queda su caja */
  const IMGS = new Map();
  const dibujaImagen = (id) => (cc, b) => {
    const im = IMGS.get(id); if (!im) return;
    const k = Math.min(b.w / im.width, b.h / im.height), w = im.width * k, h = im.height * k;
    cc.drawImage(im, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h);
  };
  function aplicar(sl, els) {
    const ed = edSlide(sl.id, false);
    els.forEach((e) => {
      e.def = {...e.box};
      const o = ed && ed.ov[e.id];
      if (o) Object.keys(o).forEach((p) => { if (CAJA.includes(p)) e.box[p] = o[p]; else e[p] = o[p]; });
    });
    if (ed) ed.extra.forEach((x) => {
      if (x.tipo === 'imagen' && !IMGS.has(x.id)) return;
      const e = {...x, box: {...x.box}, def: {...x.box}, extra: true};
      if (x.tipo === 'imagen') { e.tipo = 'grafico'; e.modo = 'adapta'; e.esImagen = true; e.draw = dibujaImagen(x.id); }
      els.push(e);
    });
    /* Orden de capas: «z» (por defecto, el de la plantilla); se dibuja de atrás adelante */
    return els.map((e, i) => [e, i]).sort((a, b) => ((a[0].z ?? a[1]) - (b[0].z ?? b[1])) || (a[1] - b[1])).map((x) => x[0]);
  }
  /* Pasar adelante o atrás: salta el siguiente elemento visible que se solape con él */
  function orden(el, dir) {
    if (!el) return;
    const capas = elsActual.slice(), i = capas.findIndex((e) => e.id === el.id); if (i < 0) return;
    const toca = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    let j = i + dir;
    while (j >= 0 && j < capas.length && !(visible(capas[j]) && toca(capas[j].box, el.box))) j += dir;
    if (j < 0 || j >= capas.length) return;
    guardaDeshacer();
    capas.splice(i, 1); capas.splice(j, 0, el);
    capas.forEach((e, k) => { if ((e.z ?? -1) !== k) setProp(e, {z: k}); });
    schedule();
  }
  const slideActual = () => lista[st.slide];
  function setProp(el, props) {
    const sl = slideActual(); if (!sl || !el) return;
    const ed = edSlide(sl.id, true);
    if (el.extra) {
      const x = ed.extra.find((q) => q.id === el.id); if (!x) return;
      Object.keys(props).forEach((p) => { if (CAJA.includes(p)) x.box[p] = props[p]; else x[p] = props[p]; });
    } else ed.ov[el.id] = {...ed.ov[el.id], ...props};
  }
  const pila = [];
  const foto = () => JSON.stringify(ED[claveEd()] || {});
  const guardaDeshacer = (snap) => { pila.push(snap || foto()); if (pila.length > 80) pila.shift(); };

  /* ---------- Vista previa ---------- */
  const canvas = $('pr-canvas');
  const tactil = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
  const editando = () => !tactil && $('pr-editar').checked;
  const verOcultos = () => editando() && $('pr-ver-ocultos').checked;
  const visible = (e) => !e.hidden || verOcultos();
  let lista = [], elsActual = [];
  function construir(sl, W, H) {
    conFirma = !!sl.firma;
    let els;
    try { els = sl.build(W, H); } finally { conFirma = false; }
    return aplicar(sl, els);
  }
  const esquinas = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]];
  /* Botón × para quitar el elemento seleccionado: encima de su esquina superior derecha */
  function botonQuitar(b, u, H) {
    const r = 13 * u, x = b.x + b.w - 34 * u;
    const y = b.y - r - 6 * u >= 0 ? b.y - r - 6 * u : Math.min(H - r, b.y + b.h + r + 6 * u);
    return {x, y, r};
  }
  function overlay(c, els, W, H) {
    const u = W / (canvas.clientWidth || W);
    c.save();
    els.forEach((e) => {
      if (!visible(e)) return;
      const b = e.box, sel = e.id === st.sel;
      c.setLineDash(sel && !e.hidden ? [] : [5 * u, 4 * u]);
      c.lineWidth = (sel ? 2.5 : 1.2) * u;
      c.strokeStyle = e.hidden ? (sel ? '#e0303f' : 'rgba(224,48,63,.75)') : sel ? '#f39a1e' : 'rgba(243,154,30,.6)';
      c.strokeRect(b.x, b.y, b.w, b.h);
      if (sel) {
        c.setLineDash([]); const hs = 10 * u;
        esquinas(b).forEach(([x, y]) => { c.fillStyle = '#fff'; c.fillRect(x - hs / 2, y - hs / 2, hs, hs); c.strokeRect(x - hs / 2, y - hs / 2, hs, hs); });
        if (!e.hidden) {
          const q = botonQuitar(b, u, H);
          c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.fillStyle = '#e0303f'; c.fill();
          c.strokeStyle = '#fff'; c.lineWidth = 2.4 * u; c.beginPath();
          const d = q.r * .42;
          c.moveTo(q.x - d, q.y - d); c.lineTo(q.x + d, q.y + d); c.moveTo(q.x + d, q.y - d); c.lineTo(q.x - d, q.y + d); c.stroke();
        }
      }
    });
    c.restore();
  }
  function pinta(cv, sl, W, H, k, preview) {
    cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const c = cv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    drawFondo(c, W, H, sl.fondo);
    const els = construir(sl, W, H);
    els.forEach((e) => {
      if (!e.hidden) dibujaEl(c, e);
      else if (preview && verOcultos()) { c.save(); c.globalAlpha = .3; dibujaEl(c, e, true); c.restore(); }
    });
    if (preview) {
      if (st.medio === 'insta' && st.formato.insta === 'story' && $('pr-zonas').checked) zonasStory(c, W, H);
      if (editando()) overlay(c, els, W, H);
    }
    return els;
  }
  function render(soloPrincipal) {
    const [W, H] = dims();
    lista = slides();
    if (st.slide >= lista.length) st.slide = lista.length - 1;
    if (st.slide < 0) st.slide = 0;
    const sl = lista[st.slide]; if (!sl) return;
    elsActual = pinta(canvas, sl, W, H, Math.min(1, 1400 / Math.max(W, H)), true);
    if (st.sel && !elsActual.some((e) => e.id === st.sel && visible(e))) st.sel = null;
    actualizaHerramientas();
    guardaBorrador();
    if (soloPrincipal) return;
    canvas.setAttribute('aria-label', sl.alt);
    const th = $('pr-thumbs'); th.innerHTML = '';
    const insta = st.medio === 'insta';
    if (lista.length > 1 || insta) lista.forEach((s2, i) => {
      const w = document.createElement('div'); w.className = 'pr-th';
      const cv = document.createElement('canvas');
      pinta(cv, s2, W, H, 144 / H, false);
      cv.setAttribute('role', 'button'); cv.tabIndex = 0;
      cv.setAttribute('aria-label', `${i + 1}: ${s2.alt.replace(/\.$/, '')}` + (insta ? '. Arrastra o usa Alt y las flechas para moverla' : ''));
      if (i === st.slide) cv.setAttribute('aria-current', 'true');
      const go = () => { st.slide = i; st.sel = null; schedule(); };
      cv.addEventListener('click', go);
      cv.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
        else if (insta && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); moverPagina(i, i + (e.key === 'ArrowLeft' ? -1 : 1), true); }
      });
      w.appendChild(cv);
      if (insta) {
        if (lista.length > 1) {
          const x = document.createElement('button'); x.type = 'button'; x.className = 'pr-th-x'; x.textContent = '×';
          x.title = x.ariaLabel = `Quitar la página ${i + 1}`;
          x.addEventListener('click', (e) => { e.stopPropagation(); quitarPagina(i); });
          w.appendChild(x);
        }
        w.draggable = true;
        w.addEventListener('dragstart', (e) => { arrastrada = i; w.classList.add('pr-th-mueve'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
        w.addEventListener('dragend', () => { arrastrada = -1; th.querySelectorAll('.pr-th').forEach((q) => q.classList.remove('pr-th-mueve', 'pr-th-antes', 'pr-th-despues')); });
        w.addEventListener('dragover', (e) => {
          if (arrastrada < 0) return; e.preventDefault();
          const r = w.getBoundingClientRect(), antes = e.clientX < r.left + r.width / 2;
          w.classList.toggle('pr-th-antes', antes); w.classList.toggle('pr-th-despues', !antes);
        });
        w.addEventListener('dragleave', () => w.classList.remove('pr-th-antes', 'pr-th-despues'));
        w.addEventListener('drop', (e) => {
          e.preventDefault(); if (arrastrada < 0) return;
          const r = w.getBoundingClientRect(), antes = e.clientX < r.left + r.width / 2;
          let destino = antes ? i : i + 1;
          if (arrastrada < destino) destino -= 1;
          moverPagina(arrastrada, destino);
        });
      }
      th.appendChild(w);
    });
    if (insta) {
      const mas = document.createElement('button'); mas.type = 'button'; mas.className = 'pr-th-mas'; mas.textContent = '+';
      mas.title = mas.ariaLabel = 'Añadir una página al final';
      mas.style.width = Math.round(72 * W / H) + 'px';
      mas.addEventListener('click', anadirPagina);
      th.appendChild(mas);
    }
    $('pr-ant').disabled = st.slide === 0; $('pr-sig').disabled = st.slide >= lista.length - 1;
    const pg = paginas(false), nq = st.medio === 'insta' && pg ? pg.quitadas.length : 0;
    $('pr-pag-recuperar').hidden = !nq;
    $('pr-pag-recuperar').textContent = `Recuperar las páginas quitadas (${nq})`;
    $('pr-descargar-todo').hidden = lista.length < 2;
    $('pr-descargar').textContent = lista.length > 1 ? `Descargar esta imagen (${st.slide + 1} de ${lista.length})` : 'Descargar imagen';
    $('pr-descargar-todo').textContent = `Descargar las ${lista.length}`;
    $('pr-tam').textContent = `${W} × ${H} píxeles` + (lista.length > 1 ? ` · carrusel de ${lista.length} imágenes` : '');
    $('pr-alt').value = sl.alt;
    caption();
  }
  let raf = 0;
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(false)); };

  /* ---------- Edición con el ratón ---------- */
  function punto(ev) {
    const r = canvas.getBoundingClientRect(), [W, H] = dims();
    return [(ev.clientX - r.left) * W / r.width, (ev.clientY - r.top) * H / r.height, W / r.width];
  }
  function bajo(x, y, u) {
    const sel = elsActual.find((e) => e.id === st.sel && visible(e));
    if (sel && !sel.hidden) {
      const q = botonQuitar(sel.box, u, dims()[1]);
      if (Math.hypot(x - q.x, y - q.y) <= q.r + 3 * u) return {el: sel, modo: 'quitar'};
    }
    if (sel) {
      const i = esquinas(sel.box).findIndex(([cx, cy]) => Math.abs(cx - x) < 10 * u && Math.abs(cy - y) < 10 * u);
      if (i >= 0) return {el: sel, modo: i};
    }
    // el más pequeño de los que hay bajo el puntero (así se pueden coger textos encima de mapas)
    let best = null;
    elsActual.forEach((e) => {
      const b = e.box;
      if (visible(e) && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && (!best || b.w * b.h < best.box.w * best.box.h)) best = e;
    });
    return best ? {el: best, modo: 'mover'} : null;
  }
  let drag = null;
  canvas.addEventListener('pointerdown', (ev) => {
    if (!editando()) return;
    const [x, y, u] = punto(ev);
    const hit = bajo(x, y, u);
    if (!hit) { st.sel = null; render(true); return; }
    if (hit.modo === 'quitar') { ev.preventDefault(); quitar(hit.el); return; }
    st.sel = hit.el.id;
    drag = {modo: hit.modo, x0: x, y0: y, b0: {...hit.el.box}, el: hit.el, snap: foto(), movido: false};
    try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* puntero simulado */ }
    ev.preventDefault();
    render(true);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!editando()) { canvas.style.cursor = ''; return; }
    const [x, y, u] = punto(ev);
    if (!drag) {
      const hit = bajo(x, y, u);
      canvas.style.cursor = !hit ? 'default' : hit.modo === 'quitar' ? 'pointer' : hit.modo === 'mover' ? 'move' : (hit.modo === 0 || hit.modo === 3 ? 'nwse-resize' : 'nesw-resize');
      return;
    }
    const dx = x - drag.x0, dy = y - drag.y0, b0 = drag.b0, b = {...b0}, min = 16 * u;
    if (Math.abs(dx) + Math.abs(dy) > 2 * u) drag.movido = true;
    if (!drag.movido) return;
    if (drag.modo === 'mover') { b.x = b0.x + dx; b.y = b0.y + dy; }
    else {
      const m = drag.modo;
      if (m === 0 || m === 2) { b.x = Math.min(b0.x + dx, b0.x + b0.w - min); b.w = b0.x + b0.w - b.x; } else b.w = Math.max(min, b0.w + dx);
      if (m === 0 || m === 1) { b.y = Math.min(b0.y + dy, b0.y + b0.h - min); b.h = b0.y + b0.h - b.y; } else b.h = Math.max(min, b0.h + dy);
    }
    setProp(drag.el, b);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(true));
  });
  const soltar = () => { if (!drag) return; if (drag.movido) guardaDeshacer(drag.snap); drag = null; schedule(); };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);

  /* Barra de herramientas del elemento seleccionado */
  const COLORES = ['fg', 'accent', 'muted'];
  function actualizaHerramientas() {
    $('pr-edit-tools').hidden = !editando();
    $('pr-edit-nota').hidden = !tactil;
    $('pr-editar-w').hidden = tactil;
    const el = elsActual.find((e) => e.id === st.sel);
    $('pr-sel-props').hidden = !el;
    $('pr-sel-nombre').textContent = el ? `Seleccionado: ${el.nombre}${el.hidden ? ' (quitado)' : ''}` : 'Haz clic en un elemento de la vista previa para seleccionarlo. Arrastra para moverlo, usa las esquinas para cambiar su tamaño y la × roja para quitarlo.';
    if (!el) return;
    $('pr-sel-ocultar').hidden = !!el.hidden;
    $('pr-sel-mostrar').hidden = !el.hidden;
    const esTexto = el.tipo === 'texto';
    $('pr-sel-texto-props').hidden = !esTexto;
    $('pr-sel-texto-w').hidden = !el.extra;
    $('pr-sel-borrar').hidden = !el.extra;
    $('pr-sel-reset').hidden = !!el.extra;
    if (!esTexto) return;
    if (document.activeElement !== $('pr-sel-texto')) $('pr-sel-texto').value = el.text || '';
    $('pr-sel-letra').value = el.family;
    $('pr-sel-grosor').value = String(el.weight);
    if (document.activeElement !== $('pr-sel-tam')) $('pr-sel-tam').value = Math.round(el.size);
    $('pr-sel-alin').value = el.align;
    const esToken = COLORES.includes(el.color);
    $('pr-sel-color').value = esToken ? el.color : 'otro';
    $('pr-sel-color2').hidden = esToken;
    if (!esToken && /^#[0-9a-f]{6}$/i.test(el.color)) $('pr-sel-color2').value = el.color;
    $('pr-sel-mayus').checked = !!el.upper;
  }
  const selEl = () => elsActual.find((e) => e.id === st.sel);
  function cambia(props) { const el = selEl(); if (!el) return; guardaDeshacer(); setProp(el, props); schedule(); }
  function quitar(el) {
    guardaDeshacer(); setProp(el, {hidden: true});
    st.sel = verOcultos() ? el.id : null;
    schedule();
    avisa(`«${el.nombre}» quitado. Para recuperarlo: deshacer (↺), «Ver lo quitado» o «Volver a la plantilla».`);
  }
  /* Añade imágenes a la imagen que se está viendo, centradas */
  async function anadirImagenes(files) {
    const sl = slideActual(); if (!sl || !files.length) return;
    const [W, H] = dims();
    guardaDeshacer();
    let n = 0;
    for (const file of files) {
      const im = await leerImagen(file); if (!im) continue;
      const id = 'imagen-' + Date.now().toString(36) + n;
      const k = Math.min(W * .5 / im.width, H * .4 / im.height), w = im.width * k, h = im.height * k;
      IMGS.set(id, im);
      edSlide(sl.id, true).extra.push({id, nombre: file.name ? `Imagen (${file.name})` : 'Imagen', tipo: 'imagen',
        box: {x: (W - w) / 2 + n * 30, y: (H - h) / 2 + n * 30, w, h}});
      st.sel = id; n += 1;
    }
    if (n && !tactil && !$('pr-editar').checked) $('pr-editar').checked = true;
    schedule();
    if (n) avisa(n > 1 ? `${n} imágenes añadidas: arrástralas para colocarlas` : 'Imagen añadida: arrástrala para colocarla');
  }

  /* ---------- Plantillas guardadas (solo si se pide; en este navegador) ---------- */
  const LS = 'propa.plantillas';
  const leerMis = () => { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { return []; } };
  function escribirMis(arr) {
    try { localStorage.setItem(LS, JSON.stringify(arr)); return true; } catch (e) { avisa('Este navegador no deja guardar plantillas'); return false; }
  }
  function edDePlantilla(p) {
    const out = {};
    Object.keys(ED).forEach((k) => { if (k.startsWith(p + '|')) out[k] = ED[k]; });
    const copia = JSON.parse(JSON.stringify(out));
    Object.values(copia).forEach((sl) => Object.values(sl).forEach((ed) => { if (ed.extra) ed.extra = ed.extra.filter((x) => x.tipo !== 'imagen'); }));
    return copia;
  }
  const paquete = (nombre, desc) => ({tipo: 'propa-plantilla', v: 1, nombre, desc, fecha: new Date().toISOString().slice(0, 10), estado: estado(false), ed: edDePlantilla(st.plantilla)});
  function aplicarPaquete(p) {
    aplicarEstado(p.estado);
    Object.assign(ED, JSON.parse(JSON.stringify(p.ed || {})));
    st.sel = null; captionTocado = false;
    schedule();
    avisa(`Plantilla «${p.nombre}» aplicada`);
  }
  const slug = (x) => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plantilla';
  function bajarArchivo(blob, nombreArchivo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombreArchivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function pintaMis() {
    const box = $('pr-mis'); box.innerHTML = '';
    const arr = leerMis();
    $('pr-mis-wrap').hidden = !arr.length;
    arr.forEach((p, i) => {
      const d = document.createElement('div'); d.className = 'pr-mis-i';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pr-tpl-b';
      const bb = document.createElement('b'); bb.textContent = p.nombre;
      const sp = document.createElement('span'); sp.textContent = p.desc || '';
      b.append(bb, sp);
      b.addEventListener('click', () => aplicarPaquete(p));
      const acc = document.createElement('div'); acc.className = 'pr-mis-acc';
      const boton = (txt, fn) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'pr-link'; x.textContent = txt; x.addEventListener('click', fn); return x; };
      acc.append(
        boton('Exportar', () => bajarArchivo(new Blob([JSON.stringify(p, null, 1)], {type: 'application/json'}), `plantilla-${slug(p.nombre)}.json`)),
        boton('Borrar', () => {
          if (!confirm(`¿Borrar la plantilla «${p.nombre}»?`)) return;
          const a = leerMis(); a.splice(i, 1); escribirMis(a); pintaMis();
        }),
      );
      d.append(b, acc); box.appendChild(d);
    });
  }

  /* ---------- Exportar a PowerPoint (editable en PowerPoint, Google Slides, Canva, LibreOffice, Keynote) ---------- */
  const cargarScript = (src) => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + src));
    document.head.appendChild(s);
  });
  function hexDe(css) {
    if (/^#[0-9a-f]{6}$/i.test(css)) return css.slice(1).toUpperCase();
    const m = String(css).match(/rgba?\(([^)]+)\)/); if (!m) return '000000';
    const [r, g, b, a = 1] = m[1].split(',').map(Number), bg = tema().bg;
    const B = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
    return [r, g, b].map((v, i) => Math.round(v * a + B[i] * (1 - a)).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  async function exportarPptx() {
    avisa('Preparando el archivo…');
    if (!window.PptxGenJS) await cargarScript('js/pptxgen.bundle.js');
    await fontsOk();
    render(false);
    const [W, H] = dims(), dpi = st.medio === 'cartel' ? 300 : 144, inch = (v) => v / dpi;
    const pptx = new window.PptxGenJS();
    pptx.defineLayout({name: 'PROPA', width: inch(W), height: inch(H)});
    pptx.layout = 'PROPA';
    const kF = Math.min(1, 2400 / Math.max(W, H));
    const datos = (cv, tipo, q) => cv.toDataURL(tipo, q).replace(/^data:/, '');
    lista.forEach((sl) => {
      const slide = pptx.addSlide();
      const fondo = document.createElement('canvas'); fondo.width = Math.round(W * kF); fondo.height = Math.round(H * kF);
      const fc = fondo.getContext('2d'); fc.setTransform(kF, 0, 0, kF, 0, 0); drawFondo(fc, W, H, sl.fondo);
      slide.addImage({data: datos(fondo, 'image/jpeg', .9), x: 0, y: 0, w: inch(W), h: inch(H)});
      construir(sl, W, H).forEach((e) => {
        if (e.hidden) return;
        const b = e.box;
        if (b.w < 1 || b.h < 1) return;
        if (e.tipo === 'texto') {
          if (!e.text) return;
          const {fs, txt} = fitText(MC, e, b);
          slide.addText(txt, {
            x: inch(b.x), y: inch(b.y), w: inch(b.w), h: inch(b.h) * 1.08, margin: 0,
            fontFace: e.family === 'serif' ? 'Source Serif 4' : 'Inter', fontSize: Math.max(1, Math.round(fs * 72 / dpi * 10) / 10),
            bold: e.weight >= 600, color: hexDe(colorDe(e.color)), align: e.align, valign: e.valign === 'middle' ? 'middle' : e.valign === 'bottom' ? 'bottom' : 'top',
            lineSpacingMultiple: Math.max(.7, e.lh / 1.2), fit: 'none', wrap: !e.oneLine,
          });
        } else {
          const kk = Math.min(1.5, 2400 / Math.max(b.w, b.h));
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(b.w * kk)); cv.height = Math.max(1, Math.round(b.h * kk));
          const c = cv.getContext('2d'); c.setTransform(kk, 0, 0, kk, -b.x * kk, -b.y * kk);
          dibujaEl(c, e);
          slide.addImage({data: datos(cv, 'image/png'), x: inch(b.x), y: inch(b.y), w: inch(b.w), h: inch(b.h)});
        }
      });
    });
    await pptx.writeFile({fileName: `propa-${st.plantilla}-${st.formato[st.medio]}.pptx`});
    avisa('Descargado');
  }

  /* ---------- Descargas ---------- */
  const nombre = (i) => `propa-${st.plantilla}-${st.formato[st.medio]}${lista.length > 1 ? '-' + (i + 1) : ''}.png`;
  function descargar(i) {
    return new Promise((res) => {
      const [W, H] = dims(), cv = document.createElement('canvas');
      pinta(cv, lista[i], W, H, 1, false);
      cv.toBlob((blob) => { if (blob) bajarArchivo(blob, nombre(i)); res(); }, 'image/png');
    });
  }
  const fontsOk = () => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve());

  /* ---------- Enlace con el diseño ---------- */
  const CAMPOS = () => Array.from($('pr-form').querySelectorAll('input:not([type=file]), select, textarea'));
  function estado(conEd) {
    const f = {};
    CAMPOS().forEach((el) => { f[el.id] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value; });
    const e = {m: st.medio, p: st.plantilla, fo: {...st.formato}, s: st.slide, f, a: {...AUTO}};
    if (conEd) e.ed = edDePlantilla(st.plantilla);
    return e;
  }
  const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  function aplicarEstado(e) {
    if (MEDIOS[e.m]) st.medio = e.m;
    if (e.p) st.plantilla = e.p;
    if (e.fo) Object.keys(e.fo).forEach((k) => { if (MEDIOS[k] && MEDIOS[k][e.fo[k]]) st.formato[k] = e.fo[k]; });
    setMedio(st.medio, true); setPlantilla(st.plantilla, true);
    Object.keys(e.f || {}).forEach((id) => {
      const el = $(id); if (!el || el.type === 'file' || !$('pr-form').contains(el)) return;
      let v = e.f[id];
      if (id === 'pr-plot' && (v === 0 || v === 1 || v === '0' || v === '1')) v = +v ? 'evolucion' : 'no';
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    st.formato[st.medio] = $('pr-formato').value;
    st.slide = +e.s || 0;
    TEXTOS.concat('pr-cifra').forEach((id) => { AUTO[id] = e.a ? e.a[id] : undefined; });
    if (e.ed) Object.assign(ED, JSON.parse(JSON.stringify(e.ed)));
    visibilidad();
  }
  /* Borrador automático: se guarda en esta pestaña (sessionStorage), sobrevive a recargar
     la página y se borra al cerrarla. Las imágenes añadidas y la foto de fondo no entran. */
  const BORRADOR = 'propa.borrador';
  let tBorrador = 0, borradorListo = false;
  function guardaBorrador() {
    if (!borradorListo) return;
    clearTimeout(tBorrador);
    tBorrador = setTimeout(() => {
      try {
        const ed = JSON.parse(JSON.stringify(ED));
        Object.values(ed).forEach((sl) => Object.values(sl).forEach((x) => { if (x.extra) x.extra = x.extra.filter((q) => q.tipo !== 'imagen'); }));
        sessionStorage.setItem(BORRADOR, JSON.stringify({estado: estado(false), ed, caption: captionTocado ? $('pr-caption').value : null}));
      } catch (e) { /* sin sessionStorage: no pasa nada */ }
    }, 400);
  }
  function cargarBorrador() {
    try {
      const b = JSON.parse(sessionStorage.getItem(BORRADOR) || 'null');
      if (!b || !b.estado) return false;
      aplicarEstado(b.estado);
      Object.assign(ED, b.ed || {});
      if (b.caption != null) { $('pr-caption').value = b.caption; captionTocado = true; }
      return true;
    } catch (e) { return false; }
  }
  function cargarEstado() {
    const m = (location.hash || '').match(/^#propa\?d=([\w-]+)/);
    if (!m) return false;
    try { aplicarEstado(JSON.parse(unb64(m[1]))); return true; } catch (err) { console.warn('No se pudo leer el diseño del enlace', err); return false; }
  }

  /* ---------- Interfaz ---------- */
  function visibilidad() {
    panel.querySelectorAll('[data-solo]').forEach((el) => { el.hidden = !el.dataset.solo.split(' ').includes(st.plantilla); });
    panel.querySelectorAll('[data-solo-medio]').forEach((el) => { el.hidden = el.dataset.soloMedio !== st.medio; });
    panel.querySelectorAll('[data-solo-formato]').forEach((el) => { el.hidden = !(st.medio === 'insta' && st.formato.insta === el.dataset.soloFormato); });
  }
  function setMedio(m, quiet) {
    st.medio = m; st.slide = 0; st.sel = null;
    panel.querySelectorAll('.pr-sub-b').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.medio === m)));
    const sel = $('pr-formato'); sel.innerHTML = '';
    Object.keys(MEDIOS[m]).forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = MEDIOS[m][k][2]; sel.appendChild(o); });
    sel.value = st.formato[m];
    visibilidad();
    if (!quiet) { defaults(false); schedule(); }
  }
  function setPlantilla(p, quiet) {
    st.plantilla = p; st.slide = 0; st.sel = null;
    panel.querySelectorAll('.pr-tpl-b[data-plantilla]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plantilla === p)));
    visibilidad();
    if (!quiet) { defaults(false); captionTocado = false; schedule(); }
  }
  const leerImagen = (file) => new Promise((res) => {
    if (!file) { res(null); return; }
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => res(null);
    img.src = URL.createObjectURL(file);
  });
  const avisa = (txt) => { $('pr-ok').textContent = txt; clearTimeout(avisa.t); avisa.t = setTimeout(() => { $('pr-ok').textContent = ''; }, 3000); };
  function copiar(text) {
    const done = () => avisa('Copiado');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => avisa('No se pudo copiar'));
    else {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { avisa('No se pudo copiar'); }
      ta.remove();
    }
  }

  let arrastrada = -1;
  /* Mueve la página «de» a la posición «a» y guarda el orden completo */
  function moverPagina(de, a, foco) {
    if (a < 0 || a >= lista.length || a === de) return;
    guardaDeshacer();
    const ids = lista.map((sl) => sl.id), actual = ids[st.slide];
    const [m] = ids.splice(de, 1); ids.splice(a, 0, m);
    paginas(true).orden = ids;
    st.slide = ids.indexOf(foco ? m : actual); st.sel = null;
    render(false);
    if (foco) { const c = $('pr-thumbs').querySelectorAll('canvas')[a]; if (c) c.focus(); }
  }
  function quitarPagina(i) {
    const sl = lista[i]; if (!sl || lista.length < 2) return;
    guardaDeshacer();
    const pg = paginas(true);
    if (sl.blanco) { pg.extra = pg.extra.filter((x) => x.id !== sl.id); delete ED[claveEd()][sl.id]; }
    else pg.quitadas.push(sl.id);
    if (st.slide > i || st.slide >= lista.length - 1) st.slide = Math.max(0, st.slide - 1);
    st.sel = null; schedule();
    avisa(sl.blanco ? 'Página borrada (↺ para deshacer)' : 'Página quitada: recupérala con ↺ o con «Recuperar las páginas quitadas»');
  }
  /* Añade una página en blanco al final */
  function anadirPagina() {
      const ult = lista[lista.length - 1]; if (!ult) return;
      const [W, H] = dims(), s = Math.min(W, H) / 1080;
      guardaDeshacer();
      const id = 'pagina-' + Date.now().toString(36);
      const pg = paginas(true);
      pg.extra.push({id, tras: ult.id});
      if (pg.orden && pg.orden.length) pg.orden = lista.map((sl) => sl.id).concat(id);
      const f = marco(W, H, {qr: false, fuente: false}), k = kickerEls(f, val('pr-kicker'));
      const base = {tipo: 'texto', weight: 400, family: 'sans', color: 'fg', align: 'left', valign: 'top', upper: false, oneLine: false, text: ''};
      edSlide(id, true).extra.push(
        {...base, id: id + '-titulo', nombre: 'Título', box: {x: f.x, y: k.y, w: f.w, h: 260 * s}, size: 96 * s, weight: 800, family: 'serif', lh: 1.05, upper: true},
        {...base, id: id + '-texto', nombre: 'Texto', box: {x: f.x, y: k.y + 300 * s, w: f.w, h: Math.max(200 * s, f.y + f.h - k.y - 340 * s)}, size: 44 * s, lh: 1.35});
      st.slide = lista.length; st.sel = id + '-titulo';
      if (!tactil) $('pr-editar').checked = true;
      schedule();
      if (!tactil) setTimeout(() => $('pr-sel-texto').focus(), 60);
      avisa(tactil ? 'Página añadida. Para escribir en ella hace falta un ordenador.' : 'Página añadida: escribe el título y el texto en el cuadro «Texto», o quita los cuadros que no necesites.');
  }
  let iniciado = false;
  function init() {
    if (iniciado) return;
    iniciado = true;
    leerTiles(); leerPresets(); leerBarrios();
    $('pr-anios').value = aniosDefecto(+$('pr-etapas').value).join(', ');
    if (!cargarEstado() && !cargarBorrador()) { setMedio('insta', true); setPlantilla('dato', true); }
    defaults(false);
    pintaMis();
    borradorListo = true;
    $('pr-caption').addEventListener('input', () => guardaBorrador());

    panel.querySelectorAll('.pr-sub-b').forEach((b) => b.addEventListener('click', () => setMedio(b.dataset.medio)));
    panel.querySelectorAll('.pr-tpl-b[data-plantilla]').forEach((b) => b.addEventListener('click', () => setPlantilla(b.dataset.plantilla)));
    $('pr-formato').addEventListener('change', () => { st.formato[st.medio] = $('pr-formato').value; st.sel = null; visibilidad(); schedule(); });
    $('pr-idioma').addEventListener('change', () => { defaults(false); captionTocado = false; schedule(); });
    $('pr-dato').addEventListener('change', () => { defaults(true); captionTocado = false; schedule(); });
    $('pr-antes-preset').addEventListener('change', () => { aplicarPreset(true); captionTocado = false; schedule(); });
    $('pr-barrio').addEventListener('change', () => { defaults(true); captionTocado = false; schedule(); });
    ['pr-capa', 'pr-etapas'].forEach((id) => $(id).addEventListener('change', () => {
      $('pr-anios').value = aniosDefecto(+$('pr-etapas').value).join(', ');
      st.slide = 0; defaults(false); captionTocado = false; schedule();
    }));
    $('pr-hoteles').addEventListener('change', () => { defaults(false); schedule(); });
    $('pr-plot').addEventListener('change', () => { defaults(false); captionTocado = false; schedule(); });
    $('pr-anios').addEventListener('change', () => { defaults(false); schedule(); });
    $('pr-form').addEventListener('input', () => schedule());
    $('pr-form').addEventListener('change', (e) => { if (e.target.type === 'checkbox') schedule(); });
    $('pr-caption').addEventListener('input', () => { captionTocado = true; });
    $('pr-regen').addEventListener('click', () => { captionTocado = false; caption(); });
    $('pr-ant').addEventListener('click', () => { st.slide -= 1; st.sel = null; schedule(); });
    $('pr-sig').addEventListener('click', () => { st.slide += 1; st.sel = null; schedule(); });
    $('pr-imagenes').addEventListener('change', async (e) => { const fs = Array.from(e.target.files); e.target.value = ''; await anadirImagenes(fs); });
    $('pr-add-imagen').addEventListener('click', () => $('pr-imagenes').click());
    const botonesFondo = () => { $('pr-quitar-img').hidden = !st.fondo; $('pr-cambiar-fondo').textContent = st.fondo ? 'Cambiar la imagen de fondo' : 'Poner una imagen de fondo'; };
    $('pr-cambiar-fondo').addEventListener('click', () => $('pr-fondo').click());
    $('pr-fondo').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; st.fondo = await leerImagen(f); botonesFondo(); schedule(); });
    $('pr-quitar-img').addEventListener('click', () => { st.fondo = null; botonesFondo(); schedule(); });
    $('pr-descargar').addEventListener('click', async () => { await fontsOk(); render(false); await descargar(st.slide); });
    $('pr-descargar-todo').addEventListener('click', async () => {
      await fontsOk(); render(false);
      for (let i = 0; i < lista.length; i++) { await descargar(i); await new Promise((r) => setTimeout(r, 450)); }
    });
    $('pr-pptx').addEventListener('click', () => exportarPptx().catch((err) => { console.error(err); avisa('No se pudo crear el archivo de PowerPoint'); }));
    $('pr-enlace').addEventListener('click', () => {
      const url = location.href.split('#')[0] + '#propa?d=' + b64(JSON.stringify(estado(true)));
      try { history.replaceState(null, '', url); } catch (e) { /* sin historial */ }
      copiar(url);
    });
    $('pr-copiar').addEventListener('click', () => copiar($('pr-caption').value));
    $('pr-copiar-alt').addEventListener('click', () => copiar($('pr-alt').value));

    // Edición
    $('pr-editar').addEventListener('change', () => { st.sel = null; schedule(); });
    $('pr-add-texto').addEventListener('click', () => {
      const sl = slideActual(); if (!sl) return;
      const [W, H] = dims(), s = Math.min(W, H) / 1080;
      guardaDeshacer();
      const id = 'texto-' + Date.now().toString(36);
      edSlide(sl.id, true).extra.push({id, nombre: 'Cuadro de texto', tipo: 'texto', text: idioma() === 'eu' ? 'Idatzi hemen' : 'Escribe aquí',
        box: {x: W * .1, y: H * .42, w: W * .8, h: 130 * s}, size: 56 * s, weight: 700, family: 'sans', color: 'fg', align: 'left', valign: 'top', upper: false, lh: 1.2, oneLine: false});
      st.sel = id; schedule();
      setTimeout(() => { $('pr-sel-texto').focus(); $('pr-sel-texto').select(); }, 50);
    });
    $('pr-deshacer').addEventListener('click', () => { if (!pila.length) return; ED[claveEd()] = JSON.parse(pila.pop()); schedule(); });
    $('pr-restablecer').addEventListener('click', () => {
      const sl = slideActual(), k = claveEd(); if (!sl || !ED[k] || !ED[k][sl.id]) return;
      guardaDeshacer(); delete ED[k][sl.id]; st.sel = null; schedule();
    });
    $('pr-ver-ocultos').addEventListener('change', () => schedule());
    $('pr-pag-recuperar').addEventListener('click', () => { const pg = paginas(false); if (!pg) return; guardaDeshacer(); pg.quitadas = []; schedule(); });
    $('pr-sel-texto').addEventListener('input', (e) => { const el = selEl(); if (el) { setProp(el, {text: e.target.value}); schedule(); } });
    $('pr-sel-letra').addEventListener('change', (e) => cambia({family: e.target.value}));
    $('pr-sel-grosor').addEventListener('change', (e) => cambia({weight: +e.target.value}));
    $('pr-sel-tam').addEventListener('change', (e) => { const v = +e.target.value; if (v > 0) cambia({size: v}); });
    $('pr-sel-alin').addEventListener('change', (e) => cambia({align: e.target.value}));
    $('pr-sel-color').addEventListener('change', (e) => cambia({color: e.target.value === 'otro' ? $('pr-sel-color2').value : e.target.value}));
    $('pr-sel-color2').addEventListener('input', (e) => { const el = selEl(); if (el) { setProp(el, {color: e.target.value}); schedule(); } });
    $('pr-sel-mayus').addEventListener('change', (e) => cambia({upper: e.target.checked}));
    $('pr-sel-adelante').addEventListener('click', () => orden(selEl(), 1));
    $('pr-sel-atras').addEventListener('click', () => orden(selEl(), -1));
    $('pr-sel-centrar').addEventListener('click', () => { const el = selEl(); if (el) cambia({x: (dims()[0] - el.box.w) / 2}); });
    $('pr-sel-ocultar').addEventListener('click', () => { const el = selEl(); if (el) quitar(el); });
    $('pr-sel-mostrar').addEventListener('click', () => cambia({hidden: false}));
    $('pr-sel-reset').addEventListener('click', () => {
      const el = selEl(), ed = slideActual() && edSlide(slideActual().id, false);
      if (!el || !ed || !ed.ov[el.id]) return;
      guardaDeshacer(); delete ed.ov[el.id]; schedule();
    });
    $('pr-sel-borrar').addEventListener('click', () => {
      const el = selEl(), ed = slideActual() && edSlide(slideActual().id, false);
      if (!el || !ed) return;
      guardaDeshacer(); ed.extra = ed.extra.filter((x) => x.id !== el.id); st.sel = null; schedule();
    });

    // Guardar, importar
    $('pr-guardar').addEventListener('click', () => { $('pr-guardar-form').hidden = false; $('pr-g-nombre').focus(); });
    $('pr-g-cancelar').addEventListener('click', () => { $('pr-guardar-form').hidden = true; });
    $('pr-g-ok').addEventListener('click', () => {
      const n = $('pr-g-nombre').value.trim();
      if (!n) { $('pr-g-nombre').focus(); avisa('Ponle un nombre'); return; }
      const arr = leerMis(); arr.push(paquete(n, $('pr-g-desc').value.trim()));
      if (!escribirMis(arr)) return;
      $('pr-g-nombre').value = ''; $('pr-g-desc').value = ''; $('pr-guardar-form').hidden = true;
      pintaMis(); avisa(`Plantilla «${n}» guardada en este navegador`);
    });
    $('pr-importar').addEventListener('click', () => $('pr-importar-file').click());
    $('pr-importar-file').addEventListener('change', async (e) => {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      try {
        const p = JSON.parse(await file.text());
        if (!p || p.tipo !== 'propa-plantilla' || !p.estado) throw new Error('formato');
        const arr = leerMis(); arr.push(p);
        if (escribirMis(arr)) { pintaMis(); avisa(`Plantilla «${p.nombre}» importada`); }
      } catch (err) { avisa('Ese archivo no es una plantilla de Propa'); }
    });

    document.addEventListener('keydown', (e) => {
      if (panel.hidden || e.target.closest('input, textarea, select, button, .hs-tab')) return;
      const el = editando() && selEl();
      if (el) {
        const paso = (e.shiftKey ? 10 : 1) * Math.min(...dims()) / 1080;
        const mov = {ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso]}[e.key];
        if (mov) { e.preventDefault(); cambia({x: el.box.x + mov[0], y: el.box.y + mov[1]}); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (!el.hidden) quitar(el); return; }
        if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); orden(el, e.key === 'PageUp' ? 1 : -1); return; }
        if (e.key === 'Escape') { st.sel = null; schedule(); return; }
      }
      if (!/Arrow(Left|Right)/.test(e.key)) return;
      st.slide += e.key === 'ArrowRight' ? 1 : -1; st.sel = null; schedule();
    });

    render(false);
    if (document.fonts && document.fonts.load) {
      Promise.all([`800 100px 'Source Serif 4'`, `700 40px 'Inter'`, `600 40px 'Inter'`, `400 40px 'Inter'`].map((f) => document.fonts.load(f).catch(() => null))).then(schedule);
    }
  }
  if (document.readyState === 'complete') setTimeout(init, 0);
  else window.addEventListener('load', () => setTimeout(init, 0));
})();
