"""Upgrade an idle Tube with clip support. Defaults to a read-only check."""
import argparse, datetime, pathlib, shutil, subprocess
def patch(src):
    if "require('./tube-montage.cjs')" in src:
        return src
    def once(old,new):
        nonlocal src
        if src.count(old)!=1:
            raise ValueError('Check anchor: '+old[:60])
        src=src.replace(old,new)
    once("capabilities:{clip:true}", "capabilities:{clip:true,montage:true,captions:true}")
    once("function tubeStartJob(url, fmt, clip = null)", "function tubeStartJob(url, fmt, clip = null, captions = false)")
    once("  function startDownload(plan) {", """  function startDownload(plan) {
    if (clip?.segments || (captions && fmt==='video')) {
      return require('./tube-montage.cjs').processEdit({url,fmt,id,clip,plan,bin:YT_DLP_BIN,limit:VIDEO_LIMIT}).then(result=>{
        Object.assign(job,result,{status:'done'});
        job.expiry=setTimeout(()=>tubeDisposeJob(id),10*60*1000);
        tubeJobEnded(job);
      });
    }""")
    once("job.error = error.message === 'import-too-large' ? error.message : 'import-download';",
         "job.error = ['import-timeout','import-edit-failed','import-clip-duration-mismatch','import-too-large'].includes(error.message) ? error.message : 'import-download';")
    once("state: job.status, ...(job.clip?", "state: job.status, ...(job.captions?{captions:job.captions}:{}), ...(job.clip?")
    anchor="const jobId = tubeStartJob(url, fmt, clip);"
    if src.count(anchor)!=2: raise ValueError('Unknown start endpoint')
    return src.replace(anchor,"const jobId = tubeStartJob(url, fmt, clip, body.captions===true);",1)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=pathlib.Path)
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    src=args.file.read_text()
    output=patch(src)
    subprocess.run(['node','--check'],input=output,text=True,check=True)
    if args.apply:
        if subprocess.run(['pgrep','-x','yt-dlp|ffmpeg'],stdout=subprocess.DEVNULL).returncode==0:
            raise SystemExit('Busy')
        stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        for name in ['tube-clip.cjs','tube-montage.cjs',args.file.name]:
            target=args.file.with_name(name)
            if target.exists():shutil.copy2(target,target.with_name(target.name+'.pre-1021-'+stamp))
            tmp=target.with_name(target.name+'.new-'+stamp)
            if name==args.file.name:
                shutil.copy2(target,tmp)
                tmp.write_text(output)
            else:shutil.copy2(pathlib.Path(__file__).with_name(name),tmp)
            tmp.replace(target)
        print('Backup .pre-1021-'+stamp)
    else:print('Patch verified, no changes')
