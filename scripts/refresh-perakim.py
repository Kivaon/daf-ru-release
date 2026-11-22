"""Снимок переков (глав) из индекса Sefaria: alt_structs.Chapters.wholeRef. Только ссылки и названия, без текстов."""
import datetime, json, pathlib, re, time, urllib.request, urllib.parse
root=pathlib.Path(__file__).resolve().parents[1]
catalog=re.findall(r'sefaria:"([^"]+)"', (root/'app/talmudCatalog.ts').read_text())
result={}
for name in catalog:
 url='https://www.sefaria.org/api/v2/raw/index/'+urllib.parse.quote(name)
 for attempt in range(3):
  try:
   with urllib.request.urlopen(url,timeout=60) as r:d=json.load(r)
   nodes=(d.get('alt_structs') or {}).get('Chapters',{}).get('nodes',[])
   out=[]
   for i,n in enumerate(nodes):
    m=re.match(r'^'+re.escape(name)+r' (\d+[ab]:\d+)-(\d+[ab]:\d+)$',n.get('wholeRef',''))
    if not m:raise ValueError(f'{name}: неожиданный wholeRef {n.get("wholeRef")}')
    titles={t['lang']:t['text'] for t in n.get('titles',[]) if t.get('primary')}
    out.append({'n':i+1,'he':titles.get('he',''),'en':titles.get('en',''),'start':m.group(1),'end':m.group(2)})
   result[name]=out;print(name,len(out),flush=True);break
  except Exception as e:
   if attempt==2:result[name]=[];print(name,'ОШИБКА',e,flush=True)
   else:time.sleep(2)
(root/'app/data/perakim.json').write_text(json.dumps({'fetchedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'tractates':result},ensure_ascii=False,separators=(',',':'))+'\n')
