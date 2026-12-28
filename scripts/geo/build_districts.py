#!/usr/bin/env python3
"""Builds districts.json (backend), districts-public.json (frontend) and district-centres.json (benchmark) from the LGD district boundaries.

Run by hand, only when the source changes. The two JSON files are committed; this script is their provenance.
  pip install geopandas pyarrow
  curl -L -o LGD_Districts.parquet \
    https://github.com/yashveeeeeeer/india-geodata/releases/download/admin/districts/LGD_Districts.parquet
  python build_districts.py LGD_Districts.parquet OUT_DIR

"Nearby" is decided here, once, instead of on every request: B is nearby A when they share a border
(within TOUCH_M, to absorb small gaps between polygons) or their centres are at most NEAR_KM apart.
The border rule covers large districts, whose centres are far apart. The distance rule covers places like
Mumbai, separated from Thane and Raigad by a creek.
"""
import hashlib, json, sys
from pathlib import Path
import geopandas as gpd
import numpy as np

VERSION = 1
TOUCH_M, NEAR_KM = 500, 75
METRES = 7755  # EPSG:7755, a projected system for India, in metres

STATE_NAMES = {
    'ANDAMAN & NICOBAR': 'Andaman and Nicobar Islands',
    'DADRA,NAGAR HAVELI,DAMAN & DIU': 'Dadra and Nagar Haveli and Daman and Diu',
    'JAMMU & KASHMIR': 'Jammu and Kashmir',
}
# Created in 2023, abolished by the Rajasthan government in December 2024. Each is merged into the district it
# mainly came from. Some were carved out of two districts, so this is approximate at the edges.
ABOLISHED = {
    'Jaipur Gramin': 'Jaipur', 'Dudu': 'Jaipur', 'Jodhpur Gramin': 'Jodhpur', 'Kekri': 'Ajmer', 'Shahpura': 'Bhilwara',
    'Neem Ka Thana': 'Sikar', 'Gangapurcity': 'Sawai Madhopur', 'Anoopgarh': 'Ganganagar', 'Sanchor': 'Jalore',
}
# Display fixes only. The code never changes, so a name can be corrected at any time without a data migration.
DISPLAY = {
    '24 Paraganas South': 'South 24 Parganas', '24 Paraganas North': 'North 24 Parganas',
    'Dinajpur Uttar': 'Uttar Dinajpur', 'Dinajpur Dakshin': 'Dakshin Dinajpur', 'Ntr': 'NTR',
    'Ahmadabad': 'Ahmedabad', 'Visakhapatanam': 'Visakhapatnam', 'East Singhbum': 'East Singhbhum', 'Spsr Nellore': 'Nellore',
    'Medinipur East': 'Purba Medinipur', 'Medinipur West': 'Paschim Medinipur', 'Udam Singh Nagar': 'Udham Singh Nagar',
    'Jangoan': 'Jangaon', 'S.A.S Nagar': 'S.A.S. Nagar (Mohali)', 'Y.S.R.': 'YSR Kadapa', 'Lahul And Spiti': 'Lahaul and Spiti',
    'Dadra And Nagar Haveli': 'Dadra and Nagar Haveli', 'North And Middle Andaman': 'North and Middle Andaman',
    'Lakshadweep District': 'Lakshadweep', 'Leh Ladakh': 'Leh', 'Itanagar capital complex': 'Itanagar Capital Complex',
}

# Renamed districts show both names, because people still look for the old one.
RENAMED = {(27, 'Ahmednagar'): 'Ahilyanagar (Ahmednagar)', (27, 'Osmanabad'): 'Dharashiv (Osmanabad)',
           (27, 'Aurangabad'): 'Chhatrapati Sambhajinagar (Aurangabad)'}

def display(name, state):
    if state == 7 and 'Delhi' not in name and name != 'Shahdara':
        return f'{name} Delhi'  # the source says just "South", "West"...
    return RENAMED.get((state, name), DISPLAY.get(name, name))

def main(source, out_dir):
    g = gpd.read_parquet(source)
    g['geometry'] = g.geometry.make_valid()
    g = g[g.dist_lgd > 0]  # two records carry no LGD code, so they cannot be referenced
    raj = g.stname == 'RAJASTHAN'
    codes = dict(zip(g[raj].dtname, g[raj].dist_lgd))
    merge = {codes[old]: codes[new] for old, new in ABOLISHED.items()}
    g['code'] = g.dist_lgd.map(lambda c: merge.get(c, c)).astype(int)
    keep = g[~g.dist_lgd.isin(merge)].set_index('code')[['dtname', 'stname', 'state_lgd']]
    shapes = g[['code', 'geometry']].to_crs(METRES).dissolve('code').join(keep).reset_index()

    centre = shapes.geometry.centroid.to_crs(4326)
    lat, lon = np.radians(centre.y.values), np.radians(centre.x.values)
    h = np.sin((lat[:, None] - lat) / 2) ** 2 + np.cos(lat[:, None]) * np.cos(lat) * np.sin((lon[:, None] - lon) / 2) ** 2
    km = 2 * 6371 * np.arcsin(np.sqrt(np.clip(h, 0, 1)))
    a, b = shapes.sindex.query(shapes.geometry.buffer(TOUCH_M), predicate='intersects')
    near = km <= NEAR_KM
    near[a, b] = True
    near |= near.T  # "nearby" must be mutual
    np.fill_diagonal(near, False)

    rows = []
    for i, r in enumerate(shapes.itertuples()):
        order = [j for j in np.argsort(km[i], kind='stable') if near[i, j]]
        rows.append({'code': int(r.code), 'name': display(r.dtname, int(r.state_lgd)), 'state': int(r.state_lgd),
                     'nearby': [int(shapes.code[j]) for j in order]})
    names = {int(r.state_lgd): STATE_NAMES.get(r.stname, r.stname.title()) for r in shapes.itertuples()}
    states = sorted(({'code': c, 'name': n} for c, n in names.items()), key=lambda s: s['name'])
    rows.sort(key=lambda d: (names[d['state']], d['name']))

    meta = {'version': VERSION, 'source': 'Local Government Directory (Ministry of Panchayati Raj) boundaries, via '
            'github.com/yashveeeeeeer/india-geodata, declared CC0 there',
            'sourceSha256': hashlib.sha256(Path(source).read_bytes()).hexdigest()}
    def write(name, body):  # one record per line, so a change to one district is a one-line diff
        lines = ',\n'.join(f'  {json.dumps(k)}: ' + ('[\n' + ',\n'.join('    ' + json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in v) + '\n  ]'
                           if isinstance(v, list) else json.dumps(v, ensure_ascii=False)) for k, v in body.items())
        (Path(out_dir) / name).write_text('{\n' + lines + '\n}\n', encoding='utf-8', newline='\n')
    write('districts.json', {**meta, 'nearbyRule': f'shared border, or centres at most {NEAR_KM} km apart; nearest first',
                             'states': states, 'districts': rows})
    write('districts-public.json', {'version': VERSION, 'states': states,
                                    'districts': [{k: d[k] for k in ('code', 'name', 'state')} for d in rows]})
    # Benchmark only (the $geoNear comparison). The app never reads coordinates.
    centres = {str(int(c)): [round(float(p.x), 4), round(float(p.y), 4)] for c, p in zip(shapes.code, centre)}
    (Path(out_dir) / 'district-centres.json').write_text(json.dumps(centres, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')

if __name__ == '__main__':
    main(*sys.argv[1:3])
