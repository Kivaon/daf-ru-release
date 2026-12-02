import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {FeedbackError,feedbackAdminMessage,feedbackLink,feedbackUserMessage,parseFeedback} from '../app/feedbackModel.ts';
import {deliverFeedbackMail,listFeedback,saveFeedback,setFeedbackStatus} from '../db/feedbackStore.ts';

const migrate=(sql:DatabaseSync,files:string[])=>{for(const file of files)sql.exec(readFileSync(new URL(`../drizzle/${file}.sql`,import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));};
const wrap=(sql:DatabaseSync)=>({prepare(query:string){const run=(args:unknown[])=>{const r=sql.prepare(query).run(...args as never[]);return {meta:{changes:Number(r.changes)}};};
 return {bind(...args:unknown[]){return {run:async()=>run(args),first:async()=>sql.prepare(query).get(...args as never[])??null};}};}}) as unknown as D1Database;
const user={userId:'cf:a@example.com',email:'a@example.com',name:'Анна'};
const config={MAILJET_API_KEY:'k',MAILJET_SECRET_KEY:'s'};
const input=()=>parseFeedback({text:'  Опечатка в переводе  ',tractate:'Berakhot',ref:'2a:3',part:'translation',quote:'  слово   из текста ',target:{kind:'text',label:'Перевод',x:0.5,y:2},context:{url:'/?tractate=Berakhot',width:1280,height:800,device:'phone',theme:'dark',mode:'text',agent:'UA'}});

test('feedback input is cleaned, bounded and checked',()=>{
 const f=input();assert.equal(f.text,'Опечатка в переводе');assert.equal(f.quote,'слово из текста');assert.equal(f.part,'translation');assert.equal(f.target.y,1);assert.equal(f.context.device,'phone');
 assert.equal(parseFeedback({text:'x'.repeat(5000)}).text.length,2000);
 assert.equal(parseFeedback({text:'ui',part:'bogus'}).part,'other');assert.equal(parseFeedback({text:'ui',target:{kind:'ui',label:'Меню'}}).target.kind,'ui');
 for(const bad of [null,[],{},{text:'  '},{text:'a',tractate:'Nope'},{text:'a',tractate:'Berakhot',ref:'x'},{text:'a',ref:'2a:3'}])assert.throws(()=>parseFeedback(bad),FeedbackError);
});

test('letters: admin gets place and context, the author gets the thanks at the end',()=>{
 const row={id:'1',email:user.email,name:user.name,...input()};
 const admin=feedbackAdminMessage(row,'https://daf-ru.com/x');assert.match(admin.subject,/Брахот 2a:3/);assert.match(admin.body,/a@example\.com/);assert.match(admin.body,/Цитата: «слово из текста»/);assert.match(admin.body,/1280×800, телефон/);assert.match(admin.body,/https:\/\/daf-ru\.com\/\?tractate=Berakhot&daf=2a&ref=2a%3A3/);
 const own=feedbackUserMessage(row,'https://daf-ru.com');assert.match(own.body,/^Здравствуйте, Анна!/);assert.match(own.body,/Опечатка в переводе/);assert.match(own.body,/Спасибо за Ваш отзыв и помощь в развитии проекта!\n\nКоманда DAF-RU\n$/);
 assert.equal(feedbackLink('https://daf-ru.com','',''),'https://daf-ru.com/');
});

test('at most five feedbacks a day per user',async()=>{
 const sql=new DatabaseSync(':memory:');migrate(sql,['0016_feedback']);const db=wrap(sql),now=new Date('2026-12-02T10:00:00Z');
 for(let i=0;i<5;i++)await saveFeedback(db,user,input(),now);
 await assert.rejects(saveFeedback(db,user,input(),now),(e:unknown)=>e instanceof FeedbackError&&e.status===429);
 await saveFeedback(db,{...user,userId:'cf:b@example.com'},input(),now);
 await saveFeedback(db,user,input(),new Date('2026-12-03T10:00:01Z'));
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM feedback').get()!.n,7);
});

test('delivery sends one letter to the admin and one to the author, retries only the failed one',async()=>{
 const sql=new DatabaseSync(':memory:');migrate(sql,['0016_feedback']);const db=wrap(sql);await saveFeedback(db,user,input());
 const sent:string[]=[];let failUser=true;
 const fetcher=(async(_u:unknown,o:RequestInit)=>{const m=(JSON.parse(o.body as string).Messages as {To:{Email:string}[]}[])[0],to=m.To[0].Email;
  if(to===user.email&&failUser)return Response.json({Messages:[{Status:'error',Errors:[{ErrorCode:'x'}]}]},{status:400});sent.push(to);return Response.json({Messages:[{Status:'success',To:[{MessageUUID:'u'}]}]});}) as typeof fetch;
 await deliverFeedbackMail(db,config,'https://daf-ru.com',fetcher);
 let row=sql.prepare('SELECT admin_mail,user_mail,attempts,lease FROM feedback').get()!;assert.deepEqual({...row},{admin_mail:'sent',user_mail:'pending',attempts:1,lease:null});assert.deepEqual(sent,['info@daf-ru.com']);
 await deliverFeedbackMail(db,config,'https://daf-ru.com',fetcher);assert.equal(sent.length,1,'waits for the backoff');
 failUser=false;sql.exec('UPDATE feedback SET next_at=0');await deliverFeedbackMail(db,config,'https://daf-ru.com',fetcher);
 row=sql.prepare('SELECT admin_mail,user_mail FROM feedback').get()!;assert.deepEqual({...row},{admin_mail:'sent',user_mail:'sent'});assert.deepEqual(sent,['info@daf-ru.com','a@example.com']);
 await deliverFeedbackMail(db,config,'https://daf-ru.com',fetcher);assert.equal(sent.length,2);
 await deliverFeedbackMail(db,{},'https://daf-ru.com',fetcher);
});

test('gives up after the attempt limit',async()=>{
 const sql=new DatabaseSync(':memory:');migrate(sql,['0016_feedback']);const db=wrap(sql);await saveFeedback(db,user,input());
 const bad=(async()=>Response.json({Messages:[{Status:'error',Errors:[{ErrorCode:'x'}]}]},{status:400})) as typeof fetch;
 for(let i=0;i<10;i++){sql.exec('UPDATE feedback SET next_at=0');await deliverFeedbackMail(db,config,'https://daf-ru.com',bad);}
 const row=sql.prepare('SELECT admin_mail,user_mail,attempts FROM feedback').get()!;assert.deepEqual({...row},{admin_mail:'failed',user_mail:'failed',attempts:8});
});

const wrapAll=(sql:DatabaseSync)=>({prepare(query:string){const stmt=(args:unknown[])=>({run:async()=>{const r=sql.prepare(query).run(...args as never[]);return {meta:{changes:Number(r.changes)}};},first:async()=>sql.prepare(query).get(...args as never[])??null,all:async()=>({results:sql.prepare(query).all(...args as never[]).map(r=>({...r}))})});
 return {...stmt([]),bind(...args:unknown[]){return stmt(args);}};}}) as unknown as D1Database;

test('admin list: newest first, filtered by status, counts per status, status changes',async()=>{
 const sql=new DatabaseSync(':memory:');migrate(sql,['0016_feedback']);const db=wrapAll(sql);
 const ids:string[]=[];
 for(let i=0;i<3;i++)ids.push(await saveFeedback(db,{...user,userId:`cf:u${i}`},parseFeedback({text:`отзыв ${i}`,tractate:'Berakhot',ref:'2a:3',part:'rashi',target:{commentRef:'Rashi on Berakhot 2a:1:2'}}),new Date(2026,11,2,10,i)));
 let list=await listFeedback(db,'new');assert.deepEqual(list.items.map(i=>i.text),['отзыв 2','отзыв 1','отзыв 0']);assert.deepEqual(list.counts,{new:3,done:0,rejected:0});
 assert.equal(list.items[0].target.commentRef,'Rashi on Berakhot 2a:1:2');assert.equal(list.items[0].mail.admin,'pending');
 assert.equal(await setFeedbackStatus(db,ids[1],'done'),true);assert.equal(await setFeedbackStatus(db,ids[2],'rejected'),true);assert.equal(await setFeedbackStatus(db,'missing','done'),false);
 list=await listFeedback(db,'new');assert.deepEqual(list.items.map(i=>i.text),['отзыв 0']);assert.deepEqual(list.counts,{new:1,done:1,rejected:1});
 assert.deepEqual((await listFeedback(db,'done')).items.map(i=>i.text),['отзыв 1']);assert.equal((await listFeedback(db,'all')).items.length,3);
 await setFeedbackStatus(db,ids[1],'new');assert.equal((await listFeedback(db,'new')).items.length,2);
});
