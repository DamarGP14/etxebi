"""Utilidades compartidas por los programas de actualizar/: rutas, lectura de los datos y del catálogo."""
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATOS = os.path.join(RAIZ, 'datos')
AQUI = os.path.join(RAIZ, 'actualizar')


def ruta(*p):
    return os.path.join(RAIZ, *p)


def leer_json(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def escribir_json(p, obj, compacto=False):
    with open(p, 'w', encoding='utf-8') as f:
        if compacto:
            json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
        else:
            json.dump(obj, f, ensure_ascii=False, indent=2)
            f.write('\n')


def _json_de_js(texto):
    """Extrae el primer objeto o lista JSON de un archivo .js del tipo «window.X = {...};»."""
    i = min([k for k in (texto.find('= {'), texto.find('= [')) if k >= 0])
    dec = json.JSONDecoder()
    obj, _ = dec.raw_decode(texto[i + 2:])
    return obj


def catalogo():
    return leer_json(os.path.join(AQUI, 'catalogo.json'))


def conjuntos():
    """Todas las tablas de la web: {id: [filas]}, en el orden del catálogo."""
    d = {}
    d.update(leer_json(ruta('datos', 'espana.json'))['datasets'])
    d.update(leer_json(ruta('datos', 'donostia.json'))['datasets'])
    with open(ruta('datos', 'hoteles.js'), encoding='utf-8') as f:
        d['dss_hoteles_geo'] = _json_de_js(f.read())
    with open(ruta('datos', 'hoteles_precio.js'), encoding='utf-8') as f:
        p = _json_de_js(f.read())
    d['hoteles_precio_anual'] = p['anual']
    d['hoteles_precio_mensual'] = p['mensual']
    cat = catalogo()
    orden = [k for k in cat['conjuntos'] if k in d]
    return {k: d[k] for k in orden}


def columnas(filas, excluir=('path',)):
    cols = []
    for r in filas:
        for c in r:
            if c not in cols and c not in excluir:
                cols.append(c)
    return cols


def ultimo_periodo(filas):
    """El periodo más reciente de una tabla (año, trimestre, mes…), como texto."""
    mejor = None
    for r in filas:
        for k in ('quarter', 'period', 'date', 'year', 'as_of'):
            v = r.get(k)
            if v in (None, ''):
                continue
            v = str(v)
            m = re.match(r'^(\d)T (\d{4})$', v)
            if m:
                v = f'{m.group(2)}-T{m.group(1)}'
            if k == 'year' and 'month' in r and r['month']:
                v = f"{v}-{int(r['month']):02d}"
            if re.match(r'^\d{4}', v) and (mejor is None or v > mejor):
                mejor = v
            break
    return mejor
