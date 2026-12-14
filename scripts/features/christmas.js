export function initChristmas(){
  const root=document.querySelector('.christmas-scene'),canvas=root.querySelector('canvas');
  const status=root.querySelector('[data-christmas-status]'),pause=root.querySelector('[data-christmas-pause]');
  const letter=root.querySelector('.christmas-letter'),photo=root.querySelector('.christmas-photo');
  const opener=root.querySelector('[data-christmas-letter]'),cameraButton=root.querySelector('[data-christmas-camera]');
  const preview=root.querySelector('.christmas-camera-preview'),upload=root.querySelector('[data-christmas-photos]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let world,pending,visible=false,paused=reduced.matches,night=true,shape='tree',hands,cameraToken=0,photoIndex=0,photoToken=0;
  let sequenceTimers=[],photoReturn=canvas;
  const say=text=>status.textContent=text;
  async function ensure(){
    if(world)return world;
    pending ||= import('../effects/christmas-world.js?v=stardust-1').then(({createChristmasWorld})=>{
      world=createChristmasWorld(canvas,{onPhoto:showPhoto,onStatus:say});world.setPaused(paused);world.setShape(shape);world.setNight(night);world.setVisible(visible&&!document.hidden);say('轻触树梢，让星光漾开。');return world;
    }).catch(error=>{pending=null;say('3D 场景未能启动，请确认浏览器支持 WebGL。你仍可以打开圣诞来信。');console.error(error);return null;});
    return pending;
  }
  function sync(){pause.textContent=paused?'继续':'暂停';pause.setAttribute('aria-pressed',String(paused));world?.setPaused(paused||letter.open||photo.open);}
  function cancelSequence(){sequenceTimers.forEach(clearTimeout);sequenceTimers=[];root.classList.remove('is-revealing');opener.disabled=false;}
  function setShape(next){shape=next;root.dataset.shape=next;root.querySelectorAll('[data-christmas-shape]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.christmasShape===next)));world?.setShape(next);}
  function stopCamera(){if(cameraButton.getAttribute('aria-pressed')==='true'||cameraButton.disabled)say('摄像头已关闭，可继续使用鼠标和按钮。');cameraToken++;hands?.stop();preview.hidden=true;cameraButton.disabled=false;cameraButton.setAttribute('aria-pressed','false');cameraButton.textContent='✋ 开启手势';}
  function showPhoto(index){
    if(!visible||!world?.count||letter.open)return;
    cancelSequence();photoIndex=(index+world.count)%world.count;const card=world.getPhoto(photoIndex);
    photo.querySelector('img').src=card.src;photo.querySelector('[data-photo-caption]').textContent=`${card.caption} · ${photoIndex+1} / ${world.count}`;
    if(!photo.open){photoReturn=document.activeElement instanceof HTMLElement?document.activeElement:canvas;photo.showModal();}sync();
  }
  function showLetter(){cancelSequence();if(!visible)return;if(photo.open)photo.close();if(!letter.open)letter.showModal();sync();}
  opener.addEventListener('click',async()=>{
    if(opener.disabled)return;
    const api=await ensure();if(!visible)return;
    if(paused||reduced.matches||!api){showLetter();return;}
    cancelSequence();stopCamera();opener.disabled=true;root.classList.add('is-revealing');setShape('galaxy');root.querySelector('[data-christmas-reveal]').textContent='把每一个温柔的瞬间，收藏成星海。';
    sequenceTimers.push(setTimeout(()=>{setShape('heart');root.querySelector('[data-christmas-reveal]').textContent='所有星光，都在说：圣诞快乐。';},2400));
    sequenceTimers.push(setTimeout(showLetter,5400));
  });
  root.querySelectorAll('[data-christmas-shape]').forEach(b=>b.addEventListener('click',()=>{cancelSequence();setShape(b.dataset.christmasShape);say(shape==='tree'?'轻触树梢，让星光漾开。':shape==='galaxy'?'回忆已经散开。点击任意相框，看看里面的祝福。':'这一颗心，装满想送给你的祝福。');}));
  root.querySelector('[data-christmas-night]').addEventListener('click',e=>{night=!night;root.classList.toggle('is-light',!night);e.currentTarget.setAttribute('aria-pressed',String(night));e.currentTarget.textContent=night?'☀ 冰蓝晴夜':'☾ 深蓝星空';world?.setNight(night);});
  root.querySelector('[data-christmas-view-photo]').addEventListener('click',()=>{if(world)showPhoto(world.nearestPhoto());});
  root.querySelector('[data-christmas-reset]').addEventListener('click',()=>{cancelSequence();world?.reset();setShape('tree');say('轻触树梢，让星光漾开。');});
  pause.addEventListener('click',()=>{paused=!paused;if(paused){cancelSequence();stopCamera();}sync();});
  letter.addEventListener('close',()=>{opener.focus({preventScroll:true});sync();});
  photo.addEventListener('close',()=>{photoReturn.focus({preventScroll:true});sync();});
  photo.querySelector('[data-photo-close]').addEventListener('click',()=>photo.close());
  photo.querySelector('[data-photo-prev]').addEventListener('click',()=>showPhoto(photoIndex-1));photo.querySelector('[data-photo-next]').addEventListener('click',()=>showPhoto(photoIndex+1));
  photo.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();showPhoto(photoIndex-1);}if(e.key==='ArrowRight'){e.preventDefault();showPhoto(photoIndex+1);}});
  cameraButton.addEventListener('click',async()=>{
    if(cameraButton.getAttribute('aria-pressed')==='true'){stopCamera();say('摄像头已关闭。');return;}
    cameraButton.disabled=true;const token=++cameraToken;
    try{
      if(!await ensure())throw Error('请先恢复 3D 场景');
      const {createChristmasHands}=await import('./christmas-hands.js');
      if(token!==cameraToken||!visible)return;
      hands ||= createChristmasHands(preview.querySelector('video'),{
        onShape(next){if(letter.open||photo.open||opener.disabled)return;setShape(next);},
        onPinch(){if(!letter.open&&!photo.open)showPhoto(world.nearestPhoto());},
        onTurn(amount){if(!letter.open&&!photo.open)world?.turn(amount);},onStatus:say,onStopped:stopCamera
      });
      say('请允许摄像头，仅在本机识别手势。');
      if(await hands.start()&&token===cameraToken&&visible){preview.hidden=false;cameraButton.setAttribute('aria-pressed','true');cameraButton.textContent='✋ 关闭手势';}
    }catch(error){stopCamera();say(error.name==='NotAllowedError'?'未允许摄像头，可继续使用鼠标和按钮。':error.name==='NotFoundError'?'没有找到摄像头，可继续使用鼠标和按钮。':`手势暂不可用：${error.message}`);}
    finally{cameraButton.disabled=false;}
  });
  upload.addEventListener('change',async()=>{
    const token=++photoToken,files=[...upload.files].filter(f=>f.type.startsWith('image/')).slice(0,20);upload.value='';if(!files.length)return;
    upload.disabled=true;say('正在准备照片…');const images=[];let skipped=0;
    try{
      const api=await ensure();if(!api)return;
      for(const file of files){
        if(file.size>15*1024*1024){skipped++;continue;}
        const url=URL.createObjectURL(file);
        try{const image=new Image();image.src=url;await image.decode();images.push({image,name:file.name.replace(/\.[^.]+$/,'')});}catch{skipped++;}finally{URL.revokeObjectURL(url);}
      }
      if(token!==photoToken)return;
      if(images.length){api.replacePhotos(images);root.querySelector('[data-christmas-photo-count]').textContent=`${images.length} 张你的回忆`;root.querySelector('[data-christmas-clear]').hidden=false;cancelSequence();setShape('galaxy');say(`照片已挂好，点击相框查看。${skipped?'部分过大或无法读取的文件已跳过。':''}`);}else say('未读取到可用照片，请选择 15 MB 以内的 JPG、PNG 或 WebP。');
    }finally{upload.disabled=false;}
  });
  root.querySelector('[data-christmas-clear]').addEventListener('click',()=>{photoToken++;if(photo.open)photo.close();world?.defaults();root.querySelector('[data-christmas-photo-count]').textContent='8 张冬日祝福卡';root.querySelector('[data-christmas-clear]').hidden=true;say('已清除本次添加的照片。');});
  reduced.addEventListener('change',()=>{paused=reduced.matches;if(paused)cancelSequence();sync();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopCamera();cancelSequence();}world?.setVisible(visible&&!document.hidden);});
  window.addEventListener('pagehide',stopCamera);sync();
  return {setVisible(value){visible=value;if(value){ensure();world?.setVisible(!document.hidden);}else{stopCamera();cancelSequence();if(letter.open)letter.close();if(photo.open)photo.close();world?.setVisible(false);}}};
}
