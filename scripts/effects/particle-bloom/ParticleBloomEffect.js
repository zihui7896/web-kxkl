import * as THREE from '../../vendor/three.module.js';
import { DURATION, clamp01, smooth, stageFor } from './geometry.js?v=veil-22';
import { makeVeilPetals } from './VeilPetals.js?v=veil-22';

function makeStem(rose) {
  const stem = new THREE.Group();
  const path = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, .05, 0),
    new THREE.Vector3(.24, -.89, -.06),
    new THREE.Vector3(-.49, -2.02, .23),
    new THREE.Vector3(-1.57, -3.02, .33)
  );
  const skin = new THREE.MeshBasicMaterial({
    color: rose ? 0xba5365 : 0xf3d4cc, opacity: .18, transparent: true, depthWrite: false
  });
  stem.add(new THREE.Mesh(new THREE.TubeGeometry(path, 50, .046, 12, false), skin));
  const fiber = new THREE.LineBasicMaterial({
    color: rose ? 0xf88792 : 0xffe2db, transparent: true, opacity: .38
  });
  for (let i = 0; i < 7; i++) {
    const points = path.getPoints(64);
    points.forEach((p, index) => {
      const a = i * Math.PI * 2 / 7 + index * .013;
      p.x += Math.cos(a) * .05;
      p.z += Math.sin(a) * .05;
    });
    stem.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), fiber));
  }
  return stem;
}

export class ParticleBloomEffect {
  constructor(card) {
    this.card = card;
    this.kind = card.dataset.flower || 'lotus';
    this.canvas = card.querySelector('canvas');
    this.slider = card.querySelector('[data-bloom-progress]');
    this.output = card.querySelector('[data-bloom-time]');
    this.phase = card.querySelector('[data-bloom-phase]');
    this.toggle = card.querySelector('[data-bloom-toggle]');
    this.elapsed = 0; this.speed = 1; this.visible = false; this.inViewport = false; this.raf = 0;
    this.paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
    this.renderer.setClearColor(0x080b17, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, .1, 60);
    this.flower = new THREE.Group();
    this.flower.rotation.x = .14;
    this.scene.add(this.flower);
    this.progress = {value: 0};
    this.petals = makeVeilPetals(this.progress, this.kind);
    this.flower.add(this.petals, makeStem(this.kind === 'rose'));
    this.bindControls();
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(this.canvas);
    this.intersectionObserver = new IntersectionObserver(entries => { this.inViewport = entries[0].isIntersecting; this.sync(); }, { threshold: .02 }); this.intersectionObserver.observe(this.canvas);
    document.addEventListener('visibilitychange', () => this.sync());
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.failed = true; this.sync(); this.phase.textContent = '3D 场景已中断，请刷新页面恢复'; });
    this.resize();
  }
  resize() {
    const { width, height } = this.canvas.getBoundingClientRect(); if (!width || !height) return;
    this.renderer.setSize(width, height, false); this.camera.aspect = width / height;
    this.camera.position.set(0, 4.35, 6.2);
    this.camera.lookAt(0, .05, 0);
    this.fit = Math.min(1, this.camera.aspect * .97);
    this.update();
  }
  bindControls() {
    this.toggle.addEventListener('click', () => { if (this.elapsed >= DURATION) this.elapsed = 0; this.paused = !this.paused; this.update(); this.sync(); });
    this.card.querySelector('[data-bloom-replay]').addEventListener('click', () => this.replay());
    this.card.querySelector('[data-bloom-speed]').addEventListener('change', e => { this.speed = Number(e.target.value); });
    this.slider.addEventListener('input', () => { this.elapsed = Number(this.slider.value) / 100 * DURATION; this.paused = true; this.update(); this.sync(); });
    this.card.querySelectorAll('[data-bloom-step]').forEach(button => button.addEventListener('click', () => { this.elapsed = Number(button.dataset.bloomStep) * DURATION; this.paused = true; this.update(); this.sync(); }));
    let drag;
    this.canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, rotation: this.flower.rotation.y, tilt: this.flower.rotation.x }; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', e => { if (!drag) return; this.flower.rotation.y = drag.rotation + (e.clientX - drag.x) * .008; this.flower.rotation.x = THREE.MathUtils.clamp(drag.tilt + (e.clientY - drag.y) * .006, -.7, .7); this.render(); });
    for (const event of ['pointerup', 'pointercancel']) this.canvas.addEventListener(event, () => { drag = null; });
    this.canvas.addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.flower.rotation.y += e.key === 'ArrowLeft' ? -.12 : .12; else this.flower.rotation.x = THREE.MathUtils.clamp(this.flower.rotation.x + (e.key === 'ArrowUp' ? -.12 : .12), -.7, .7); this.render(); } });
  }
  update() {
    const progress = clamp01(this.elapsed / DURATION);
    this.progress.value = progress;
    const approach = smooth(progress);
    this.petals.rotation.y = -.30 - approach * .20;
    this.flower.rotation.z = .38 - approach * .063;
    this.flower.position.x = .10 + .36 * smooth((this.camera.aspect - 1.15) / .35);
    this.flower.position.y = -.05;
    this.camera.zoom = (this.fit ?? 1) * (1.02 + approach * .09);
    this.camera.updateProjectionMatrix();
    if (!this.lastUiTime || Math.abs(this.elapsed-this.lastUiTime) >= .1 || this.paused || this.elapsed === 0) {
    this.lastUiTime=this.elapsed;
    this.slider.value = String(Math.round(progress * 100)); this.output.textContent = `${this.elapsed.toFixed(1)} / ${DURATION.toFixed(1)} s`;
    const stage = stageFor(progress), names = ['初见 · 外瓣轻展，花心紧抱', '初绽 · 薄纱般的外瓣翻卷', '舒展 · 中层花瓣依次松开', '绽放 · 内瓣打开，花心层次显露', '盛放 · 把这一刻留久一点'];
    this.phase.textContent = names[stage]; this.slider.setAttribute('aria-valuetext', `${Math.round(progress * 100)}%，${names[stage]}`);
    this.card.querySelectorAll('[data-bloom-step]').forEach((button, i) => { button.classList.toggle('active', i === stage); button.setAttribute('aria-pressed', String(i === stage)); });
    this.toggle.textContent = this.paused ? '继续盛开' : '暂停'; this.toggle.setAttribute('aria-pressed', String(this.paused));
    }
    this.render();
  }
  render() { if (!this.failed) this.renderer.render(this.scene, this.camera); }
  replay() { this.elapsed = 0; this.paused = false; this.update(); this.sync(); }
  setVisible(visible) { this.visible = visible; this.sync(); }
  sync() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (this.failed || !this.visible || !this.inViewport || document.hidden || this.paused) return;
    this.fpsStart=0;this.fpsFrames=0;this.last = performance.now(); this.raf = requestAnimationFrame(now => this.frame(now));
  }
  frame(now) {
    this.raf = 0;
    this.fpsFrames=(this.fpsFrames||0)+1;
    this.fpsStart ||= now;
    if(now-this.fpsStart>=1000){this.canvas.dataset.fps=String(Math.round(this.fpsFrames*1000/(now-this.fpsStart)));this.fpsFrames=0;this.fpsStart=now;}
    this.elapsed = Math.min(DURATION, this.elapsed + Math.max(0, Math.min((now - this.last) / 1000, .08)) * this.speed); this.last = now;
    if (this.elapsed === DURATION) this.paused = true;
    this.update(); if (!this.paused) this.raf = requestAnimationFrame(next => this.frame(next));
  }
}
