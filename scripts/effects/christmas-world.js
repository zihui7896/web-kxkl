import * as THREE from '../vendor/three.module.js';
import { createStardust } from './christmas-stardust.js';

// A faceted, backlit star stays facing the viewer as the tree turns.
function makeCrown() {
  const image = document.createElement('canvas');
  image.width = image.height = 512;
  const ctx = image.getContext('2d');
  ctx.translate(256, 256);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 254);
  halo.addColorStop(0, '#fffce8');
  halo.addColorStop(.16, '#ffc565ad');
  halo.addColorStop(.42, '#ffaf4138');
  halo.addColorStop(1, '#ff782000');
  ctx.fillStyle = halo;
  ctx.fillRect(-256, -256, 512, 512);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.fillStyle = i % 4 === 3 ? '#ffefab80' : '#ffdc9e35';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(0, i % 4 === 3 ? 250 : 127);
    ctx.lineTo(4, 0);
    ctx.fill();
  }
  const points = Array.from({length: 10}, (_, i) => {
    const angle = i * Math.PI / 5;
    const radius = i % 2 ? 34 : 84;
    return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
  });
  for (let i = 0; i < points.length; i++) {
    ctx.fillStyle = ['#fffdf0', '#f5ad42', '#ffe7a6', '#ffcb66'][i % 4];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(...points[i]);
    ctx.lineTo(...points[(i + 1) % 10]);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff8d6';
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  const star = new THREE.Sprite(new THREE.SpriteMaterial({map, depthWrite: false, toneMapped: false}));
  star.position.y = 6.72;
  star.renderOrder = 1;
  return star;
}

function createSky(random, mobile) {
  const positions = [];
  for (let i = 0; i < (mobile ? 1100 : 2500); i++) {
    positions.push((random() - .5) * 55, (random() - .5) * 32, random() * 30 - 19);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {clock: {value: 0}, night: {value: 1}, density: {value: 1}},
    vertexShader: `
      uniform float clock, density;
      varying float glint, seed;
      void main() {
        seed = fract(position.x * 12.3);
        vec3 p = position;
        p.y = mod(p.y + 16. - clock * (.08 + .22 * seed), 32.) - 16.;
        p.x += .26 * sin(clock * .5 + p.z);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        glint = .38 + .29 * sin(clock * (seed + .5) + p.z);
        gl_PointSize = clamp((1.8 + pow(seed, 6.) * 6.) * density * 26. / -view.z, 1., 16.);
      }`,
    fragmentShader: `
      varying float glint, seed;
      uniform float night;
      void main() {
        vec2 d = gl_PointCoord - .5;
        vec3 c = seed > .88 ? vec3(1.,.77,.42) : vec3(.7,.86,1.);
        gl_FragColor = vec4(mix(vec3(.21,.46,.68), c, night), glint * exp(-20.*dot(d,d)));
      }`,
  });
  return new THREE.Points(geometry, material);
}

