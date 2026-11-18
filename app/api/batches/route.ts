import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { canEdit, registerAndGetRole } from '../../roles';
import { BatchError, changeBatch, createBatch, getBatch } from '../../../db/batchStore';
import { pageIdentity } from '../../batchSources';
import type { AssetFetcher } from '../../batchSources';
import { loadPageUnits } from '../../pageUnits';
// Тексты и комментарии Раши/Тосафот читаются из статических файлов сайта (снимки); Sefaria с сервера отвечает отказом.
const assetFetcher=(request:Request):AssetFetcher=>{const binding=(env as unknown as {ASSETS?:{fetch:(request:Request)=>Promise<Response>}}).ASSETS;return (path)=>binding?binding.fetch(new Request(new URL(path,request.url))):fetch(new URL(path,request.url));};
async function editor(){const user=await getChatGPTUser();if(!user)throw new BatchError('Требуется вход',401);if(!canEdit(await registerAndGetRole(user)))throw new BatchError('Пакеты доступны редакторам',403);return user;}
const failure=(error:unknown)=>{console.error('Editorial batch failed',error instanceof Error?error.message:'unknown');return Response.json({error:error instanceof Error?error.message:'Не удалось сохранить пакет. Повторите попытку.'},{status:error instanceof BatchError?error.status:503});};
export async function GET(request:Request){try{
 const user=await editor(),url=new URL(request.url),tractate=url.searchParams.get('tractate')||'',page=url.searchParams.get('page')||'';
 pageIdentity(tractate,page);return Response.json({batch:await getBatch(env.DB,user.userId,tractate,page)},{headers:{'cache-control':'no-store'}});
}catch(e){return failure(e);}}
export async function POST(request:Request){try{
 const user=await editor(),raw=await request.text();if(raw.length>1500000)throw new BatchError('Ответ слишком большой');let input:Record<string,unknown>;try{input=JSON.parse(raw);}catch{throw new BatchError('Некорректный JSON');}
 if(!input||typeof input!=='object'||Array.isArray(input))throw new BatchError('Некорректный запрос');
 const {tractate,page,action}=input;if(typeof tractate!=='string'||typeof page!=='string'||typeof action!=='string')throw new BatchError('Не указан лист');
 const identity=pageIdentity(tractate,page),assets=assetFetcher(request);
 if(action==='start'){
  const existing=await getBatch(env.DB,user.userId,tractate,page);if(existing)return Response.json({batch:existing});
  const units=await loadPageUnits(env.DB,tractate,page,assets);
  return Response.json({batch:await createBatch(env.DB,user.userId,tractate,page,units)});
 }
 if(!Number.isInteger(input.revision)||!Number.isInteger(input.index))throw new BatchError('Не указана версия очереди');
 return Response.json({batch:await changeBatch(env.DB,user.userId,{tractate,page,action,revision:input.revision as number,index:input.index as number,draft:input.draft,nextIndex:input.nextIndex as number|undefined,rawInput:input.rawInput as string|undefined})});
}catch(e){return failure(e);}}
