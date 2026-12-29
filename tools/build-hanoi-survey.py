"""Extract the local scenery from an OpenStreetMap XML map export."""

import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def tags(element):
    return {tag.attrib['k']: tag.attrib['v'] for tag in element.findall('tag')}


def world(lat, lon):
    return [round((lon - 105.853) * 50000, 2), round((21.0285 - lat) * 53500, 2)]


def distance_to_loop(point, loop):
    x, z = point
    nearest = math.inf
    for (ax, az), (bx, bz) in zip(loop, loop[1:] + loop[:1]):
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
        nearest = min(nearest, math.hypot(x - ax - t * dx, z - az - t * dz))
    return nearest


def number(value, low, high):
    if value and re.fullmatch(r'\d+(\.\d+)?( m)?', value):
        measured = float(value.removesuffix(' m'))
        if low <= measured <= high:
            return measured
    return None


def center(points):
    return [sum(values) / len(points) for values in zip(*points)]


def main(osm_path):
    src = Path(__file__).resolve().parent.parent / 'src'
    route = (src / 'route.js').read_text(encoding='utf-8').split('const gps = [', 1)[1].split('];', 1)[0]
    loop = [world(float(lat), float(lon)) for lat, lon in re.findall(r'\[([\d.]+),([\d.]+)\]', route)]
    curated = json.loads((src / 'hanoi-frontages.json').read_text(encoding='utf-8'))
    root = ET.parse(osm_path).getroot()
    nodes = {n.attrib['id']: world(float(n.attrib['lat']), float(n.attrib['lon'])) for n in root.findall('node')}
    trees, streets, paths, parks, buildings = [], [], [], [], []

    for n in root.findall('node'):
        t = tags(n)
        pos = nodes[n.attrib['id']]
        if t.get('natural') == 'tree' and distance_to_loop(pos, loop) < 105:
            trees.append([int(n.attrib['id']), *pos, t.get('denotation') == 'avenue', number(t.get('height'), 2, 35)])

    for way in root.findall('way'):
        i = way.attrib['id']
        t = tags(way)
        points = [nodes[nd.attrib['ref']] for nd in way.findall('nd') if nd.attrib['ref'] in nodes]
        if len(points) < 2:
            continue
        kind = t.get('highway')
        name = t.get('name', '').removeprefix('Phố ')
        if kind in {'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'pedestrian', 'service'}:
            if any(distance_to_loop(p, loop) < 105 for p in points):
                streets.append([name, kind, points])
        if kind in {'footway', 'path'} and t.get('footway') != 'crossing' and t.get('bridge') != 'yes':
            if distance_to_loop(center(points), loop) < 38:
                paths.append(points)
        if len(points) < 4 or points[0] != points[-1]:
            continue
        outline = points[:-1]
        distance = distance_to_loop(center(outline), loop)
        if (t.get('landuse') in {'grass', 'flowerbed'} or t.get('leisure') in {'park', 'garden'}) and distance < 58:
            parks.append([t.get('name', ''), outline])
        if 'building' in t and t['building'] not in {'no', 'roof', 'construction'} and i not in curated and distance < 97:
            buildings.append([int(i), outline, number(t.get('height'), 2, 90), number(t.get('building:levels'), 1, 30), t['building']])

    output = {'source': 'OpenStreetMap contributors / ODbL 1.0', 'buildings': buildings, 'trees': trees, 'streets': streets, 'paths': paths, 'parks': parks}
    (src / 'hanoi-survey.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(', '.join(f'{len(output[key])} {key}' for key in ('buildings', 'trees', 'streets', 'paths', 'parks')))


if __name__ == '__main__':
    main(sys.argv[1])
