import * as THREE from '../vendor/three.module.js';

// Original scene inspired by the gesture/photo-tree interaction pattern.
export function createChristmasWorld(canvas,{onPhoto,onStatus}) {
  const mobile=matchMedia('(max-width:760px)').matches;
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.35:1.75));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.3;
  const scene=new THREE.Scene(),world=new THREE.Group();scene.add(world);
  const camera=new THREE.PerspectiveCamera(42,1,.1,100);
  let visible=false,paused=false,raf=0,last=0,time=0,shape='tree',night=true;
  let yaw=0,pitch=.05,distance=26,targetDistance=26,auto=true;
  const weights=new THREE.Vector3(1,0,0),goal=new THREE.Vector3(1,0,0);
  const light=new THREE.HemisphereLight(0xb8ddff,0x22392c,2.2);scene.add(light);
  const key=new THREE.DirectionalLight(0xffe3ad,4);key.position.set(5,10,12);scene.add(key);
  const rim=new THREE.PointLight(0x77bfff,80,35);rim.position.set(-6,4,4);scene.add(rim);
  let seed=251225;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const treePoint=(y,a,r=1)=>new THREE.Vector3(Math.cos(a)*(1-y)*4.5*r,y*12-5.5,Math.sin(a)*(1-y)*4.5*r);
  function heartPoint(){let x,y;do{x=random()*2.3-1.15;y=random()*2.5-1.25;}while((x*x+y*y-1)**3-x*x*y**3>0);return new THREE.Vector3(x*5,y*5,(random()-.5)*2);}
  const count=mobile?10000:19000,positions=[],scatter=[],hearts=[],colors=[],sizes=[];
  for(let i=0;i<count;i++){
    const y=random(),a=random()*Math.PI*2,r=(.8+.2*((y*9)%1))*(.6+.4*Math.sqrt(random()));
    positions.push(...treePoint(y,a,r).toArray());
    const angle=i*2.399,radius=4+random()*7,vy=random()*2-1;
    scatter.push(Math.cos(angle)*radius*Math.sqrt(1-vy*vy),vy*7,Math.sin(angle)*radius*Math.sqrt(1-vy*vy));
    hearts.push(...heartPoint().toArray());
    const c=new THREE.Color(i%5===0?'#f7d68c':i%3===0?'#90c9c7':'#387c6b');
    c.multiplyScalar(.65+random()*.7);colors.push(c.r,c.g,c.b);sizes.push(1+random()*1.8);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('scatter',new THREE.Float32BufferAttribute(scatter,3));
  geometry.setAttribute('heart',new THREE.Float32BufferAttribute(hearts,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('size',new THREE.Float32BufferAttribute(sizes,1));
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true,
    uniforms:{weights:{value:weights},time:{value:0},brightness:{value:1}},
    vertexShader:`attribute vec3 scatter;attribute vec3 heart;attribute float size;uniform vec3 weights;uniform float time;varying vec3 tint;varying float pulse;void main(){vec3 p=position*weights.x+scatter*weights.y+heart*weights.z;p+=sin(p.yzx*2.+time*.6)*.035;tint=color;pulse=.7+.3*sin(time*1.6+position.y*8.+position.x*3.);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(size*90./-mv.z,1.,15.);}`,
    fragmentShader:`varying vec3 tint;varying float pulse;uniform float brightness;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a=exp(-d*d*6.)*.55+exp(-d*d*40.)*.6;gl_FragColor=vec4(tint*brightness,a*pulse);}`});
  world.add(new THREE.Points(geometry,material));
  const decoration=new THREE.Group();world.add(decoration);
  const baubleGeometry=new THREE.SphereGeometry(.16,12,8),baubles=[];
  const mats=['#d7ae61','#f0d7a6','#2f7391','#a3c8d9'].map(color=>new THREE.MeshStandardMaterial({color,metalness:.72,roughness:.23,emissive:color,emissiveIntensity:.16}));
  for(let i=0;i<150;i++){
    const y=.06+random()*.88,a=random()*6.28,mesh=new THREE.Mesh(baubleGeometry,mats[i%4]);
    mesh.position.copy(treePoint(y,a,1.01));mesh.scale.setScalar(.7+random());decoration.add(mesh);
    baubles.push({mesh,tree:mesh.position.clone(),scatter:new THREE.Vector3((random()-.5)*19,(random()-.5)*13,(random()-.5)*15),heart:heartPoint()});
  }
  const ribbonPoints=[];for(let i=0;i<240;i++){const y=i/239;ribbonPoints.push(treePoint(y,y*Math.PI*10,1.03));}
  const ribbon=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbonPoints),320,.022,5,false),new THREE.MeshBasicMaterial({color:0xf5d697,transparent:true}));world.add(ribbon);
  const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;
  const gc=glowCanvas.getContext('2d'),grad=gc.createRadialGradient(32,32,0,32,32,32);grad.addColorStop(0,'#ffffff');grad.addColorStop(.08,'#fff4ce');grad.addColorStop(.3,'#f3c77a80');grad.addColorStop(1,'#e4a24f00');gc.fillStyle=grad;gc.fillRect(0,0,64,64);
  const glowMap=new THREE.CanvasTexture(glowCanvas),bulbs=new THREE.Group();world.add(bulbs);
  const bulbMat=new THREE.SpriteMaterial({map:glowMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  for(let i=0;i<85;i++){const y=i/85,s=new THREE.Sprite(bulbMat);s.position.copy(treePoint(y,y*Math.PI*10,1.04));s.scale.setScalar(.38);bulbs.add(s);}
  const starShape=new THREE.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.3:.68;if(i===0)starShape.moveTo(Math.cos(a)*r,Math.sin(a)*r);else starShape.lineTo(Math.cos(a)*r,Math.sin(a)*r);}starShape.closePath();
  const star=new THREE.Mesh(new THREE.ExtrudeGeometry(starShape,{depth:.18,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:2,steps:1}),new THREE.MeshStandardMaterial({color:0xffe6ad,emissive:0xffbf50,emissiveIntensity:1.5,metalness:.5,roughness:.2}));star.position.set(0,7,0);world.add(star);
  const starGlow=new THREE.Sprite(bulbMat.clone());starGlow.position.set(0,7,0);starGlow.scale.setScalar(3.6);world.add(starGlow);
  const ground=new THREE.Group();ground.position.y=-5.65;scene.add(ground);
  for(let i=0;i<3;i++){const mesh=new THREE.Mesh(new THREE.TorusGeometry(4.9+i*.45,.009,4,120),new THREE.MeshBasicMaterial({color:0x678dae,transparent:true,opacity:.28-i*.06}));mesh.rotation.x=Math.PI/2;ground.add(mesh);}
  const dustPositions=[],dustSizes=[];for(let i=0;i<1100;i++){dustPositions.push((random()-.5)*50,(random()-.5)*35,(random()-.5)*45);dustSizes.push(.5+random());}
  const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.Float32BufferAttribute(dustPositions,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xc8ddf4,size:.045,transparent:true,opacity:.65,depthWrite:false}));scene.add(dust);
  const cards=[],raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const captions=['愿你的冬天有暖意','愿每个心愿都有回音','把星光悄悄送给你','圣诞快乐，亲爱的你','收藏这一刻的温柔','愿你每天都有小惊喜','想和你一起看雪','让美好慢慢发生'];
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
  function defaults(){clearCards();captions.forEach((caption,i)=>addCard(artwork(i),caption));draw(0);}
  const temp=new THREE.Vector3(),q=new THREE.Quaternion();
  function draw(dt){
    if(!visible)return;
    if(dt){time+=dt;weights.lerp(goal,1-Math.exp(-dt*2.8));distance+=(targetDistance-distance)*(1-Math.exp(-dt*5));if(auto)yaw+=dt*.09;}
    world.rotation.set(pitch,yaw,0);material.uniforms.time.value=time;
    for(const b of baubles){b.mesh.position.copy(b.tree).multiplyScalar(weights.x).addScaledVector(b.scatter,weights.y).addScaledVector(b.heart,weights.z);}
    ribbon.material.opacity=weights.x;bulbs.visible=weights.x>.1;star.scale.setScalar(Math.max(.001,weights.x));starGlow.material.opacity=weights.x*.75;star.rotation.y=-yaw+Math.sin(time*.5)*.12;
    world.getWorldQuaternion(q).invert();
    for(const c of cards){c.mesh.position.copy(c.tree).multiplyScalar(weights.x).addScaledVector(c.scatter,weights.y).addScaledVector(c.heart,weights.z);c.mesh.position.y+=Math.sin(time*.7+c.mesh.userData.card)*.06;c.mesh.quaternion.copy(q);}
    dust.rotation.y=time*.008;dust.position.y=-(time*.12)%3;
    const narrow=canvas.clientWidth<650;
    camera.position.set(narrow?0:-2.9,1.9,distance*(narrow?1.5:1));camera.lookAt(narrow?0:-2.9,.35,0);
    renderer.render(scene,camera);canvas.dataset.rotation=yaw.toFixed(3);canvas.dataset.zoom=distance.toFixed(2);
  }
  function frame(now){const dt=last?Math.min(.05,(now-last)/1000):0;last=now;draw(dt);raf=requestAnimationFrame(frame);}
  function sync(){cancelAnimationFrame(raf);raf=0;last=0;if(visible&&!document.hidden){draw(0);if(!paused)raf=requestAnimationFrame(frame);}}
  function resize(){const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();draw(0);}
  new ResizeObserver(resize).observe(canvas);
  const pointers=new Map();let dragDistance=0,pinchDistance=0;
  function hit(clientX,clientY){const r=canvas.getBoundingClientRect();ndc.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);raycaster.setFromCamera(ndc,camera);const hits=raycaster.intersectObjects(cards.map(c=>c.mesh));if(hits.length)onPhoto(hits[0].object.userData.card);}
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);dragDistance=0;auto=false;});
  canvas.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const dx=e.clientX-old.x,dy=e.clientY-old.y;dragDistance+=Math.hypot(dx,dy);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){const [a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(pinchDistance)targetDistance=THREE.MathUtils.clamp(targetDistance+(pinchDistance-d)*.06,17,38);pinchDistance=d;}
    else{yaw+=dx*.007;pitch=THREE.MathUtils.clamp(pitch+dy*.004,-.5,.5);}if(paused)distance=targetDistance;draw(0);
  });
  function release(e){if(!pointers.has(e.pointerId))return;if(e.type==='pointerup'&&dragDistance<6&&pointers.size===1)hit(e.clientX,e.clientY);pointers.delete(e.pointerId);pinchDistance=0;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>canvas.addEventListener(type,release));
  canvas.addEventListener('wheel',e=>{e.preventDefault();targetDistance=THREE.MathUtils.clamp(targetDistance+e.deltaY*.012,17,38);if(paused)distance=targetDistance;draw(0);},{passive:false});
  canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return;e.preventDefault();auto=false;if(e.key==='ArrowLeft')yaw-=.15;if(e.key==='ArrowRight')yaw+=.15;if(e.key==='ArrowUp')pitch=Math.max(-.5,pitch-.1);if(e.key==='ArrowDown')pitch=Math.min(.5,pitch+.1);if(['+','=','-'].includes(e.key))targetDistance=THREE.MathUtils.clamp(targetDistance+(e.key==='-'?2:-2),17,38);if(paused)distance=targetDistance;draw(0);});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);onStatus('3D 显示暂时中断，请刷新页面恢复。信笺仍可打开。');});
  defaults();
  return {
    setVisible(value){visible=value;if(!value)pointers.clear();resize();sync();},
    setPaused(value){paused=value;sync();},
    setShape(value){shape=value;goal.set(value==='tree'?1:0,value==='galaxy'?1:0,value==='heart'?1:0);yaw=0;pitch=value==='galaxy'?.12:.05;auto=value!=='heart';if(paused)weights.copy(goal);draw(0);},
    setNight(value){night=value;renderer.setClearColor(night?0x060d19:0xdcecf8,1);material.blending=night?THREE.AdditiveBlending:THREE.NormalBlending;material.needsUpdate=true;material.uniforms.brightness.value=night?1:1.5;dust.material.color.set(night?0xc8ddf4:0x5489a7);draw(0);},
    reset(){yaw=0;pitch=.05;distance=targetDistance=26;auto=true;draw(0);},
    turn(amount){yaw+=amount;auto=false;draw(0);},
    nearestPhoto(){let best=0,depth=Infinity;cards.forEach((c,i)=>{c.mesh.getWorldPosition(temp);const d=temp.distanceTo(camera.position);if(d<depth){depth=d;best=i;}});return best;},
    getPhoto(i){return cards[(i+cards.length)%cards.length];},get count(){return cards.length;},
    replacePhotos(images){clearCards();images.forEach(({image,name})=>addCard(image,name));draw(0);},defaults
  };
}
