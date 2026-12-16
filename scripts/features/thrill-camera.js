import { Euler, Quaternion, Vector3, MathUtils } from '../vendor/three.module.js';

// All coordinates are fractions of the visible, object-fit:cover video.
export function createThrillCamera(video, onEnded) {
  const scratch = document.createElement('canvas');
  const ctx = scratch.getContext('2d', { willReadFrequently:true });
  const pose = new Quaternion(), origin = new Quaternion(), delta = new Quaternion();
  const ray = new Vector3(), zAxis = new Vector3(0,0,1);
  const tilt = new Quaternion().setFromAxisAngle(new Vector3(1,0,0), -Math.PI/2);
  let stream, generation = 0, oriented = false, calibrated = false;
  let anchor, template, lastFrame, lastAngle;
  const angle = () => screen.orientation?.angle ?? window.orientation ?? 0;

  function orient(event) {
    if (event.beta == null || event.gamma == null || event.alpha == null) return;
    const rad = MathUtils.degToRad;
    pose.setFromEuler(new Euler(rad(event.beta),rad(event.alpha),-rad(event.gamma),'YXZ'));
    pose.multiply(tilt).multiply(new Quaternion().setFromAxisAngle(zAxis,-rad(angle())));
    oriented = true;
  }

  function close() {
    generation++;
    window.removeEventListener('deviceorientation',orient);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.pause();
    video.srcObject = null;
    video.hidden = true;
    scratch.width = 0;
    template = anchor = null;
    oriented = calibrated = false;
  }

  async function open() {
    close();
    const id = generation;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera unavailable');
    // Ask for motion access during the button gesture where the platform requires it.
    const permission = window.DeviceOrientationEvent?.requestPermission;
    if (permission) {
      try { await DeviceOrientationEvent.requestPermission(); } catch { /* use image tracking */ }
    }
    if (id !== generation) return false;
    const camera = await navigator.mediaDevices.getUserMedia({
      video:{ facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:720} }, audio:false
    });
    if (id !== generation) {
      camera.getTracks().forEach(track => track.stop());
      return false;
    }
    stream = camera;
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (id === generation) onEnded();
    }, {once:true});
    window.addEventListener('deviceorientation',orient);
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    return id === generation;
  }

  function place(x=.5,y=.5) {
    anchor = {x,y};
    template = null;
    lastFrame = -1;
    lastAngle = angle();
    calibrated = false;
    const scale = 192 / Math.max(video.clientWidth,video.clientHeight);
    scratch.width = Math.max(1,Math.round(video.clientWidth*scale));
    scratch.height = Math.max(1,Math.round(video.clientHeight*scale));
  }

  // Match a small patch near the predicted point to compensate for short translations.
  // Reject blank or ambiguous matches rather than letting the scene walk away.
  function followPatch(point) {
    if (!ctx || video.readyState < 2 || video.currentTime-lastFrame < .085) return;
    lastFrame = video.currentTime;
    const {width:w,height:h} = scratch;
    const scale = Math.max(w/video.videoWidth,h/video.videoHeight);
    const vw=video.videoWidth*scale, vh=video.videoHeight*scale;
    ctx.drawImage(video,(w-vw)/2,(h-vh)/2,vw,vh);
    const rgba = ctx.getImageData(0,0,w,h).data;
    const px = Math.round(point.x*w), py = Math.round(point.y*h);
    if (px<5 || py<5 || px>=w-5 || py>=h-5) return;
    if (!template) {
      const patch=[];
      for(let j=-5;j<=5;j++) for(let i=-5;i<=5;i++) patch.push(rgba[((py+j)*w+px+i)*4+1]);
      if (Math.max(...patch)-Math.min(...patch)>36) template=patch;
      return;
    }
    let best=Infinity, second=Infinity, bx=px, by=py;
    for(let y=Math.max(5,py-9);y<=Math.min(h-6,py+9);y++){
      for(let x=Math.max(5,px-9);x<=Math.min(w-6,px+9);x++){
        let cost=0, k=0;
        for(let j=-5;j<=5;j++) for(let i=-5;i<=5;i++)
          cost+=Math.abs(rgba[((y+j)*w+x+i)*4+1]-template[k++]);
        if (cost<best) { second=best; best=cost; bx=x; by=y; }
        else second=Math.min(second,cost);
      }
    }
    if (best < 121*22 && best < second*.96) {
      point.x+=(bx-px)/w;
      point.y+=(by-py)/h;
    }
  }

  function sample() {
    if (angle()!==lastAngle) place();
    if (!oriented) {
      followPatch(anchor);
      return {...anchor,roll:0};
    }
    // Estimate the viewport focal length from the uncropped video, in CSS pixels.
    const w=video.clientWidth, h=video.clientHeight;
    const f=Math.max(w,h*video.videoWidth/video.videoHeight)*.8;
    if (!calibrated) { origin.copy(pose); calibrated=true; }
    delta.copy(pose).invert().multiply(origin);
    ray.set((anchor.x-.5)*w,(.5-anchor.y)*h,-f).applyQuaternion(delta);
    const k=f/Math.max(.05*f,-ray.z);
    const point = {
      x:MathUtils.clamp(.5+ray.x*k/w,-1,2),
      y:MathUtils.clamp(.5-ray.y*k/h,-1,2),
      roll:new Euler().setFromQuaternion(delta,'YXZ').z
    };
    const {x,y}=point;
    followPatch(point);
    if (x!==point.x || y!==point.y) {
      // Store the corrected ray in the original device orientation.
      ray.set((point.x-.5)*w,(.5-point.y)*h,-f).applyQuaternion(delta.invert());
      if (ray.z<0) {
        anchor.x=.5-ray.x*f/(ray.z*w);
        anchor.y=.5+ray.y*f/(ray.z*h);
      }
    }
    return point;
  }
  return {open,close,place,sample};
}
