'use strict';

// Stock reports the completed file size rounded to two decimal places in MiB.
document.addEventListener('DOMContentLoaded', () => {
  const status = document.getElementById('importStatus');
  if (!status) return;
  const record = () => {
    const result = status.textContent.match(/✓ Importado \(([\d.]+) MB en [\d.]+s\) · ✅ en Stock/);
    const url = status.dataset.importUrl || document.getElementById('import-url')?.value.trim();
    if (!result || !url || /\s/.test(url)) return;
    const id = AdmiraImporter.videoId(url);
    const kind = status.dataset.importFormat || document.querySelector('input[name="import-fmt"]:checked')?.value;
    if (id && ['audio','video'].includes(kind)) {
      void chrome.storage.local.set({['import-size-' + id + '-' + kind]: Math.round(Number(result[1]) * 1048576)});
    }
  };
  new MutationObserver(record).observe(status, {childList:true, subtree:true, characterData:true});
  record();
}, {once:true});
