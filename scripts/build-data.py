"""Rebuild action data strictly from the reader embedded in this distribution."""
import json,re,hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
html=(root/'index.html').read_text()
m=re.search(r'<script[^>]*id="data"[^>]*>(.*?)</script>',html,re.S)
if not m: raise SystemExit('Missing embedded reader data')
data=json.loads(m[1]); names={'ddj':('道德经','Tao Te Ching','James Legge (1891)'), 'sunzi':('孙子兵法','The Art of War','Lionel Giles (1910)'), 'shj':('山海经','Classic of Mountains and Seas',None),'nj':('黄帝内经',"The Yellow Emperor’s Inner Classic",None),'zz':('庄子','Zhuangzi','James Legge (1891)'),'yi':('周易','Book of Changes',None),'sj':('史记','Records of the Grand Historian',None)}
(root/'data').mkdir(exist_ok=True)
for b,(zh,en,tr) in names.items():
 sections=[dict(title=c['t'],title_en=c.get('te'),subtitle=c.get('st'),group=c.get('g'),zh=c['zh'],en=c.get('en',[])) for c in data[b]]
 doc=dict(book=zh,book_en=en,english_translation=tr,sections=sections,provenance='Reconstructed from supplied index.html; edition and translation attribution inherited, not independently authenticated.')
 (root/'data'/f'{b}.json').write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n')
print('Built seven datasets from embedded reader; embedded payload SHA256:',hashlib.sha256(m[1].encode()).hexdigest())
