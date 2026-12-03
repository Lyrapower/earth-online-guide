"""Rebuild action data strictly from the reader embedded in this distribution."""
import json,re,hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
html=(root/'index.html').read_text()
m=re.search(r'<script[^>]*id="data"[^>]*>(.*?)</script>',html,re.S)
if not m: raise SystemExit('Missing embedded reader data')
data=json.loads(m[1]); names={'ddj':('道德经','Tao Te Ching','James Legge (1891)'), 'sunzi':('孙子兵法','The Art of War','Lionel Giles (1910)'), 'shj':('山海经','Classic of Mountains and Seas',None),'nj':('黄帝内经',"The Yellow Emperor’s Inner Classic",None),'zz':('庄子','Zhuangzi','James Legge (1891)'),'yi':('周易','Book of Changes',None),'sj':('史记','Records of the Grand Historian',None)}
# In the repository, data/ is the published CC0 dataset and carries fields the page
# does not embed (hexagram lines, juan numbers, notes). This script never overwrites
# it: --check compares the embedded text with data/, and a rebuild writes only files
# that are missing (a package without data/), or anywhere with --out.
import sys
check='--check' in sys.argv
out=Path(sys.argv[sys.argv.index('--out')+1]) if '--out' in sys.argv else root/'data'
bad=0
for b,(zh,en,tr) in names.items():
 sections=[dict(title=c['t'],title_en=c.get('te'),subtitle=c.get('st'),group=c.get('g'),zh=c['zh'],en=c.get('en',[])) for c in data[b]]
 if check:
  cur=json.loads((root/'data'/f'{b}.json').read_text())['sections']
  diff=[i+1 for i,(x,y) in enumerate(zip(sections,cur)) if x['zh']!=y['zh'] or x['en']!=(y.get('en') or []) or x['title']!=y['title']]
  if len(cur)!=len(sections) or diff: bad+=1; print(b,'differs from data/: chapters',len(sections),len(cur),'first different',diff[:5])
  continue
 doc=dict(book=zh,book_en=en,english_translation=tr,sections=sections,provenance='Reconstructed from supplied index.html; edition and translation attribution inherited, not independently authenticated.')
 target=out/f'{b}.json'
 if target.exists() and '--out' not in sys.argv: print('kept',target.relative_to(root),'(exists; not overwritten)'); continue
 out.mkdir(parents=True,exist_ok=True)
 target.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n')
if check: print('embedded text vs data/:','all seven identical' if not bad else f'{bad} books differ'); sys.exit(1 if bad else 0)
print('Embedded reader payload SHA256:',hashlib.sha256(m[1].encode()).hexdigest())
