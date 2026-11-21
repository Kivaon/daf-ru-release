import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {diburOf,sourceComments} from '../app/sefariaLinks.ts';
import {linksFromCommentSnapshot} from '../app/sefariaSnapshot.ts';

test('Тосафот «дибур. текст» без жирного и без тире: дибур — до первой точки',()=>{
 assert.equal(diburOf("מתני' ארבעה ראשי שנים הן. בכל דוכתי תני הן כדאשכחן הכא ובפ' בתרא דשבועות","מתני' ארבעה ראשי שנים הן. בכל דוכתי תני הן כדאשכחן הכא ובפ' בתרא דשבועות"),"מתני' ארבעה ראשי שנים הן");
 assert.equal(diburOf("למלכים. פי' בקונטרס משום שלום מלכות","למלכים. פי' בקונטרס משום שלום מלכות"),'למלכים');
 assert.equal(diburOf('לשטרות דתנן שטרי חוב המוקדמים. פירש בקונטרס שאם לא קבעו','לשטרות דתנן שטרי חוב המוקדמים. פירש בקונטרס שאם לא קבעו'),'לשטרות דתנן שטרי חוב המוקדמים');
});

test('без точки в первых словах дибур не длиннее 12 слов, а не весь комментарий',()=>{
 const text=Array.from({length:60},(_,i)=>'слово'+i).join(' ');
 assert.equal(diburOf(text,text).split(' ').length,12);
});

test('короткий комментарий из одного слова остаётся как есть',()=>{
 assert.equal(diburOf('ולרגלים','ולרגלים'),'ולרגלים');
 assert.equal(diburOf('ולרגלים.','ולרגלים.'),'ולרגלים');
});

test('Бехорот: тире после дибура работает как раньше, в том числе с двоеточием',()=>{
 assert.equal(diburOf("מתני' הלוקח עובר חמורו - ובכור הוא ועדיין הוא בעובר","מתני' הלוקח עובר חמורו - ובכור הוא ועדיין הוא בעובר"),"מתני' הלוקח עובר חמורו");
 assert.equal(diburOf("מתני' ארבעה ראשי שנים: למלכים - רגילים היו למנות","מתני' ארבעה ראשי שנים: למלכים - רגילים היו למנות"),"מתני' ארבעה ראשי שנים: למלכים");
 assert.equal(diburOf('ת"ש - דמיירי בעובר:','ת"ש - דמיירי בעובר:'),'ת"ש');
});

test('жирное <b> важнее любых разделителей',()=>{
 const he="<b>ארבעה ראשי שנים הן.</b> בכל דוכתי תני הן. ועוד";
 assert.equal(diburOf(he,"ארבעה ראשי שנים הן. בכל דוכתי תני הן. ועוד"),'ארבעה ראשי שנים הן');
});

test('настоящий снимок Рош ха-Шана 2а: дибуры Тосафот короткие',()=>{
 const snapshot=JSON.parse(readFileSync(new URL('../public/comments/Rosh_Hashanah/2a.json',import.meta.url),'utf8'));
 const refs=Array.from({length:12},(_,i)=>`2a:${i+1}`);
 const comments=sourceComments(linksFromCommentSnapshot(snapshot),'Rosh Hashanah',refs);
 const tosafot=comments.filter(item=>item.commentator==='Tosafot');
 assert.ok(tosafot.length>=3);
 for(const item of tosafot) assert.ok(item.dibur.split(/\s+/).length<=12,`${item.ref}: ${item.dibur}`);
 assert.equal(comments.find(item=>item.ref==='Tosafot on Rosh Hashanah 2a:1:1')!.dibur,"מתני' ארבעה ראשי שנים הן");
 assert.equal(comments.find(item=>item.ref==='Rashi on Rosh Hashanah 2a:1:1')!.dibur,"מתני' ארבעה ראשי שנים: למלכים");
});
