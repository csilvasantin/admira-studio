'use strict';
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const exec = promisify(execFile);

// Probe only the completed local MP4, once per Telegram publication.
async function measureVideo(file, run = exec) {
  try {
    const {stdout} = await run(process.env.FFPROBE_BIN || '/opt/homebrew/bin/ffprobe', [
      '-v','error','-protocol_whitelist','file','-show_entries','format=duration',
      '-of','default=noprint_wrappers=1:nokey=1',file
    ], {timeout:15000,maxBuffer:16384});
    const seconds = Number(stdout.trim());
    if (Number.isFinite(seconds) && seconds > 0 && seconds <= 604800)
      return Math.round(seconds * 1000) / 1000 || null;
  } catch { /* Stock can still measure the movie header during upload. */ }
  return null;
}
module.exports = {measureVideo};
