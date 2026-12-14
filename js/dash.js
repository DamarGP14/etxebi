/*
 * Mini-motor de la web «Etxebizitzaren auzia».
 * Sustituye a la plataforma de claude.ai donde se creó la página: carga los datos
 * (definidos en datos/espana.js y datos/donostia.js), ejecuta los cálculos y dibuja
 * cada elemento marcado con data-draw="nombre".
 * API mínima: dash.loader, dash.calc, dash.data, dash.draw, dash.colors, dash.setLink.
 */
(function () {
  'use strict';
  var BUNDLES = [window.HS_DATA_ES, window.HS_DATA_DSS].filter(Boolean);
  var loaders = {}, calcs = {}, cache = {}, draws = {}, mounted = new WeakMap();

  function bundleFor(id) {
    for (var i = 0; i < BUNDLES.length; i++) {
      if (BUNDLES[i].datasets && Object.prototype.hasOwnProperty.call(BUNDLES[i].datasets, id)) return BUNDLES[i];
    }
    return null;
  }

  function data(id) {
    if (cache[id]) return cache[id];
    var out;
    try {
      if (calcs[id]) {
        var c = calcs[id];
        var inputs = c.inputs.map(function (i) { var r = data(i); return r.status === 'ok' ? r.data : []; });
        out = {status: 'ok', data: c.fn.apply(null, inputs)};
      } else {
        var b = bundleFor(id);
        if (!b) return {status: 'missing', data: [], message: 'No hay datos con el nombre ' + id};
        var res = loaders[id] ? loaders[id].fn({answer: b}) : {data: b.datasets[id]};
        var rows = Array.isArray(res) ? res : (res.data || res.rows || []);
        out = {status: 'ok', data: rows, columns: res.columns || (rows[0] ? Object.keys(rows[0]) : []), meta: res.meta};
      }
    } catch (e) {
      console.error('Error al preparar ' + id, e);
      out = {status: 'error', data: [], message: String(e && e.message || e)};
    }
    cache[id] = out;
    return out;
  }

  function isVisible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }

  function runDraw(name, el) {
    var d = draws[name];
    if (!d) return;
    try {
      if (typeof d === 'function') { d(el); return; }
      var m = mounted.get(el);
      if (m === undefined) { m = d.mount ? d.mount(el) : null; mounted.set(el, m); }
      if (d.update) d.update(el, m);
    } catch (e) {
      console.error('Error al dibujar ' + name, e);
    }
  }

  function drawAll(onlyVisible) {
    Object.keys(draws).forEach(function (name) {
      var els = document.querySelectorAll('[data-draw="' + name + '"]');
      for (var i = 0; i < els.length; i++) {
        if (!onlyVisible || isVisible(els[i])) runDraw(name, els[i]);
      }
    });
  }

  var colors = [1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return 'var(--chart-' + i + ')'; });

  window.dash = {
    loader: function (id, o) { loaders[id] = o; },
    calc: function (id, o) { calcs[id] = o; },
    data: data,
    draw: function (name, fn) { if (fn === undefined) { drawAll(true); return; } draws[name] = fn; },
    colors: colors,
    setLink: function (id) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* sin historial */ } },
    onData: function (fn) { try { fn(); } catch (e) { console.error(e); } },
    params: function () { return {}; },
  };

  // Dibujar cuando la página está lista, al cambiar de pestaña y al cambiar el tamaño de la ventana.
  function start() {
    drawAll(false);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.hs-tab')) setTimeout(function () { drawAll(true); }, 0);
    });
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.closest && e.target.closest('.hs-tab')) setTimeout(function () { drawAll(true); }, 0);
    });
    var t = null;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { drawAll(true); }, 150); });
    window.addEventListener('beforeprint', function () { setTimeout(function () { drawAll(false); }, 0); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); });
  else setTimeout(start, 0);
})();
