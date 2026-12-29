# Turns the built site into files that work from any folder, inside a shell page.
import sys,re,shutil,pathlib
src,out=map(pathlib.Path,sys.argv[1:3]); shutil.rmtree(out,ignore_errors=True); out.mkdir(parents=True)
shutil.copytree(src/'_astro',out/'files'); shutil.copy(src/'favicon.svg',out)
for c in (out/'files').glob('*.css'):
    c.write_text(c.read_text().replace('/_astro/','./'))
words=src/'treasure-word'/'words.txt'
if words.exists(): shutil.copy(words,out/'files'/'words.txt')
for j in (out/'files').glob('*.js'):
    t=j.read_text()
    n=t.replace('`/_astro/','`./').replace('`/treasure-word/words.txt`','`./files/words.txt`')
    if n!=t: j.write_text(n)
    if re.search(r'["`\']/(_astro|treasure-word/)',n): print('absolute path in',j.name)
nav='''<script>addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="/"]');if(!a)return;const h=a.getAttribute('href'),m=h.match(/^\\/([\\w-]*)\\/?([?#].*)?$/);if(m)a.setAttribute('href',(m[1]||'home')+'.html'+(m[2]||''))})</script>'''
pages={'home':src/'index.html'}
for d in src.iterdir():
    if d.is_dir() and (d/'index.html').exists(): pages[d.name]=d/'index.html'
for name,p in pages.items():
    s=p.read_text().replace('/_astro/','./files/').replace('href="/favicon.svg"','href="./favicon.svg"')
    s=s.replace('</body>',nav+'</body>'); assert nav in s
    (out/f'{name}.html').write_text(s)
desc=sys.argv[3]
(out/'index.html').write_text(f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Gaming Treasure preview</title>
<meta name="claude:search" content="{desc}">
<meta name="robots" content="noindex">
<style>html,body{{margin:0;height:100%;background:#0E3B43;overflow:hidden}}iframe{{display:block;border:0;width:100%;height:100vh;height:100dvh}}</style></head>
<body><iframe src="home.html" title="Gaming Treasure"></iframe></body></html>''')
print(sorted(x.name for x in out.iterdir()), sum(f.stat().st_size for f in out.rglob('*') if f.is_file()))
