import * as T from '../vendor/three.module.js';

const tint = { coaster:0xff6824, bridge:0x50dfff, bungee:0x39ffc1, scare:0xff2410 };

// Cut into the scene's alpha channel, leaving the live video visible outside.
// The near objects are rendered afterwards, so they can cross the opening.
export function createPortal() {
  const uniforms = {
    aspect:{value:1}, time:{value:0}, radius:{value:0}, angle:{value:0}, stretch:{value:1},
    center:{value:new T.Vector2()}, color:{value:new T.Color()}
  };
  const shader = new T.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false, transparent:true,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      varying vec2 pos;
      void main(){ pos=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`
      varying vec2 pos;
      uniform vec2 center;
      uniform vec3 color;
      uniform float aspect, time, radius, angle, stretch;
      float jag(float a){return abs(fract(a)-.5)-.25;}
      void main(){
        vec2 p=(pos-center)*vec2(aspect,1.);
        float c=cos(angle), s=sin(angle);
        p=mat2(c,-s,s,c)*p;
        p.y/=stretch;
        float a=atan(p.y,p.x);
        float u=a/6.2831853;
        float r=length(p);
        float wave=sin(a*5.+time)*.019+sin(a*11.-time)*.011;
        float chip=jag(u*19.)*.084+jag(u*47.)*.042+jag(u*113.)*.016;
        float d=(r-radius*(1.+wave+chip))/min(aspect,1.);
        float light=exp(-abs(d)*60.)*.66+exp(-abs(d)*15.)*.18;
        float core=1.-smoothstep(.001,.006,abs(d));
        float arc=pow(max(0.,sin(3.*a-2.*time)),6.);
        float rim=(1.-smoothstep(.0008,.0025,abs(r-radius*1.092)))*arc;
        float opacity=1.-smoothstep(.0,.012,d);
        opacity=max(opacity,clamp(light+rim,0.,1.));
        vec3 glow=color*(light+rim)+vec3(1.,.92,.8)*core;
        gl_FragColor=vec4(glow*opacity,1.-opacity);
      }`
  });
  const screen = new T.Mesh(new T.PlaneGeometry(2,2),shader);
  screen.frustumCulled=false;
  const flatCamera = new T.Camera();

  return function draw(renderer,world,camera,mode,t,anchor,rush,fright) {
    const aspect = camera.aspect;
    const scale = Math.min(1,aspect);
    const reach = T.MathUtils.smoothstep(t,0,.72);
    const floor = mode==='bridge' || mode==='bungee';
    const drop = mode==='bridge' ? 6.25 : 3;
    const open = floor ? T.MathUtils.smoothstep(t,drop-.25,drop+.55) : 1;
    uniforms.stretch.value = mode==='scare' ? 1.38 : .67+.33*open;
    uniforms.radius.value=scale*(.045+reach*(.36+rush*.17+(fright ? .21 : 0)+.1*(1-open)));
    uniforms.color.value.setHex(tint[mode]).convertLinearToSRGB();
    uniforms.time.value=t;
    uniforms.angle.value=anchor.roll;
    uniforms.aspect.value=aspect;
    uniforms.center.value.set(anchor.x,1-anchor.y);
    const bg=world.background;
    const shadow=renderer.shadowMap.autoUpdate;
    try {
      camera.layers.set(0);
      renderer.render(world,camera);
      renderer.autoClear=false;
      renderer.render(screen,flatCamera);
      world.background=null;
      camera.layers.set(1);
      renderer.shadowMap.autoUpdate=false;
      renderer.render(world,camera);
    } finally {
      renderer.autoClear=true;
      renderer.shadowMap.autoUpdate=shadow;
      world.background=bg;
      camera.layers.enableAll();
    }
  };
}
