const test = require('node:test');
const assert = require('node:assert/strict');
const {measureVideo} = require('../scripts/tube-duration.cjs');

test('mide el MP4 terminado en segundos, con precisión de milisegundos', async () => {
  const file = '/tmp/clip de prueba.mp4';
  const duration = await measureVideo(file, async (bin,args,options) => {
    assert.ok(bin);
    assert.equal(args.at(-1),file);
    assert.equal(args[args.indexOf('-protocol_whitelist') + 1],'file');
    assert.ok(args.includes('format=duration'));
    assert.equal(options.timeout,15000);
    return {stdout:'37.175431\n'};
  });
  assert.equal(duration,37.175);
});

test('la publicación puede continuar si falta ffprobe o no hay duración válida', async () => {
  for (const stdout of ['','N/A','0','-1','Infinity','900000','0.00001']) {
    assert.equal(await measureVideo('video.mp4', async () => ({stdout})),null);
  }
  assert.equal(await measureVideo('video.mp4',async () => { throw Error('timeout'); }),null);
});
