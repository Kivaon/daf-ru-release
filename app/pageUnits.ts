import { articleRows, BatchError } from '../db/batchStore';
import { buildUnits, continues, loadBundle, pageIdentity } from './batchSources';
import type { AssetFetcher, Bundle } from './batchSources';
import type { Unit } from './batchModel';

/** Статьи (единицы) стороны листа: границы составных реплик определяются так же, как в пакетном редакторе. */
export async function loadPageUnits(db:D1Database,tractate:string,page:string,assets:AssetFetcher):Promise<Unit[]>{
  const identity=pageIdentity(tractate,page),keys=[identity.previous,page,identity.next].filter((p):p is string=>!!p),bundles=await Promise.all(keys.map(key=>loadBundle(tractate,key,assets)));
  // Continue outward when a fragment spans more than two sides. Fail closed at a bounded limit.
  for(let i=0;i<6;i++){
   const left=bundles[0],right=bundles.at(-1)!,prev=pageIdentity(tractate,left.page).previous,next=pageIdentity(tractate,right.page).next;
   const needLeft=left.parts.length===1&&bundles.length>1&&continues(left,bundles[1])&&prev;
   const needRight=right.parts.length===1&&bundles.length>1&&continues(bundles.at(-2)!,right)&&next;
   if(!needLeft&&!needRight)break;if(i===5)throw new BatchError('Слишком длинная составная реплика; подготовьте её отдельно');
   if(needLeft)bundles.unshift(await loadBundle(tractate,needLeft,assets));if(needRight)bundles.push(await loadBundle(tractate,needRight,assets));
  }
  const rows=await articleRows(db,tractate,bundles.flatMap(b=>b.parts.map(p=>p.ref)));
  // A saved unit is authoritative for its membership; fetch any missing source pages.
  const extra=new Set<string>();for(const row of rows)if(row.unit_ref)for(const part of JSON.parse(row.parts_json||'[]') as {ref:string}[]){const key=part.ref.split(':')[0];if(!bundles.some(b=>b.page===key))extra.add(key);}
  if(extra.size>6)throw new BatchError('Нужна отдельная проверка границ составной статьи');
  bundles.push(...await Promise.all([...extra].map(key=>loadBundle(tractate,key,assets))));
  const current=bundles.find(b=>b.page===page) as Bundle,units=buildUnits(tractate,current,bundles,rows);
  return units;
}
