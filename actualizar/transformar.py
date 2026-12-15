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
import re
import statistics
from collections import defaultdict

GEO = {'ES': 'Spain', 'EU27_2020': 'EU-27', 'DE': 'Germany', 'FR': 'France', 'IT': 'Italy',
       'NL': 'Netherlands', 'PT': 'Portugal', 'SE': 'Sweden'}
REGIONS = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria',
           'Castilla y León', 'Castilla - La Mancha', 'Cataluña', 'Comunitat Valenciana', 'Extremadura',
           'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de',
           'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla']
# Comunidades de una sola provincia (y las ciudades autónomas): el INE da una sola serie con el mismo nombre
# para la comunidad y para la provincia, así que en el ranking de provincias también cuentan.
UNIPROVINCIALES = {'Asturias, Principado de', 'Balears, Illes', 'Cantabria', 'Madrid, Comunidad de', 'Murcia, Región de',
                   'Navarra, Comunidad Foral de', 'Rioja, La', 'Ceuta', 'Melilla'}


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
        if (name in REGIONS and name not in UNIPROVINCIALES) or name == 'Total Nacional':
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
# Más plazas que esto en una fila del censo municipal = un edificio entero, no un piso ni una habitación
CENSO_MAX_PLAZAS = 20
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
    ya_contados = set()  # (barrio, plazas) de los establecimientos grandes, para no contarlos dos veces con el censo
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
                ya_contados.add((cod, int(plazas)))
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
        # El censo incluye algún edificio entero, no un piso: Portuetxe 35 (Ibaeta), 476 plazas, es la residencia
        # de estudiantes Livensa Living, inscrita en el registro vasco como apartamentos turísticos (TSS00117) y ya
        # contada arriba entre los establecimientos. Ningún piso turístico del REATE pasa de 8 plazas.
        pl = _num(r.get('plazak')) or 0
        if pl > CENSO_MAX_PLAZAS and (cod, int(pl)) in ya_contados:
            print(f'   censo: se descarta {r.get("helbidea")} ({int(pl)} plazas), ya contado como establecimiento')
            continue
        if pl > CENSO_MAX_PLAZAS:
            raise ValueError(f'censo: {r.get("helbidea")} tiene {pl} plazas y no es un establecimiento conocido; revisarlo')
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


# ---------------------------------------------------------------- Alquiler (EMAL, Gobierno Vasco)
AREAS = {'01': 'Álava Central', '02': 'Encartaciones', '03': 'Goierri', '04': 'Bilbao Metropolitano',
         '05': 'Donostialdea-Bajo Bidasoa', '06': 'Durangaldea', '07': 'Bajo Deba', '08': 'Busturialdea-Artibai',
         '09': 'Arratia', '10': 'Rioja Alavesa', '11': 'Ayala', '12': 'Alto Deba', '13': 'Mungialdea',
         '14': 'Tolosaldea', '15': 'Urola Kosta'}
ENTORNO = {'20009': 'Andoain', '20903': 'Astigarraga', '20067': 'Errenteria', '20040': 'Hernani', '20036': 'Hondarribia',
           '20045': 'Irun', '20902': 'Lasarte-Oria', '20053': 'Lezo', '20063': 'Oiartzun', '20064': 'Pasaia',
           '20072': 'Urnieta', '20073': 'Usurbil', '20069': 'Donostia / San Sebastián'}
GIP_NOMBRES = {1: 'Aiete', 2: 'Altza', 3: 'Amara Berri', 4: 'Antiguo', 5: 'Añorga', 6: 'Ategorrieta-Ulia',
               7: 'Erdialdea / Centro', 8: 'Egia', 9: 'Gros', 10: 'Ibaeta', 12: 'Intxaurrondo', 13: 'Loiola',
               14: 'Martutene', 15: 'Mirakruz-Bidebieta', 16: 'Miramon-Zorroaga'}


