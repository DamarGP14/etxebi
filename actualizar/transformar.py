"""Convierte las descargas de descargar.py en las tablas que usa la web.

Es la misma lógica con la que se prepararon los datos la primera vez (el código original
está guardado en el apartado «meta» de datos/espana.json y datos/donostia.json).
Cada función devuelve {nombre_de_tabla: [filas]}; si una fuente falta o cambia de formato,
esa función lanza una excepción y actualizar.py conserva la tabla anterior.
"""
import csv
import datetime
import json
import os
import statistics
from collections import defaultdict

GEO = {'ES': 'Spain', 'EU27_2020': 'EU-27', 'DE': 'Germany', 'FR': 'France', 'IT': 'Italy',
       'NL': 'Netherlands', 'PT': 'Portugal', 'SE': 'Sweden'}
REGIONS = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria',
           'Castilla y León', 'Castilla - La Mancha', 'Cataluña', 'Comunitat Valenciana', 'Extremadura',
           'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de',
           'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla']


class Crudo:
    def __init__(self, carpeta):
        self.carpeta = carpeta

    def json(self, nombre):
        with open(os.path.join(self.carpeta, nombre), encoding='utf-8') as f:
            return json.load(f)

    def ruta(self, nombre):
        return os.path.join(self.carpeta, nombre)


def eurostat(d):
    ids, size = d['id'], d['size']
    labs = [{v: k for k, v in d['dimension'][i]['category']['index'].items()} for i in ids]
    rows = []
    for k, v in d['value'].items():
        k = int(k)
        idx = []
        for s in reversed(size):
            idx.append(k % s)
            k //= s
        idx = idx[::-1]
        rows.append({ids[j]: labs[j][idx[j]] for j in range(len(ids))} | {'value': v})
    return rows


def fecha(p):
    f = p['Fecha']
    return datetime.datetime.fromisoformat(f[:10]) if isinstance(f, str) else datetime.datetime.utcfromtimestamp(f / 1000 + 7200)


def trimestre(p):
    if p.get('T3_Periodo') and p['T3_Periodo'].startswith('T'):
        return int(p['T3_Periodo'][1])
    return (fecha(p).month - 1) // 3 + 1


def girar(nombre):
    """«Madrid, Comunidad de» -> «Comunidad de Madrid»."""
    r = nombre.split(', ')
    return (r[1] + ' ' + r[0]) if len(r) == 2 else nombre


def entero(v):
    return None if v is None else int(round(v))


