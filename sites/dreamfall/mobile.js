// Keep the video on disk, including when the native Save As API is absent.
let activeWorker, temporary, resultURL, shareFile, cancelMobile;
const directory=async()=> (await navigator.storage.getDirectory()).getDirectoryHandle('dreamfall-exports',{create:true});
async function forget(name){
 if(!name)return;
 try{await (await directory()).removeEntry(name)}catch{}
}
async function discard(){
 if(resultURL)URL.revokeObjectURL(resultURL);
 resultURL=null;shareFile=null;
 $('ready').hidden=true;$('downloadMix').removeAttribute('href');
 const previous=temporary;temporary=null;await forget(previous);
}
$('discard').onclick=discard;
$('shareMix').onclick=async()=>{
 try{await navigator.share({files:[shareFile]})}
 catch(e){if(e.name!=='AbortError')say('Use Download mix to save the video instead.')}
};
async function exportPortable(video,music,settings,voice){
 if(!navigator.storage?.getDirectory)
  throw Error('This browser lacks temporary file storage. Use an updated Safari or Chrome window outside private mode.');
 await discard();
 const estimate=await navigator.storage.estimate?.().catch(()=>null);
 if(estimate&&estimate.quota-estimate.usage<video.size*1.04)throw Error('Free up space on your device before exporting.');
 const folder=await directory().catch(()=>{throw Error('Temporary storage is unavailable. Use a regular tab outside private browsing and check free space.')});
 const name=temporary=Date.now()+'-'+crypto.randomUUID()+'.webm';
 const suggested='Dreamfall-'+voice+'-mix.webm';
 let wake;
 try{
  wake=await navigator.wakeLock?.request('screen').catch(()=>null);
  const left=music.getChannelData(0).slice(),right=music.getChannelData(Math.min(1,music.numberOfChannels-1)).slice();
  const gains=Float32Array.from({length:Math.ceil(music.duration*50)+1},(_,i)=>Math.min(1,settings.volume*shape(settings,i/50)));
  const duration=v.duration;
  await new Promise((resolve,reject)=>{
   const worker=activeWorker=new Worker('./mobile-worker.js',{type:'module'});
   cancelMobile=()=>reject(new DOMException('Cancelled','AbortError'));
   $('cancel').hidden=false;
   worker.onerror=e=>reject(Error(e.message||'The export worker stopped. Check storage and retry.'));
   worker.onmessage=({data})=>{
    if(data.error)reject(Error(data.error));
    else if(data.done)resolve();
    else say('Exporting '+voice+' · '+data.pct+'% · Keep this tab open.');
   };
   worker.postMessage({name,video,left,right,gains,offset:settings.offset,start:settings.start,duration},[left.buffer,right.buffer,gains.buffer]);
  });
  const file=await (await folder.getFileHandle(name)).getFile();
  resultURL=URL.createObjectURL(file);
  $('downloadMix').href=resultURL;$('downloadMix').download=suggested;
  shareFile=new File([file],suggested,{type:'video/webm'});
  $('shareMix').hidden=!navigator.canShare?.({files:[shareFile]});
  $('ready').hidden=false;
  say('Mix ready. Download it before leaving this page or starting another export.');
 }catch(e){
  activeWorker?.terminate();await discard();throw e;
 }finally{activeWorker?.terminate();activeWorker=null;cancelMobile=null;wake?.release().catch(()=>{})}
}
if(navigator.storage?.getDirectory)(async()=>{
 const folder=await directory().catch(()=>{throw Error('Temporary storage is unavailable. Use a regular tab outside private browsing and check free space.')});
 for await(const name of folder.keys()){
  if(/^\d{13}-[a-f0-9-]+\.webm$/.test(name)&&Date.now()-Number(name.slice(0,13))>86400000)await forget(name);
 }
})().catch(()=>{});