class Hoja:
    """Una tabla de la EMAL: filas con etiquetas a la izquierda y una columna por año, trimestre o fecha."""

    def __init__(self, c, archivo, nombre):
        import openpyxl
        if not hasattr(c, '_xlsx'):
            c._xlsx = {}
        if archivo not in c._xlsx:
            c._xlsx[archivo] = openpyxl.load_workbook(c.ruta(archivo), read_only=True, data_only=True)
        self.filas = [list(r) for r in c._xlsx[archivo][nombre].iter_rows(values_only=True)]
        cab = next(i for i, r in enumerate(self.filas) if any(str(x or '').strip().isdigit() and len(str(x).strip()) == 4 for x in r))
        self.cols, anyo = {}, None
        sub = self.filas[cab + 1] if cab + 1 < len(self.filas) else []
        vig = None
        for j, x in enumerate(self.filas[cab]):
            s = str(x or '').strip()
            if len(s) == 4 and s.isdigit():
                anyo = int(s)
            elif 'vigentes' in s.lower():
                vig, anyo = j, None
            q = str((sub[j] if j < len(sub) else None) or '').strip()
            if vig is not None and j >= vig and re.fullmatch(r'\d\d/\d\d/\d{4}', q):
                self.cols[j] = ('vigente', q[6:] + '-' + q[3:5] + '-' + q[:2])
            elif anyo and q in ('I', 'II', 'III', 'IV'):
                self.cols[j] = ('trimestre', f"{anyo}-T{['I', 'II', 'III', 'IV'].index(q) + 1}")
            elif anyo and len(s) == 4:
                self.cols[j] = ('año', anyo)
        if not self.cols:
            raise ValueError(f'{archivo} {nombre}: no se encuentran las columnas de años')

    def fila(self, prueba):
        for r in self.filas:
            if prueba([str(x).strip() if x is not None else '' for x in r]):
                return r
        return None

    def valores(self, r, tipo):
        out = {}
        for j, (k, clave) in self.cols.items():
            v = r[j] if j < len(r) else None
            if k == tipo and isinstance(v, (int, float)):
                out[clave] = v
        return out

    def vigente(self, r):
        """Último 31 de diciembre de los contratos en curso: (año, valor)."""
        v = {k: x for k, x in self.valores(r, 'vigente').items() if k.endswith('-12-31')}
        if not v:
            return None, None
        k = max(v)
        return int(k[:4]), v[k]


def _emal_ok(nombre, v, lo, hi):
    if v is None or not lo <= v <= hi:
        raise ValueError(f'{nombre}: valor fuera de lo razonable ({v})')
    return v


def _ciudad(f):
    return f(lambda r: r[0].startswith('Donostia'))