export function createChristmasWorld(canvas,{onPhoto,onStatus}) {
  const mobile=matchMedia('(max-width:760px)').matches;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.35:1.75));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.3;
  const scene=new THREE.Scene(),world=new THREE.Group();scene.add(world);
  const camera=new THREE.PerspectiveCamera(42,1,.1,100);
  let visible=false,paused=false,raf=0,last=0,time=0;
  let yaw=0,pitch=.05,distance=26,targetDistance=26,auto=true;
  const weights=new THREE.Vector3(1,0,0),goal=new THREE.Vector3(1,0,0);
  let seed=251225;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const treePoint=(y,a,r=1)=>new THREE.Vector3(Math.cos(a)*(1-y)*4.5*r,y*12-5.5,Math.sin(a)*(1-y)*4.5*r);
  function heartPoint(){let x,y;do{x=random()*2.3-1.15;y=random()*2.5-1.25;}while((x*x+y*y-1)**3-x*x*y**3>0);return new THREE.Vector3(x*5,y*5,(random()-.5)*2);}
  const stardust = createStardust({world, mobile, weights, random});
  const { uniforms } = stardust;
  const star = makeCrown();
  const dust = createSky(random, mobile);
  world.add(star);
  scene.add(dust);
  renderer.setClearAlpha(0);
  let customPhotos = false;
  let arrival = 0;
  const pointer = new THREE.Vector2(4, 4);
  const cards=[],raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const captions=['愿你的冬天有暖意','愿每个心愿都有回音','把星光悄悄送给你','圣诞快乐','收藏这一刻的温柔','愿你每天都有小惊喜','想和你一起看雪','让美好慢慢发生'];
  function artwork(index){
    const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');
    const palette=[['#142843','#8199b6'],['#638992','#d3e5e5'],['#76556d','#f1c4ac'],['#24473d','#9dbfac']][index%4];
    const sky=g.createLinearGradient(0,0,0,512);sky.addColorStop(0,palette[0]);sky.addColorStop(1,palette[1]);g.fillStyle=sky;g.fillRect(0,0,512,512);
    g.fillStyle='#fff0c9';g.beginPath();g.arc(375,110,36,0,6.28);g.fill();
    for(let j=0;j<60;j++){g.fillStyle='#ffffff90';g.beginPath();g.arc(random()*512,random()*512,random()*2+1,0,6.28);g.fill();}
    g.fillStyle='#edf3ed';g.beginPath();g.moveTo(0,390);g.quadraticCurveTo(200,290,512,420);g.lineTo(512,512);g.lineTo(0,512);g.fill();
    for(let j=0;j<5;j++){const x=40+j*100,h=70+random()*110;g.fillStyle=j%2?'#35554d':'#446c61';g.beginPath();g.moveTo(x,400-h);g.lineTo(x-36,420);g.lineTo(x+36,420);g.fill();}
    g.fillStyle='#fff';g.font='italic 30px Georgia';g.textAlign='center';g.fillText('A little winter magic',256,470);return c;
  }
  function addCard(source,caption){
    const image=document.createElement('canvas');image.width=512;image.height=600;const g=image.getContext('2d');g.fillStyle='#fff6e5';g.fillRect(0,0,512,600);
    const w=source.width||source.naturalWidth,h=source.height||source.naturalHeight,side=Math.min(w,h);g.drawImage(source,(w-side)/2,(h-side)/2,side,side,24,24,464,464);
    g.fillStyle='#51647b';g.textAlign='center';g.font='23px Microsoft YaHei';g.fillText(caption.slice(0,18),256,548);
    const texture=new THREE.CanvasTexture(image);texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.22,1.43),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
    const i=cards.length, a=i*2.399,y=.16+(i%8)/8*.65;
    const record={mesh,texture,src:image.toDataURL('image/jpeg',.88),caption,tree:treePoint(y,a,1.16),scatter:new THREE.Vector3(Math.sin(i*.8)*7,Math.cos(i*1.7)*4,Math.cos(i*.8)*7),heart:heartPoint().multiplyScalar(1.12)};
    mesh.userData.card=i;world.add(mesh);cards.push(record);mesh.position.copy(record.tree);
  }
  function clearCards(){for(const card of cards){world.remove(card.mesh);card.mesh.geometry.dispose();card.mesh.material.dispose();card.texture.dispose();}cards.length=0;}
  function defaults(){customPhotos=false;clearCards();captions.forEach((caption,i)=>addCard(artwork(i),caption));draw(0);}
  const temp=new THREE.Vector3(),q=new THREE.Quaternion();
  function draw(dt){
    if(!visible)return;
    if (dt) {
      time += dt;
      arrival = Math.min(1, arrival + dt / 2.4);
      weights.lerp(goal, 1 - Math.exp(-dt * 3.2));
      distance += (targetDistance - distance) * (1 - Math.exp(-dt * 5));
      if (auto) yaw += dt * .105;
    }
    const phone = window.innerWidth <= 760;
    const aspect = camera.aspect;
    const offset = phone ? 0 : -Math.min(4, Math.max(3.35, aspect * 3.1));
    const framing = phone ? Math.max(1.38, .65 / aspect) : Math.max(1.02, .98 / aspect);
    const spread = phone ? 1 + .37 * weights.y : 1 + .15 * weights.y;
    camera.position.set(offset, 1.9, distance * framing * spread);
    camera.lookAt(offset, phone ? -.34 : -.13, 0);
    world.rotation.set(pitch, yaw, 0);
    uniforms.clock.value = time;
    uniforms.intro.value = arrival;
    const cursor = uniforms.cursor.value;
    if (pointer.x > 1 || cursor.x > 1) cursor.copy(pointer);
    else cursor.lerp(pointer, 1 - Math.exp(-dt * 18));
    dust.material.uniforms.clock.value = time;
    star.material.opacity = weights.x * THREE.MathUtils.smoothstep(arrival, .62, .96);
    star.scale.setScalar(4.4 + .20 * Math.sin(time * 2.2));
    world.getWorldQuaternion(q).invert();
    for (const card of cards) {
      const scale = customPhotos ? .8 + .2 * weights.y : weights.y;
      card.mesh.visible = scale > .08;
      if (!card.mesh.visible) continue;
      card.mesh.scale.setScalar(scale);
      card.mesh.position.copy(card.tree).multiplyScalar(weights.x)
        .addScaledVector(card.scatter, weights.y).addScaledVector(card.heart, weights.z);
      card.mesh.position.y += Math.sin(time * .7 + card.mesh.userData.card) * .06;
      card.mesh.quaternion.copy(q);
    }
    renderer.render(scene,camera);canvas.dataset.rotation=yaw.toFixed(3);canvas.dataset.zoom=distance.toFixed(2);
  }
  function frame(now) {
    const dt = last ? Math.min(.15, (now - last) / 1000) : 0;
    last = now;
    draw(dt);
    raf = requestAnimationFrame(frame);
  }
  function sync(){cancelAnimationFrame(raf);raf=0;last=0;if(visible&&!document.hidden){draw(0);if(!paused)raf=requestAnimationFrame(frame);}}
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
    uniforms.aspect.value = camera.aspect;
    uniforms.pixelScale.value = renderer.getPixelRatio() * (mobile ? 77 : 57) * Math.sqrt(rect.height / 900);
    dust.material.uniforms.density.value = renderer.getPixelRatio();
    draw(0);
  }
  new ResizeObserver(resize).observe(canvas);
  const pointers=new Map();let dragDistance=0,pinchDistance=0;
  function pointAt(x, y, target) {
    const rect = canvas.getBoundingClientRect();
    target.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
  }
  function hit(clientX, clientY) {
    pointAt(clientX, clientY, ndc);
    raycaster.setFromCamera(ndc, camera);
    const frames = cards.map(card => card.mesh).filter(mesh => mesh.visible);
    const hits = raycaster.intersectObjects(frames);
    if (hits.length) onPhoto(hits[0].object.userData.card);
    else if (!paused) uniforms.pulse.value.set(ndc.x, ndc.y, time);
  }
  canvas.addEventListener('pointerleave', () => pointer.set(4, 4));
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    canvas.setPointerCapture(e.pointerId);
    dragDistance = 0;
  });
  canvas.addEventListener('pointermove', e => {
    pointAt(e.clientX, e.clientY, pointer);
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const dx = e.clientX - old.x;
    const dy = e.clientY - old.y;
    dragDistance += Math.hypot(dx, dy);
    pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance) targetDistance = THREE.MathUtils.clamp(targetDistance + (pinchDistance - gap) * .06, 17, 38);
      pinchDistance = gap;
    } else {
      if (dragDistance > 6) auto = false;
      yaw += dx * .007;
      pitch = THREE.MathUtils.clamp(pitch + dy * .004, -.5, .5);
    }
    if (paused) {
      distance = targetDistance;
      draw(0);
    }
  });
  function release(e) {
    if (e.pointerType !== 'mouse') pointer.set(4, 4);
    if (!pointers.has(e.pointerId)) return;
    if (e.type === 'pointerup' && dragDistance < 6 && pointers.size === 1) hit(e.clientX, e.clientY);
    pointers.delete(e.pointerId);
    pinchDistance = 0;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>canvas.addEventListener(type,release));
  canvas.addEventListener('wheel',e=>{e.preventDefault();targetDistance=THREE.MathUtils.clamp(targetDistance+e.deltaY*.012,17,38);if(paused)distance=targetDistance;draw(0);},{passive:false});
  canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return;e.preventDefault();auto=false;if(e.key==='ArrowLeft')yaw-=.15;if(e.key==='ArrowRight')yaw+=.15;if(e.key==='ArrowUp')pitch=Math.max(-.5,pitch-.1);if(e.key==='ArrowDown')pitch=Math.min(.5,pitch+.1);if(['+','=','-'].includes(e.key))targetDistance=THREE.MathUtils.clamp(targetDistance+(e.key==='-'?2:-2),17,38);if(paused)distance=targetDistance;draw(0);});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);onStatus('3D 显示暂时中断，请刷新页面恢复。信笺仍可打开。');});
  defaults();
  return {
    setVisible(value){visible=value;if(!value)pointers.clear();resize();sync();},
    setPaused(value) {
      paused = value;
      if (paused) {
        arrival = 1;
        weights.copy(goal);
        uniforms.cursor.value.set(4, 4);
        uniforms.pulse.value.z = -5;
      }
      sync();
    },
    setShape(value) {
      goal.set(Number(value === 'tree'), Number(value === 'galaxy'), Number(value === 'heart'));
      if (value !== 'tree') arrival = 1;
      yaw = 0;
      pitch = value === 'galaxy' ? -.10 : .05;
      auto = value !== 'heart';
      if (paused) weights.copy(goal);
      draw(0);
    },
    setNight(value) {
      stardust.setNight(value);
      dust.material.uniforms.night.value = Number(value);
      draw(0);
    },
    reset() {
      yaw = 0;
      pitch = .05;
      distance = targetDistance = 26;
      auto = true;
      if (!paused) arrival = 0;
      draw(0);
    },
    turn(amount){yaw+=amount;auto=false;draw(0);},
    nearestPhoto(){let best=0,depth=Infinity;cards.forEach((c,i)=>{c.mesh.getWorldPosition(temp);const d=temp.distanceTo(camera.position);if(d<depth){depth=d;best=i;}});return best;},
    getPhoto(i){return cards[(i+cards.length)%cards.length];},get count(){return cards.length;},
    replacePhotos(images){customPhotos=true;clearCards();images.forEach(({image,name})=>addCard(image,name));draw(0);},defaults
  };
}
