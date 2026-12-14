"""Prepara las descargas de la pestaña «Datos y descargas» a partir de los datos de la web.

Uso (desde la carpeta de la web):
    python3 actualizar/exportar.py

Escribe:
    datos/descargas/datos.xlsx      una hoja por tabla, con nombres de columna comprensibles
    datos/descargas/datos_csv.zip   un CSV por tabla (UTF-8, coma y punto decimal) y un LEEME.txt
    datos/estado.json               última actualización y último periodo de cada tabla
    datos/estado.js                 lo mismo, para que la web lo lea sin servidor
"""
import csv
import datetime
import io
import os
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import catalogo, columnas, conjuntos, escribir_json, leer_json, ruta, ultimo_periodo  # noqa: E402

# Fecha de la descarga original de cada archivo de datos, si estado.json no tiene otra
DESCARGA_INICIAL = {'hoteles': '2026-12-10', 'hoteles_precio': '2026-12-10', 'otros': '2026-11-21'}


def valor_legible(v, cat):
    if v is None:
        return ''
    if isinstance(v, bool):
        return 'Sí' if v else 'No'
    return cat['valores'].get(str(v), v) if isinstance(v, str) else v


def estado_previo():
    p = ruta('datos', 'estado.json')
    return leer_json(p) if os.path.exists(p) else {'tablas': {}}


def _archivos(cat, datos):
    # 1. CSV en un ZIP, con un LEEME que explica cada tabla y columna
    leeme = ['Datos de la web «Etxebizitzaren auzia»', '=' * 40, '',
             'Un archivo CSV por tabla (UTF-8, separador coma, punto decimal).',
             'Debajo, qué contiene cada tabla, de dónde sale y qué significa cada columna.', '']
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        for k, filas in datos.items():
            if k in cat['no_tabular']:
                continue
            info = cat['conjuntos'][k]
            cols = columnas(filas)
            s = io.StringIO()
            w = csv.writer(s)
            w.writerow(cols)
            for r in filas:
                w.writerow(['' if r.get(c) is None else r.get(c) for c in cols])
            z.writestr(f'{k}.csv', '﻿' + s.getvalue())
            leeme += [f'{k}.csv — {info["titulo"]}', f'  {info["descripcion"]}',
                      f'  Fuente: {info["fuente"]}' + (f' ({info["url"]})' if info['url'] else ''),
                      '  Columnas:'] + [f'    {c}: {cat["columnas"].get(c, c)}' for c in cols] + ['']
        z.writestr('LEEME.txt', '\n'.join(leeme))
    with open(ruta('datos', 'descargas', 'datos_csv.zip'), 'wb') as f:
        f.write(buf.getvalue())

    # 2. Excel: hoja «Índice» y una hoja por tabla
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter
    except ImportError:
        print('Falta openpyxl: no se genera el Excel (pip install openpyxl)')
        Workbook = None
    if Workbook:
        wb = Workbook()
        ind = wb.active
        ind.title = 'Índice'
        ind.append(['Hoja', 'Qué contiene', 'Grupo', 'Fuente', 'Enlace', 'Filas', 'Último periodo'])
        for c in ind[1]:
            c.font = Font(bold=True, color='FFFFFF')
            c.fill = PatternFill('solid', fgColor='1C2A55')
        bold = Font(bold=True)
        n = 0
        for k, filas in datos.items():
            if k in cat['no_tabular']:
                continue
            n += 1
            info = cat['conjuntos'][k]
            hoja = f'{n:02d} ' + info['titulo'][:27].rstrip()
            for ch in '[]:*?/\\':
                hoja = hoja.replace(ch, ' ')
            ws = wb.create_sheet(hoja)
            cols = columnas(filas)
            ws.append([info['titulo']])
            ws['A1'].font = Font(bold=True, size=13)
            ws.append([info['descripcion']])
            ws.append(['Fuente: ' + info['fuente'] + (' · ' + info['url'] if info['url'] else '')])
            ws.append([])
            ws.append([cat['columnas'].get(c, c) for c in cols])
            for c in ws[5]:
                c.font = bold
                c.fill = PatternFill('solid', fgColor='F3E2B3')
                c.alignment = Alignment(wrap_text=True, vertical='top')
            for r in filas:
                ws.append([valor_legible(r.get(c), cat) for c in cols])
            for i, c in enumerate(cols, 1):
                larg = max([len(str(cat['columnas'].get(c, c)))] + [len(str(r.get(c) or '')) for r in filas[:300]])
                ws.column_dimensions[get_column_letter(i)].width = min(60, max(10, larg * 0.9 + 2))
            ws.freeze_panes = 'A6'
            ind.append([hoja, info['titulo'], cat['grupos'][info['grupo']], info['fuente'], info['url'], len(filas), info.get('periodo') or ultimo_periodo(filas) or ''])
            ind.cell(ind.max_row, 1).hyperlink = f"#'{hoja}'!A1"
            ind.cell(ind.max_row, 1).font = Font(color='1F4E9E', underline='single')
        for col, wdt in zip('ABCDEFG', (34, 60, 24, 50, 40, 8, 14)):
            ind.column_dimensions[col].width = wdt
        ind.freeze_panes = 'A2'
        wb.save(ruta('datos', 'descargas', 'datos.xlsx'))


def main(archivos=True):
    """archivos=False: solo datos/estado.json y .js (sin rehacer el Excel ni los CSV)."""
    cat = catalogo()
    datos = conjuntos()
    previo = estado_previo()
    os.makedirs(ruta('datos', 'descargas'), exist_ok=True)

    if archivos:
        _archivos(cat, datos)

    # 3. Estado de cada tabla: fuente, si se actualiza sola, último periodo y fecha de descarga
    hoy = datetime.date.today().isoformat()
    tablas = {}
    for k, filas in datos.items():
        if k in cat['no_tabular']:
            continue
        info = cat['conjuntos'][k]
        prev = previo['tablas'].get(k, {})
        base = 'hoteles' if k == 'dss_hoteles_geo' else 'hoteles_precio' if k.startswith('hoteles_precio') else 'otros'
        tablas[k] = {
            'titulo': info['titulo'], 'grupo': info['grupo'], 'fuente': info['fuente'], 'url': info['url'],
            'actualizacion': info['actualizacion'], 'frecuencia': info['frecuencia'], 'filas': len(filas),
            'ultimo_periodo': info.get('periodo') or ultimo_periodo(filas),
            'descargado': prev.get('descargado') or DESCARGA_INICIAL[base],
            'comprobado': prev.get('comprobado') or prev.get('descargado') or DESCARGA_INICIAL[base],
        }
    estado = {'generado': previo.get('generado') or hoy, 'ultima_actualizacion': previo.get('ultima_actualizacion') or max(t['descargado'] for t in tablas.values()),
              'tablas': tablas}
    for extra in ('ultima_comprobacion', 'errores'):
        if extra in previo:
            estado[extra] = previo[extra]
    escribir_json(ruta('datos', 'estado.json'), estado)
    with open(ruta('datos', 'estado.js'), 'w', encoding='utf-8') as f:
        f.write('/* Generado por actualizar/exportar.py: no editar a mano. */\nwindow.HS_ESTADO = ')
        f.write(__import__('json').dumps(estado, ensure_ascii=False, separators=(',', ':')))
        f.write(';\n')
    print('Descargas y estado listos:', len(tablas), 'tablas')


if __name__ == '__main__':
    main()