def alquiler_dss(c):
    """Alquiler en Donostia y su entorno, desde las tablas en Excel de la EMAL."""
    D = {}
    T81, T82, T83 = (Hoja(c, 'emal_barrios.xlsx', h) for h in ('T8.1', 'T8.2', 'T8.3'))
    T72, T73 = Hoja(c, 'emal_barrios.xlsx', 'T7.2'), Hoja(c, 'emal_barrios.xlsx', 'T7.3')
    an_r, an_m = T82.valores(_ciudad(T82.fila), 'año'), T83.valores(_ciudad(T83.fila), 'año')
    tr_r, tr_m = T72.valores(_ciudad(T72.fila), 'trimestre'), T73.valores(_ciudad(T73.fila), 'trimestre')
    _emal_ok('Donostia, renta', an_r.get(max(an_r)), 400, 3000)
    ciudad = [{'period': str(y), 'date': f'{y}-07-01', 'kind': 'año', 'new_rent_eur_month': round(an_r[y], 1),
               'new_rent_eur_m2': round(an_m[y], 1) if y in an_m else None} for y in sorted(an_r) if y < 2024]
    mes = {1: '02', 2: '05', 3: '08', 4: '11'}
    ciudad += [{'period': k, 'date': f'{k[:4]}-{mes[int(k[-1])]}-15', 'kind': 'trimestre', 'new_rent_eur_month': round(tr_r[k], 1),
                'new_rent_eur_m2': round(tr_m[k], 1) if k in tr_m else None} for k in sorted(tr_r) if int(k[:4]) >= 2024]
    D['dss_alquiler_ciudad'] = ciudad
    D['dss_contratos_nuevos'] = [{'year': y, 'contratos_nuevos': int(v)} for y, v in sorted(T81.valores(_ciudad(T81.fila), 'año').items())]

    previo = c.previo['donostia']['datasets']
    nombres = {r['code']: r['barrio'] for r in previo.get('dss_alquiler_barrio', []) + previo.get('dss_alquiler_nuevos_barrio', [])}
    barrios = [r for r in T82.filas if r[1] and str(r[1]).strip().isdigit() and len(str(r[1]).strip()) == 3]
    if len(barrios) < 15:
        raise ValueError('EMAL: faltan barrios de Donostia')
    nuevos, vigentes, anyo = [], {}, None
    for r in barrios:
        cod = int(r[1])
        nombre = nombres.get(cod, str(r[2]).strip())
        nuevos += [{'year': y, 'code': cod, 'barrio': nombre, 'new_rent_eur_month': round(v, 1)} for y, v in sorted(T82.valores(r, 'año').items())]
        y, renta = T82.vigente(r)
        r81 = T81.fila(lambda x: x[1] == str(r[1]).strip())
        r83 = T83.fila(lambda x: x[1] == str(r[1]).strip())
        _, n = T81.vigente(r81)
        _, m2 = T83.vigente(r83)
        if renta is not None:
            anyo = y
            vigentes[cod] = {'year': y, 'code': cod, 'barrio': nombre, 'rent_eur_month': round(renta, 1),
                             'rent_eur_m2': round(m2, 2) if m2 is not None else None, 'contracts': int(n) if n is not None else None}
    D['dss_alquiler_nuevos_barrio'] = nuevos
    antes = [r for r in previo.get('dss_alquiler_barrio', []) if r['year'] != anyo]
    D['dss_alquiler_barrio'] = sorted(antes + list(vigentes.values()), key=lambda r: (r['code'], r['year']))

    T22 = Hoja(c, 'emal_barrios.xlsx', 'T2.2')
    ent = []
    for cod, nombre in ENTORNO.items():
        r = T22.fila(lambda x, cod=cod: x[0] == cod)
        if r is None:
            raise ValueError(f'EMAL: falta el municipio {nombre}')
        ent += [{'municipio': nombre, 'year': y, 'new_rent_eur_month': round(v, 1)} for y, v in sorted(T22.valores(r, 'año').items())]
    D['dss_alquiler_entorno'] = sorted(ent, key=lambda r: (r['municipio'], r['year']))
    return D


def alquiler_heh(c):
    """Alquiler en las capitales y las áreas funcionales de la CAV, y por barrio de Donostia (EMAL)."""
    D = {}
    T22 = Hoja(c, 'emal_barrios.xlsx', 'T2.2')
    cap = {k: T22.valores(T22.fila(lambda x, cod=cod: x[0] == cod), 'año') for k, cod in (('bilbao', '48020'), ('vitoria', '01059'), ('donostia', '20069'))}
    D['heh_alquiler_capitales'] = [{'year': y, **{k: round(cap[k][y], 1) if y in cap[k] else None for k in ('bilbao', 'vitoria', 'donostia')}}
                                   for y in sorted(cap['donostia'])]
    T42 = Hoja(c, 'emal.xlsx', 'T4.2')
    com = []
    for cod, nombre in AREAS.items():
        y, v = T42.vigente(T42.fila(lambda x, cod=cod: x[1] == cod))
        if v is not None:
            com.append({'comarca': nombre, 'renta_eur_mes': round(v, 1), 'year': y})
    y, v = T42.vigente(T42.fila(lambda x: x[0] == 'Euskadi'))
    _emal_ok('Euskadi, renta', v, 300, 2000)
    com.append({'comarca': 'Euskadi (CAV)', 'renta_eur_mes': round(v, 1), 'year': y})
    D['heh_alquiler_comarca'] = sorted(com, key=lambda r: -r['renta_eur_mes'])

    # Resumen por barrio de Donostia (tabla de la pestaña Gipuzkoa del Excel de descargas)
    T81, T82, T83 = (Hoja(c, 'emal_barrios.xlsx', h) for h in ('T8.1', 'T8.2', 'T8.3'))
    gip = []
    for cod, nombre in GIP_NOMBRES.items():
        k = f'{cod:03d}'
        r1, r2, r3 = (h.fila(lambda x, k=k: x[1] == k) for h in (T81, T82, T83))
        nuevos = T82.valores(r2, 'año')
        a, b = nuevos.get(2016), nuevos.get(2025)
        gip.append({'neighbourhood': nombre, 'contracts': int(T81.vigente(r1)[1]), 'rent_eur_month': round(T82.vigente(r2)[1], 1),
                    'rent_eur_m2': round(T83.vigente(r3)[1], 2), 'new_rent_2016': round(a, 1) if a else None,
                    'new_rent_2025': round(b, 1) if b else None,
                    'new_rent_change_2016_2025_pct': round((b / a - 1) * 100, 1) if a and b else None})
    D['gip_alquiler_barrios'] = gip
    return D


