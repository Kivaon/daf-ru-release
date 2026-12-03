import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { registerAndGetRole } from "../../roles";
import { queueUserMail } from "../../../db/userMail";
import { deleteUser } from "../../../db/userAdmin";
import { ASSIGNABLE_ROLES, ROLES } from "../../roleModel";
import type { AssignableRole } from "../../roleModel";

export async function GET(){
  const user=await getChatGPTUser(), role=await registerAndGetRole(user);
  if(role!=="admin")return Response.json({error:"Недостаточно прав"},{status:403});
  const rows=(await env.DB.prepare("SELECT user_id AS userId,email,name,role,created_at AS createdAt,updated_at AS updatedAt FROM users ORDER BY created_at DESC").all()).results;
  return Response.json({users:rows});
}

export async function PATCH(request:Request){
  const user=await getChatGPTUser(), role=await registerAndGetRole(user);
  if(role!=="admin")return Response.json({error:"Недостаточно прав"},{status:403});
  const body=await request.json() as {userId?:unknown;role?:unknown};
  const userId=typeof body.userId==="string"?body.userId:"", nextRole=body.role;
  if(!userId||typeof nextRole!=="string"||!(ASSIGNABLE_ROLES as readonly string[]).includes(nextRole))return Response.json({error:"Некорректные данные"},{status:400});
  const target=await env.DB.prepare("SELECT email,name,role FROM users WHERE user_id = ?").bind(userId).first<{email:string;name:string;role:string}>(), now=new Date().toISOString();
  await env.DB.prepare("UPDATE users SET role = ?, updated_at = ? WHERE user_id = ? AND role != 'admin'").bind(nextRole,now,userId).run();
  const rank=(value:string)=>ROLES.indexOf(value as never), next=nextRole as AssignableRole;
  // Письмо только при повышении: в комментаторы — с «зарегистрированного»; в редакторы — с любого низшего статуса.
  if(target&&target.role!=="admin"&&rank(next)>rank(target.role)&&(next==="commenter"||next==="editor")){try{await queueUserMail(env.DB,next,{userId,email:target.email,name:target.name},now).run();}catch{console.error("Role mail not queued");}}
  return Response.json({ok:true,userId,role:next});
}

export async function DELETE(request:Request){
  const user=await getChatGPTUser(), role=await registerAndGetRole(user);
  if(role!=="admin")return Response.json({error:"Недостаточно прав"},{status:403});
  const body=await request.json() as {userId?:unknown};
  const userId=typeof body.userId==="string"?body.userId:"";
  if(!userId||userId===user?.userId)return Response.json({error:"Некорректные данные"},{status:400});
  const result=await deleteUser(env.DB,userId);
  return result.ok?Response.json({ok:true,userId}):Response.json({error:result.error},{status:result.status});
}
