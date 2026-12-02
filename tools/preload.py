"""Met à jour les <link rel="modulepreload"> de index.html (tous les modules JS chargés
en parallèle au lieu d'en cascade). Usage : python3 tools/preload.py"""
from pathlib import Path
import re

root = Path(__file__).resolve().parent.parent
mods = sorted(p.relative_to(root).as_posix() for p in (root / 'js').rglob('*.js'))
links = '\n'.join(f'  <link rel="modulepreload" href="{m}">' for m in mods)
html = (root / 'index.html').read_text()
block = f'  <!-- modulepreload:start -->\n{links}\n  <!-- modulepreload:end -->'
if '<!-- modulepreload:start -->' in html:
    html = re.sub(r'  <!-- modulepreload:start -->.*?<!-- modulepreload:end -->', block, html, flags=re.S)
else:
    html = html.replace('  <link rel="stylesheet" href="css/style.css">', '  <link rel="stylesheet" href="css/style.css">\n' + block)
(root / 'index.html').write_text(html)
print(len(mods), 'modules')
