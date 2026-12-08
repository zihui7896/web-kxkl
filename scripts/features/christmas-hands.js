// MediaPipe runs locally. Camera is requested only by the explicit start action.
export function createChristmasHands(video,{onShape,onPinch,onTurn,onStatus,onStopped}) {
  let epoch=0,stream=null,model=null,raf=0,last=0,previousX=null,candidate='',candidateAt=0,latched='',pinched=false;
  function stop(){epoch++;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;model?.close();model=null;previousX=null;latched=candidate='';pinched=false;}
  async function start(){
    stop();const token=epoch;
    if(!navigator.mediaDevices?.getUserMedia)throw Error('请使用 localhost 或 HTTPS 打开手势功能');
    const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
    if(token!==epoch){camera.getTracks().forEach(t=>t.stop());return false;}
    stream=camera;video.srcObject=camera;await video.play();onStatus('正在加载本地手势模型…');
    try{
      const {FilesetResolver,HandLandmarker}=await import('../vendor/mediapipe/vision_bundle.js');
      const files=await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm/',import.meta.url).href);
      if(token!==epoch)return false;
      const loaded=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('../../assets/christmas/hand_landmarker.task',import.meta.url).href,delegate:'CPU'},runningMode:'VIDEO',numHands:1});
      if(token!==epoch){loaded.close();return false;}model=loaded;
      onStatus('手势已开启：握拳成树，张掌散开，捏合看照片。');
      function frame(now){
        if(token!==epoch)return;
        if(now-last>80&&video.readyState>=2){
          last=now;
          try{
            const hand=model.detectForVideo(video,now).landmarks[0];
            if(hand){
              const dist=(a,b)=>Math.hypot(hand[a].x-hand[b].x,hand[a].y-hand[b].y);
              const palm=Math.max(.04,dist(0,9)),pinch=dist(4,8)/palm<.34;
              if(pinch&&!pinched)onPinch();pinched=pinch;
              const extended=[8,12,16,20].filter(t=>dist(0,t)>dist(0,t-2)*1.18).length;
              const next=pinch?'':extended>=3?'galaxy':extended===0?'tree':'';
              if(next!==candidate){candidate=next;candidateAt=now;}
              if(next&&next!==latched&&now-candidateAt>350){latched=next;onShape(next);}
              if(previousX!==null&&!pinch)onTurn(Math.max(-.05,Math.min(.05,(previousX-hand[0].x)*1.6)));
              previousX=hand[0].x;
            }else{previousX=null;candidate=latched='';pinched=false;}
          }catch{stop();onStopped?.();onStatus('手势识别已停止，请重新开启；按钮仍可使用。');return;}
        }
        raf=requestAnimationFrame(frame);
      }
      raf=requestAnimationFrame(frame);return true;
    }catch(error){if(token===epoch)stop();throw error;}
  }
  return {start,stop};
}
