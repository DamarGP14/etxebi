/*
 * Construye, dentro de la propia web ya dibujada, el documento que informe.py imprime en PDF.
 * Lee los textos, las cifras y los gráficos de las pestañas, añade a cada gráfico una tabla con sus
 * datos y monta portada, índice, cifras clave, mapa por barrios, hoteles, fuentes, glosario,
 * preguntas y anexos. En euskera traduce con el diccionario eu.json (frase castellana -> euskera).
 * Se llama desde informe.py: window.__informe({lang, eu, textos, catalogo, estado, paginas})
 */
window.__informe = function (cfg) {
  'use strict';
  const L = cfg.lang;
  const EU = L === 'eu';
  const DIC = cfg.eu || {};
  const T = cfg.textos;
  const CAT = cfg.catalogo;
  const PAG = cfg.paginas || {};
  const faltan = new Set();
  const t = (k) => (T.etiquetas[k] ? T.etiquetas[k][L] : k);

  /* ---------- traducción ---------- */
  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  const urtekoa = (y) => { const s = String(y); return /[15]$/.test(s) || /[13579]0$/.test(s) ? 'eko' : 'ko'; };
  const HILAK = {enero: 'urtarrila', febrero: 'otsaila', marzo: 'martxoa', abril: 'apirila', mayo: 'maiatza', junio: 'ekaina', julio: 'uztaila',
    agosto: 'abuztua', septiembre: 'iraila', octubre: 'urria', noviembre: 'azaroa', diciembre: 'abendua'};
  function num(s) {
    // cifras de la web: «12,5 %» -> «% 12,5» y trimestres en euskera
    if (!EU) return s;
    return String(s).replace(/(^|[\s(])([+−-]?\d[\d.,]*)\s?%/g, '$1% $2')
      .replace(/(\d)\.º trimestre de (\d{4})/g, (_, q, y) => y + urtekoa(y) + ' ' + q + '. hiruhilekoa')
      .replace(/(\d)\.º trim\. (\d{4})/g, (_, q, y) => y + urtekoa(y) + ' ' + q + '. hiruhil.')
      .replace(/^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) de (\d{4})$/, (_, m, y) => y + urtekoa(y) + ' ' + HILAK[m])
      .replace(/€\/año/g, '€/urte').replace(/€\/mes/g, '€/hilean').replace(/\/noche/g, '/gaua');
  }
  let NOMBRES = null;
  const nombresPropios = () => {
    if (!NOMBRES) { const d = (window.HS_DATA_ES || {}).datasets || {}; NOMBRES = new Set((d.heh_vt_municipios || []).map((r) => r.municipio)); }
    return NOMBRES;
  };
  function tr(s) {
    if (!EU) return s;
    if (/^https?:\/\//.test(String(s))) return s;  // las direcciones web no se traducen
    const k = norm(s);
    if (!k || /^[\d\s.,%€+−\-–/()²·:k]*$/.test(k)) return num(k);
    if (DIC[k] != null) return DIC[k];
    if (nombresPropios().has(k)) return k;  // municipios: no se traducen
    // con las cifras sustituidas por «#»: sirve para frases cuyas cifras cambian con los datos
    const nums = [];
    const g = k.replace(/\{\d+\}|[+−-]?\d[\d.,]*\d|\d/g, (m) => { if (m[0] === '{') return m; nums.push(m); return '#'; });
    if (nums.length && DIC[g] != null) {
      // «#» toma las cifras en orden; «#2» la segunda; «+ko» añade el sufijo del año (2025eko, 2026ko)
      let i = 0;
      return DIC[g].replace(/#(\d)?(\+ko)?/g, (_, d, ko) => { const v = nums[d ? +d - 1 : i++] || ''; return num(v) + (ko ? urtekoa(v) : ''); });
    }
    faltan.add(nums.length ? g : k);
    return k;
  }
  /* plantilla de un elemento: texto con {0}, {1}… en lugar de las cifras dibujadas */
  function plantilla(el) {
    const nums = [];
    let s = '';
    const walk = (n) => {
      n.childNodes.forEach((c) => {
        if (c.nodeType === 3) s += c.textContent;
        else if (c.nodeType === 1) {
          if (c.dataset && c.dataset.draw === 'num') { s += '{' + nums.length + '}'; nums.push(norm(c.textContent)); } else walk(c);
        }
      });
    };
    walk(el);
    return {tpl: norm(s), nums};
  }
  function textoDe(el) {
    const {tpl, nums} = plantilla(el);
    const out = tr(tpl);
    return out.replace(/\{(\d+)\}/g, (_, i) => num(nums[+i] != null ? nums[+i] : '—'));
  }
  const sinCursor = (s) => s.replace(/\s*Pase el cursor[^.]*\./g, '').trim();

  /* ---------- utilidades DOM ---------- */
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  let nh = 0;
  const marcas = [];
  function cab(nivel, texto, id, enIndice = true) {
    const h = mk('h' + nivel, 'in-h' + nivel);
    const key = id || ('h' + (++nh));
    h.id = 'in-' + key;
    h.append(texto);
    const m = mk('span', 'in-marca', 'zq' + key.replace(/[^a-z0-9]/gi, '') + 'qz');
    h.append(m);
    marcas.push({key, marca: m.textContent, nivel, texto, enIndice});
    return h;
  }
  const pag = (key) => (PAG[key] != null ? String(PAG[key]) : '000');
  function tabla(cabeceras, filas, opt = {}) {
    const tb = mk('table', 'in-t' + (opt.cls ? ' ' + opt.cls : ''));
    if (opt.caption) tb.append(mk('caption', null, opt.caption));
    const th = mk('thead'); const tr0 = mk('tr');
    cabeceras.forEach((c, i) => { const x = mk('th', null, c); if (opt.num && opt.num[i]) x.className = 'n'; tr0.append(x); });
    th.append(tr0); tb.append(th);
    const bd = mk('tbody');
    filas.forEach((f) => {
      const r = mk('tr');
      if (f.__cls) r.className = f.__cls;
      (f.cells || f).forEach((v, i) => {
        const td = mk('td');
        if (v instanceof Node) td.append(v); else td.textContent = v == null || v === '' ? '—' : String(v);
        if (opt.num && opt.num[i]) td.className = 'n';
        r.append(td);
      });
      bd.append(r);
    });
    tb.append(bd);
    return tb;
  }
  const enlace = (texto, url) => { const a = mk('a', null, texto); a.href = url; return a; };
  const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };

  /* ---------- formatos ---------- */
  const F = HS.fmt;
  const fNum = (v) => {
    if (v == null || v === '') return '—';
    if (typeof v === 'number') return Number.isInteger(v) ? F.int(v) : (Math.abs(v) >= 100 ? F.dec1(v) : (String(v).split('.')[1] || '').length > 2 ? F.dec2(v) : F.dec1(v));
    return String(v);
  };
  const valCat = (v) => { if (v === true) return t('si'); if (v === false) return t('no'); const x = CAT.valores[String(v)]; return x ? tr(x) : (typeof v === 'number' ? num(fNum(v)) : (v == null ? '—' : tr(String(v)))); };
  const MESES = T.meses[L];
  const periodoLeg = (s) => {
    if (s == null) return '—';
    s = String(s);
    let m = /^(\d{4})-[QT](\d)$/.exec(s);
    if (m) return EU ? `${m[1]}${urtekoa(m[1])} ${m[2]}. hiruhil.` : `${m[2]}.º trim. ${m[1]}`;
    m = /^(\d{4})-(\d{2})$/.exec(s); if (m) return `${MESES[+m[2] - 1]} ${m[1]}`;
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (m) return `${+m[3]} ${MESES[+m[2] - 1]} ${m[1]}`;
    m = /^(\d)T (\d{4})$/.exec(s); if (m) return EU ? `${m[2]}${urtekoa(m[2])} ${m[1]}. hiruhil.` : `${m[1]}.º trim. ${m[2]}`;
    return s;
  };
  const fechaLarga = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); if (!m) return '—'; return EU ? `${m[1]}ko ${MESES[+m[2] - 1]}ren ${+m[3]}a` : `${+m[3]} de ${MESES[+m[2] - 1]} de ${m[1]}`; };

  /* ---------- 1. capturar los datos de cada gráfico ---------- */
  const capt = new Map();
  ['hbar', 'vbar', 'lines', 'stack', 'dumbbell'].forEach((k) => {
    const orig = HS[k];
    HS[k] = function (el, a, b, c) { capt.set(el, {k, a, b, c}); return orig.apply(this, arguments); };
  });
  const panelIds = ['espana', 'hego', 'donostia', 'mapa'];
  document.querySelectorAll('.hs-panel').forEach((p) => { p.hidden = !panelIds.includes(p.id); });
  document.body.style.width = '860px';
  dash.draw();

  function datosGrafico(el) {
    const c = capt.get(el); if (!c) return null;
    const o = c.k === 'stack' ? c.c : c.b;
    if (c.k === 'hbar') {
      const extra = o.tip ? o.tip(c.a[0]).map((x) => x[0]) : [];
      return tabla([t('concepto'), t('valor')].concat(extra.map(tr)),
        c.a.map((d) => [tr(o.label(d)), num(o.fmt(o.value(d)))].concat(o.tip ? o.tip(d).map((x) => (/^[A-Za-zÁÉÍÓÚáéíóúñ]/.test(x[1]) ? tr(x[1]) : num(x[1]))) : [])),
        {num: [false, true, true, true, true]});
    }
    if (c.k === 'vbar') {
      const extra = o.extra ? o.extra(c.a[0]).map((x) => x[0]) : [];
      return tabla([t('periodo'), t('valor')].concat(extra.map(tr)),
        c.a.map((d) => [String(o.x(d)), num(o.fmt(o.y(d)))].concat(o.extra ? o.extra(d).map((x) => num(x[1])) : [])),
        {num: [false, true, true, true, true]});
    }
    if (c.k === 'lines') {
      const xs = Array.from(new Set(c.a.flatMap((s) => s.values.map((v) => +v.x)))).sort((x, y) => x - y);
      const lab = (x) => (o.tipX ? o.tipX(x) : o.time ? new Date(x).getUTCFullYear() : String(x));
      return tabla([t('periodo')].concat(c.a.map((s) => tr(s.name))),
        xs.map((x) => [num(lab(x))].concat(c.a.map((s) => { const p = s.values.find((v) => +v.x === x); return p ? num(o.yFmt(p.y)) : '—'; }))),
        {num: [false].concat(c.a.map(() => true)), cls: xs.length > 30 ? 'in-t-larga' : ''});
    }
    if (c.k === 'stack') {
      return tabla([t('concepto')].concat(c.b.map((p) => tr(p.name))), c.a.map((r) => [tr(o.label(r))].concat(c.b.map((p) => num(F.pct1(r[p.key]))))),
        {num: [false, true, true, true]});
    }
    if (c.k === 'dumbbell') {
      return tabla([t('concepto'), tr(o.aName), tr(o.bName), t('diferencia'), t('cambio')],
        c.a.map((r) => [tr(r.label), r.a != null ? num(o.fmt(r.a)) : '—', r.b != null ? num(o.fmt(r.b)) : '—',
          r.a != null && r.b != null ? num((r.b >= r.a ? '+' : '') + o.fmt(r.b - r.a)) : '—', r.a && r.b ? num(F.spct1((r.b / r.a - 1) * 100)) : '—']),
        {num: [false, true, true, true, true]});
    }
    return null;
  }
  function svgDe(el) {
    const s = el.querySelector('svg'); if (!s) return null;
    const c = s.cloneNode(true);
    c.querySelectorAll('rect[style*="transparent"]').forEach((r) => r.remove());
    if (EU) c.querySelectorAll('text').forEach((x) => { if (x.children.length === 0 && /[A-Za-zÁÉÍÓÚáéíóúñ]/.test(x.textContent)) x.textContent = tr(x.textContent); else x.textContent = num(x.textContent); });
    const vb = (c.getAttribute('viewBox') || '').split(' ').map(Number);
    const w = vb[2] || 600;
    const box = mk('div', 'in-svg hs-chart');
    box.style.maxWidth = Math.min(100, Math.round(w / 8.6)) + '%';
    box.append(c);
    return box;
  }

  /* ---------- 2. construir el documento ---------- */
  const doc = mk('div', 'in');
  const add = (...n) => n.forEach((x) => x && doc.append(x));
  const E = cfg.estado;

  // Portada
  const port = mk('section', 'in-portada');
  port.append(mk('p', 'in-port-k', t('kicker')));
  const h = mk('h1', 'in-port-t'); h.append(mk('span', null, 'Etxebizitzaren'), mk('span', null, 'auzia')); port.append(h);
  port.append(mk('p', 'in-port-s', t('subtitulo')));
  port.append(mk('p', 'in-port-f', t('datos_a') + ' ' + fechaLarga(E.ultima_actualizacion) + (E.ultima_comprobacion ? ' · ' + t('comprobado') + ' ' + fechaLarga(E.ultima_comprobacion) : '')));
  port.append(mk('p', 'in-port-w', 'mariandbt.github.io/etxebi'));
  add(port);

  // Cómo usar + índice
  const uso = mk('section', 'in-uso');
  uso.append(cab(2, t('como_usar'), 'uso', false));
  T.como_usar[L].forEach((p) => uso.append(mk('p', null, p)));
  add(uso);
  const ind = mk('section', 'in-indice');
  ind.append(cab(2, t('indice'), 'indice', false));
  const lista = mk('ol', 'in-toc');
  ind.append(lista);
  add(ind);

  // Cifras clave (los recuadros de todas las pestañas)
  add(cab(1, t('cifras_clave'), 'cifras'));
  add(mk('p', 'in-intro', t('cifras_intro')));
  const tiles = [];
  [['espana', T.etiquetas.estado[L]], ['hego', 'Hego Euskal Herria'], ['donostia', 'Donostia']].forEach(([id, amb]) => {
    document.querySelectorAll('#' + id + ' .hs-tile').forEach((tile) => {
      const k = tile.querySelector('.hs-tile-k');
      const v = tile.querySelector('.hs-tile-v');
      const n = tile.querySelector('.hs-tile-n');
      tiles.push([amb, EU && tile.dataset.eu ? tile.dataset.eu : tr(norm(k.textContent)), num(norm(v.textContent)),
        n ? (EU && n.dataset.eu ? n.dataset.eu.replace(/\{(\d)\}/g, (_, i) => num(norm((n.querySelectorAll('[data-draw]')[+i] || {}).textContent || ''))) : textoDe(n)) : '']);
    });
  });
  add(tabla([t('ambito'), t('dato'), t('cifra'), t('detalle')], tiles, {cls: 'in-t-cifras', num: [false, false, true, false]}));

  // Pestañas Estado y Donostia
  const titulos = {espana: T.etiquetas.estado[L], hego: 'Hego Euskal Herria', donostia: 'Donostia'};
  function fuentesDe(el) {
    const ul = mk('ul', 'in-fuentes');
    const pre = norm(el.childNodes[0] && el.childNodes[0].nodeType === 3 ? el.childNodes[0].textContent : '');
    el.querySelectorAll('a').forEach((a) => {
      const li = mk('li');
      li.append(enlace(tr(norm(a.textContent)), a.href), mk('span', 'in-url', ' · ' + dominio(a.href)));
      ul.append(li);
    });
    // texto suelto (p. ej. «Banco de España, citado por») queda en la línea completa
    const linea = mk('p', 'in-fuente-txt', (pre.startsWith('Fuente') ? '' : '') + textoDe(el));
    const box = mk('div', 'in-fuentebox');
    box.append(mk('span', 'in-fuente-k', t('fuentes') + ':'), linea, ul);
    return box;
  }
  function figura(fig) {
    const out = mk('div', 'in-fig');
    const h3 = fig.querySelector('.hs-h3');
    if (h3) out.append(cab(3, textoDe(h3), null, true));
    const ch = fig.querySelector('.hs-chart');
    const tab = fig.querySelector('table.hs-table');
    if (ch) {
      const s = svgDe(ch); if (s) out.append(s);
      const d = datosGrafico(ch);
      if (d) { out.append(mk('p', 'in-datos-k', t('datos_grafico'))); out.append(d); }
    }
    if (tab) {
      const heads = Array.from(tab.querySelectorAll('thead th')).map((x) => tr(norm(x.textContent)));
      const rows = Array.from(tab.querySelectorAll('tbody tr')).map((r) => Array.from(r.children).map((td, i) => (i === 0 ? tr(norm(td.textContent)) : num(norm(td.textContent)))));
      out.append(tabla(heads, rows, {num: heads.map((_, i) => i > 0)}));
    }
    const cap = fig.querySelector('.hs-cap');
    if (cap) { const s = sinCursor(textoDe(cap)); if (s) out.append(mk('p', 'in-cap', s)); }
    return out;
  }
  function casos(ol) {
    const filas = [];
    const ds = ol.dataset.draw === 'dss_cases' ? 'dss_cambios_uso' : 'dss_politica';
    const rows = dash.data(ds).data.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999));
    rows.forEach((c) => {
      const f = mk('div');
      if (c.news_url) { f.append(enlace(t('noticia') + ': ' + (c.news || ''), c.news_url)); f.append(mk('br')); }
      if (c.primary_url) f.append(enlace(t('fuente_original') + ': ' + tr(c.primary || ''), c.primary_url));
      else if (c.primary) f.append(mk('span', null, tr(c.primary)));
      if (ds === 'dss_cambios_uso') filas.push([c.year ? String(c.year) : 's. f.', tr(c.name), tr(c.before), tr(c.after), tr(c.status), tr(c.note || ''), f]);
      else filas.push([String(c.year), tr(c.event), f]);
    });
    return ds === 'dss_cambios_uso'
      ? tabla([t('anio'), t('caso'), t('antes'), t('ahora'), t('situacion'), t('nota'), t('fuentes')], filas, {cls: 'in-t-casos'})
      : tabla([t('anio'), t('medida'), t('fuentes')], filas, {cls: 'in-t-casos'});
  }
  function bloque(node, dest) {
    if (node.nodeType !== 1) return;
    const c = node.classList;
    if (c.contains('hs-tiles')) return; // ya están en «Cifras clave»
    if (c.contains('hs-lede') || c.contains('hs-p')) dest.append(mk('p', c.contains('hs-lede') ? 'in-lede' : 'in-p', textoDe(node)));
    else if (c.contains('hs-srcline')) dest.append(fuentesDe(node));
    else if (c.contains('hs-fig')) dest.append(figura(node));
    else if (c.contains('hs-grid2')) Array.from(node.children).forEach((x) => bloque(x, dest));
    else if (node.tagName === 'H3') dest.append(cab(3, textoDe(node)));
    else if (node.tagName === 'DL') {
      const filas = []; let dt = null;
      Array.from(node.children).forEach((x) => { if (x.tagName === 'DT') dt = textoDe(x); else filas.push([dt, textoDe(x)]); });
      dest.append(tabla([t('fecha'), t('que_paso')], filas, {cls: 'in-t-casos'}));
    } else if (node.tagName === 'OL' && node.dataset.draw) dest.append(casos(node));
    else if (node.tagName === 'DETAILS') {
      const s = node.querySelector('summary');
      dest.append(cab(3, textoDe(s)));
      const ul = mk('ul', 'in-list');
      node.querySelectorAll('li').forEach((li) => ul.append(mk('li', null, textoDe(li))));
      dest.append(ul);
    } else if (node.tagName === 'SECTION') {
      const tag = node.querySelector(':scope > .hs-sec-tag');
      const h2 = node.querySelector(':scope > .hs-h2');
      const etiqueta = tag ? textoDe(tag) : '';
      dest.append(cab(2, (etiqueta ? etiqueta + ' — ' : '') + (h2 ? textoDe(h2) : ''), node.id));
      Array.from(node.children).forEach((x) => { if (x !== tag && x !== h2) bloque(x, dest); });
    }
  }
  ['espana', 'hego', 'donostia'].forEach((id) => {
    const sec = mk('section', 'in-parte');
    sec.append(cab(1, titulos[id], 'parte-' + id));
    Array.from(document.querySelector('#' + id + ' .hs-panel-in').children).forEach((n) => bloque(n, sec));
    add(sec);
  });

  // Mapa por barrios
  const mapa = mk('section', 'in-parte');
  mapa.append(cab(1, t('mapa'), 'parte-mapa'));
  mapa.append(mk('p', 'in-lede', t('mapa_intro')));
  const det = document.querySelector('#mapa details');
  if (det) bloque(det, mapa);
  const sel = document.getElementById('mp-layer');
  const yr = document.getElementById('mp-year');
  const D = (id) => dash.data(id).data;
  const piv = (rows, tk, vk, fmt, orderKey) => {
    const times = Array.from(new Map(rows.map((r) => [r[tk], orderKey ? r[orderKey] : r[tk]])).entries()).sort((a, b) => (a[1] > b[1] ? 1 : -1)).map((x) => x[0]);
    const barrios = Array.from(new Set(rows.map((r) => r.barrio))).sort((a, b) => a.localeCompare(b, 'es'));
    const filas = barrios.map((b) => [tr(b)].concat(times.map((tt) => { const r = rows.find((x) => x.barrio === b && x[tk] === tt); return r && r[vk] != null ? num(fmt(r[vk])) : '—'; })));
    return tabla([t('barrio')].concat(times.map((x) => periodoLeg(x))), filas, {num: [false].concat(times.map(() => true)), cls: times.length > 9 ? 'in-t-ancha' : ''});
  };
  const esfuerzo = () => D('dss_alquiler_nuevos_barrio').map((d) => { const x = D('dss_renta_barrio').find((y) => y.code === d.code && y.year === d.year); return x && x.renta_persona ? {barrio: d.barrio, year: d.year, v: Math.round(d.new_rent_eur_month * 12 / x.renta_persona * 1000) / 10} : null; }).filter(Boolean);
  const padron = () => D('dss_padron_barrio').filter((r) => r.code !== 0 && r.year % 5 === 0);
  const CAPAS = {
    rent_m2: () => piv(D('dss_alquiler_barrio'), 'year', 'rent_eur_m2', (v) => F.dec1(v) + ' €'),
    rent_new: () => piv(D('dss_alquiler_nuevos_barrio'), 'year', 'new_rent_eur_month', (v) => F.num0(v) + ' €'),
    effort: () => piv(esfuerzo(), 'year', 'v', F.pct1),
    income: () => piv(D('dss_renta_barrio'), 'year', 'renta_persona', (v) => F.num0(v) + ' €'),
    young: () => piv(padron(), 'year', 'pct_20_39', F.pct1),
    old: () => piv(padron(), 'year', 'pct_65', F.pct1),
    sale: () => piv(D('dss_compraventa_barrio'), 'period', 'price_eur_m2', (v) => F.num0(v) + ' €', 't'),
    sin_empadronar: () => piv(D('dss_viviendas_barrio').filter((r) => r.code !== 0), 'year', 'pct_sin_empadronados', F.pct1),
    vut: () => {
      const r = D('dss_vut_registro');
      const bs = Array.from(new Set(r.map((x) => x.barrio || '—'))).sort((a, b) => a.localeCompare(b, 'es'));
      return tabla([t('barrio'), t('pisos'), t('habitaciones'), t('total'), t('plazas')], bs.map((b) => { const x = r.filter((y) => (y.barrio || '—') === b); return [tr(b), F.int(x.filter((y) => y.type === 'Vivienda').length), F.int(x.filter((y) => y.type !== 'Vivienda').length), F.int(x.length), F.int(d3.sum(x, (y) => y.capacity || 0))]; })
        .concat([{cells: [t('total'), F.int(r.filter((y) => y.type === 'Vivienda').length), F.int(r.filter((y) => y.type !== 'Vivienda').length), F.int(r.length), F.int(d3.sum(r, (y) => y.capacity || 0))], __cls: 'in-total'}]), {num: [false, true, true, true, true]});
    },
    vut_hoteles: () => {
      const r = D('dss_hoteles_geo').filter((h) => h.tipo === 'Hoteles' || h.tipo === 'Hotel-Apartamento');
      const g = Array.from(d3.group(r, (h) => +h.categoria || 0)).sort((a, b) => b[0] - a[0]);
      const tot = d3.sum(r, (h) => +h.plazas || 0);
      return tabla([t('estrellas'), t('n_hoteles'), t('plazas'), t('pct'), t('desde2016')], g.map(([k, v]) => { const p = d3.sum(v, (h) => +h.plazas || 0); return [String(k), F.int(v.length), F.int(p), num(F.pct1(p / tot * 100)), F.int(d3.sum(v.filter((h) => h.apertura >= 2016), (h) => +h.plazas || 0))]; }), {num: [false, true, true, true, true]});
    },
    airbnb: () => {
      const r = D('dss_airbnb');
      const g = (f, lab) => Array.from(d3.rollup(r, (v) => v.length, f)).sort((a, b) => (a[0] > b[0] ? 1 : -1)).map(([k, n]) => [lab(k), F.int(n), num(F.pct1(n / r.length * 100))]);
      const med = (k) => d3.median(r, (x) => x[k]);
      const box = mk('div');
      box.append(tabla([t('tipo_anuncio'), t('anuncios'), t('pct')], g((x) => x.room_type, (k) => valCat(k)), {num: [false, true, true]}));
      box.append(tabla([t('anio_resena'), t('anuncios'), t('pct')], g((x) => x.first_review_year || 0, (k) => (k ? String(k) : t('sin_resenas'))), {num: [false, true, true]}));
      box.append(tabla([t('anuncios_anfitrion'), t('anuncios'), t('pct')], g((x) => (x.host_listings >= 10 ? 3 : x.host_listings >= 5 ? 2 : x.host_listings >= 2 ? 1 : 0), (k) => t('anf' + k)), {num: [false, true, true]}));
      box.append(tabla([t('noches_min'), t('anuncios'), t('pct')], g((x) => (x.minimum_nights >= 31 ? 2 : x.minimum_nights >= 7 ? 1 : 0), (k) => t('noch' + k)), {num: [false, true, true]}));
      box.append(tabla([t('licencia'), t('anuncios'), t('pct')], g((x) => !!x.licensed, (k) => (k ? t('si') : t('no'))), {num: [false, true, true]}));
      box.append(tabla([t('mediana'), t('valor')], [[t('precio_noche'), num(F.num0(med('price_night')) + ' €')], [t('precio_dorm'), num(F.num0(med('price_per_bedroom')) + ' €')], [t('ocupacion'), F.int(med('est_occupancy_days'))]], {num: [false, true]}));
      return box;
    },
  };
  if (sel) {
    Array.from(sel.options).forEach((op) => {
      sel.value = op.value; sel.dispatchEvent(new Event('change'));
      if (yr && !yr.closest('[hidden]')) { yr.value = yr.max; yr.dispatchEvent(new Event('input')); }
      const box = document.querySelector('#dss-map .mp-box');
      const titulo = document.querySelector('#dss-map .mp-title');
      const desc = document.querySelector('#dss-map .mp-desc');
      const lg = document.querySelector('#dss-map .mp-legend');
      const f = mk('div', 'in-fig in-fig-mapa');
      f.append(cab(2, tr(op.textContent), 'capa-' + op.value));
      f.append(mk('p', 'in-p', tr(norm(desc.textContent).replace(/ Fuente: .*$/, '')) + ' ' + t('fuente') + ': ' + tr(norm(desc.textContent).replace(/^.* Fuente: /, '').replace(/\.$/, '')) + '.'));
      const s = box.querySelector('svg');
      if (s) {
        const c = s.cloneNode(true);
        const w = mk('div', 'in-svg in-svg-mapa hs-chart'); w.append(c); f.append(w);
        const partes = Array.from(lg.childNodes).map((x) => norm(x.textContent)).filter(Boolean);
        const anio = /· (.*)$/.exec(norm(titulo.textContent));
        const ley = partes.length >= 3 ? t('escala') + ': ' + partes[0] + ' – ' + partes[1] + '. ' + tr(partes.slice(2).join(' ')) : tr(partes.join(' '));
        f.append(mk('p', 'in-cap', (anio ? t('mapa_de') + ' ' + tr(anio[1]) + '. ' : '') + num(ley)));
      }
      if (CAPAS[op.value]) { f.append(mk('p', 'in-datos-k', t('datos_capa'))); f.append(CAPAS[op.value]()); }
      mapa.append(f);
    });
  }
  add(mapa);

  // Hoteles
  const hot = mk('section', 'in-parte');
  hot.append(cab(1, t('hoteles'), 'parte-hoteles'));
  hot.append(mk('p', 'in-lede', t('hoteles_intro')));
  const HP = window.HS_HOTELES_PRECIO;
  if (HP) {
    hot.append(cab(2, t('hoteles_precio'), 'hoteles-precio'));
    hot.append(tabla([t('anio'), t('precio_hab')], HP.anual.map((r) => [String(r.year), num(F.dec1(r.adr_eur) + ' €')]), {num: [false, true]}));
    hot.append(mk('p', 'in-cap', tr(HP.nota) + ' ' + t('fuente') + ': ' + tr(HP.fuente) + '.'));
  }
  const HG = (window.HS_DATA_DSS.datasets.dss_hoteles_geo || []);
  if (HG.length) {
    hot.append(cab(2, t('hoteles_barrio'), 'hoteles-barrio'));
    const bs = Array.from(d3.rollup(HG, (v) => ({n: v.length, p: d3.sum(v, (x) => x.plazas || 0), n16: v.filter((x) => x.apertura && x.apertura >= 2016).length}), (x) => x.barrio || '—')).sort((a, b) => b[1].p - a[1].p);
    hot.append(tabla([t('barrio'), t('establecimientos'), t('plazas'), t('abiertos_2016')], bs.map(([b, v]) => [tr(b), F.int(v.n), F.int(v.p), F.int(v.n16)])
      .concat([{cells: [t('total'), F.int(HG.length), F.int(d3.sum(HG, (x) => x.plazas || 0)), F.int(HG.filter((x) => x.apertura && x.apertura >= 2016).length)], __cls: 'in-total'}]), {num: [false, true, true, true]}));
    hot.append(cab(2, t('hoteles_lista'), 'hoteles-lista'));
    hot.append(mk('p', 'in-cap', t('hoteles_lista_nota')));
    hot.append(tabla([t('nombre'), t('tipo'), t('estrellas'), t('plazas'), t('barrio'), t('apertura')],
      HG.slice().sort((a, b) => (a.barrio || '').localeCompare(b.barrio || '', 'es') || a.nombre.localeCompare(b.nombre, 'es'))
        .map((x) => [x.nombre, tr(x.tipo || ''), x.categoria || '—', x.plazas ? F.int(x.plazas) : '—', tr(x.barrio || '—'), x.apertura || t('antes_2016')]),
      {num: [false, false, true, true, false, true], cls: 'in-t-larga'}));
  }
  add(hot);

  // Fuentes
  const fu = mk('section', 'in-parte');
  fu.append(cab(1, t('fuentes_tit'), 'parte-fuentes'));
  fu.append(mk('p', 'in-lede', textoDe(document.querySelector('#fuentes .hs-lede'))));
  document.querySelectorAll('#fuentes section.hs-sec').forEach((s) => {
    fu.append(cab(2, textoDe(s.querySelector('.hs-h2')), 'f-' + s.id));
    const p = s.querySelector('.hs-p'); if (p) fu.append(mk('p', 'in-p', textoDe(p)));
    fu.append(tabla([t('fuente'), t('que_tiene'), t('enlace')], Array.from(s.querySelectorAll('a.hs-src')).map((a) => {
      const ty = a.querySelector('.hs-src-type');
      return [(ty ? tr(norm(ty.textContent)) + ' · ' : '') + tr(norm(a.querySelector('.hs-src-name').textContent)), tr(norm(a.querySelector('.hs-src-desc').textContent)), enlace(dominio(a.href), a.href)];
    }), {cls: 'in-t-fuentes'}));
  });
  fu.append(cab(2, t('cifras_ref'), 'cifras-ref'));
  fu.append(mk('p', 'in-p', t('cifras_ref_intro')));
  const refs = [['reference_figures', T.etiquetas.estado[L]], ['gip_referencia', 'Gipuzkoa'], ['dss_referencia', 'Donostia']];
  refs.forEach(([id, amb]) => {
    fu.append(cab(3, amb + ' — ' + tr(CAT.conjuntos[id].titulo)));
    fu.append(tabla([t('dato'), t('valor'), t('fecha'), t('fuente')], D(id).map((r) => {
      const f = mk('div');
      f.append(r.url ? enlace(tr(r.source), r.url) : mk('span', null, tr(r.source)));
      if (r.news_url) { f.append(mk('br')); f.append(enlace(t('noticia') + ': ' + (r.news || dominio(r.news_url)), r.news_url)); }
      const u = tr(r.unit || '');
      const v = typeof r.value === 'number' ? fNum(r.value) : r.value;
      return [tr(r.figure), num(u === '%' ? v + ' %' : v + ' ' + u), periodoLeg(r.as_of), f];
    }), {cls: 'in-t-ref', num: [false, true, false, false]}));
  });
  add(fu);

  // Método
  const met = mk('section', 'in-parte');
  met.append(cab(1, t('metodo'), 'parte-metodo'));
  const ul = mk('ul', 'in-list');
  document.querySelectorAll('#notes li').forEach((li) => ul.append(mk('li', null, textoDe(li))));
  met.append(ul);
  add(met);

  // Glosario
  const glo = mk('section', 'in-parte');
  glo.append(cab(1, t('glosario'), 'parte-glosario'));
  glo.append(tabla([t('termino'), t('que_significa')], T.glosario.map((g) => [g.termino[L], g.def[L]]), {cls: 'in-t-glosario'}));
  add(glo);

  // Preguntas
  const valor = (src, field, where, fmt) => {
    const r = dash.data(src); if (r.status !== 'ok') return '—';
    let row;
    if (/^\d+$/.test(where)) row = r.data[+where];
    else { const conds = where.split('&').map((s) => s.split('=')); row = r.data.find((d) => conds.every(([k, v]) => String(d[k]) === v)); }
    const v = row ? row[field] : null;
    const f = F[fmt] || (fmt === 'apct0' ? (x) => F.pct0(Math.abs(x)) : F.dec1);
    return v == null ? '—' : num(f(v));
  };
  const rellenar = (s) => s.replace(/\{([a-z_0-9]+):([a-z_0-9]+):([^:}]+):([a-z0-9]+)\}/g, (_, a, b, c, d) => valor(a, b, c, d));
  const pre = mk('section', 'in-parte');
  pre.append(cab(1, t('preguntas'), 'parte-preguntas'));
  pre.append(mk('p', 'in-intro', t('preguntas_intro')));
  T.preguntas.forEach((q, i) => {
    const b = mk('div', 'in-q');
    b.append(mk('p', 'in-q-p', (i + 1) + '. ' + q.p[L]));
    const r = mk('p', 'in-q-r', rellenar(q.r[L]));
    if (q.ref) { const a = enlace(' → ' + t('ver_p') + ' ' + pag(q.ref), '#in-' + q.ref); a.className = 'in-ref'; r.append(a); }
    b.append(r);
    pre.append(b);
  });
  add(pre);

  // Anexo: todas las tablas
  const an = mk('section', 'in-parte');
  an.append(cab(1, t('anexo'), 'parte-anexo'));
  an.append(mk('p', 'in-intro', t('anexo_intro')));
  const todos = Object.assign({}, window.HS_DATA_ES.datasets, window.HS_DATA_DSS.datasets);
  if (HP) { todos.hoteles_precio_anual = HP.anual; todos.hoteles_precio_mensual = HP.mensual; }
  const ES = E.tablas || {};
  const MICRO = {dss_airbnb: 'capa-airbnb', dss_vut_registro: 'capa-vut', dss_hoteles_geo: 'hoteles-lista'};
  let na = 0;
  Object.keys(CAT.conjuntos).forEach((id) => {
    if (CAT.no_tabular.includes(id) || !todos[id]) return;
    const info = CAT.conjuntos[id];
    const filas = info.pdf_min ? todos[id].filter((r) => r[info.pdf_min.campo] >= info.pdf_min.min) : todos[id];
    const box = mk('div', 'in-anexo');
    box.append(cab(2, 'A' + (++na) + '. ' + tr(info.titulo), 'an-' + id));
    box.append(mk('p', 'in-p', tr(info.descripcion) + (info.pdf_min ? ' ' + t('pdf_min').replace('#', info.pdf_min.min) : '')));
    const meta = mk('p', 'in-meta');
    meta.append(mk('b', null, t('fuente') + ': '), info.url ? enlace(tr(info.fuente), info.url) : document.createTextNode(tr(info.fuente)));
    const st = ES[id] || {};
    meta.append(document.createTextNode(' · ' + t('actualizacion') + ': ' + (info.actualizacion === 'auto' ? t('automatica') : t('manual')) + ' · ' + t('ultimo_dato') + ': ' + periodoLeg(st.ultimo_periodo) + ' · ' + t('descargado') + ': ' + periodoLeg(st.descargado) + ' · ' + filas.length + ' ' + t('filas') + ' · ' + t('archivo') + ': ' + id + '.csv'));
    box.append(meta);
    if (MICRO[id]) {
      const p = mk('p', 'in-p', t('micro') + ' ');
      const a = enlace(t('ver_p') + ' ' + pag(MICRO[id]), '#in-' + MICRO[id]); a.className = 'in-ref'; p.append(a);
      box.append(p);
    } else if (info.pivot) {
      const pv = info.pivot;
      const ord = (k) => (a, b) => (a[1] > b[1] ? 1 : a[1] < b[1] ? -1 : 0);
      const uniq = (k, o) => Array.from(new Map(filas.map((r) => [r[k], o ? r[o] : r[k]])).entries()).sort(ord()).map((x) => x[0]);
      const grupos = pv.separar ? uniq(pv.separar) : [null];
      const lab = (k, v) => (k === 'year' ? String(v) : ['quarter', 'period'].includes(k) ? periodoLeg(v) : valCat(v));
      grupos.forEach((g) => {
        const fs = g == null ? filas : filas.filter((r) => r[pv.separar] === g);
        const cs = Array.from(new Map(fs.map((r) => [r[pv.columnas], pv.columnas === 'period' && pv.orden ? r[pv.orden] : r[pv.columnas]])).entries()).sort(ord()).map((x) => x[0]);
        const rs = Array.from(new Map(fs.map((r) => [r[pv.filas], r[pv.filas]])).keys());
        if (pv.filas !== 'year' && pv.filas !== 'period') rs.sort((a, b) => String(a).localeCompare(String(b), 'es'));
        pv.valores.forEach((vk) => {
          const cap = tr(CAT.columnas[vk] || vk) + (g != null ? ' · ' + valCat(g) : '');
          box.append(tabla([tr(CAT.columnas[pv.filas] || pv.filas)].concat(cs.map((x) => lab(pv.columnas, x))),
            rs.map((rv) => [lab(pv.filas, rv)].concat(cs.map((cv) => { const r = fs.find((x) => x[pv.filas] === rv && x[pv.columnas] === cv); return r ? valCat(r[vk]) : '—'; }))),
            {caption: cap, num: [false].concat(cs.map(() => true)), cls: cs.length > 8 ? 'in-t-ancha' : ''}));
        });
      });
    } else {
      const cols = [];
      filas.forEach((r) => Object.keys(r).forEach((c) => { if (!cols.includes(c) && c !== 'path' && !['t', 'date', 'code', 'lon', 'lat'].includes(c)) cols.push(c); }));
      const urls = cols.filter((c) => /url$/.test(c));
      const vis = cols.filter((c) => !urls.includes(c) && c !== 'id');
      const esNum = vis.map((c) => filas.some((r) => typeof r[c] === 'number') && !['year', 'month'].includes(c));
      const rows = filas.map((r) => vis.map((c) => {
        const v = r[c];
        if (['quarter', 'period', 'as_of'].includes(c)) return periodoLeg(v);
        if (c === 'month') return MESES[(+v) - 1];
        if (c === 'year') return String(v);
        if (c === 'municipio' || c === 'codigo_ine') { const s = String(v); return DIC[s] != null ? DIC[s] : s; }  // nombres propios
        if (/_url$/.test(c) || c === 'url') return v;
        return valCat(v);
      }));
      box.append(tabla(vis.map((c) => tr(CAT.columnas[c] || c)), rows, {num: esNum, cls: vis.length > 7 ? 'in-t-ancha' : (filas.length > 40 ? 'in-t-larga' : '')}));
    }
    an.append(box);
  });
  add(an);

  // Índice temático
  const it = mk('section', 'in-parte');
  it.append(cab(1, t('indice_tematico'), 'parte-tematico'));
  it.append(mk('p', 'in-intro', t('indice_tematico_intro')));
  const ul2 = mk('ul', 'in-tematico');
  T.terminos.forEach((te) => {
    const li = mk('li');
    li.append(mk('b', null, te[L]), document.createTextNode(' ' + ((PAG.terminos && PAG.terminos[te.es]) || '000')));
    ul2.append(li);
  });
  it.append(ul2);
  add(it);

  // índice general
  marcas.filter((m) => m.enIndice && m.nivel <= 2).forEach((m) => {
    const li = mk('li', 'in-toc-' + m.nivel);
    const a = enlace(m.texto, '#in-' + m.key);
    li.append(a, mk('span', 'in-toc-p', pag(m.key)));
    lista.append(li);
  });

  // sustituir la página por el documento
  document.title = t('titulo_doc');
  document.documentElement.lang = L;
  const body = document.body;
  body.removeAttribute('style');
  Array.from(body.children).forEach((c) => { if (c.tagName !== 'SCRIPT') c.remove(); });
  body.className = 'in-body';
  body.append(doc);
  // ensanchar el marco de cada gráfico si sus textos (más largos en euskera) se salen
  doc.querySelectorAll('.in-svg:not(.in-svg-mapa) > svg').forEach((s) => {
    const vb = (s.getAttribute('viewBox') || '').split(' ').map(Number);
    if (vb.length !== 4) return;
    let b; try { b = s.getBBox(); } catch (e) { return; }
    const x0 = Math.min(vb[0], Math.floor(b.x) - 2), x1 = Math.max(vb[0] + vb[2], Math.ceil(b.x + b.width) + 2);
    if (x0 < vb[0] || x1 > vb[0] + vb[2]) {
      s.setAttribute('viewBox', [x0, vb[1], x1 - x0, vb[3]].join(' '));
      const box = s.parentNode; box.style.maxWidth = Math.min(100, Math.round((x1 - x0) / 8.6)) + '%';
    }
  });
  return {marcas: marcas.map((m) => { const h = document.getElementById('in-' + m.key); return {key: m.key, marca: m.marca, nivel: m.nivel, texto: h ? h.textContent.replace(m.marca, '').trim() : ''}; }), faltan: Array.from(faltan)};
};