# ---------------------------------------------------------------- Datos de Donostia que antes se copiaban a mano
NOMBRE_BARRIO = {1: 'Aiete', 2: 'Altza', 3: 'Amara Berri', 4: 'Antiguo', 5: 'Añorga', 6: 'Ategorrieta-Ulia', 7: 'Centro',
                 8: 'Egia', 9: 'Gros', 10: 'Ibaeta', 11: 'Igeldo', 12: 'Intxaurrondo', 13: 'Loiola', 14: 'Martutene',
                 15: 'Mirakruz-Bidebieta', 16: 'Miramon-Zorroaga', 17: 'Zubieta', 18: 'Landerbaso', 19: 'Oarain'}
BARRIO_ECVI = {'Aiete': 1, 'Altza': 2, 'Amara Berri': 3, 'Antiguo': 4, 'Añorga': 5, 'Ategorrieta-Ulia': 6, 'Centro': 7,
               'Egia': 8, 'Gros': 9, 'Ibaeta': 10, 'Igeldo': 11, 'Intxaurrondo': 12, 'Loiola': 13, 'Martutene': 14,
               'Miracruz-Bidebieta': 15, 'Mirakruz-Bidebieta': 15, 'Miramon-Zorroaga': 16, 'Zubieta': 17,
               'Landarbaso': 18, 'Landerbaso': 18}
TRIM = {'I': 1, 'II': 2, 'III': 3, 'IV': 4}


