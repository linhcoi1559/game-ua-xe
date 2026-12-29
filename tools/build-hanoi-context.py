"""Build the roofline and vegetation context from an OpenStreetMap XML extract."""
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

src = Path(__file__).resolve().parents[1] / 'src'
dataset = ET.parse(sys.argv[1]).getroot()
nodes = {
    node.get('id'): (
        round((float(node.get('lon')) - 105.853) * 50000, 2),
        round((21.0285 - float(node.get('lat'))) * 53500, 2),
    )
    for node in dataset.findall('node')
}
route_text = (src / 'route.js').read_text(encoding='utf-8')
latitude_longitude = re.findall(r'\[([\d.]+),([\d.]+)\]', route_text.split('const gps = [')[1].split('];')[0])
route = [((float(lon) - 105.853) * 50000, (21.0285 - float(lat)) * 53500) for lat, lon in latitude_longitude]
frontages = {int(item) for item in json.loads((src / 'hanoi-frontages.json').read_text(encoding='utf-8'))}
landmarks = {'hotel': 37933426, 'exchange': 1087647923, 'bank': 170207454,
             'operaHotel': 222427943, 'flamingo': 858616444, 'agrexport': 1087647919,
             'operaOffices': 1582903232, 'steakhouse': 737712419,
             'operaSquareOffice': 1582903233, 'formerHilton': 37933051,
             'tranPhu': 704147271, 'sunCity': 704147266, 'acb': 704147255,
             'educationNews': 1556488716, 'pvcomBank': 861296607,
             'tachSpaces': 675364233, 'kimDong': 863234970, 'theCrown': 1361717027,
             'hangBaiCorner': 1046076072, 'house1886': 1046076071, 'patisserie': 1117241077,
             'silkPath': 1558049339, 'baTrieuCorner': 701882896, 'hangTrongPost': 1582903193,
             'theodore': 1504279087, 'highlandsLake': 1117853758, 'newspaper': 842605285,
             'apricot': 701605966, 'thuyTa': 1117240270, 'noteCoffee': 1117240274,
             'squareCoffee': 1510715742, 'squareCorner': 1510715740,
             'squareScreen': 1428301215}
frontages.update(landmarks.values())
# These island buildings have dedicated models. Their surveyed outlines
# must never also be extruded as generic skyline blocks above those models.
frontages.update({178995262, 178995269, 178995271})
survey = json.loads((src / 'hanoi-survey.json').read_text(encoding='utf-8'))
surveyed_trees = {tree[0] for tree in survey['trees']}

def tags(element):
    return {tag.get('k'): tag.get('v') for tag in element.findall('tag')}

def course_distance(point):
    x,z=point
    best=math.inf
    for (ax,az),(bx,bz) in zip(route,route[1:]+route[:1]):
        dx,dz=bx-ax,bz-az
        t=max(0,min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)))
        best=min(best,(x-ax-t*dx)**2+(z-az-t*dz)**2)
    return math.sqrt(best)

def number(value):
    found=re.fullmatch(r'(\d+(?:\.\d+)?)\s*(?:m)?',value or '')
    return float(found.group(1)) if found else 0

def centre(points):
    return tuple(sum(p[j] for p in points)/len(points) for j in range(2))

blocks, greens, canopies, sites = [], [], [], {}
for node in dataset.findall('node'):
    if int(node.get('id')) in surveyed_trees:
        continue
    info=tags(node)
    if info.get('natural')!='tree':
        continue
    p=nodes[node.get('id')]
    if 42 < course_distance(p) < 290:
        canopies.append([int(node.get('id')), *p, number(info.get('height'))])

for way in dataset.findall('way'):
    info=tags(way)
    ident=int(way.get('id'))
    points=[nodes[n.get('ref')] for n in way.findall('nd') if n.get('ref') in nodes]
    if len(points)<4 or points[0]!=points[-1]:
        continue
    outline=points[:-1]
    if len(set(outline))<3:
        continue
    if ident in landmarks.values():
        key=next(name for name,value in landmarks.items() if value==ident)
        sites[key]=outline
    distance=course_distance(centre(outline))
    if distance>450:
        continue
    if info.get('leisure') in {'park','garden'} or info.get('landuse') in {'grass','forest'} or info.get('natural')=='wood':
        if distance>46:
            greens.append(outline)
    building=info.get('building')
    if ident in frontages or not building or building in {'no','roof','construction','shed','garage'} or distance<38:
        continue
    stature=number(info.get('height'))
    storeys=number(info.get('building:levels'))
    if not (stature or storeys) or min(map(course_distance,outline))<24:
        continue
    # Height data is in real metres; projected horizontal distances in-game
    # are contracted. Inferred storey heights are reserved for the roofline.
    height=.64*(stature or (2.95*storeys+1.1))
    if 2<height<=70:
        blocks.append([ident,outline,round(height,2),info.get('roof:shape','')])

result={'source':'OpenStreetMap contributors / ODbL 1.0','blocks':blocks,'greens':greens,'trees':canopies,'sites':sites}
(src/'hanoi-context.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print({key:len(result[key]) for key in ('blocks','greens','trees','sites')})