# ---------------------------------------------------------------- Estado español
def estado(c):
    D = {}
    series = {s['Nombre'].strip(): s for s in c.json('ipv2.json')}

    def qs(name):
        return {(p['Anyo'], trimestre(p)): p['Valor'] for p in series[name]['Data'] if p['Valor'] is not None}
    gen, new, sec = qs('Nacional. General. Índice.'), qs('Nacional. Vivienda nueva. Índice.'), qs('Nacional. Vivienda segunda mano. Índice.')
    yoy = qs('Nacional. General. Variación anual.')
    D['ine_house_prices'] = [{'quarter': f'{y}-Q{q}', 'date': f'{y}-{(q - 1) * 3 + 2:02d}-15', 'general': gen[(y, q)],
                              'new_build': new.get((y, q)), 'second_hand': sec.get((y, q)), 'yoy_pct': yoy.get((y, q))}
                             for (y, q) in sorted(gen) if y >= 2007]
    last = max(gen)
    rows = []
    for name, s in series.items():
        parts = name.split('. ')
        if len(parts) < 3 or parts[1] != 'General' or parts[2] != 'Índice.' or parts[0] == 'Nacional':
            continue
        idx = qs(name)
        yy = qs(f'{parts[0]}. General. Variación anual.')
        rows.append({'region': girar(parts[0]), 'quarter': f'{last[0]}-Q{last[1]}', 'yoy_pct': yy[last],
                     'change_since_2019_pct': round((idx[last] / idx[(2019, last[1])] - 1) * 100, 1)})
    D['ine_prices_by_region'] = rows

    by = defaultdict(dict)
    for s in c.json('ipva.json'):
        p = s['Nombre'].strip().split('. ')
        if p[1] != 'Total':
            continue
        for d in s['Data']:
            by[(p[0], d['Anyo'])][p[2].rstrip('.')] = d['Valor']
    D['ine_rent_index_by_region'] = [{'region': 'Spain' if reg == 'Total Nacional' else girar(reg), 'year': y,
                                      'index_2015_100': v.get('Índice'), 'yoy_pct': v.get('Variación anual')}
                                     for (reg, y), v in sorted(by.items())]

    counts, pct = {}, {}
    for s in c.json('vt_n.json'):
        p = s['Nombre'].strip().split('. ')
        if p[1] == 'Viviendas turísticas':
            counts[p[0]] = {fecha(d).strftime('%Y-%m'): d['Valor'] for d in s['Data'] if d['Valor'] is not None}
    for s in c.json('vt_pct.json'):
        p = s['Nombre'].strip().split('. ')
        pct[p[0]] = {fecha(d).strftime('%Y-%m'): d['Valor'] for d in s['Data'] if d['Valor'] is not None}
    lastp = max(counts['Total Nacional'])
    D['ine_tourist_dwellings_by_region'] = [{'region': girar(reg), 'period': lastp, 'tourist_dwellings': int(counts[reg][lastp]),
                                             'pct_of_dwellings': pct[reg][lastp]} for reg in REGIONS if reg in counts]
    D['ine_tourist_dwellings_spain'] = [{'period': k, 'tourist_dwellings': int(v), 'pct_of_dwellings': pct['Total Nacional'].get(k)}
                                        for k, v in sorted(counts['Total Nacional'].items())]
    prov = []
    for name, d in pct.items():
        if name in REGIONS or name == 'Total Nacional':
            continue
        prov.append({'province': girar(name), 'period': lastp, 'tourist_dwellings': int(counts.get(name, {}).get(lastp, 0)),
                     'pct_of_dwellings': d.get(lastp)})
    prov.sort(key=lambda r: -(r['pct_of_dwellings'] or 0))
    D['ine_tourist_dwellings_top_provinces'] = prov[:12]

    tot = defaultdict(lambda: defaultdict(float))
    months = defaultdict(set)
    for s in c.json('cv.json'):
        p = s['Nombre'].strip().split('. ')
        if p[0] != 'Total Nacional' or 'Número' not in s['Nombre']:
            continue
        for d in s['Data']:
            if d['Valor'] is None:
                continue
            tot[d['Anyo']][p[1]] += d['Valor']
            months[d['Anyo']].add(fecha(d).month)
    D['ine_home_sales_annual'] = [{'year': y, 'total': int(v['General']), 'new_build': int(v['Vivienda nueva']),
                                   'second_hand': int(v['Vivienda segunda mano']), 'protected': int(v['Vivienda protegida'])}
                                  for y, v in sorted(tot.items()) if len(months[y]) == 12 and y >= 2007]

    acc = defaultdict(lambda: defaultdict(list))
    for s in c.json('cv_tit.json'):
        p = s['Nombre'].strip().split('. ')
        for d in s['Data']:
            if d['Valor'] is not None:
                acc[d['Anyo']][(p[1], p[2])].append(d['Valor'])
    rows = []
    for y, v in sorted(acc.items()):
        if min(len(x) for x in v.values()) < 12:
            continue
        avg = {k: sum(x) / len(x) for k, x in v.items()}
        rows.append({'year': y, 'company_buyer_pct': round(avg[('Persona física', 'Persona jurídica')] + avg[('Persona jurídica', 'Persona jurídica')], 1),
                     'company_seller_pct': round(avg[('Persona jurídica', 'Persona física')] + avg[('Persona jurídica', 'Persona jurídica')], 1)})
    D['ine_company_buyers'] = rows

    names = {'HPI': 'nominal_price_index', 'RHP': 'real_price_index', 'RPI': 'rent_index',
             'HPI_YDH': 'price_to_income', 'HPI_RPI': 'price_to_rent'}
    cn = {'ESP': 'Spain', 'DEU': 'Germany', 'FRA': 'France', 'ITA': 'Italy', 'PRT': 'Portugal', 'NLD': 'Netherlands'}
    acc = defaultdict(dict)
    with open(c.ruta('oecd.csv'), encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            if r['MEASURE'] in names and r['OBS_VALUE'] and r['REF_AREA'] in cn and len(r['TIME_PERIOD']) == 4 and int(r['TIME_PERIOD']) >= 1995:
                acc[(cn[r['REF_AREA']], int(r['TIME_PERIOD']))][names[r['MEASURE']]] = round(float(r['OBS_VALUE']), 1)
    D['oecd_house_price_ratios'] = [{'country': k[0], 'year': k[1]} | {n: v.get(n) for n in names.values()} for k, v in sorted(acc.items())]

    es = lambda n: eurostat(c.json(n))  # noqa: E731
    rows = [{'country': GEO[r['geo']], 'year': int(r['time']), 'tenure': r['tenure'], 'overburden_pct': r['value']}
            for r in es('es_overburden.json') if int(r['time']) >= 2008 and r['geo'] in GEO]
    D['eurostat_overburden_by_tenure'] = sorted(rows, key=lambda r: (r['country'], r['tenure'], r['year']))
    latest = defaultdict(dict)
    for r in es('es_tenure.json'):
        latest[(r['geo'], int(r['time']))][r['tenure']] = r['value']
    rows = []
    for g in GEO:
        ys = [y for (gg, y) in latest if gg == g and 'OWN' in latest[(gg, y)]]
        if ys:
            v = latest[(g, max(ys))]
            rows.append({'country': GEO[g], 'year': max(ys), 'owner_pct': v['OWN'], 'renter_market_pct': v['RENT_MKT'],
                         'renter_reduced_or_free_pct': v['RENT_FR']})
    D['eurostat_tenure'] = rows
    rows = [{'country': GEO[r['geo']], 'year': int(r['time']), 'age': r['value']} for r in es('es_leavehome.json') if int(r['time']) >= 2005]
    D['eurostat_age_leaving_home'] = sorted(rows, key=lambda r: (r['country'], r['year']))
    dw = defaultdict(dict)
    for r in es('es_dwelltype.json'):
        dw[(r['geo'], int(r['time']))][r['building']] = r['value']
    rows = []
    for g in GEO:
        ys = [y for (gg, y) in dw if gg == g and 'FLAT' in dw[(gg, y)]]
        if ys:
            v = dw[(g, max(ys))]
            rows.append({'country': GEO[g], 'year': max(ys), 'flat_pct': v['FLAT'], 'house_pct': v['HOUSE']})
    D['eurostat_dwelling_type'] = rows
    D['eurostat_building_permits_spain'] = sorted([{'year': int(r['time']), 'permits_thousands': r['value']} for r in es('es_permits.json')
                                                   if int(r['time']) >= 2005], key=lambda r: r['year'])
    rows = [{'country': GEO[r['geo']], 'age': r['age'], 'year': int(r['time']), 'overburden_pct': r['value']}
            for r in es('es_overburden_age.json') if r['rskpovth'] == 'TOTAL' and r['age'] in ('TOTAL', 'Y15-29') and int(r['time']) >= 2008
            and r['geo'] in ('ES', 'EU27_2020')]
    D['eurostat_overburden_young'] = sorted(rows, key=lambda r: (r['country'], r['age'], r['year']))
    return D


# ---------------------------------------------------------------- Gipuzkoa
def gipuzkoa(c):
    D = {}
    s = {x['Nombre'].strip(): x for x in c.json('ipv2.json')}

    def q(name):
        return {(fecha(p).year, (fecha(p).month - 1) // 3 + 1): p['Valor'] for p in s[name]['Data'] if p['Valor'] is not None}
    es, pv = q('Nacional. General. Índice.'), q('País Vasco. General. Índice.')
    pvy = q('País Vasco. General. Variación anual.')
    D['gip_precios_pv'] = [{'quarter': f'{y}-Q{k}', 'date': f'{y}-{(k - 1) * 3 + 2:02d}-15', 'pais_vasco': pv[(y, k)], 'espana': es[(y, k)],
                            'pais_vasco_yoy_pct': pvy.get((y, k))} for (y, k) in sorted(pv) if y >= 2007]
    tot = defaultdict(lambda: defaultdict(float))
    months = defaultdict(set)
    for x in c.json('cv.json'):
        p = x['Nombre'].strip().split('. ')
        if p[0] != 'Gipuzkoa' or 'Número' not in x['Nombre']:
            continue
        for d in x['Data']:
            if d['Valor'] is None:
                continue
            tot[d['Anyo']][p[1]] += d['Valor']
            months[d['Anyo']].add(fecha(d).month)
    D['gip_compraventas'] = [{'year': y, 'total': int(v['General']), 'new_build': int(v['Vivienda nueva']), 'second_hand': int(v['Vivienda segunda mano'])}
                             for y, v in sorted(tot.items()) if len(months[y]) == 12 and y >= 2007]

    def series(fn, area, label):
        for x in c.json(fn):
            p = x['Nombre'].strip().split('. ')
            if p[0] == area and p[1].startswith(label):
                return {fecha(d).strftime('%Y-%m'): d['Valor'] for d in x['Data'] if d['Valor'] is not None}
        raise KeyError(area)
    rows = []
    for area, fn_n, fn_p, name in [('Donostia/San Sebastián', 'vt_mun_n.json', 'vt_mun_pct.json', 'Donostia'),
                                   ('Gipuzkoa', 'vt_n.json', 'vt_pct.json', 'Gipuzkoa')]:
        n, pc = series(fn_n, area, 'Viviendas turísticas'), series(fn_p, area, 'Porcentaje')
        rows += [{'area': name, 'period': k, 'tourist_dwellings': int(n[k]), 'pct_of_dwellings': pc.get(k)} for k in sorted(n)]
    D['gip_viviendas_turisticas'] = rows
    return D


# ---------------------------------------------------------------- Donostia (tablas del INE)
def donostia(c):
    D = {}
    acc = defaultdict(lambda: defaultdict(list))
    for s in c.json('eoh_2076.json'):
        n = s['Nombre']
        if 'Donostia' not in n:
            continue
        key = 'establishments' if 'establecimientos' in n else 'beds' if 'plazas estimadas' in n else None
        if not key:
            continue
        for d in s['Data']:
            if d['Valor'] is not None:
                acc[d['Anyo']][key].append(d['Valor'])
    tot = defaultdict(lambda: defaultdict(float))
    for s in c.json('eoh_2078.json'):
        n = s['Nombre']
        if 'Donostia' not in n or ('Viajeros' not in n and 'Pernoctaciones' not in n):
            continue
        key = 'travellers' if 'Viajeros' in n else 'overnight_stays'
        for d in s['Data']:
            if d['Valor'] is not None:
                tot[d['Anyo']][key] += d['Valor']
    D['dss_hoteles_ine'] = [{'year': y, 'hotel_establishments_avg': round(sum(acc[y]['establishments']) / 12),
                             'hotel_beds_avg': round(sum(acc[y]['beds']) / 12),
                             'overnight_stays': int(tot[y]['overnight_stays']) if tot[y] else None,
                             'travellers': int(tot[y]['travellers']) if tot[y] else None}
                            for y in sorted(acc) if len(acc[y]['beds']) == 12 and y >= 2005]

    def series(fn, label):
        for s in c.json(fn):
            p = s['Nombre'].strip().split('. ')
            if p[0] == 'Donostia/San Sebastián' and p[1].startswith(label):
                return {fecha(d).strftime('%Y-%m'): d['Valor'] for d in s['Data'] if d['Valor'] is not None}
        raise KeyError(label)
    n, pc = series('vt_mun_n.json', 'Viviendas turísticas'), series('vt_mun_pct.json', 'Porcentaje')
    D['dss_vt_ine'] = [{'period': k, 'tourist_dwellings': int(n[k]), 'pct_of_dwellings': pc.get(k)} for k in sorted(n)]

    sal = defaultdict(dict)
    KEYS = {'Media.': 'salario_medio', 'Mediana.': 'salario_mediano', 'Percentil 10.': 'salario_p10', 'Cuartil inferior.': 'salario_p25',
            'Cuartil superior.': 'salario_p75', 'Percentil 90.': 'salario_p90'}
    for s in c.json('ees.json'):
        n = s['Nombre']
        k = next((v for kk, v in KEYS.items() if n.startswith('Ambos sexos. País Vasco') and n.rstrip().endswith(kk)), None)
        if k:
            for d in s['Data']:
                if d['Valor'] is not None:
                    sal[d['Anyo']][k] = round(d['Valor'])
    orden = ['salario_medio', 'salario_p10', 'salario_p25', 'salario_mediano', 'salario_p75', 'salario_p90']
    D['dss_salario_pv'] = [{'year': y} | {k: v.get(k) for k in orden} for y, v in sorted(sal.items())]
    for s in c.json('pob_gip.json'):
        if s['Nombre'].startswith('Donostia/San Sebastián. Total. Total habitantes'):
            D['dss_poblacion'] = sorted([{'year': d['Anyo'], 'poblacion': int(d['Valor'])} for d in s['Data'] if d['Valor'] is not None],
                                        key=lambda r: r['year'])
    return D


# ---------------------------------------------------------------- Hego Euskal Herria
TERRITORIOS = {'Araba/Álava': 'Araba', 'Bizkaia': 'Bizkaia', 'Gipuzkoa': 'Gipuzkoa', 'Navarra': 'Nafarroa'}
PROV = {'01': 'Araba', '48': 'Bizkaia', '20': 'Gipuzkoa', '31': 'Nafarroa'}


def hego(c):
    """Precios, pisos turísticos y compraventas de Araba, Bizkaia, Gipuzkoa y Nafarroa (INE)."""
    D = {}
    # Índice de precios de vivienda: País Vasco, Navarra y el total del Estado
    ser = {}
    for s in c.json('ipv2.json'):
        p = [x.strip() for x in s['Nombre'].split('. ')]
        if len(p) >= 3 and p[1] == 'General' and p[2].startswith('Índice'):
            k = {'Nacional': 'estado', 'País Vasco': 'pais_vasco', 'Navarra, Comunidad Foral de': 'navarra'}.get(p[0])
            if k:
                ser[k] = {f"{d['Anyo']}-Q{trimestre(d)}": d['Valor'] for d in s['Data'] if d['Valor'] is not None}
    qs = sorted(set(ser['estado']) & set(ser['pais_vasco']) & set(ser['navarra']))
    D['heh_ipv'] = [{'quarter': q, 'date': f"{q[:4]}-{int(q[-1]) * 3 - 1:02d}-15", 'pais_vasco': round(ser['pais_vasco'][q], 3),
                     'navarra': round(ser['navarra'][q], 3), 'estado': round(ser['estado'][q], 3)} for q in qs]
    for r in D['heh_ipv']:
        prev = next((x for x in D['heh_ipv'] if x['quarter'] == f"{int(r['quarter'][:4]) - 1}{r['quarter'][4:]}"), None)
        for k in ('pais_vasco', 'navarra', 'estado'):
            r[k + '_anual_pct'] = round((r[k] / prev[k] - 1) * 100, 1) if prev else None

    # Pisos turísticos por territorio (INE, cada seis meses)
    def por_terr(fn, etiqueta):
        out = defaultdict(dict)
        for s in c.json(fn):
            p = [x.strip() for x in s['Nombre'].split('. ')]
            if p[0] in TERRITORIOS and (p[1] == etiqueta or (etiqueta != 'Plazas' and p[1].startswith(etiqueta))):
                for d in s['Data']:
                    if d['Valor'] is not None:
                        out[(fecha(d).strftime('%Y-%m'), TERRITORIOS[p[0]])] = d['Valor']
        return out
    n, pl, pc = por_terr('vt_n.json', 'Viviendas turísticas'), por_terr('vt_n.json', 'Plazas'), por_terr('vt_pct.json', 'Porcentaje')
    D['heh_vt_territorio'] = [{'period': k[0], 'territorio': k[1], 'viviendas': int(v), 'plazas': entero(pl.get(k)), 'pct': pc.get(k)}
                              for k, v in sorted(n.items())]

    # Ranking de municipios (último dato)
    def mun(fn):
        out = {}
        for s in c.json(fn):
            if fn.startswith('vt_mun_n') and '. Viviendas turísticas.' not in s['Nombre']:
                continue
            md = next((m for m in s.get('MetaData', []) if m.get('T3_Variable') == 'Municipios'), None)
            if md and md.get('Codigo', '')[:2] in PROV and s['Data'] and s['Data'][0]['Valor'] is not None:
                out[md['Codigo']] = (md['Nombre'], s['Data'][0]['Valor'], fecha(s['Data'][0]).strftime('%Y-%m'))
        return out
    mn, mp = mun('vt_mun_n_m.json'), mun('vt_mun_pct_m.json')
    D['heh_vt_municipios'] = sorted([{'codigo_ine': k, 'municipio': v[0], 'territorio': PROV[k[:2]], 'period': v[2], 'viviendas': int(v[1]),
                                      'pct': mp.get(k, (None, None))[1]} for k, v in mn.items()], key=lambda r: -r['viviendas'])
    if len(D['heh_vt_municipios']) < 100:
        raise ValueError('pocos municipios de Hego Euskal Herria en la tabla del INE')

    # Compraventas por territorio y año (solo años completos)
    acc = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    meses = defaultdict(set)
    for s in c.json('cv.json'):
        p = [x.strip() for x in s['Nombre'].split('. ')]
        if p[0] in TERRITORIOS:
            k = {'General': 'total', 'Vivienda nueva': 'nueva', 'Vivienda segunda mano': 'usada'}.get(p[1])
            if k:
                for d in s['Data']:
                    if d['Valor'] is not None:
                        acc[TERRITORIOS[p[0]]][d['Anyo']][k] += d['Valor']
                        if k == 'total':
                            meses[(TERRITORIOS[p[0]], d['Anyo'])].add(d['T3_Periodo'])
    D['heh_compraventas'] = [{'year': y, 'territorio': t, 'total': int(v['total']), 'nueva': int(v['nueva']), 'usada': int(v['usada'])}
                             for t, ys in acc.items() for y, v in sorted(ys.items()) if len(meses[(t, y)]) == 12]
    return D


# ---------------------------------------------------------------- Alojamiento turístico en Donostia
# Nombres del censo municipal -> código de barrio del mapa
CENSO_BARRIO = {'AIETE': 1, 'ALTZA': 2, 'AMARABERRI': 3, 'ANTIGUA': 4, 'AÑORGA': 5, 'ATEGORRIETA - ULIA': 6,
                'ERDIALDEA': 7, 'EGIA': 8, 'GROS': 9, 'IBAETA': 10, 'IGELDO': 11, 'INTXAURRONDO': 12, 'LOIOLA': 13,
                'MARTUTENE': 14, 'MIRAKRUZ - BIDEBIETA': 15, 'MIRAMON - ZORROAGA': 16, 'ZUBIETA': 17, 'LANDARBASO': 18}
TIPO_PLAZA = {'Hoteles': 'Hoteles', 'Hotel-Apartamento': 'Hoteles', 'Pensiones': 'Pensiones y hostales',
              'Apartamentos': 'Apartamentos turísticos', 'Albergues': 'Albergues', 'Campings': 'Campings'}
# Recuentos de mayo de 2024 publicados en la memoria de la zona tensionada (no se pueden volver a descargar)
VT_2024 = [
    {'fuente': 'Censo municipal de viviendas turísticas', 'fecha': '2024-05', 'pisos': 1395, 'habitaciones': 146, 'plazas': None,
     'que_cuenta': 'Pisos y habitaciones con licencia municipal de uso turístico.', 'url': 'https://www.euskadi.eus/contenidos/informacion/_zte_municipios/es_def/adjuntos/Donostia_es.pdf'},
    {'fuente': 'Registro turístico vasco (REATE)', 'fecha': '2024-05', 'pisos': 1277, 'habitaciones': 123, 'plazas': 5993,
     'que_cuenta': 'Pisos y habitaciones inscritos en el registro del Gobierno Vasco, obligatorio para anunciarse.', 'url': 'https://www.euskadi.eus/contenidos/informacion/_zte_municipios/es_def/adjuntos/Donostia_es.pdf'},
]


def _num(v):
    try:
        return int(float(str(v).replace(',', '.')))
    except (TypeError, ValueError):
        return 0


def _anillos(path):
    """Polígonos del mapa (trazado SVG «M x,y L x,y … Z») como listas de puntos."""
    anillos, actual = [], []
    for trozo in path.replace('Z', ' ').replace('z', ' ').replace('M', ' M').replace('L', ' ').split():
        if trozo.startswith('M'):
            if actual:
                anillos.append(actual)
            actual = []
            trozo = trozo[1:]
        if trozo:
            x, y = trozo.split(',')
            actual.append((float(x), float(y)))
    if actual:
        anillos.append(actual)
    return anillos


def _dentro(x, y, anillos):
    dentro = False
    for a in anillos:
        for i in range(len(a)):
            (x1, y1), (x2, y2) = a[i], a[i - 1]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                dentro = not dentro
    return dentro


def turismo(c):
    """Plazas turísticas por tipo y por barrio, censo municipal por barrio y comparación de recuentos."""
    D = {}
    prev = c.previo['donostia']['datasets']
    geo = prev['dss_barrios_geo']
    g0 = geo[0]
    lon0, lat1, kx, s, pad = (float(g0[k]) for k in ('lon0', 'lat1', 'kx', 's', 'pad'))
    poligonos = {}
    for g in geo:
        poligonos.setdefault(int(g['code']), []).extend(_anillos(g['path']))
    nombres = {int(g['code']): g['barrio'] for g in geo}

    def barrio_de(lon, lat):
        x, y = pad + (lon - lon0) * kx * s, pad + (lat1 - lat) * s
        return next((cod for cod, an in poligonos.items() if _dentro(x, y, an)), None)

    def es_donostia(m):
        return 'Donostia' in m or 'Sebasti' in m

    # 1. Establecimientos (hoteles, pensiones, albergues, campings…), con su ubicación
    por_tipo = defaultdict(lambda: {'establecimientos': 0, 'plazas': 0})
    por_barrio = defaultdict(lambda: defaultdict(int))
    for fn in ('oe_hoteles.json', 'oe_albergues.json', 'oe_campings.json'):
        for r in c.json(fn):
            if not es_donostia(r.get('municipality', '')):
                continue
            tipo = TIPO_PLAZA.get(r.get('lodgingType'), r.get('lodgingType') or 'Otros')
            plazas = _num(r.get('capacity')) or 0
            por_tipo[tipo]['establecimientos'] += 1
            por_tipo[tipo]['plazas'] += plazas
            try:
                cod = barrio_de(float(r['lonwgs84']), float(r['latwgs84']))
            except (KeyError, TypeError, ValueError):
                cod = None
            if cod:
                por_barrio[cod]['establecimientos'] += plazas
    # 2. Registro vasco de pisos y habitaciones turísticas (REATE)
    reate = {}
    for fn, tipo in (('oe_vut_viviendas.json', 'Pisos turísticos'), ('oe_vut_habitaciones.json', 'Habitaciones turísticas')):
        filas = [r for r in c.json(fn) if es_donostia(r.get('Municipio', ''))]
        reate[tipo] = (len(filas), sum(_num(r.get('Capacidad')) or 0 for r in filas))
        por_tipo[tipo] = {'establecimientos': reate[tipo][0], 'plazas': reate[tipo][1]}
    orden = ['Hoteles', 'Pensiones y hostales', 'Apartamentos turísticos', 'Albergues', 'Campings', 'Pisos turísticos', 'Habitaciones turísticas']
    D['dss_plazas_turisticas'] = [{'tipo': k, 'establecimientos': por_tipo[k]['establecimientos'], 'plazas': por_tipo[k]['plazas']}
                                  for k in sorted(por_tipo, key=lambda k: orden.index(k) if k in orden else 99)]
    if sum(r['plazas'] for r in D['dss_plazas_turisticas']) < 5000:
        raise ValueError('muy pocas plazas turísticas: ¿ha cambiado el formato?')

    # 3. Censo municipal de viviendas turísticas, por barrio
    with open(c.ruta('dss_censo_vt.csv'), encoding='utf-8-sig') as f:
        censo = list(csv.DictReader(f))
    cb = defaultdict(lambda: {'pisos': 0, 'habitaciones': 0, 'plazas': 0})
    for r in censo:
        cod = CENSO_BARRIO.get((r.get('Auzoa') or '').strip().upper())
        k = 'pisos' if r.get('Mota') == 'VUT' else 'habitaciones'
        cb[cod][k] += 1
        cb[cod]['plazas'] += _num(r.get('plazak')) or 0
    if len(censo) < 500:
        raise ValueError('censo municipal de viviendas turísticas demasiado corto')
    D['dss_vt_censo_barrio'] = [{'year': datetime.date.today().year, 'code': cod, 'barrio': nombres.get(cod, 'Sin barrio'), 'pisos': v['pisos'], 'habitaciones': v['habitaciones'],
                                 'total': v['pisos'] + v['habitaciones'], 'plazas': v['plazas']}
                                for cod, v in sorted(cb.items(), key=lambda kv: -(kv[1]['pisos'] + kv[1]['habitaciones']))]
    for cod, v in cb.items():
        if cod:
            por_barrio[cod]['pisos'] += v['plazas']

    # 4. Plazas por barrio y por cada 100 habitantes
    pad_ = prev['dss_padron_barrio']
    ultimo = max(r['year'] for r in pad_)
    pob = {r['code']: r['total'] for r in pad_ if r['year'] == ultimo}
    D['dss_plazas_barrio'] = sorted([{'year': datetime.date.today().year, 'code': cod, 'barrio': nombres.get(cod), 'plazas_establecimientos': v['establecimientos'],
                                      'plazas_pisos': v['pisos'], 'plazas': v['establecimientos'] + v['pisos'], 'poblacion': pob.get(cod),
                                      'plazas_100hab': round((v['establecimientos'] + v['pisos']) / pob[cod] * 100, 1) if pob.get(cod, 0) >= 300 else None,
                                      'year_poblacion': ultimo}
                                     for cod, v in por_barrio.items()], key=lambda r: -r['plazas'])

    total = sum(r['plazas'] for r in D['dss_plazas_turisticas'])
    pob_total = next((r['total'] for r in pad_ if r['year'] == ultimo and r['code'] == 0), None) or sum(pob.values())
    D['dss_plazas_tur_total'] = [{'plazas': total, 'poblacion': pob_total, 'year_poblacion': ultimo, 'por_100': round(total / pob_total * 100, 1)}]

    # 5. Cuántos pisos turísticos hay según cada fuente
    hoy = datetime.date.today().strftime('%Y-%m')
    ine = prev['dss_vt_ine'][-1]
    air = prev['dss_airbnb']
    enteros = sum(1 for r in air if r.get('room_type') == 'Entire home/apt')
    pisos_c = sum(v['pisos'] for v in cb.values()); hab_c = sum(v['habitaciones'] for v in cb.values())
    D['dss_vt_fuentes'] = [
        {'fuente': 'Censo municipal de viviendas turísticas', 'fecha': hoy, 'pisos': pisos_c, 'habitaciones': hab_c, 'plazas': sum(v['plazas'] for v in cb.values()),
         'que_cuenta': 'Pisos y habitaciones con licencia municipal de uso turístico.', 'url': 'https://www.donostia.eus/datosabiertos/catalogo/censo-viviendas-turisticas'},
        VT_2024[0],
        {'fuente': 'Registro turístico vasco (REATE)', 'fecha': hoy, 'pisos': reate['Pisos turísticos'][0], 'habitaciones': reate['Habitaciones turísticas'][0],
         'plazas': reate['Pisos turísticos'][1] + reate['Habitaciones turísticas'][1],
         'que_cuenta': 'Pisos y habitaciones inscritos en el registro del Gobierno Vasco, obligatorio para anunciarse.',
         'url': 'https://opendata.euskadi.eus/catalogo/-/viviendas-y-habitaciones-de-vivienda-particular-para-uso-turistico-en-euskadi/'},
        VT_2024[1],
        {'fuente': 'INE, medición de viviendas turísticas', 'fecha': ine['period'], 'pisos': ine['tourist_dwellings'], 'habitaciones': None, 'plazas': None,
         'que_cuenta': 'Viviendas enteras anunciadas en Airbnb, Booking y Vrbo, sin duplicados.', 'url': 'https://www.ine.es/experimental/viv_turistica/experimental_viv_turistica.htm'},
        {'fuente': 'Inside Airbnb', 'fecha': '2026-09', 'pisos': enteros, 'habitaciones': len(air) - enteros, 'plazas': sum(r.get('accommodates') or 0 for r in air),
         'que_cuenta': 'Anuncios activos en Airbnb (con o sin licencia).', 'url': 'https://insideairbnb.com/get-the-data/'},
    ]
    for r in D['dss_vt_fuentes']:
        r['total'] = (r['pisos'] or 0) + (r['habitaciones'] or 0)
    return D


# ---------------------------------------------------------------- Precio de los hoteles
def hoteles_precio(c, hoy):
    datos = c.json('adr_hoteles.json')['Data']
    meses = sorted(((d['Anyo'], d['FK_Periodo'], d['Valor']) for d in datos if d['Valor'] is not None))
    por_anio = defaultdict(list)
    for anio, mes, v in meses:
        por_anio[anio].append(v)
    return {
        'fuente': 'INE, Indicadores de Rentabilidad del Sector Hotelero: tarifa media diaria (ADR), Donostia/San Sebastián',
        'url': 'https://www.ine.es/jaxiT3/Tabla.htm?t=46298',
        'descargado': hoy,
        'nota': 'Precio medio por habitación ocupada y noche. Mediana de los 12 meses del año; solo años completos.',
        'anual': [{'year': a, 'adr_eur': round(statistics.median(v), 1), 'meses': len(v)} for a, v in sorted(por_anio.items()) if len(v) == 12],
        'mensual': [{'year': a, 'month': m, 'adr_eur': v} for a, m, v in meses],
    }


PASOS = [('estado', estado), ('gipuzkoa', gipuzkoa), ('donostia', donostia), ('turismo', turismo), ('hego', hego)]
