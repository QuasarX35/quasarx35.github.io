// Decode each soundtrack once. Drive it with the audio clock instead of seeking
// a second HTML media element on every video time update.
let audioCtx, gainNode, musicBuffer, playingNode, origin, speed, driftSince=0, loader, loadId=0;
function unlock(){
 if(!audioCtx){
  audioCtx=new AudioContext();
  gainNode=audioCtx.createGain();gainNode.connect(audioCtx.destination);
 }
 if(audioCtx.state!=='running')audioCtx.resume().then(sync).catch(()=>{});
}
for(const event of ['touchend','pointerdown','keydown','click'])document.addEventListener(event,unlock,true);
function stopMusic(){
 if(playingNode){playingNode.stop();playingNode.disconnect();playingNode=null}
 driftSince=0;
}
function opusBuffer(file){
 return new Promise((resolve,reject)=>{
  const worker=loader=new Worker('./mobile-worker.js',{type:'module'});
  worker.onerror=()=>{worker.terminate();reject(Error('Unable to open audio decoder.'))};
  worker.onmessage=({data})=>{
   worker.terminate();
   if(data.error)return reject(Error(data.error));
   const result=new AudioBuffer({length:data.n,sampleRate:48000,numberOfChannels:2});
   result.copyToChannel(data.left.subarray(0,data.n),0);
   result.copyToChannel(data.right.subarray(0,data.n),1);
   resolve(result);
  };
  worker.postMessage({song:file});
 });
}
async function loadMusic(track){
 const id=++loadId;
 loader?.terminate();musicBuffer=null;stopMusic();reflect();
 if(!track)return;
 try{
  const file=typeof track==='string'?await (await fetch(track)).blob():track;
  if(id!==loadId)return;
  let decoded;
  if(typeof track==='string'||/webm/.test(file.type)){
   try{decoded=await opusBuffer(file)}catch{}
  }
  if(!decoded)decoded=await new OfflineAudioContext(2,1,48000).decodeAudioData(await file.arrayBuffer());
  if(id!==loadId)return;
  musicBuffer=decoded;reflect();sync();
 }catch(e){if(id===loadId)say('Could not decode this music. Try an MP3 or WAV file.')}
}
function sync(){
 const t=v.currentTime-start+offset;
 if(!musicBuffer||pending||v.paused||v.seeking||v.readyState<2||v.currentTime<start||t>=musicBuffer.duration){
  stopMusic();return;
 }
 if(!audioCtx||audioCtx.state!=='running')return;
 const now=audioCtx.currentTime;
 if(playingNode){
  const error=Math.abs(t-(now-origin)*speed);
  if(error<.4)driftSince=0;
  else if(!driftSince)driftSince=performance.now();
  if(speed!==v.playbackRate||error>1.5||(driftSince&&performance.now()-driftSince>1200))stopMusic();
 }
 const volume=Math.min(1,+level.value*shape(config(),t));
 gainNode.gain.setTargetAtTime(volume,now,.035);
 if(!playingNode){
  speed=v.playbackRate;origin=now-t/speed;
  playingNode=audioCtx.createBufferSource();
  playingNode.buffer=musicBuffer;playingNode.playbackRate.value=speed;
  playingNode.connect(gainNode);playingNode.start(0,t);
 }
}
