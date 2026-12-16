import { createThrillCamera } from './thrill-camera.js';
import { createThrillAudio } from './thrill-audio.js';

const scenes = {
  coaster: ['01　/　VERTICAL LOOP', '从 250 米高空俯冲，冲进 360° 垂直翻环。', 28],
  bridge: ['02　/　GLASS BREAK', '脚下传来一声脆响。你离谷底还有 260 米。', 19],
  scare: ['03　/　RED MIST', '雾里那个人，刚才有这么近吗？', 0],
  bungee: ['04　/　BUNGEE DROP', '倒数三秒，跃下悬崖，绳索骤然拉紧。', 22]
};

export function initThrill() {
  const root = document.querySelector('#view-thrill');
  const find = name => root.querySelector(`[data-thrill-${name}]`);
  const canvas = find('canvas'), cinema = find('cinema');
  const controls = root.querySelector('.thrill-controls');
  const startLabel = find('start').querySelector('span');
  const modes = [...root.querySelectorAll('[data-thrill-mode]')];
  const levels = [...root.querySelectorAll('[data-thrill-level]')];
  const status = find('status'), help = status.textContent;
  let extreme = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let engine, audio, visible = false, mode = 'coaster', running = false, active = false;
  let elapsed = 0, played = 0, frame, last, ticket = 0, pointer, yaw = 0, pitch = 0, scareAt = 10;
  let ar = false;
  const camera = createThrillCamera(find('video'), () => {
    reset();
    find('description').textContent = '相机连接已中断，可以重新开启或使用普通体验。';
  });
  const duration = () => scenes[mode][2] || scareAt + 3;

  function render() {
    if (!active || !visible) return;
    const anchor = ar ? camera.sample() : null;
    const state = engine.render(mode, elapsed, { yaw, pitch, scareAt, extreme, anchor });
    find('phase').textContent = running ? (ar ? 'AR · ' : '') + state.phase : '已暂停';
    find('progress').value = elapsed / duration();
    if (running) audio?.update(mode, elapsed, state);
  }
  function pause() {
    running = false;
    cancelAnimationFrame(frame);
    audio?.silence();
    find('pause').textContent = '继续';
    if (active) find('phase').textContent = '已暂停';
  }
  function reset(finished = false) {
    ticket++;
    pause();
    active = false;
    if (ar) camera.close();
    ar = false;
    cinema.classList.remove('is-ar');
    canvas.style.visibility = '';
    find('placement').hidden = find('center').hidden = true;
    find('ar').disabled = false;
    status.textContent = help;
    played = elapsed = yaw = pitch = 0;
    pointer = null;
    canvas.tabIndex = -1;
    controls.hidden = true;
    find('intro').hidden = false;
    find('phase').textContent = finished ? '体验结束' : '第一视角';
    find('label').textContent = scenes[mode][0];
    find('title').textContent = modes.find(item => item.dataset.thrillMode === mode).querySelector('strong').textContent;
    find('description').textContent = scenes[mode][1];
    find('progress').value = 0;
    find('start').disabled = false;
    startLabel.textContent = finished ? '再来一次' : '开始体验';
  }
  function tick(now) {
    if (!running || !visible || document.hidden) return;
    const delta = Math.max(0, Math.min((now - last) / 1000, .15));
    last = now;
    // Keep the approach deliberate, then accelerate the drop and the loop.
    const boost = mode === 'coaster' && elapsed >= 7 && elapsed <= 19 ? 1.42 : 1.14;
    played += delta;
    elapsed += delta * (extreme ? boost : 1);
    if (elapsed >= duration()) { reset(true); find('start').focus({preventScroll:true}); return; }
    find('time').textContent = '00:' + String(Math.floor(played)).padStart(2, '0');
    render();
    frame = requestAnimationFrame(tick);
  }
  function resume() {
    if (!active || running || !visible || document.hidden) return;
    running = true;
    find('pause').textContent = '暂停';
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function setLevel(value) {
    extreme = value;
    levels.forEach(item => item.setAttribute('aria-pressed', String((item.dataset.thrillLevel === 'extreme') === extreme)));
    if (!running) render();
  }
  levels.forEach(button => button.addEventListener('click', () => setLevel(button.dataset.thrillLevel === 'extreme')));
  setLevel(extreme);
  modes.forEach(button => button.addEventListener('click', () => {
    cinema.dataset.mode = mode = button.dataset.thrillMode;
    modes.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    reset();
    if (cinema.getBoundingClientRect().top < 0) cinema.scrollIntoView({block:'center'});
  }));
  async function prepare(useCamera) {
    const request = ++ticket;
    ar = useCamera;
    find('start').disabled = find('ar').disabled = true;
    status.textContent = help;
    if (ar) {
      cinema.classList.add('is-ar');
      find('intro').hidden = true;
      canvas.style.visibility = 'hidden';
      find('phase').textContent = '实景 AR';
      find('placement').hidden = false;
      find('place').disabled = true;
      find('guide').textContent = '请允许相机访问，画面仅在本机处理';
      find('cancel').focus({preventScroll:true});
      cinema.scrollIntoView({block:'nearest'});
      try {
        if (!await camera.open() || request !== ticket) return;
        find('guide').textContent = '正在载入场景…';
      } catch (error) {
        if (request !== ticket) return;
        reset();
        find('description').textContent = !window.isSecureContext ? '实景 AR 需要 HTTPS 或 localhost，请切换地址或使用普通体验。'
          : error.name === 'NotAllowedError' ? '未获得相机权限。可允许相机访问后重试，或直接开始普通体验。'
          : '相机不可用，请检查设备是否被占用，或直接开始普通体验。';
        return;
      }
    } else startLabel.textContent = '载入场景…';
    try {
      const { ThrillWorld } = await import('../effects/thrill-world.js?v=ar-6');
      if (request !== ticket || !visible) return;
      if (document.hidden) { reset(); return; }
      engine ??= new ThrillWorld(canvas);
      engine.resize();
      if (ar) {
        if (engine.mode !== mode) engine.select(mode);
        find('guide').textContent = mode === 'scare' ? '对准前方，点按画面放置林间入口' : '对准地面或桌面，点按画面放置场景';
        find('place').disabled = false;
        find('place').focus({preventScroll:true});
        status.textContent = '转动手机环顾，或拖动画面转头。点击「重新定位」将场景移回中央。';
      } else start();
    } catch (error) { sceneError(error); }
  }
  function sceneError(error) {
    reset();
    find('description').textContent = '无法启动 3D 场景，请开启浏览器硬件加速后重试。';
    console.error('Thrill scene unavailable', error);
  }
  function start() {
    try {
      find('placement').hidden = true;
      canvas.style.visibility = '';
      find('center').hidden = !ar;
      scareAt = 7 + Math.random() * 5;
      active = true;
      render();
      find('time').textContent = '00:00';
      find('intro').hidden = true;
      controls.hidden = false;
      find('pause').disabled = false;
      canvas.tabIndex = 0;
      canvas.focus({preventScroll:true});
      if (!document.fullscreenElement) cinema.scrollIntoView({block:'nearest'});
      resume();
    } catch (error) { sceneError(error); }
  }
  find('start').addEventListener('click', () => prepare(false));
  find('ar').addEventListener('click', () => prepare(true));
  find('cancel').addEventListener('click', () => reset());
  find('place').addEventListener('click', event => {
    const box = canvas.getBoundingClientRect();
    if (event.detail) camera.place((event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height);
    else camera.place();
    start();
  });
  find('center').addEventListener('click', () => {
    camera.place();
    yaw = pitch = 0;
    if (!running) render();
    canvas.focus({preventScroll:true});
  });
  find('pause').addEventListener('click', () => running ? pause() : resume());
  find('reset').addEventListener('click', () => reset());
  find('stop').addEventListener('click', () => {
    reset();
    if (document.fullscreenElement === cinema) document.exitFullscreen().catch(() => {});
  });
  find('sound').addEventListener('click', async () => {
    const button = find('sound');
    const enabled = button.getAttribute('aria-pressed') !== 'true';
    try {
      if (enabled) {
        audio ??= createThrillAudio();
        await audio.enable();
      } else audio.disable();
      button.setAttribute('aria-pressed', String(enabled));
      button.title = enabled ? '关闭声音' : '开启声音';
    } catch { status.textContent = '音效未能启动，可以静音观看。'; }
  });
  find('fullscreen').addEventListener('click', async () => {
    try { if (document.fullscreenElement === cinema) await document.exitFullscreen(); else await cinema.requestFullscreen(); }
    catch { status.textContent = '当前浏览器不支持全屏，请使用浏览器的全屏功能。'; }
  });
  document.addEventListener('fullscreenchange', () => {
    const button = find('fullscreen');
    button.title = document.fullscreenElement === cinema ? '退出全屏' : '全屏';
    button.setAttribute('aria-label', button.title);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (ar) reset();
    else if (active) pause();
  });
  window.addEventListener('pagehide', () => { if (ar) reset(); });
  window.addEventListener('keydown', event => { if (visible && event.key === 'Escape') reset(); });
  canvas.addEventListener('keydown', event => {
    if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.preventDefault();
    if (event.key === ' ' && active && !event.repeat) running ? pause() : resume();
    if (event.key === 'ArrowLeft') yaw += .08;
    if (event.key === 'ArrowRight') yaw -= .08;
    if (event.key === 'ArrowUp') pitch += .08;
    if (event.key === 'ArrowDown') pitch -= .08;
    yaw = Math.max(-.65, Math.min(.65, yaw)); pitch = Math.max(-.5, Math.min(.5, pitch)); if (!running) render();
  });
  canvas.addEventListener('pointerdown', event => { pointer = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', event => {
    if (!pointer) return;
    yaw = Math.max(-.65, Math.min(.65, yaw - (event.clientX - pointer.x) * .003));
    pitch = Math.max(-.5, Math.min(.5, pitch - (event.clientY - pointer.y) * .003));
    pointer = { x: event.clientX, y: event.clientY }; if (!running) render();
  });
  canvas.addEventListener('pointerup', () => { pointer = null; });
  canvas.addEventListener('pointercancel', () => { pointer = null; });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); reset(); status.textContent = '画面连接已中断，请刷新页面重新进入。';
  });
  new ResizeObserver(() => { if (active) { engine.resize(); if (!running) render(); } }).observe(cinema);
  return { setVisible(value) { visible = value; if (!value || !active) reset(); } };
}
