"""Avisa cuando sale una edición nueva de las fuentes de los datos que se añaden a mano.

Uso:
    python3 actualizar/vigilar.py            # solo dice lo que ve
    python3 actualizar/vigilar.py --avisar   # además abre un aviso (issue) en GitHub por cada novedad

Lee las fuentes de actualizar/vigilancia.json y apunta la última edición vista en datos/vigilancia.json,
para no avisar dos veces de lo mismo. Para --avisar hace falta la orden «gh» con permiso para abrir issues
(en GitHub Actions basta con GH_TOKEN). No descarga ni cambia ningún dato.
"""
import datetime
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import escribir_json, leer_json, ruta  # noqa: E402
from descargar import bajar  # noqa: E402

ESTADO = ruta('datos', 'vigilancia.json')


def existe(url):
    try:
        req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'etxebizitza-web/1.0 (actualizacion de datos)'})
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status == 200
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return False
        raise


def edicion(f):
    """Devuelve (edición, dirección donde verla)."""
    if f['tipo'] == 'enlace':
        html = bajar(f['url']).decode('utf-8', 'replace')
        vistas = re.findall(f['patron'], html)
        if not vistas:
            raise ValueError('la página ya no tiene el enlace que se busca: hay que revisar el patrón')
        return max(vistas), f['url']
    if f['tipo'] == 'direccion':
        base = int(f['edicion_en_la_web'])
        hoy = datetime.date.today().year
        ultima, donde = str(base), None
        for y in range(base + 1, hoy + 1):
            url = f['plantilla'].format(Y=y, yy=str(y)[2:])
            if existe(url):
                ultima, donde = str(y), url
        return ultima, donde or f['plantilla'].format(Y=base, yy=str(base)[2:])
    if f['tipo'] == 'ckan':
        # El portal regenera los archivos cada día: se mira el último año que contiene el primer CSV
        r = json.loads(bajar(f['url']))['result']
        csv_url = next(x['url'] for x in r['resources'] if (x.get('format') or '').upper() == 'CSV')
        time.sleep(10)  # el portal limita las peticiones seguidas
        texto = bajar(csv_url).decode('utf-8', 'replace')
        anios = re.findall(r'(?m)^"?(20\d\d)\b', texto)
        if not anios:
            raise ValueError('el CSV ya no empieza por el año: hay que revisarlo')
        return max(anios), csv_url
    raise ValueError('tipo desconocido: ' + f['tipo'])


def aviso_abierto(titulo):
    out = subprocess.run(['gh', 'issue', 'list', '--state', 'all', '--search', titulo + ' in:title', '--json', 'title'],
                         capture_output=True, text=True, check=True).stdout
    return any(i['title'] == titulo for i in json.loads(out or '[]'))


def avisar(f, ed, donde):
    titulo = f'Datos nuevos: {f["nombre"]} ({ed})'
    if aviso_abierto(titulo):
        return False
    cuerpo = '\n'.join([
        f'Ha salido una edición nueva: **{ed}** (la web tiene {f["edicion_en_la_web"] or "una anterior"}).',
        '',
        f'- Dónde: {donde}',
        f'- Tablas afectadas: {", ".join("`" + t + "`" for t in f["tablas"])}',
        f'- Qué hay que hacer: {f["que_hacer"]}',
        '',
        f'Para actualizarlo, pide a Claude: «actualiza con la edición {ed} de {f["nombre"]}». '
        f'Después hay que poner `"edicion_en_la_web": "{ed}"` en `actualizar/vigilancia.json` y cerrar este aviso.',
        '',
        'Aviso abierto automáticamente por `actualizar/vigilar.py`.',
    ])
    subprocess.run(['gh', 'issue', 'create', '--title', titulo, '--body', cuerpo], check=True)
    return True


def main():
    con_avisos = '--avisar' in sys.argv
    conf = leer_json(ruta('actualizar', 'vigilancia.json'))
    estado = leer_json(ESTADO) if os.path.exists(ESTADO) else {}
    hoy = datetime.date.today().isoformat()
    fallos = 0
    for f in conf['fuentes']:
        try:
            ed, donde = edicion(f)
        except Exception as e:  # noqa: BLE001
            fallos += 1
            print(f'  ✗ {f["nombre"]}: {e}')
            continue
        e = estado.setdefault(f['id'], {})
        base = e.get('vista') or f['edicion_en_la_web']
        e['comprobado'] = hoy
        if base is None:
            e['vista'] = ed
            print(f'  · {f["nombre"]}: {ed} (primera comprobación, se apunta)')
        elif ed != base:
            print(f'  ★ {f["nombre"]}: edición nueva {ed} (antes {base})')
            if con_avisos:
                abierto = avisar(f, ed, donde)
                print('    aviso abierto en GitHub' if abierto else '    ya había un aviso')
                e['vista'] = ed
        else:
            print(f'  ✓ {f["nombre"]}: sin novedades ({ed})')
    escribir_json(ESTADO, estado)
    return 1 if fallos else 0


if __name__ == '__main__':
    sys.exit(main())
