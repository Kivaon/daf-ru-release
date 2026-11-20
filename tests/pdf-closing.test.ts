import {test} from 'node:test';
import assert from 'node:assert/strict';
import {closingHeadlineItems,formulaWordCount,isClosingFormula} from '../app/pdfClosing.ts';

// Строки из настоящего PDF Бехорот 61a (shas.org): шрифт заголовка g_d0_f4, высота 17; текст Гемары — высота 14.
const GEMARA=14;
const item=(str:string,height:number,y:number,fontName='g_d0_f4')=>({str,height,fontName,transform:[1,0,0,1,0,y]});

test('обе строки заголовка конца трактата найдены',()=>{
 const one=item('‰Ó‰· ¯˘ÚÓ ÍÏÚ Ô¯„‰',17,642), two=item('˙Â¯ÂÎ· ˙ÎÒÓ ‰Ï ‡˜ÈÏÒÂ',17,625);
 const body=item('àäå',14,376,'g_d0_f5'), header=item('˙Â¯ÂÎ·',23,1149,'g_d0_f1');
 const found=closingHeadlineItems([body,one,header,two],GEMARA);
 assert.deepEqual([...found],[one,two]);
});

test('вторая строка длинного заголовка без «הדרן» присоединяется по шрифту и размеру',()=>{
 const first=item('‰Ó‰· ¯˘ÚÓ ÍÏÚ Ô¯„‰',17,642), next=item('„Ú ÌÈÏÂ',17,625), far=item('„Ú ÌÈÏÂ',17,300);
 const found=closingHeadlineItems([first,next,far],GEMARA);
 assert.ok(found.has(next));
 assert.ok(!found.has(far));
});

test('текст без заголовка формулы, колонтитул и слишком крупный текст не принимаются',()=>{
 assert.equal(closingHeadlineItems([item('àäå',14,376,'g_d0_f5')],GEMARA).size,0);
 assert.equal(closingHeadlineItems([item('˙Â¯ÂÎ·',23,1149,'g_d0_f1')],GEMARA).size,0);
 assert.equal(closingHeadlineItems([item('‰Ó‰· ¯˘ÚÓ ÍÏÚ Ô¯„‰',14,642)],GEMARA).size,0);
 assert.equal(closingHeadlineItems([item('‰Ó‰· ¯˘ÚÓ ÍÏÚ Ô¯„‰',40,642)],GEMARA).size,0);
});

test('реплика Sefaria — формула конца главы или трактата',()=>{
 assert.ok(isClosingFormula('הֲדַרַן עֲלָךְ מַעְשַׂר בְּהֵמָה וּסְלִיקָא לַהּ מַסֶּכֶת בְּכוֹרוֹת'));
 assert.ok(isClosingFormula('<strong>הֲדַרַן עֲלָךְ עַל אֵלּוּ מוּמִין.</strong>'.replace(/<[^>]+>/g,'')));
 assert.ok(!isClosingFormula('גְּמָ׳ כׇּל הָנֵי לְמָה לִי?'));
 assert.equal(formulaWordCount('הֲדַרַן עֲלָךְ עַל אֵלּוּ מוּמִין.'),5);
});
