import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyIconStyle,joinEntryText} from '../app/copyWord.ts';

test('текст статьи: пустые блоки выброшены, блоки через пустую строку, лишние пустые строки сжаты',()=>{
 assert.equal(joinEntryText(['בְּהֵמָה сущ.\n\n\n\nскот; животное','','  \n ','בהמה טהורה — чистое животное  ']),'בְּהֵמָה сущ.\n\nскот; животное\n\nבהמה טהורה — чистое животное');
 assert.equal(joinEntryText(['כרבי — как рабби ▼']),'כרבי — как рабби');
 assert.equal(joinEntryText([]),'');
 assert.equal(joinEntryText(['  ','\n']),'');
});

test('устройства Apple получают значок в стиле Apple',()=>{
 assert.equal(copyIconStyle('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'),'apple');
 assert.equal(copyIconStyle('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'),'apple');
 assert.equal(copyIconStyle('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'),'apple');
 assert.equal(copyIconStyle('Mozilla/5.0','MacIntel'),'apple');
});

test('Android, Windows и прочие получают значок Material',()=>{
 assert.equal(copyIconStyle('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'),'material');
 assert.equal(copyIconStyle('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36','Win32'),'material');
 assert.equal(copyIconStyle(''),'material');
});
