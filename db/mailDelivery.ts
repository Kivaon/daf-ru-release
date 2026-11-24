import {allReady,sendMail} from './mailJobs.ts';
import type {MailConfig} from './mailJobs.ts';
import type {SavedRow} from '../app/batchModel.ts';
import type {Requirement} from '../app/translationMapModel.ts';
import {loadBundle} from '../app/batchSources.ts';
import {TRACTATES} from '../app/talmudCatalog.ts';
import {articleMailLink} from './mailLinks.ts';
type MailJob={id:string;tractate:string;refs_json:string;before_json:string;attempts:number};
type ReadyJob={job:MailJob;refs:string[];title:string};
/** Сколько заданий очереди разбирается за один проход: все готовые уходят одним письмом. */
export const MAIL_BATCH=150;
const pageOf=(ref:string)=>ref.split(':')[0];
const compact=(refs:string[])=>refs.length>2?`${refs[0]}–${refs.at(-1)}`:refs.join(', ');
/** Одно письмо на все готовые статьи прохода: статьи сгруппированы по масехтам и листам, у каждого листа своя ссылка. Одна статья — прежнее письмо. */
export function digestMail(ready:ReadyJob[],siteOrigin:string,author:string){
 if(ready.length===1){
  const {job,refs,title}=ready[0],tractate=TRACTATES.find(t=>t.sefaria===job.tractate)?.ru||job.tractate;
  return {subject:`DAF-RU: ${tractate} ${refs.join(', ')} — статья готова`,body:`${title}\n\nТрактат: ${tractate}\nРеплики: ${refs.join(', ')}\nРедактор: ${author||'Редактор DAF-RU'}\n\nПеревод, объяснение и предусмотренные источником комментарии заполнены.\n\nОткрыть страницу: ${articleMailLink(siteOrigin,job.tractate,refs[0])}`};
 }
 const byTractate=new Map<string,Map<string,ReadyJob[]>>();
 for(const item of ready){const pages=byTractate.get(item.job.tractate)??new Map<string,ReadyJob[]>();const page=pageOf(item.refs[0]);pages.set(page,[...(pages.get(page)??[]),item]);byTractate.set(item.job.tractate,pages);}
 const names=[...byTractate.keys()].map(key=>TRACTATES.find(t=>t.sefaria===key)?.ru||key);
 const blocks=[...byTractate].map(([key,pages])=>{
  const name=TRACTATES.find(t=>t.sefaria===key)?.ru||key;
  const lines=[...pages].sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true})).map(([page,items])=>`  Лист ${page}: ${items.length} ${items.length===1?'статья':'статей'} (${items.map(item=>compact(item.refs)).join(', ')})\n  ${articleMailLink(siteOrigin,key,items[0].refs[0])}`);
  return `${name}:\n${lines.join('\n')}`;
 });
 return {subject:`DAF-RU: готово статей: ${ready.length} — ${names.join(', ')}`,body:`Готово статей: ${ready.length}\n\n${blocks.join('\n\n')}\n\nПеревод, объяснение и предусмотренные источником комментарии заполнены.`};
}
/** Письма уходят не чаще одной пачки в час: у бесплатного Mailjet суточный лимит 200 писем, а массовая публикация порождает сотни готовых статей. */
export const MAIL_MIN_INTERVAL_MS=60*60*1000;
export async function deliverMail(db:D1Database,config:MailConfig,siteOrigin:string,options:{minIntervalMs?:number}={}){
 if(!config.MAILJET_API_KEY||!config.MAILJET_SECRET_KEY)return;
 const now=Date.now(),minInterval=options.minIntervalMs??MAIL_MIN_INTERVAL_MS;
 if(minInterval>0){const last=await db.prepare("SELECT MAX(next_at) AS at FROM mail_jobs WHERE status='sent'").first<{at:number|null}>();if(last?.at&&now-Number(last.at)<minInterval)return;}
 const due=(await db.prepare("SELECT * FROM mail_jobs WHERE status='pending' AND next_at<=? ORDER BY created_at LIMIT ?").bind(now,MAIL_BATCH).all<MailJob>()).results;
 if(!due.length)return;const lease=crypto.randomUUID();
 const claims=await db.batch(due.map(job=>db.prepare("UPDATE mail_jobs SET lease=?,next_at=? WHERE id=? AND status='pending' AND next_at<=?").bind(lease,now+60000,job.id,now)));
 const mine=due.filter((_,index)=>claims[index].meta.changes===1);if(!mine.length)return;
 const writes:D1PreparedStatement[]=[],ready:ReadyJob[]=[],cache=new Map<string,Requirement[]>();
 const fail=(job:MailJob,error:unknown)=>writes.push(db.prepare('UPDATE mail_jobs SET attempts=attempts+1,error=?,lease=NULL,next_at=? WHERE id=? AND lease=?').bind(error instanceof Error?error.message.slice(0,400):'Ошибка отправки',now+Math.min(86400000,60000*2**Math.min(job.attempts,10)),job.id,lease));
 for(const job of mine)try{
  const refs=JSON.parse(job.refs_json) as string[],rows=(await db.prepare("SELECT * FROM articles WHERE status='published' AND tractate=? AND ref IN (SELECT value FROM json_each(?))").bind(job.tractate,job.refs_json).all<SavedRow>()).results;
  const requirements=new Map<string,Requirement>();
  for(const page of new Set(refs.map(pageOf))){
   const key=`${job.tractate}|${page}`;let items=cache.get(key);
   if(!items){
    const cached=await db.prepare('SELECT requirements_json FROM translation_map_sources WHERE tractate=? AND page=?').bind(job.tractate,page).first<{requirements_json:string}>();
    if(cached)items=JSON.parse(cached.requirements_json) as Requirement[];else{
     const bundle=await loadBundle(job.tractate,page);items=bundle.parts.map(p=>({ref:p.ref,rashi:p.rashi.map(c=>c.ref),tosafot:p.tosafot.map(c=>c.ref)}));
     await db.prepare('INSERT INTO translation_map_sources(tractate,page,requirements_json,fetched_at) VALUES(?,?,?,?) ON CONFLICT(tractate,page) DO NOTHING').bind(job.tractate,page,JSON.stringify(items),new Date().toISOString()).run();
    }
    cache.set(key,items);
   }
   for(const item of items)requirements.set(item.ref,item);
  }
  if(allReady(refs,JSON.parse(job.before_json),requirements)){writes.push(db.prepare("UPDATE mail_jobs SET status='suppressed',lease=NULL,error=NULL WHERE id=? AND lease=?").bind(job.id,lease));continue;}
  if(!allReady(refs,rows,requirements)){writes.push(db.prepare('UPDATE mail_jobs SET lease=NULL,next_at=? WHERE id=? AND lease=?').bind(now+86400000,job.id,lease));continue;}
  ready.push({job,refs,title:rows[0].title});
 }catch(error){fail(job,error);}
 if(ready.length){
  try{
   const author=ready.length===1?(await db.prepare('SELECT name FROM users WHERE user_id=(SELECT author_user_id FROM articles WHERE tractate=? AND ref=?)').bind(ready[0].job.tractate,ready[0].refs[0]).first<{name:string}>())?.name||'':'';
   const mail=digestMail(ready,siteOrigin,author),messageId=await sendMail(config,ready.length===1?ready[0].job.id:`digest:${ready.map(item=>item.job.id).sort().join('|')}`,mail.subject,mail.body);
   for(const item of ready)writes.push(db.prepare("UPDATE mail_jobs SET status='sent',message_id=?,next_at=?,lease=NULL,error=NULL WHERE id=? AND lease=?").bind(messageId,now,item.job.id,lease));
  }catch(error){for(const item of ready)fail(item.job,error);}
 }
 for(let index=0;index<writes.length;index+=50)await db.batch(writes.slice(index,index+50));
}
