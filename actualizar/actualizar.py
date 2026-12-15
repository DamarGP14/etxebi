"""Actualiza los datos de la web desde las fuentes primarias y regenera las descargas y los PDF.

Uso (desde la carpeta de la web):
    python3 actualizar/actualizar.py            descarga, actualiza los datos, las descargas y los PDF
    python3 actualizar/actualizar.py --sin-pdf  igual, sin generar los PDF
    python3 actualizar/actualizar.py --todo     rehace el Excel, los CSV y los PDF aunque no haya datos nuevos

Lo ejecuta GitHub una vez al mes y cuando se pulsa «Run workflow» (ver .github/workflows/actualizar.yml),
pero también funciona en cualquier ordenador con Python 3.10 o posterior.

Qué hace:
  1. Descarga las tablas con API pública (INE, Eurostat, OCDE): actualizar/descargar.py.
  2. Las transforma igual que la primera vez: actualizar/transformar.py.
  3. Comprueba cada tabla nueva (que no pierda filas ni columnas). Si algo falla, conserva la anterior
     y lo apunta en datos/estado.json, apartado «errores».
  4. Guarda datos/espana.json y .js, datos/donostia.json y .js y datos/hoteles_precio.js.
  5. Regenera datos/estado.json, el Excel, el ZIP de CSV (exportar.py) y los dos PDF (informe.py).

Las cifras que vienen de informes en PDF o de noticias no se actualizan solas: están marcadas
como «manual» en la pestaña «Datos y descargas».
"""
import datetime
import json
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import descargar  # noqa: E402
import transformar  # noqa: E402
from comun import escribir_json, leer_json, ruta  # noqa: E402

ARCHIVOS = {'estado': 'espana', 'gipuzkoa': 'espana', 'donostia': 'donostia', 'turismo': 'donostia', 'hego': 'espana', 'alquiler_dss': 'donostia', 'alquiler_heh': 'espana', 'compraventas': 'donostia', 'renta': 'donostia', 'donostia_abiertos': 'donostia', 'pisos_turisticos': 'donostia', 'viviendas_barrio': 'donostia'}
VARIABLE = {'espana': 'HS_DATA_ES', 'donostia': 'HS_DATA_DSS'}


def comprobar(nombre, nuevas, viejas):
    """Devuelve un texto con el problema, o None si la tabla nueva es aceptable."""
    if not nuevas:
        return 'la tabla nueva está vacía'
    if viejas and len(nuevas) < 0.8 * len(viejas):
        return f'tiene {len(nuevas)} filas y antes tenía {len(viejas)}'
    if viejas:
        antes = set().union(*(r.keys() for r in viejas))
        ahora = set().union(*(r.keys() for r in nuevas))
        if antes - ahora:
            return 'faltan columnas: ' + ', '.join(sorted(antes - ahora))
    return None


def guardar_bundle(nombre, bundle):
    escribir_json(ruta('datos', nombre + '.json'), bundle, compacto=True)
    with open(ruta('datos', nombre + '.js'), 'w', encoding='utf-8') as f:
        f.write(f'window.{VARIABLE[nombre]} = ')
        json.dump(bundle, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')


def main():
    hoy = datetime.date.today().isoformat()
    con_pdf = '--sin-pdf' not in sys.argv
    tmp = tempfile.mkdtemp(prefix='etxebizitza-')
    print('1. Descargando de las fuentes primarias…')
    bajadas = descargar.descargar(tmp)
    c = transformar.Crudo(tmp)

    bundles = {n: leer_json(ruta('datos', n + '.json')) for n in ('espana', 'donostia')}
    c.previo = bundles  # algunas tablas se calculan con otras ya guardadas (mapa de barrios, padrón…)
    estado_p = ruta('datos', 'estado.json')
    estado = leer_json(estado_p) if os.path.exists(estado_p) else {'tablas': {}}
    errores, cambiadas, iguales = [], [], []

    print('2. Transformando y comprobando…')
    for paso, funcion in transformar.PASOS:
        try:
            nuevas = funcion(c)
        except Exception as e:  # noqa: BLE001
            errores.append(f'{paso}: {type(e).__name__}: {e}')
            print(f'  ✗ {paso}: {e}')
            continue
        destino = bundles[ARCHIVOS[paso]]['datasets']
        for tabla, filas in nuevas.items():
            problema = comprobar(tabla, filas, destino.get(tabla))
            if problema:
                errores.append(f'{tabla}: {problema}; se conserva la versión anterior')
                print(f'  ✗ {tabla}: {problema}')
                continue
            if filas == destino.get(tabla):
                iguales.append(tabla)
            else:
                cambiadas.append(tabla)
                destino[tabla] = filas
            t = estado['tablas'].setdefault(tabla, {})
            t['descargado'] = hoy
            t['comprobado'] = hoy

    try:
        precio = transformar.hoteles_precio(c, hoy)
        if not precio['anual']:
            raise ValueError('sin años completos')
        try:
            with open(ruta('datos', 'hoteles_precio.js'), encoding='utf-8') as f:
                previo = json.loads(f.read().split('=', 1)[1].strip().rstrip(';'))
        except (OSError, ValueError, IndexError):
            previo = {}
        nuevo = any(precio.get(k) != previo.get(k) for k in ('anual', 'mensual'))
        if nuevo:
            with open(ruta('datos', 'hoteles_precio.js'), 'w', encoding='utf-8') as f:
                f.write('window.HS_HOTELES_PRECIO = ' + json.dumps(precio, ensure_ascii=False) + ';\n')
        for k in ('hoteles_precio_anual', 'hoteles_precio_mensual'):
            estado['tablas'].setdefault(k, {}).update({'comprobado': hoy, **({'descargado': hoy} if nuevo else {})})
        (cambiadas if nuevo else iguales).append('hoteles_precio')
    except Exception as e:  # noqa: BLE001
        errores.append(f'hoteles_precio: {e}')

    for nombre, b in bundles.items():
        for m in b.get('meta', []):
            if m.get('label') == 'Origen' and 'Actualizado' not in m['value']:
                m['value'] += ' Actualizado automáticamente desde las mismas API (ver actualizar/ en el repositorio).'
        guardar_bundle(nombre, b)

    estado['ultima_comprobacion'] = hoy
    if cambiadas:
        estado['ultima_actualizacion'] = hoy
    estado['errores'] = errores + [f'descarga de {v["descripcion"]}: {v["error"]}' for v in bajadas.values() if not v['ok']]
    escribir_json(estado_p, estado)

    print(f'   {len(cambiadas)} tablas con datos nuevos, {len(iguales)} sin cambios, {len(errores)} problemas')
    print('3. Regenerando las descargas…')
    import exportar
    # el Excel, los CSV y los PDF solo se rehacen si hay datos nuevos (o si faltan), para no
    # llenar el repositorio con copias iguales cada mes; la fecha de comprobación sí se guarda
    faltan = [x for x in ('datos.xlsx', 'datos_csv.zip', 'informe_es.pdf', 'txostena_eu.pdf')
              if not os.path.exists(ruta('datos', 'descargas', x))]
    rehacer = bool(cambiadas or faltan or '--todo' in sys.argv)
    exportar.main(archivos=rehacer)
    if con_pdf and rehacer:
        print('4. Generando los PDF…')
        import informe
        for lengua in ('es', 'eu'):
            informe.generar(lengua)
    shutil.rmtree(tmp, ignore_errors=True)
    if estado['errores']:
        print('Problemas:\n  ' + '\n  '.join(estado['errores']))


if __name__ == '__main__':
    main()
