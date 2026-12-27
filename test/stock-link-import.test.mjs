import test from 'node:test';
import assert from 'node:assert/strict';
import {importLinks, sourceMatcher} from '../assets/stock-link-import.mjs';

const short = 'https://www.youtube.com/shorts/ABC_d-Efghi';
const shared = short + '?si=test&t=13&end=43';

test('Stock keeps full video links, time markers and separate lines for a batch', () => {
  assert.deepEqual(importLinks('  ' + shared + '  '), [shared]);
  assert.deepEqual(importLinks('youtu.be/ABC_d-Efghi?t=15'), ['https://youtu.be/ABC_d-Efghi?t=15']);
  assert.deepEqual(importLinks(short + '\r\nhttps://t.me/channel/12\n' + short), [short,'https://t.me/channel/12']);
  for (const host of ['vimeo.com','x.com','twitter.com','vm.tiktok.com','www.instagram.com','linkedin.com','lnkd.in']) {
    assert.deepEqual(importLinks('https://' + host + '/example'), ['https://' + host + '/example']);
  }
});

test('plain queries, mixed text, unrelated sites and invalid URLs never trigger paste imports', () => {
  for (const s of ['', '#3271', 'mi vídeo', 'lee ' + short, short + '\ntexto', 'https://youtube.com.invalid/path',
    'https://notyoutube.com/a', 'javascript:alert(0)', 'https://username@youtu.be/ABC_d-Efghi',
    'https://youtu.be:9000/x', 'https://localhost/a', 'http://127.0.0.1/x']) {
    assert.deepEqual(importLinks(s), [], s);
    assert.equal(sourceMatcher(s), null, s);
  }
});

test('matching a shared link uses the case-sensitive YouTube ID across Shorts, watch and youtu.be', () => {
  const match = sourceMatcher(shared);
  for (const prompt of [short, 'https://youtu.be/ABC_d-Efghi?si=other', 'https://www.youtube.com/watch?v=ABC_d-Efghi']) {
    assert.equal(match({prompt}), true);
  }
  for (const prompt of [short.toLowerCase(), short+'Z', 'https://other.invalid/ABC_d-Efghi', '', null]) {
    assert.equal(match({prompt}), false);
  }
  assert.equal(sourceMatcher('https://t.me/news/33')({prompt:'https://t.me/news/33'}), true);
});
