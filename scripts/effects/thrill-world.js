import { createPortal } from './thrill-portal.js';
import * as T from '../vendor/three.module.js';
import { makeSurfaces, fbm, noise, bungeeMotion } from './thrill-surfaces.js?v=5';

const clamp = T.MathUtils.clamp;
const smooth = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
const v = (x, y, z) => new T.Vector3(x, y, z);
const up = v(0, 1, 0);
// Fixed seed keeps the valley stable between replays.
function random(seed = 417) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export class ThrillWorld {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, alpha:true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.surfaces=makeSurfaces(this.renderer);
    this.bungeeSample=bungeeMotion();
    this.camera = new T.PerspectiveCamera(76, 1, .08, 2400);
    this.offset = new T.Quaternion();
    this.camera.layers.enableAll();
    this.resize();
  }
  resize() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }
  material(color, extra = {}) { return new T.MeshStandardMaterial({ color, roughness: .85, ...extra }); }
  mesh(geometry, material, position, scale, parent = this.world) {
    const item = new T.Mesh(geometry, material);
    item.castShadow=!material.transparent;item.receiveShadow=true;
    if (position) item.position.copy(position);
    if (scale) item.scale.copy(scale);
    parent.add(item); return item;
  }
  beam(a, b, radius, material, parent = this.world) {
    const mesh = this.mesh(new T.CylinderGeometry(radius, radius, a.distanceTo(b), 6), material, a.clone().add(b).multiplyScalar(.5), null, parent);
    mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); return mesh;
  }
  select(mode) {
    if (this.world) {
      const geometries = new Set(), materials = new Set();
      this.world.traverse(object => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) materials.add(object.material);
        if (object.isLight && object.shadow) object.shadow.dispose();
      });
      geometries.forEach(item => item.dispose());
      materials.forEach(item => item.dispose());
      this.world.clear();
      this.track = this.car = this.bungeeCord = this.streaks = null;
      this.bridgeCracks = this.bridgeShards = this.breakingPane = null;
      this.lamp = this.motes = null;
    }
    this.mode = mode; this.world = new T.Scene(); this.monster = null;
    this.world.background = this.surfaces.sky; this.world.environment=this.surfaces.environment.texture;
    this.world.fog = new T.FogExp2('#b5c7ce', .0015);
    this.world.add(new T.HemisphereLight('#e5f5ff', '#384535', .7));
    const sun = new T.DirectionalLight('#fff0d6', 2.5); sun.position.set(-200,450,-180);
    sun.castShadow=mode!=='scare';sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=90;sun.shadow.camera.bottom=-90;sun.shadow.camera.near=1;sun.shadow.camera.far=800;sun.shadow.bias=-.0003;sun.shadow.normalBias=.12;
    this.sun=sun;this.world.add(sun,sun.target);
    if (mode === 'coaster') {
      this.world.background = this.surfaces.sunset;
      this.world.fog.color.set('#f58658');
      sun.color.set('#ffad70');
    }
    if (mode === 'bridge') this.world.fog.color.set('#8eb8d8');
    if (mode !== 'scare') this.landscape();
    if (mode === 'coaster') this.coaster();
    if (mode === 'bridge') this.bridge();
    if (mode === 'scare') this.forest();
    if (mode === 'bungee') this.bungee();
    this.world.traverse(item => { if (item.isLight) item.layers.enable(1); });
  }
  landscape() {
    const rand = random(), rock = new T.MeshStandardMaterial({ vertexColors: true, map:this.surfaces.rock,bumpMap:this.surfaces.rock,bumpScale:1.3, roughness: .98 });
    const geometry = new T.CylinderGeometry(.24, 1, 1, 19, 22);
    const positions = geometry.attributes.position, colors = [];
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const grain = (fbm(x*4+z*2,y*3)-.5)*1.2 + Math.sin(y*35+noise(x*4,z*4)*4)*.025;
      positions.setXYZ(i, x * (1 + grain), y+(fbm(x*4,z*4)-.5)*.24, z * (1 + grain));
      const moss=T.MathUtils.smoothstep(y,.22,.49)*fbm(x*8,z*8);
      const color = new T.Color('#b9b8a7').lerp(new T.Color('#45623b'),moss);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals();
    const peaks = new T.InstancedMesh(geometry, rock, 160), dummy = new T.Object3D();
    for (let i = 0; i < 160; i++) {
      const side = i % 2 ? 1 : -1, height = 160 + rand() * 400;
      dummy.position.set(side * (120 + rand() * 640), height / 2 - 18, 220 - rand() * 1550);
      dummy.scale.set(26 + rand() * 75, height, 28 + rand() * 65); dummy.rotation.y = rand() * Math.PI; dummy.updateMatrix(); peaks.setMatrixAt(i, dummy.matrix);
    }
    this.world.add(peaks);
    peaks.castShadow=true;peaks.receiveShadow=true;
    const ground = this.mesh(new T.PlaneGeometry(3000, 3000), this.material('#373834',{map:this.surfaces.soil,bumpMap:this.surfaces.soil,bumpScale:.5}), v(0, -5, -450)); ground.rotation.x = -Math.PI / 2;
    const river = this.mesh(new T.PlaneGeometry(46, 2400, 8, 350), this.material('#239899', { bumpMap:this.surfaces.soil, bumpScale:.14, roughness: .32, metalness: .18 }), v(0, -3, -450)); river.rotation.x = -Math.PI / 2;
    const rp = river.geometry.attributes.position;
    const bend = z => 10*Math.sin(z*.032) + 4*Math.sin(z*.093);
    for (let i = 0; i < rp.count; i++) {
      const z = -450 - rp.getY(i);
      rp.setX(i, rp.getX(i) + bend(z));
      rp.setZ(i, noise(rp.getX(i),z)*.4);
    }
    river.geometry.computeVertexNormals();

    // Layered walls catch the light at different depths as the camera drops.
    const ice = this.mode === 'bridge';
    const wall = this.material(ice ? '#849cbd' : '#887664', {
      map:this.surfaces.rock, bumpMap:this.surfaces.rock, bumpScale:.52, side:T.DoubleSide, flatShading:true
    });
    const pine = new T.CylinderGeometry(.01,1,1,6,8);
    const foliage=pine.attributes.position;
    for(let i=0;i<foliage.count;i++){
      const layer=Math.round((.5-foliage.getY(i))*8);
      const radius=layer%2 ? .48 : 1;
      foliage.setX(i,foliage.getX(i)*radius);
      foliage.setZ(i,foliage.getZ(i)*radius);
    }
    pine.computeVertexNormals();
    const trees = new T.InstancedMesh(pine, this.material('#637366',{flatShading:true}), 3900);
    let count=0;
    for (const side of [-1,1]) {
      const face = new T.PlaneGeometry(1,1,220,40);
      const {position,uv} = face.attributes;
      for (let i=0; i<position.count; i++) {
        const z = 160 - uv.getX(i)*860, h = uv.getY(i);
        const ridge = fbm(z*.018,side*8);
        const ledge = fbm(z*.055, h*6+side*9);
        const x = 18 + 9*h + 60*h**4 + ledge*21 + Math.sin(h*45)*1.2;
        const y = -10 + h*(40+ridge**2*480);
        position.setXYZ(i,side*x+bend(z)*.55,y,z);
        uv.setXY(i,z/70,y/85);
        if (rand() < .22 && count < trees.count && y > 0) {
          const size = 1.2+rand()*5;
          dummy.position.set(side*x+bend(z)*.55,y+size*.38,z);
          dummy.scale.set(size*.28,size,size*.28);
          dummy.updateMatrix();
          trees.setMatrixAt(count,dummy.matrix);
          trees.setColorAt(count++,new T.Color().setHSL(ice ? .54 : .3,.37,.14+rand()*.22));
        }
      }
      face.computeVertexNormals();
      this.mesh(face,wall);
    }
    trees.count=count;
    this.world.add(trees);
    // World-space streaks give the eye nearby reference points at speed.
    const lines = [];
    for(let i=0;i<2600;i++){
      const x=(rand()-.5)*52, y=rand()*285, z=90-rand()*700;
      lines.push(x,y,z,x,y+(this.mode==='coaster'?.5:3),z+(this.mode==='coaster'?2:.1));
    }
    const dust = new T.BufferGeometry();
    dust.setAttribute('position',new T.Float32BufferAttribute(lines,3));
    this.streaks = new T.LineSegments(dust,new T.LineBasicMaterial({
      color:this.mode==='coaster'?'#ffb34a':'#b9efff',transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending
    }));
    this.world.add(this.streaks);
  }
  coaster() {
    const points = [v(0,230,45),v(0,248,5),v(0,250,-18),v(0,240,-35),v(0,170,-65),v(0,55,-105),v(0,24,-170)];
    const loopFirst = points.length;
    for(let i=0;i<=48;i++) {
      const angle=i/48*Math.PI*2;
      points.push(v(5*i/48,24+34*(1-Math.cos(angle)),-220-34*Math.sin(angle)-i/48*6));
    }
    const loopLast = points.length-1;
    points.push(v(5,24,-280),v(-13,74,-360),v(14,16,-470),v(0,32,-580));
    this.track = new T.CatmullRomCurve3(points);
    this.track.arcLengthDivisions=2000;
    const lengths=this.track.getLengths(2000), total=lengths[2000];
    this.loopStart=lengths[Math.round(loopFirst/(points.length-1)*2000)]/total;
    this.loopEnd=lengths[Math.round(loopLast/(points.length-1)*2000)]/total;
    const steel = this.material('#89250d', { metalness: .45, roughness: .35 }), rail = this.material('#ff6324', { emissive:'#f43b06', emissiveIntensity:.65, metalness: .6, roughness: .21 });
    for (const side of [-1, 1]) {
      const points = [];
      for (let i = 0; i <= 450; i++) {
        const u = i / 450, p = this.track.getPointAt(u), lateral = v(1,0,0);
        points.push(p.addScaledVector(lateral, side * .9));
      }
      this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 500, .13, 7, false), rail).layers.set(1);
    }
    const sleepers = new T.InstancedMesh(new T.BoxGeometry(2.5, .16, .24), steel, 380), dummy = new T.Object3D();
    for (let i = 0; i < 380; i++) {
      const u = i / 379, p = this.track.getPointAt(u), tangent=this.track.getTangentAt(u); dummy.position.copy(p); dummy.up.copy(v(1,0,0).cross(tangent).normalize()); dummy.lookAt(p.clone().add(tangent)); dummy.updateMatrix(); sleepers.setMatrixAt(i, dummy.matrix);
      if (i % 14 === 0 && !(u>this.loopStart && u<this.loopEnd)) {
        this.beam(v(p.x - 2, 0, p.z), v(p.x - 1, p.y - .4, p.z), .45, steel);
        this.beam(v(p.x + 2, 0, p.z), v(p.x + 1, p.y - .4, p.z), .45, steel);
        this.beam(v(p.x - 2, 4, p.z), v(p.x + 1, p.y - 2, p.z), .18, steel);
      }
    }
    sleepers.layers.set(1);
    this.world.add(sleepers);
    this.car = new T.Group(); this.world.add(this.car);
    this.mesh(new T.BoxGeometry(2.1, .22, 1.24), this.material('#263b3c', { metalness: .4 }), v(0, -.96, -.32), null, this.car);
    this.beam(v(-.9,-.53,-.6), v(.9,-.53,-.6), .052, steel, this.car);
    for (const x of [-.9,.9]) this.beam(v(x,-.8,-.6),v(x,-.53,-.6),.06,steel,this.car);
    this.car.traverse(item => item.layers.set(1));
  }
  bridge() {
    const metal = this.material('#c9cecb', { metalness: .8, roughness: .28 });
    const glass = new T.MeshStandardMaterial({color:'#63d4fb',transparent:true,opacity:.32,metalness:.15,roughness:.1,envMapIntensity:1.3,depthWrite:false,side:T.DoubleSide});
    this.bridgeShards=[];this.bridgeCracks=null;
    for (let i = 0; i < 100; i++) {
      const z = 130 - i * 4;
      const pane=this.mesh(new T.BoxGeometry(6, .09, 3.8), glass, v(0, 260, z));
      pane.layers.set(1);
      if(i===33)this.breakingPane=pane;
      this.mesh(new T.BoxGeometry(6.3, .16, .12), metal, v(0, 259.9, z - 2)).layers.set(1);
      if (i % 2 === 0) for (const x of [-3.1,3.1]) {
        this.beam(v(x,260,z),v(x,261.4,z),.045,metal).layers.set(1);
        const cableY = 263 + Math.pow((z + 65) / 195, 2) * 35;
        this.beam(v(x,260,z),v(x,cableY,z),.026,metal).layers.set(1);
      }
    }
    for (const x of [-3.1,3.1]) {
      for (const y of [259.85,260.55,261.4]) this.beam(v(x,y,132),v(x,y,-268),.055,metal).layers.set(1);
      const points = []; for (let z = 132; z >= -268; z -= 4) points.push(v(x,263 + Math.pow((z+65)/195,2)*35,z));
      this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),100,.13,6,false),metal);
    }
    for (const z of [-268,132]) {
      for (const x of [-5,5]) this.mesh(new T.BoxGeometry(2,55,3),this.material('#bdc6c5'),v(x,276,z));
      this.mesh(new T.BoxGeometry(12,2,3),metal,v(0,301,z));
    }
  }
  buildBridgeFracture() {
    const rand=random(902), edges=[];
    const material=this.breakingPane.material.clone();material.opacity=.73;
    const add=(a,b,c)=>{
      const center=a.clone().add(b).add(c).multiplyScalar(1/3);
      const geometry=new T.BufferGeometry().setFromPoints([a.clone().sub(center),b.clone().sub(center),c.clone().sub(center)]);
      geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,1],2));geometry.computeVertexNormals();
      const shard=this.mesh(geometry,material,center);shard.visible=false;
      shard.layers.set(1);
      this.bridgeShards.push({mesh:shard,center,velocity:v((rand()-.5)*3,-.6-rand()*2,(rand()-.5)*3),spin:v((rand()-.5)*5,(rand()-.5)*3,(rand()-.5)*5)});
      edges.push(a,b,b,c,c,a);
    };
    // Grow the fracture radially from the footfall, then separate those same facets.
    const impact=v(.08,260.05,-2.55), rim=[];
    for (const [x,z,dx,dz] of [[-3,-3.9,6,0],[3,-3.9,0,3.8],[3,-.1,-6,0],[-3,-.1,0,-3.8]]) {
      for(let i=0;i<6;i++) {
        const f=i===0?0:(i+rand()*.72)/6;
        rim.push(v(x+dx*f,260.05,z+dz*f));
      }
    }
    let previous;
    for(const radius of [.13,.45,1]) {
      const ring=rim.map(point=>impact.clone().lerp(point,radius===1?1:radius*(.64+rand()*.61)));
      ring.forEach((a,i)=>{
        const j=(i+1)%ring.length;
        if(previous) {
          add(previous[i],a,ring[j]);
          add(previous[i],ring[j],previous[j]);
        } else add(impact,a,ring[j]);
      });
      previous=ring;
    }
    this.bridgeCracks=new T.LineSegments(new T.BufferGeometry().setFromPoints(edges),new T.LineBasicMaterial({color:'#eafcff',transparent:true,opacity:.9,depthTest:false}));
    this.bridgeCracks.layers.set(1);
    this.bridgeCracks.renderOrder=5;this.bridgeCracks.visible=false;this.world.add(this.bridgeCracks);
  }
  updateBridgeFracture(t) {
    if(!this.bridgeCracks)this.buildBridgeFracture();
    const broken=t>=6.25, age=Math.max(0,t-6.25);
    this.breakingPane.visible=!broken;
    this.bridgeCracks.visible=t>=5.42 && !broken;
    this.bridgeCracks.geometry.setDrawRange(0,Math.floor((.32*smooth(5.42,5.58,t)+.68*smooth(5.95,6.2,t))*this.bridgeCracks.geometry.attributes.position.count/2)*2);
    for(const {mesh,center,velocity,spin} of this.bridgeShards){
      mesh.visible=broken && age<8;
      mesh.position.copy(center).addScaledVector(velocity,age);mesh.position.y-=4.905*age*age;
      mesh.rotation.set(spin.x*age,spin.y*age,spin.z*age);
    }
  }
  forest() {
    const rand=random(96);
    this.world.background=new T.Color('#aa1e18');
    this.world.environment=null;
    this.world.fog = new T.FogExp2('#8f1713',.071);
    this.sun.color.set('#e13018');
    this.sun.intensity=.75;
    const ground=this.mesh(new T.PlaneGeometry(140,160),this.material('#1b1c23',{
      map:this.surfaces.soil,bumpMap:this.surfaces.soil,bumpScale:.15
    }),v(0,0,-40));
    ground.rotation.x=-Math.PI/2;
    const wood=this.material('#18111b',{map:this.surfaces.bark});
    const trunks=new T.InstancedMesh(new T.CylinderGeometry(.11,.39,1,8),wood,350);
    const branches=new T.InstancedMesh(new T.CylinderGeometry(.008,.095,1,5),wood,350*8);
    const dummy=new T.Object3D();
    for(let i=0;i<350;i++){
      const x=(i%2?1:-1)*(1.65+rand()**2*24),z=16-rand()*55, h=9+rand()*11;
      dummy.position.set(x,h/2-.45,z);
      dummy.scale.set(.5+rand(),h,.5+rand());
      const tilt=(rand()-.5)*.28;
      dummy.rotation.set(0,0,tilt);
      dummy.updateMatrix();
      trunks.setMatrixAt(i,dummy.matrix);
      for(let j=0;j<8;j++){
        const y=rand()*7+1.6;
        const direction=v(rand()-.5,rand()*.6,rand()-.5).normalize();
        dummy.position.set(x-(y-h/2)*tilt,y,z).addScaledVector(direction,1.2);
        dummy.quaternion.setFromUnitVectors(up,direction);
        dummy.scale.set(1,2.5,1);
        dummy.updateMatrix();
        branches.setMatrixAt(i*8+j,dummy.matrix);
      }
    }
    this.world.add(trunks,branches);
    const mist=[];
    for(let i=0;i<650;i++)mist.push(v(rand()*24-12,rand()*8,16-rand()*40));
    this.motes=new T.Points(new T.BufferGeometry().setFromPoints(mist),
      new T.PointsMaterial({color:'#ff6731',size:.022,transparent:true,opacity:.62}));
    this.world.add(this.motes);
    this.monster=new T.Group();
    this.world.add(this.monster);
    const black=new T.MeshBasicMaterial({color:'#020103'});
    const skin=this.material('#cdbeb7',{roughness:1,bumpMap:this.surfaces.bark,bumpScale:.014});
    const glint=new T.MeshBasicMaterial({color:'#fff9ed',toneMapped:false});
    const oval=(mat,position,scale)=>this.mesh(new T.SphereGeometry(1,24,18),mat,position,scale,this.monster);
    oval(black,v(0,-2.25,-.28),v(.88,1.75,.54));
    oval(black,v(0,.05,-.26),v(.8,1.1,.64));
    // Contoured mask with recessed eye sockets and a narrow jaw.
    const mask=new T.SphereGeometry(1,100,88), pos=mask.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const socket=Math.exp(-((Math.abs(x)-.41)**2*18+(y-.21)**2*32));
      const nose=Math.exp(-(x*x*60+y*y*30));
      const cheek=Math.sin(x*18+y*3)*.018;
      pos.setXYZ(i,x*(.53+y*.13),y*.92,z*.49+Math.max(z,0)*(.16*nose-.16*socket+cheek+noise(x*28,y*32)*.018));
    }
    mask.computeVertexNormals();
    this.mesh(mask,skin,null,null,this.monster);
    for(const sign of [-1,1]){
      const eye=oval(black,v(sign*.227,.18,.351),v(.19,.151,.135));
      eye.rotation.z=sign*.19;
      oval(glint,v(sign*.207,.178,.49),v(.016,.022,.012));
      oval(black,v(sign*.047,-.035,.586),v(.028,.043,.033));
      for(let j=0;j<18;j++){
        const x=sign*(.38+rand()*.45);
        const hair=[v(sign*.14,.91,0),v(x,.45,.26),v(x*.94,-.38,.26),v(x*1.3,-.87-rand(),.21)];
        this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(hair),12,.008+rand()*.035,4),black,null,null,this.monster);
      }
    }
    oval(black,v(0,-.46,.346),v(.262,.378,.235));
    for(let i=-6;i<=6;i++){
      const x=i*.033,y=-.135-x*x*3.45;
      const tooth=this.mesh(new T.ConeGeometry(.018,.06+rand()*.105,6),skin,v(x,y,.52-x*x*.62),null,this.monster);
      tooth.rotation.z=Math.PI+x;
      this.mesh(new T.ConeGeometry(.017,.07+rand()*.11,6),skin,v(x,-.678+x*x*2.6,.525-x*x*.82),null,this.monster);
    }
    this.lamp=new T.PointLight('#ffe5cd',0,6);
    this.world.add(this.lamp);
    this.monster.traverse(item => item.layers.set(1));
    this.motes.layers.set(1);
  }
  bungee() {
    this.world.fog.color.set('#92c5bd'); this.world.fog.density = .0024;
    const first = this.world.children.length;
    const cliff = this.material('#a1a496', {map:this.surfaces.rock,bumpMap:this.surfaces.rock,bumpScale:.6, roughness: 1 }), rock = this.material('#37453d', { roughness: 1 });
    this.mesh(new T.BoxGeometry(34, 4, 42), cliff, v(0, 176, 18));
    rock.map=this.surfaces.rock;
    this.mesh(new T.BoxGeometry(12, 1.2, 5), rock, v(0, 178.6, -1));
    this.mesh(new T.BoxGeometry(2, 2.2, .35), this.material('#d2b37c', { metalness: .35 }), v(-4, 180, -3));
    const warning=this.material('#ffac11');
    for (let i=-6;i<=6;i++) {
      const band=this.mesh(new T.BoxGeometry(.24,.016,.48),warning,v(i*.45,179.21,-3.24));
      band.rotation.y=.42;
    }
    const cord = this.material('#ed391b', { roughness: .7 });
    this.bungeeCord = this.mesh(new T.CylinderGeometry(.055, .055, 1, 8), cord, v(0, 120, 0));
    const metal=this.material('#899397',{metalness:.8,roughness:.32});
    for(const x of [-3,3]){this.beam(v(x,179,12),v(x,179,-3),.07,metal);this.beam(v(x,179,-3),v(x,180.6,-3),.06,metal);this.beam(v(x,180.6,-3),v(x,180.6,12),.05,metal);}
    this.world.children.slice(first).forEach(item => item.layers.set(1));
    this.mesh(new T.BoxGeometry(24,180,25),cliff,v(0,86,25));
  }
  render(mode, t, { yaw, pitch, scareAt, extreme, anchor }) {
    if (!this.world || this.mode !== mode) this.select(mode);
    let position, target, phase, volume=.02, roll=0, fov=76, rush=0, rebound=false;
    const intensity=extreme?1:.48;
    if(mode==='coaster') {
      const crest=.084;
      const loop=clamp((t-12)/7,0,1);
      // Carry more speed through the bottom of the loop, hanging briefly upside down.
      const arc=loop+.09*Math.sin(2*Math.PI*loop);
      const u=t<7 ? Math.min(1,t/6)*crest
        : t<12 ? crest+Math.pow((t-7)/5,1.55)*(this.loopStart-crest)
        : t<19 ? this.loopStart+arc*(this.loopEnd-this.loopStart)
        : this.loopEnd+(t-19)/9*(.98-this.loopEnd);
      const p=this.track.getPointAt(clamp(u,0,.98)), tangent=this.track.getTangentAt(clamp(u,0,.98));
      const normal=v(1,0,0).cross(tangent).normalize();
      this.camera.up.copy(normal);
      position=p.clone().addScaledVector(normal,1.25); target=position.clone().addScaledVector(tangent,20);
      rush=smooth(7,10.8,t)*(1-.61*Math.sin(loop*Math.PI)**2)* (1-.7*smooth(25,28,t));
      roll=intensity*(Math.sin(t*35)*rush*.012+Math.sin((t-19)*.94)*.31*smooth(19,20,t));
      const hold=smooth(5,6.6,t)*(1-smooth(7,8.6,t));
      pitch-=.22*hold;
      fov=74+intensity*(rush*29-hold*11);
      volume=.024+ rush*.18-hold*.022;
      this.car.position.copy(position);this.car.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(position,target,normal));
      phase=t<5?'缓慢爬升':t<7?'顶点悬停':t<12?'垂直俯冲':t<19?'360° 倒悬翻环':'掠过山谷';
    } else if(mode==='bridge') {
      this.updateBridgeFracture(t);
      const fall=Math.max(0,t-6.35),walk=Math.min(t,6.25),still=1-smooth(5.5,6.25,t);
      position=v(Math.sin(walk*1.4)*.045*still,261.7+Math.sin(walk*3)*.035*still,10-walk*2);
      const tilt=.22+1.18*smooth(4.1,5.8,t);
      roll=.034*Math.sin(t*2)*intensity;
      fov-=smooth(5,6.2,t)*12;
      volume=.01;
      target=position.clone().add(v(0,-Math.sin(tilt)*30,-Math.cos(tilt)*30));
      phase=t<5.42?'玻璃桥上':t<6.25?'脚下出现裂纹':t<6.35?'玻璃碎了！':'失去支撑 · 坠入深谷';
      if(t>=6.35) {
        // Match free-fall velocity to a short braking arc, avoiding a position jump at the bottom.
        const brakeTime=2*(261.7-4.9*36-38)/58.8, brake=clamp(fall-6,0,brakeTime);
        const height=fall<6?261.7-4.9*fall*fall:261.7-4.9*36-58.8*brake+29.4/brakeTime*brake*brake;
        position=v(Math.sin(fall*2)*.1*smooth(0,1,fall),height,-2.5-fall*.35);
        target=position.clone().add(v(0,-Math.sin(tilt)*30,-Math.cos(tilt)*30));
        rush=smooth(0,4.8,fall)*(1-smooth(6,8,fall));
        roll=intensity*(Math.sin(fall*11)*.17*Math.exp(-fall*1.7)+rush*.36*Math.sin(fall*1.1));
        fov=64+12*smooth(0,.29,fall)+rush*intensity*32;volume=.04+rush*.16;
        if(fall>6){const settle=smooth(6,10,fall);target=position.clone().add(v(0,-Math.sin(tilt)*30+22*settle,-Math.cos(tilt)*30-24*settle));volume=.18-.14*settle;phase='在山间慢慢停住';}
      }
      if(t>=6.25&&t<6.65)volume=.24*Math.exp(-(t-6.25)*6);
    } else if(mode==='bungee') {
      const fall=Math.max(0,t-3), sample=this.bungeeSample(fall), sway=smooth(0,2,fall)*Math.exp(-fall*.08);
      const lean=smooth(.3,2.85,t);
      const dive=smooth(2.8,3.85,t);
      const pull=smooth(3.4,5.7,fall)*(1-smooth(5.7,7.4,fall));
      position=v(Math.sin(fall*1.3)*sway*2.6,180.85-sample.distance,
        .5-2.7*lean-11*smooth(2.55,4.85,t)+Math.sin(fall*.9)*sway);
      const tilt=.44+lean*.56+dive*.43-pull*.94*intensity+Math.sin(fall*1.48)*sway*.16;
      target=position.clone().add(v(0,-Math.sin(tilt),-Math.cos(tilt)));
      rebound=sample.velocity<0 && sample.distance>85;
      phase=t<3?`准备起跳 · ${Math.ceil(3-t)}`:sample.distance<62 && sample.velocity>0?'踏空 · 自由落体':sample.velocity<-.8?'绳索回弹 · 向上升起':Math.abs(sample.velocity)<.8?'绳索拉紧 · 悬停': '绳索伸展 · 再次下坠';
      rush=clamp(Math.abs(sample.velocity)/35,0,1);
      roll=intensity*(Math.sin(fall*1.3)*sway*.34+pull*.12);
      fov=76+intensity*(rush*30-pull*15-lean*(1-dive)*10);
      volume=.016+rush*.18;
      const ropeTop=v(-4,180,-3),ropeBottom=v(position.x+.4,position.y-.9,position.z+.5);
      this.bungeeCord.position.copy(ropeTop).add(ropeBottom).multiplyScalar(.5);this.bungeeCord.scale.y=ropeTop.distanceTo(ropeBottom);
      this.bungeeCord.quaternion.setFromUnitVectors(up,ropeBottom.clone().sub(ropeTop).normalize());
    } else {
      position=v(Math.sin(t*2.3)*.06,1.75+Math.sin(t*4.6)*.034,12-t*1.12);
      target=position.clone().add(v(Math.sin(t*.8)*1.4,.2,-20));
      phase='迷雾森林';
      volume=t>scareAt-1?.001:.024;
      fov=72-13*smooth(1,scareAt,t);
      this.motes.position.y=t*.13;
    }
    if(mode!=='coaster')this.camera.up.copy(up);
    this.camera.position.copy(position);this.camera.lookAt(target);
    this.sun.target.position.copy(position);
    this.sun.position.copy(position).add(v(-130,230,-150));
    this.offset.setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'));this.camera.quaternion.multiply(this.offset);
    const age=t-scareAt;
    const fright=mode==='scare' && age>=0 && age<1.45;
    if (mode==='scare') {
      this.monster.visible=fright || (age < -1.25 && age > -5.1);
      this.lamp.intensity=0;
      this.monster.position.set(-.5,2.7,-9);
      this.monster.quaternion.identity();
      this.monster.scale.setScalar(.77);
      if(fright){
        const distance=(extreme?1.14:1.63)+6.8*(1-smooth(0,extreme?.2:.47,age));
        const shake=intensity*Math.exp(-age*1.6);
        this.monster.scale.setScalar(1);
        this.monster.position.copy(position).add(v(Math.sin(t*57)*.052*shake,Math.cos(t*41)*.038*shake,-distance).applyQuaternion(this.camera.quaternion));
        this.monster.quaternion.copy(this.camera.quaternion);
        this.monster.rotateZ(-.2+Math.sin(t*31)*.1*shake);
        this.lamp.position.copy(position).add(v(.56,-.52,0).applyQuaternion(this.camera.quaternion));
        this.lamp.intensity=1.45;
        fov=82;volume=.2;phase='它就在眼前';
      }
      this.renderer.toneMappingExposure=age>1.45?.32:.9;
    } else {
      this.renderer.toneMappingExposure=mode==='coaster'?1:1.15;
      this.streaks.material.opacity=rush*.33*intensity;
    }
    this.camera.fov=fov;
    if (mode === 'bridge') this.breakingPane.material.opacity = anchor ? .17 : .32;
    if (anchor) {
      const { clientWidth:w, clientHeight:h } = this.canvas;
      // Move the principal point to the selected real-world feature.
      this.camera.setViewOffset(w,h,(.5-anchor.x)*w,(.5-anchor.y)*h,w,h);
      this.camera.rotateZ(-anchor.roll);
      this.drawPortal ??= createPortal();
      this.drawPortal(this.renderer,this.world,this.camera,mode,t,anchor,rush,fright);
    } else {
      this.camera.clearViewOffset();
      this.renderer.render(this.world,this.camera);
    }
    return {phase,volume,shatter:mode==='bridge'&&t>=6.25&&t<6.65,fright,rebound};
  }
}