def _csv(c, nombre):
    with open(c.ruta(nombre), encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def _filas_xlsx(c, archivo, hoja=None):
    import openpyxl
    wb = openpyxl.load_workbook(c.ruta(archivo), read_only=True, data_only=True)
    ws = wb[hoja] if hoja else wb.worksheets[0]
    return [list(r) for r in ws.iter_rows(values_only=True)]


def _trimestres(filas):
    """Tablas de la ECVI: una fila con el año y debajo una fila por trimestre (IV, III, II, I)."""
    anyo = None
    for r in filas:
        x = r[0]
        if isinstance(x, (int, float)) and 1990 < x < 2100:
            anyo = int(x)
        elif anyo and str(x or '').strip() in TRIM:
            yield anyo, TRIM[str(x).strip()], r


def _n(v):
    return v if isinstance(v, (int, float)) else None


def compraventas(c):
    """Precio por m² de la vivienda libre vendida en Donostia y sus barrios (cifras interanuales de la ECVI)."""
    D = {}
    T2 = _filas_xlsx(c, 'ecvi_interanual.xlsx', 'T2')
    cab = next(r for r in T2 if any(str(x or '').startswith('Donostia') for x in r))
    j = next(i for i, x in enumerate(cab) if str(x or '').startswith('Donostia'))  # columnas: viviendas, precio medio, precio m²
    ciudad = []
    for y, q, r in _trimestres(T2):
        m2, n = _n(r[j + 2]), _n(r[j])
        if m2 is not None:
            ciudad.append({'period': f'{q}T {y}', 't': y + (q - 1) / 4, 'price_eur_m2': round(m2), 'ventas': int(n) if n is not None else None,
                           'precio_medio': round(r[j + 1]) if _n(r[j + 1]) is not None else None})
    ciudad.sort(key=lambda r: r['t'])
    _emal_ok('Donostia, precio de venta', ciudad[-1]['price_eur_m2'], 2000, 15000)
    D['dss_compraventa_ciudad'] = ciudad

    # Barrios: los finales de los tres últimos años, solo con al menos 30 ventas en los 12 meses
    precio, ventas = _filas_xlsx(c, 'ecvi_interanual.xlsx', 'T5.3'), _filas_xlsx(c, 'ecvi_interanual.xlsx', 'T5.1')

    def tabla(filas):
        cab = next(r for r in filas if 'Aiete' in [str(x or '').strip() for x in r])
        cols = {i: BARRIO_ECVI[str(x).strip()] for i, x in enumerate(cab) if str(x or '').strip() in BARRIO_ECVI}
        return {(y, q): {cod: _n(r[i]) for i, cod in cols.items()} for y, q, r in _trimestres(filas)}
    P, N = tabla(precio), tabla(ventas)
    if len(set(c for v in P.values() for c in v)) < 15:
        raise ValueError('ECVI: faltan barrios de Donostia')
    ultimo = max(y for (y, q) in P if q == 4)
    barrios = []
    for y in range(ultimo - 2, ultimo + 1):
        for cod, v in sorted(P.get((y, 4), {}).items()):
            if v is not None and (N.get((y, 4), {}).get(cod) or 0) >= 30:
                barrios.append({'t': y + 0.75, 'period': f'4T {y}', 'code': cod, 'barrio': NOMBRE_BARRIO[cod], 'price_eur_m2': round(v),
                                'ventas': int(N[(y, 4)][cod])})
    D['dss_compraventa_barrio'] = barrios
    return D


def renta(c):
    """Renta personal y familiar de Donostia y por barrio (Eustat, vía el portal del Ayuntamiento)."""
    D = {}
    D['dss_renta'] = [{'year': int(r['Anyo']), 'renta_persona': int(r['RentaPer_Total']), 'renta_18_39': int(r['RentaPer_18_39']),
                       'renta_40_64': int(r['RentaPer_40_64']), 'renta_familia': int(r['RentaFam_Total']),
                       'renta_espanola': int(r['RentaPer_Espanyola']), 'renta_extranjera': int(r['RentaPer_Extranjera'])}
                      for r in _csv(c, 'renta_ciudad.csv')]
    D['dss_renta_barrio'] = [{'year': int(r['Anyo']), 'code': int(r['CodBarrio']), 'barrio': NOMBRE_BARRIO.get(int(r['CodBarrio']), r['DesBarrio'].title()),
                              'renta_persona': int(r['RentaPer_Total']) if r['RentaPer_Total'] else None,
                              'renta_18_39': int(r['RentaPer_18_39']) if r['RentaPer_18_39'] else None} for r in _csv(c, 'renta_barrio.csv')]
    return D


def _eustat_viv_barrio(c, nombre):
    """Filas de Donostia (ciudad y barrios) de la tabla de Eustat de viviendas por barrio."""
    with open(c.ruta(nombre), encoding='utf-8-sig') as f:
        filas = list(csv.reader(f, delimiter=';'))
    fecha = re.search(r'(\d{2})/(\d{2})/(\d{4})', filas[0][0] if filas and filas[0] else '')
    if not fecha:
        raise ValueError(f'Eustat {nombre}: no se encuentra la fecha en el título')
    year = int(fecha.group(3))

    def num(v):
        v = v.strip()
        return 0 if v in ('.', '-', '') else int(v.replace('.', ''))
    i = next((i for i, r in enumerate(filas) if r and r[0].strip().startswith('Donostia')), None)
    if i is None:
        raise ValueError(f'Eustat {nombre}: no está Donostia')
    out = []
    for j, r in enumerate(filas[i:]):
        nom = r[0].strip()
        cod = 0 if j == 0 else BARRIO_ECVI.get(nom)
        if cod is None:
            break  # se acaba el bloque de Donostia (sigue otro municipio)
        tot, princ, resto = num(r[2]), num(r[3]), num(r[4])  # viviendas familiares: total, principales, resto
        if princ + resto != tot:
            raise ValueError(f'Eustat {nombre}: en {nom} no cuadran las viviendas')
        out.append({'year': year, 'code': cod, 'barrio': 'Donostia' if cod == 0 else NOMBRE_BARRIO[cod], 'viviendas': tot,
                    'con_empadronados': princ, 'sin_empadronados': resto, 'pct_sin_empadronados': round(resto / tot * 100, 1) if tot else None})
    if len(out) < 17 or sum(r['sin_empadronados'] for r in out[1:]) != out[0]['sin_empadronados']:
        raise ValueError(f'Eustat {nombre}: faltan barrios de Donostia o no suman el total')
    return out


def viviendas_barrio(c):
    """Viviendas con alguien empadronado y sin nadie empadronado por barrio (Eustat). Cada archivo trae un año;
    los años que ya no se descargan se conservan de la versión anterior."""
    nuevas = _eustat_viv_barrio(c, 'eustat_viv_barrio.csv') + _eustat_viv_barrio(c, 'eustat_viv_barrio_2021.csv')
    anos = {r['year'] for r in nuevas}
    previas = [r for r in c.previo['donostia']['datasets'].get('dss_viviendas_barrio', []) if r['year'] not in anos]
    return {'dss_viviendas_barrio': sorted(previas + nuevas, key=lambda r: (r['year'], r['code']))}


def donostia_abiertos(c):
    """Padrón, desahucios, VPO e Inside Airbnb (antes se copiaban a mano)."""
    D = {}
    acc = defaultdict(lambda: defaultdict(int))
    for r in _csv(c, 'padron_barrio.csv'):
        if not r['AuzoKodea'] or not r['AdinTartea'][0].isdigit():
            continue
        lo = int(r['AdinTartea'].split('-')[0].strip())
        k = 'p0_19' if lo < 20 else 'p20_39' if lo < 40 else 'p40_64' if lo < 65 else 'p65'
        n = int(r['PertsonenKop'])
        acc[(int(r['Urtea']), int(r['AuzoKodea']))][k] += n
        acc[(int(r['Urtea']), 0)][k] += n
    padron = []
    for (y, cod), v in sorted(acc.items()):
        tot = sum(v.values())
        padron.append({'year': y, 'code': cod, 'barrio': 'Donostia' if cod == 0 else NOMBRE_BARRIO.get(cod, str(cod)), 'total': tot, **v,
                       'pct_20_39': round(v['p20_39'] / tot * 100, 1), 'pct_65': round(v['p65'] / tot * 100, 1)})
    D['dss_padron_barrio'] = padron

    for vals in _filas_xlsx(c, 'cgpj_pj.xlsx'):
        vals = [v for v in vals if v is not None]
        if vals and str(vals[0]).strip() == 'DONOSTIA-SAN SEBASTIAN':
            nums = [int(x) for x in vals[1:]]
            D['dss_desahucios'] = [{'year': 2013 + i, 'total': nums[4 * i], 'ejecucion_hipotecaria': nums[4 * i + 1],
                                    'impago_alquiler': nums[4 * i + 2], 'otros': nums[4 * i + 3]} for i in range(len(nums) // 4)]
    if 'dss_desahucios' not in D:
        raise ValueError('CGPJ: no está el partido judicial de Donostia')

    with open(c.ruta('udalmap73.csv'), encoding='latin-1') as f:
        for line in f:
            parts = line.strip().split(';')
            if parts[0] == 'Entidad':
                years = [int(x) for x in parts[2:] if x]
            if parts[0] == '20069':
                vals = [float(x.replace(',', '.')) if x else None for x in parts[2:2 + len(years)]]
                D['dss_vpo_udalmap'] = sorted([{'year': y, 'vpo_5y_per_1000': v} for y, v in zip(years, vals) if v is not None], key=lambda r: r['year'])

    import gzip
    rows, fecha = [], ''
    with gzip.open(c.ruta('airbnb_listings.csv.gz'), 'rt', encoding='utf-8') as fh:
        for r in csv.DictReader(fh):
            if 'Donostia' not in r['neighbourhood_cleansed'] and 'San Sebasti' not in r['neighbourhood_cleansed']:
                continue
            fecha = max(fecha, r.get('last_scraped') or '')
            try:
                price = float(r['price'].replace('$', '').replace(',', '')) if r['price'] else None
            except ValueError:
                price = None
            bed = float(r['bedrooms']) if r['bedrooms'] else None
            rows.append({'id': r['id'], 'lon': round(float(r['longitude']), 5), 'lat': round(float(r['latitude']), 5),
                         'room_type': r['room_type'], 'bedrooms': bed, 'accommodates': int(r['accommodates'] or 0),
                         'price_night': price, 'price_per_bedroom': round(price / bed, 1) if price and bed else None,
                         'first_review_year': int(r['first_review'][:4]) if r['first_review'] else None,
                         'est_occupancy_days': int(r['estimated_occupancy_l365d'] or 0),
                         'host_listings': int(r['calculated_host_listings_count'] or 1),
                         'licensed': bool(r['license'].strip()) if r.get('license') else False,
                         'minimum_nights': int(r['minimum_nights'] or 1)})
    if len(rows) < 300:
        raise ValueError('Inside Airbnb: muy pocos anuncios de Donostia')
    D['dss_airbnb'] = rows
    serie = [r for r in c.previo['donostia']['datasets'].get('dss_airbnb_serie', []) if r['fecha'] != fecha[:7]]
    D['dss_airbnb_serie'] = sorted(serie + [{'fecha': fecha[:7], 'anuncios': len(rows), 'fuente': 'Inside Airbnb'}], key=lambda r: r['fecha'])
    return D


# ---------------------------------------------------------------- Pisos turísticos del registro vasco, situados en el callejero
_TIPOS_CALLE = (r'\b(kalea|kale|etorbidea|etorb|pasealekua|pasealeku|plaza|enparantza|bidea|bide|camino|calle|c|avenida|avda|av|paseo|pso|'
                r'plazuela|zeharkalea|travesia|errepidea|carretera|ctra|aldapa|cuesta|ibilbidea|kalezuloa|parque|parkea|auzoa|barrio|baserria|'
                r'kaia|muelle|de|del|la|el|los|las|eta|y|kalexka|plazatxoa|hiribidea|hiribide|k|pz|ps|cm|gr|tr|bo|zh|pl|ib|et|bd|al|ka|ur|kl)\b')
_ALIAS_CALLE = {'agosto': 'abuztuaren'}  # «31 de Agosto» = Abuztuaren 31 kalea


def _clave_calle(s):
    import unicodedata
    s = unicodedata.normalize('NFD', s.lower())
    s = re.sub(r'[^a-z0-9 ]', ' ', ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn'))
    s = re.sub(r'\b[a-z]\b', ' ', re.sub(_TIPOS_CALLE, ' ', s))
    return ' '.join(sorted(w for w in s.split() if len(w) > 2 and not w.isdigit()))


def pisos_turisticos(c):
    """Registro vasco de pisos y habitaciones turísticas de Donostia, con su portal en el callejero municipal.

    Los pisos que ya estaban en la web conservan su posición; solo se sitúan los nuevos.
    Los que no se encuentran en el callejero quedan fuera del mapa (se cuentan en «sin_situar»)."""
    import difflib
    portal, nombres = {}, {}
    for r in _csv(c, 'helbideak.csv'):
        try:
            lon, lat = float(r['Lon']), float(r['Lat'])
        except ValueError:
            continue
        k = (r['Kale_Kodea'], r['Atari_ZK'].lstrip('0') or '0')
        if k not in portal or not r['AtariBis']:
            portal[k] = (lon, lat, int(r['Auzo_Kodea']) if r['Auzo_Kodea'].isdigit() else None)
        for col in ('Kale_IzenLuzea_es', 'Kale_IzenLuzea_eu', 'Kale_IzenMotza'):
            for parte in [r[col]] + r[col].split('/'):
                nombres.setdefault(_clave_calle(parte.replace(',', ' ')), r['Kale_Kodea'])
    if len(portal) < 10000:
        raise ValueError('callejero municipal incompleto')
    cache = {}

    def situar(direccion):
        d = re.sub(r'\(Donostia.*?\)', '', direccion)
        d = d.split('/')[-1] if re.match(r'^\w+/\w+ ', d) else d
        m = re.match(r'\s*([^,]+?),?\s+(?:n[ºo°]\s*)?(\d+)', d) or re.match(r'\s*([^,]+),\s*(\d+)', d)
        if not m:
            return None
        k = _clave_calle(m.group(1))
        k = _ALIAS_CALLE.get(k, k)
        if k not in cache:
            parecida = difflib.get_close_matches(k, list(nombres), n=1, cutoff=0.8)
            cache[k] = nombres.get(k) or (nombres[parecida[0]] if parecida else None)
        return portal.get((cache[k], m.group(2).lstrip('0') or '0')) if cache[k] else None

    antes = {r['id']: r for r in c.previo['donostia']['datasets'].get('dss_vut_registro', [])}
    filas, sin = [], 0
    for archivo in ('oe_vut_viviendas.json', 'oe_vut_habitaciones.json'):
        for x in c.json(archivo):
            if 'Donostia' not in x.get('Municipio', ''):
                continue
            if x['Nregistro'] in antes:
                filas.append(antes[x['Nregistro']])
                continue
            g = situar(x['Direccion'])
            if not g:
                sin += 1
                continue
            lon, lat, cod = g
            d = datetime.datetime.strptime(x['FechainscripcionREATE'], '%d/%m/%Y')
            m2 = x.get('Superficietotalviviendasm2')
            filas.append({'id': x['Nregistro'], 'type': 'Vivienda' if x['Tipoalojamiento'].startswith('Vivienda') else 'Habitación',
                          'year': d.year, 'code': cod, 'barrio': NOMBRE_BARRIO.get(cod), 'lon': round(lon, 5), 'lat': round(lat, 5),
                          'm2': float(m2) if m2 else None, 'capacity': int(x['Capacidad']) if x.get('Capacidad') else None})
    if sin > 0.1 * (len(filas) + sin):
        raise ValueError(f'{sin} pisos sin situar en el callejero: hay que revisar las direcciones')
    print(f'   pisos turísticos: {len(filas)} en el mapa, {sin} sin situar en el callejero')

    # Cruce con el censo municipal de licencias: ¿hay una licencia en el mismo portal?
    def portal_de(calle, num):
        k = _clave_calle(calle)
        k = _ALIAS_CALLE.get(k, k)
        if k not in cache:
            parecida = difflib.get_close_matches(k, list(nombres), n=1, cutoff=0.8)
            cache[k] = nombres.get(k) or (nombres[parecida[0]] if parecida else None)
        return (cache[k] or 'x:' + k, num.lstrip('0') or '0')

    def dir_reate(d):
        d = re.sub(r'\(Donostia.*?\)', '', d)
        d = d.split('/')[-1] if re.match(r'^\w+/\w+ ', d) else d
        m = re.match(r'\s*([^,]+),\s*(\d+)', d)
        return portal_de(m.group(1), m.group(2)) if m else None
    licencias, calles_censo = defaultdict(int), set()
    for r in _csv(c, 'dss_censo_vt.csv'):
        m = re.match(r'\s*(.+?)\s+(\d+)\b', r['helbidea'])
        if m:
            k = portal_de(m.group(1), m.group(2))
            licencias[k] += 1
            calles_censo.add(k[0])
    por_portal = defaultdict(list)
    for archivo in ('oe_vut_viviendas.json', 'oe_vut_habitaciones.json'):
        for x in c.json(archivo):
            if 'Donostia' in x.get('Municipio', ''):
                por_portal[dir_reate(x['Direccion'])].append(x)
    res = []
    for k, lista in por_portal.items():
        lista.sort(key=lambda x: x['FechainscripcionREATE'][-4:] + x['FechainscripcionREATE'][3:5])
        n = licencias.get(k, 0) if k else 0
        for i, x in enumerate(lista):  # los más antiguos se emparejan primero
            res.append((int(x['FechainscripcionREATE'][-4:]), i < n, bool(k) and k[0] in calles_censo))
    total, con = len(res), sum(r[1] for r in res)
    hoy = datetime.date.today()
    MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
    valores = {'cruce_reate': total, 'cruce_con_licencia': con, 'cruce_sin_licencia': total - con,
               'cruce_sin_licencia_pct': round((total - con) / total * 100, 1),
               'cruce_calle_dudosa': sum(1 for r in res if not r[1] and not r[2]),
               'cruce_sin_2024_2025': sum(1 for r in res if r[0] in (2024, 2025) and not r[1]),
               'cruce_altas_2024_2025': sum(1 for r in res if r[0] in (2024, 2025))}
    ref = [dict(r) for r in c.previo['donostia']['datasets'].get('dss_referencia', [])]
    for r in ref:
        if r['id'] in valores:
            r['value'] = valores[r['id']]
            r['source'] = re.sub(r', \w+ de \d{4}$', f', {MESES[hoy.month - 1]} de {hoy.year}', r['source'])
    return {'dss_vut_registro': filas, 'dss_referencia': ref}


PASOS = [('estado', estado), ('gipuzkoa', gipuzkoa), ('donostia', donostia), ('turismo', turismo), ('hego', hego), ('alquiler_dss', alquiler_dss), ('alquiler_heh', alquiler_heh), ('compraventas', compraventas), ('renta', renta), ('donostia_abiertos', donostia_abiertos), ('pisos_turisticos', pisos_turisticos), ('viviendas_barrio', viviendas_barrio)]
