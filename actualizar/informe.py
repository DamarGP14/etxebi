"""Genera el informe completo en PDF, en castellano y en euskera, a partir de la propia web.

Uso (desde la carpeta de la web):
    python3 actualizar/informe.py           los dos idiomas
    python3 actualizar/informe.py es        solo castellano
    python3 actualizar/informe.py eu        solo euskera

Necesita Playwright con Chromium (pip install playwright pypdf && python3 -m playwright install chromium).
Abre index.html en un navegador sin ventana, deja que dibuje cifras y gráficos, monta el documento con
actualizar/informe.js y lo imprime dos veces: la primera para saber en qué página cae cada apartado
y la segunda con el índice y las referencias de página ya puestos.

En euskera, las frases de la web se traducen con actualizar/eu.json. Si la web cambia y falta alguna
traducción, la frase sale en castellano y se apunta en actualizar/eu_faltan.json para traducirla.
"""
import io
import json
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import AQUI, catalogo, escribir_json, leer_json, ruta  # noqa: E402

SALIDA = {'es': 'informe_es.pdf', 'eu': 'txostena_eu.pdf'}
PIE = {'es': 'Etxebizitzaren auzia · Informe completo', 'eu': 'Etxebizitzaren auzia · Txosten osoa'}


def _llano(s):
    s = unicodedata.normalize('NFD', s.lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn')


def _rangos(nums):
    nums = sorted(set(nums))
    out, i = [], 0
    while i < len(nums):
        j = i
        while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
            j += 1
        out.append(str(nums[i]) if j == i else f'{nums[i]}–{nums[j]}')
        i = j + 1
    return ', '.join(out)


def _paginas(pdf_bytes, marcas, terminos, lang):
    from pypdf import PdfReader
    textos = [(p.extract_text() or '') for p in PdfReader(io.BytesIO(pdf_bytes)).pages]
    planos = [re.sub(r'\s+', '', t) for t in textos]
    pag = {}
    for m in marcas:
        for i, t in enumerate(planos):
            if m['marca'] in t:
                pag[m['key']] = i + 1
                break
    # páginas donde buscar los términos: desde «Cifras clave» hasta antes del índice temático
    ini, fin = pag.get('cifras', 1), pag.get('parte-tematico', len(textos) + 1)
    llanos = [_llano(t) for t in textos]
    term = {}
    for te in terminos:
        pal = [_llano(x.strip()) for x in te.get('buscar', {}).get(lang, [te[lang]])]
        hits = [i + 1 for i in range(ini - 1, fin - 1) if any(re.search(r'(?<![a-z])' + re.escape(p), llanos[i]) for p in pal)]
        if len(hits) > 12:  # demasiadas: quedarse con las primeras y avisar
            hits = hits[:12]
        term[te['es']] = _rangos(hits) if hits else '—'
    pag['terminos'] = term
    return pag, len(textos)


def _marcadores(pdf_bytes, marcas, pag, titulo):
    """Índice lateral del PDF (marcadores) a partir de los títulos y sus páginas.
    Se hace aquí porque el de Chromium exige un PDF etiquetado, que pesa cinco veces más."""
    from pypdf import PdfReader, PdfWriter
    w = PdfWriter(clone_from=PdfReader(io.BytesIO(pdf_bytes)))
    padres = {}
    for m in marcas:
        if m['key'] not in pag or not m.get('texto') or m.get('nivel', 9) > 3:
            continue
        padre = next((padres[n] for n in range(m['nivel'] - 1, 0, -1) if n in padres), None)
        padres[m['nivel']] = w.add_outline_item(title=m['texto'], page_number=pag[m['key']] - 1, parent=padre)
        for n in list(padres):
            if n > m['nivel']:
                del padres[n]
    w.add_metadata({'/Title': titulo})
    w.page_mode = '/UseOutlines'
    out = io.BytesIO()
    w.write(out)
    return out.getvalue()


def generar(lang, carpeta=None):
    from playwright.sync_api import sync_playwright
    textos = leer_json(os.path.join(AQUI, 'textos.json'))
    eu = leer_json(os.path.join(AQUI, 'eu.json')) if lang == 'eu' else {}
    eu = {k: v for k, v in eu.items() if not k.startswith('_')}
    estado = leer_json(ruta('datos', 'estado.json'))
    cfg = {'lang': lang, 'eu': eu, 'textos': textos, 'catalogo': catalogo(), 'estado': estado, 'paginas': {}}
    with open(os.path.join(AQUI, 'informe.js'), encoding='utf-8') as f:
        js = f.read()
    with open(os.path.join(AQUI, 'informe.css'), encoding='utf-8') as f:
        css = f.read()
    pie = ('<div style="width:100%;font-family:Inter,sans-serif;font-size:7.5px;color:#5b6488;padding:0 14mm;display:flex;justify-content:space-between">'
           f'<span>{PIE[lang]}</span><span class="pageNumber"></span></div>')
    url = 'file://' + ruta('index.html')

    def imprimir(pg, paginas):
        pg.goto(url)
        pg.wait_for_function('window.dash && document.querySelector("#espana .hs-lede b").textContent !== "—"', timeout=30000)
        pg.wait_for_timeout(800)
        # las fuentes de la web son variables y Chromium las mete en el PDF como Type 3 (pesan
        # mucho): se cambian por versiones fijas, regular y negrita, de las mismas fuentes
        pg.evaluate('''async (base) => {
          for (const sh of document.styleSheets) {
            let rs; try { rs = sh.cssRules; } catch (e) { continue; }
            for (let i = rs.length - 1; i >= 0; i--) if (rs[i] instanceof CSSFontFaceRule) sh.deleteRule(i);
          }
          const caras = [['Inter', 'Inter-Regular', '400'], ['Inter', 'Inter-Bold', '700'],
                         ['Source Serif 4', 'SourceSerif4-Regular', '400'], ['Source Serif 4', 'SourceSerif4-Bold', '700']];
          for (const [fam, archivo, peso] of caras) {
            const f = new FontFace(fam, 'url(' + base + archivo + '.ttf)', {weight: peso});
            document.fonts.add(await f.load());
          }
        }''', 'file://' + os.path.join(AQUI, 'fuentes') + '/')
        pg.add_script_tag(content=js)
        cfg['paginas'] = paginas
        res = pg.evaluate('cfg => window.__informe(cfg)', cfg)
        pg.add_style_tag(content=css)
        pg.wait_for_timeout(500)
        pdf = pg.pdf(format='A4', print_background=True, display_header_footer=True, header_template='<span></span>', footer_template=pie,
                     margin={'top': '15mm', 'bottom': '16mm', 'left': '14mm', 'right': '14mm'}, tagged=False)
        return res, pdf

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 1000, 'height': 1400})
        pg.emulate_media(color_scheme='light')
        errores = []
        pg.on('pageerror', lambda e: errores.append(str(e)))
        res, pdf = imprimir(pg, {})
        pag, n = _paginas(pdf, res['marcas'], textos['terminos'], lang)
        for _ in range(2):  # repetir hasta que las páginas no cambien
            res, pdf = imprimir(pg, pag)
            pag2, n = _paginas(pdf, res['marcas'], textos['terminos'], lang)
            if {k: v for k, v in pag2.items() if k != 'terminos'} == {k: v for k, v in pag.items() if k != 'terminos'}:
                break
            pag = pag2
        b.close()
    if errores:
        raise RuntimeError('Error en la página: ' + '; '.join(errores))
    sin = [m['key'] for m in res['marcas'] if m['key'] not in pag]
    carpeta = carpeta or ruta('datos', 'descargas')
    os.makedirs(carpeta, exist_ok=True)
    salida = os.path.join(carpeta, SALIDA[lang])
    with open(salida, 'wb') as f:
        f.write(_marcadores(pdf, res['marcas'], pag, textos['etiquetas']['titulo_doc'][lang]))
    if lang == 'eu':
        escribir_json(os.path.join(AQUI, 'eu_faltan.json'), {'_nota': 'Frases de la web sin traducir en eu.json (salen en castellano en el PDF).', 'faltan': sorted(res['faltan'])})
    print(f'  {SALIDA[lang]}: {n} páginas' + (f', {len(res["faltan"])} frases sin traducir' if lang == 'eu' else '') + (f', {len(sin)} apartados sin página' if sin else ''))
    return salida


if __name__ == '__main__':
    for lengua in (sys.argv[1:] or ['es', 'eu']):
        generar(lengua)
