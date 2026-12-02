import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {ASSIGNABLE_ROLES,canComment,canEditRole,hasRole,normalizeRole,ROLES} from '../app/roleModel.ts';
import {userMailMessage} from '../db/userMail.ts';

test('statuses grow in rights: guest < reader < commenter < editor < admin',()=>{
 assert.deepEqual(ROLES,['guest','reader','commenter','editor','admin']);
 assert.deepEqual(ROLES.map(canComment),[false,false,true,true,true]);
 assert.deepEqual(ROLES.map(canEditRole),[false,false,false,true,true]);
 assert.ok(hasRole('admin','editor')&&!hasRole('reader','commenter'));
 assert.deepEqual([...ASSIGNABLE_ROLES],['reader','commenter','editor']);
});

test('unknown stored role falls back to the lowest user status, never to guest or admin',()=>{
 for(const value of [undefined,null,'','root','guest','Admin'])assert.equal(normalizeRole(value),'reader');
 for(const value of ['reader','commenter','editor','admin'])assert.equal(normalizeRole(value),value);
});

test('migration 0018 turns existing readers into commenters and keeps editors and admins',()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../drizzle/0002_user_roles.sql',import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
 for(const [id,role] of [['a','reader'],['b','editor'],['c','admin'],['d','reader']])sql.prepare("INSERT INTO users(user_id,email,name,role,created_at,updated_at) VALUES(?,?,?,?,'t','t')").run(id,id+'@e.example',id,role);
 sql.exec(readFileSync(new URL('../drizzle/0018_commenter_role.sql',import.meta.url),'utf8'));
 assert.deepEqual(sql.prepare('SELECT user_id AS id,role FROM users ORDER BY user_id').all().map(r=>({...r})),[{id:'a',role:'commenter'},{id:'b',role:'editor'},{id:'c',role:'admin'},{id:'d',role:'commenter'}]);
});

test('commenter letter explains the pointer and the daily limit',()=>{
 const letter=userMailMessage('commenter','Анна','https://site.example/x');
 assert.match(letter.subject,/задавать вопросы/);assert.match(letter.body,/^Здравствуйте, Анна!/);assert.match(letter.body,/указк/);assert.match(letter.body,/до 5 сообщений/);assert.match(letter.body,/\n\nКоманда DAF-RU\n$/);
});
