"""Descarga de las fuentes primarias con API pública (INE, Eurostat, OCDE, Open Data Euskadi y Ayuntamiento).

Uso:
    python3 actualizar/descargar.py <carpeta_de_descarga>

Guarda los archivos tal como los da cada API; actualizar.py los transforma después.
No hace falta ninguna clave ni cuenta.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

INE = 'https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/{t}?tip=A&nult=400'
INE_META = 'https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/{t}?tip=AM&nult=1'
INE_SERIE = 'https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/{s}?nult=600'
EUROSTAT = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{ds}?format=JSON&lang=EN&{f}'
OCDE = ('https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/'
        'ESP+DEU+FRA+ITA+PRT+NLD.A..?format=csvfilewithlabels')
OE = 'https://opendata.euskadi.eus/contenidos/ds_recursos_turisticos/{d}/opendata/{f}.json'
CENSO_VT = ('https://www.donostia.eus/datosabiertos/dataset/7cab1972-2c5b-40b2-b7c5-f1077500022c/resource/'
            'd25c5a72-5453-4d6b-89e0-34e890c92c84/download/urb_ckan_vtur_censo.csv')
# El nombre de los archivos cambia cada año («EMAL-2016-2026_es.xlsx»…): se busca en la página de las tablas
EMAL_PAGINA = 'https://www.euskadi.eus/estadistica/tablas-estadisticas-de-la-estadistica-del-mercado-de-alquiler-emal/web01-tramite/es/'
ECVI_PAGINA = 'https://www.euskadi.eus/estadistica/tablas-estadisticas-estadistica-de-compraventa-de-inmuebles-ecvi/web01-tramite/es/'
CGPJ_PAGINA = 'https://www.poderjudicial.es/cgpj/es/Temas/Estadistica-Judicial/Estudios-e-Informes/Efecto-de-la-Crisis-en-los-organos-judiciales/'
UDALMAP73 = 'https://opendata.euskadi.eus/contenidos/estadistica/udalmap_indicador_73/es_def/adjuntos/indicator.csv'
AIRBNB_PAGINA = 'https://insideairbnb.com/get-the-data/'
CKAN = 'https://www.donostia.eus/datosabiertos/api/3/action/package_show?id={id}'
# Eustat: viviendas por barrio (principales y «resto», sin nadie empadronado). La tabla xls0013625 es siempre
# la última edición (a 1 de enero); la xls0019947 es la de 2021 y no cambia.
EUSTAT_VIV = 'https://es.eustat.eus/elementos/xls{t}_c.csv'
PAISES = 'geo=ES&geo=EU27_2020&geo=DE&geo=FR&geo=IT&geo=NL&geo=PT'  # los mismos países que la primera descarga

# archivo -> (dirección, descripción)
FUENTES = {
    # INE
    'ipv2.json': (INE.format(t=80270), 'INE, Índice de Precios de Vivienda'),
    'ipva.json': (INE.format(t=59057), 'INE, Índice de Precios de Vivienda en Alquiler'),
    'vt_n.json': (INE.format(t=39364), 'INE, viviendas turísticas por comunidad y provincia'),
    'vt_pct.json': (INE.format(t=39365), 'INE, porcentaje de viviendas turísticas por comunidad y provincia'),
    'vt_mun_n.json': (INE.format(t=39363), 'INE, viviendas turísticas por municipio'),
    'vt_mun_pct.json': (INE.format(t=39366), 'INE, porcentaje de viviendas turísticas por municipio'),
    'cv.json': (INE.format(t=6150), 'INE, compraventas de vivienda'),
    'cv_tit.json': (INE.format(t=50256), 'INE, compraventas por tipo de comprador y vendedor'),
    'eoh_2076.json': (INE.format(t=2076), 'INE, Encuesta de Ocupación Hotelera: establecimientos y plazas'),
    'eoh_2078.json': (INE.format(t=2078), 'INE, Encuesta de Ocupación Hotelera: viajeros y pernoctaciones'),
    'ees.json': (INE.format(t=28191), 'INE, Encuesta Anual de Estructura Salarial'),
    'pob_gip.json': (INE.format(t=2873), 'INE, padrón municipal de Gipuzkoa'),
    'adr_hoteles.json': (INE_SERIE.format(s='EOT43562'), 'INE, tarifa media diaria de los hoteles de Donostia'),
    # Eurostat
    'es_overburden.json': (EUROSTAT.format(ds='ilc_lvho07c', f=PAISES), 'Eurostat, sobrecarga por gastos de vivienda por tenencia'),
    'es_overburden_age.json': (EUROSTAT.format(ds='ilc_lvho07a', f=PAISES + '&sex=T&rskpovth=TOTAL&age=TOTAL&age=Y15-29'), 'Eurostat, sobrecarga por edad'),
    'es_tenure.json': (EUROSTAT.format(ds='ilc_lvho02', f=PAISES + '&rskpovth=TOTAL&hhcomp=TOTAL'), 'Eurostat, régimen de tenencia'),
    'es_dwelltype.json': (EUROSTAT.format(ds='ilc_lvho01', f=PAISES + '&rskpovth=TOTAL&deg_urb=TOTAL'), 'Eurostat, tipo de vivienda'),
    'es_leavehome.json': (EUROSTAT.format(ds='yth_demo_030', f=PAISES + '&sex=T'), 'Eurostat, edad de emancipación'),
    'es_permits.json': (EUROSTAT.format(ds='sts_cobp_a', f='geo=ES&indic_bt=BPRM_DW&cpa2_1=CPA_F41001_X_410014&unit=THS'), 'Eurostat, licencias de obra'),
    # OCDE
    'oecd.csv': (OCDE, 'OCDE, indicadores de precios de la vivienda'),
    # INE con metadatos (código de municipio): solo el último dato, para el ranking de Hego Euskal Herria
    'vt_mun_n_m.json': (INE_META.format(t=39363), 'INE, viviendas turísticas por municipio (con códigos)'),
    'vt_mun_pct_m.json': (INE_META.format(t=39366), 'INE, porcentaje de viviendas turísticas por municipio (con códigos)'),
    # Gobierno Vasco, Open Data Euskadi: alojamientos turísticos registrados
    'oe_hoteles.json': (OE.format(d='hoteles_de_euskadi', f='alojamientos'), 'Gobierno Vasco, hoteles, pensiones y apartamentos'),
    'oe_albergues.json': (OE.format(d='albergues_de_euskadi', f='alojamientos'), 'Gobierno Vasco, albergues'),
    'oe_campings.json': (OE.format(d='campings_de_euskadi', f='alojamientos'), 'Gobierno Vasco, campings'),
    'oe_vut_viviendas.json': (OE.format(d='habitaciones_viviendas_turisti', f='viviendas'), 'Gobierno Vasco, registro de pisos turísticos (REATE)'),
    'oe_vut_habitaciones.json': (OE.format(d='habitaciones_viviendas_turisti', f='habitaciones'), 'Gobierno Vasco, registro de habitaciones turísticas (REATE)'),
    # Gobierno Vasco, Estadística del Mercado de Alquiler (EMAL): tablas en Excel, se actualizan cada trimestre
    'emal.xlsx': (lambda: emal(r'EMAL-2016-\d{4}_es\.xlsx'), 'Gobierno Vasco, alquiler por territorio y área funcional (EMAL)'),
    'emal_barrios.xlsx': (lambda: emal(r'EMAL\.-Barrios-Municipios\.-2016-\d{4}_es\.xlsx'), 'Gobierno Vasco, alquiler por municipio y barrio (EMAL)'),
    # Gobierno Vasco, Estadística de Compraventa de Inmuebles: cifras interanuales (sale una vez al año, con el 4.º trimestre)
    'ecvi_interanual.xlsx': (lambda: enlace(ECVI_PAGINA, r'ECVI_cifras_interanuales_es_\d{4}T\d\.xlsx'), 'Gobierno Vasco, compraventas por capital y barrio (ECVI)'),
    # Gobierno Vasco, Udalmap: viviendas protegidas terminadas (indicador 73)
    'udalmap73.csv': (UDALMAP73, 'Gobierno Vasco, Udalmap: VPO terminadas por municipio'),
    # Consejo General del Poder Judicial: lanzamientos por partido judicial (el nombre cambia cada año)
    'cgpj_pj.xlsx': (lambda: enlace(CGPJ_PAGINA, r'Lanzamientos por PJs_2013_ ?\d{4}\.xlsx'), 'CGPJ, desahucios por partido judicial'),
    # Eustat: viviendas familiares por barrio, principales y sin nadie empadronado
    'eustat_viv_barrio.csv': (EUSTAT_VIV.format(t='0013625'), 'Eustat, viviendas por barrio (última edición)'),
    'eustat_viv_barrio_2021.csv': (EUSTAT_VIV.format(t='0019947'), 'Eustat, viviendas por barrio (2021)'),
    # Inside Airbnb: última copia de los anuncios de Euskadi
    'airbnb_listings.csv.gz': (lambda: airbnb(), 'Inside Airbnb, anuncios de Euskadi'),
    # Ayuntamiento de Donostia, datos abiertos (limita las peticiones: va la última y con esperas)
    'dss_censo_vt.csv': (CENSO_VT, 'Ayuntamiento de Donostia, censo de viviendas turísticas'),
    'renta_ciudad.csv': (lambda: ckan('eustat_renta', 'eustatrentaciudad.csv'), 'Eustat, renta de Donostia (datos abiertos del Ayuntamiento)'),
    'renta_barrio.csv': (lambda: ckan('eustat_renta', 'eustatrentabarrio.csv'), 'Eustat, renta por barrio (datos abiertos del Ayuntamiento)'),
    'helbideak.csv': (lambda: ckan('direcciones_activas', 'indarrekohelbideak.csv'), 'Ayuntamiento de Donostia, callejero de portales'),
    'padron_barrio.csv': (lambda: ckan('demografia-piramideedad', 'demografiapiramideedadbarrio.csv'), 'Ayuntamiento de Donostia, padrón por edad y barrio'),
}


def bajar(url, intentos=5):
    ultimo = None
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'etxebizitza-web/1.0 (actualizacion de datos)'})
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001 - se reintenta cualquier fallo de red
            ultimo = e
            # «429 Too Many Requests» (el portal del Ayuntamiento): esperar más antes de reintentar
            time.sleep(60 * (i + 1) if getattr(e, 'code', None) == 429 else 5 * (i + 1))
    raise ultimo


def enlace(pagina, patron):
    """Dirección actual de un archivo cuyo nombre cambia, leída de la página que lo enlaza."""
    html = bajar(pagina).decode('utf-8', 'replace')
    m = re.findall(r'href="([^"]*/' + patron + r')(?:\?[^"]*)?"', html)
    if not m:
        raise ValueError('no se encuentra el archivo en ' + pagina)
    return urllib.parse.quote(urllib.parse.urljoin(pagina, m[0]), safe=':/')


def emal(patron):
    return enlace(EMAL_PAGINA, patron)


def airbnb():
    """Última copia de Inside Airbnb para Euskadi."""
    html = bajar(AIRBNB_PAGINA).decode('utf-8', 'replace')
    fechas = re.findall(r'data\.insideairbnb\.com/spain/pv/euskadi/(\d{4}-\d{2}-\d{2})/data/listings\.csv\.gz', html)
    if not fechas:
        raise ValueError('Inside Airbnb ya no enlaza los anuncios de Euskadi')
    return f'https://data.insideairbnb.com/spain/pv/euskadi/{max(fechas)}/data/listings.csv.gz'


def ckan(conjunto, archivo):
    """Dirección de un CSV del portal de datos abiertos del Ayuntamiento de Donostia."""
    r = json.loads(bajar(CKAN.format(id=conjunto)))['result']
    time.sleep(20)  # el portal limita las peticiones seguidas
    for x in r['resources']:
        if (x.get('url') or '').endswith('/' + archivo):
            return x['url']
    raise ValueError(f'el conjunto {conjunto} ya no tiene {archivo}')


def descargar(carpeta, solo=None, solo_reintento=False):
    os.makedirs(carpeta, exist_ok=True)
    resultado = {}
    for nombre, (url, desc) in FUENTES.items():
        if solo and nombre not in solo:
            continue
        try:
            if 'donostia' in nombre or nombre in ('dss_censo_vt.csv', 'renta_ciudad.csv', 'renta_barrio.csv', 'padron_barrio.csv', 'helbideak.csv'):
                time.sleep(30)  # el portal del Ayuntamiento limita las peticiones seguidas
            direccion = url() if callable(url) else url
            b = bajar(direccion)
            if nombre.endswith('.json'):
                json.loads(b)  # comprobar que es JSON válido
            with open(os.path.join(carpeta, nombre), 'wb') as f:
                f.write(b)
            resultado[nombre] = {'ok': True, 'descripcion': desc, 'bytes': len(b), 'url': direccion}
            print(f'  ✓ {desc} ({len(b) // 1024} KB)')
        except Exception as e:  # noqa: BLE001
            resultado[nombre] = {'ok': False, 'descripcion': desc, 'error': str(e)[:300]}
            print(f'  ✗ {desc}: {e}')
    # Segundo intento, con calma, para lo que el portal del Ayuntamiento rechazó por exceso de peticiones
    otra = [n for n, v in resultado.items() if not v['ok'] and '429' in v.get('error', '')]
    if otra and not solo_reintento:
        time.sleep(180)
        resultado.update(descargar(carpeta, solo=otra, solo_reintento=True))
    return resultado


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    r = descargar(sys.argv[1])
    sys.exit(0 if all(v['ok'] for v in r.values()) else 1)
