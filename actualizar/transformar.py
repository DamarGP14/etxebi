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


PASOS = [('estado', estado), ('gipuzkoa', gipuzkoa), ('donostia', donostia)]
