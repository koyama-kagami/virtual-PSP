import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { createConsole } from './blender-console.js';
import { addButtonContact } from './button-contact.js';
import { decodeTypedArray } from './faceplate-codec.js';
import shell1000 from './assets/psp-1000.bin';
import shell2000 from './assets/psp-2000.bin';
import shell3000 from './assets/psp-3000-v2.bin';
import shellGo from './assets/psp-go.bin';
import drive1000 from './assets/psp-1000-drive.bin';
import driveSlim from './assets/psp-slim-drive.bin';
import { getFinish } from './finishes.js';
import { mountFinishPicker } from './finish-picker.js';
import { AnalogStick } from './analog-stick.js';
import { createShellFinish } from './psp-shell-finish.js';
import { getModel } from './models.js';
import { mountModelPicker } from './model-picker.js';
import { disposeSceneResources } from './scene-resources.js';
import { createRenderLoop } from './render-loop.js';
import { createStudioEnvironment } from './studio-environment.js';
import { createControlPicker } from './control-picking.js';
import { createHardwareInput } from './hardware-input.js';
import { createSliderDrag } from './hardware-slider.js';
import { createRuntimeSession } from './runtime-session.js';
import { createRuntimeInput } from './runtime-input.js';
import { createRuntimeClient } from './runtime-client.js';
import { createRuntimeDisplay } from './runtime-display.js';

// Keep unused generations compressed even for a standalone, offline page.
const shells = { '1000': shell1000, '2000': shell2000, '3000': shell3000, go: shellGo };
const topAngle = model => model.id === 'go' ? 1.98 : 1.08;
const $ = (s) => document.querySelector(s);
const viewport = $('#viewport');
// Session/media belong to the application, never to a replaceable device model.
const runtimeDisplay = createRuntimeDisplay();
const runtimeClient = createRuntimeClient({ video: runtimeDisplay.video });
const runtimeSession = createRuntimeSession(runtimeClient);
const runtimeInput = createRuntimeInput({ send: snapshot => runtimeSession.setController(snapshot) });
const borrowedMedia = new Set([runtimeDisplay.texture]);
const gameButtons = new Set(['up', 'down', 'left', 'right', 'triangle', 'circle', 'cross', 'square', 'l', 'r', 'ps', 'start', 'select']);
const hostState = { hold: false, wlan: false, muted: false, volume: 18, brightnessLevel: 2, displayOff: false };
const finishPicker = mountFinishPicker();
const rememberedFinishes = new Map();
let activeModelId = '3000', activeInstance;
const modelPicker = mountModelPicker(switchModel);
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;
let renderer, sharedEnvironment;
let contextLost = false;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  RectAreaLightUniformsLib.init();
  sharedEnvironment = createStudioEnvironment(renderer);
} catch {
  $('#loading').hidden = true;
  $('#failure').hidden = false;
  document.querySelectorAll('.bottom-area button').forEach(b => b.disabled = true);
}
if (renderer && sharedEnvironment) switchModel('3000');
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  activeInstance?.dispose(); sharedEnvironment?.dispose(); renderer?.dispose();
  runtimeSession.dispose().catch(console.error).finally(() => runtimeDisplay.dispose());
});

function switchModel(id) {
  if (!renderer || contextLost || (activeInstance && id === activeModelId)) return;
  const model = getModel(id);
  const previous = activeInstance?.snapshot() || {};
  if (previous.topPreset) previous.currentX = previous.targetX = topAngle(model);
  if (activeInstance) rememberedFinishes.set(activeModelId, previous.finishId);
  activeInstance?.dispose();
  activeInstance = null;
  activeModelId = model.id;
  const finishId = rememberedFinishes.get(model.id) || 'black';
  finishPicker.setModel(model.id, finishId);
  modelPicker.update(model.id);
  $('#loading').hidden = false;
  $('#failure').hidden = true;
  try {
    activeInstance = init(model, { ...previous, finishId });
  } catch (error) {
    console.error('PSP model initialization failed', error);
    $('#loading').hidden = true; $('#failure').hidden = false;
    $('#failure strong').textContent = '模型暂时无法载入';
    $('#failure span').textContent = '请重新选择机型，或刷新页面重试。';
  }
}

function init(model, saved = {}) {
  const eventScope = new AbortController();
  let loop, resizeObserver, hoverFrame = 0, hoverEvent, shellFinish;
  let unsubscribeRuntime = () => {}, unsubscribeFrames = () => {};
  const listen = (target, type, handler, options = {}, wake = true) => target.addEventListener(type, event => {
    handler(event);
    if (wake) loop?.invalidate();
  }, { ...options, signal: eventScope.signal });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .98;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  viewport.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  try {
  // A deeper near plane keeps the fine stamped lettering clear of the curved shell.
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 100);
  scene.environment = sharedEnvironment.texture;
  scene.environmentIntensity = .85;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x797979, .95));
  const rimLight = new THREE.DirectionalLight(0xffffff, 1.8);
  rimLight.position.set(7, 7, -5);
  scene.add(rimLight);
  // Use the finite softbox as the key. A second, directional key washes out
  // the printed symbols under the convex lenses at shallow viewing angles.
  const softLight = new THREE.RectAreaLight(0xffffff, 4.65, 13.6, 9.4);
  softLight.position.set(-6.5, 7.4, 10.7);
  softLight.lookAt(0, 0, 0);
  scene.add(softLight);
  const leftRim = new THREE.DirectionalLight(0xffffff, 1.0);
  leftRim.position.set(-10, 2, -2);
  scene.add(leftRim);

  const device = new THREE.Group();
  scene.add(device);
  let finish = getFinish(saved.finishId, model.id);
  shellFinish = createShellFinish(renderer, finish, model);
  const materials = {
    shell: shellFinish.shell,
    rear: shellFinish.rear,
    core: shellFinish.core,
    trim: new THREE.MeshStandardMaterial({ color: finish.trim, metalness: .94, roughness: .23 }),
    sideFrame: new THREE.MeshStandardMaterial({ color: finish.frame, metalness: .26, roughness: .43, envMapIntensity: .7 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x353a40, metalness: .6, roughness: .24 }),
    recess: new THREE.MeshStandardMaterial({ color: finish.recess, roughness: .4, metalness: .05 }),
    hole: new THREE.MeshBasicMaterial({ color: 0x050609 }),
  };
  const controls = new Map();
  // Only host controls live here. Native core state always comes from session.
  const system = { state: hostState,
    get brightness() { return [.45, .72, 1][hostState.brightnessLevel]; },
    setHold(value) { hostState.hold = Boolean(value); return { message: value ? 'HOLD 已锁定输入' : 'HOLD 已解除' }; },
    setWlan(value) { hostState.wlan = Boolean(value); return { message: value ? 'WLAN 外观开关已打开；网络模拟未启用' : 'WLAN 外观开关已关闭' }; },
  };
  let isOn = runtimeSession.state.status === 'running';
  let soundEnabled = !hostState.muted;
  let autoRotate = saved.autoRotate ?? false;
  let zoom = saved.zoom ?? 1;
  let targetZoom = saved.targetZoom ?? 1;
  let targetX = saved.targetX ?? .08, targetY = saved.targetY ?? -.12, targetZ = saved.targetZ ?? -.018;
  let currentX = saved.currentX ?? targetX, currentY = saved.currentY ?? targetY, currentZ = saved.currentZ ?? targetZ;
  let toastTimer;
  let brightness = system.brightness;
  let hardware;
  let screenDirty = true;
  let lcdVisible = true;
  let lastFrame = performance.now();
  let disposed = false;
  const analogKeys = new Set();
  const pointers = new Map();
  let gesture = null;
  let lastHardwarePointerAt = -Infinity;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function texture(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  function addControl(name, group, axis = 'z', travel = .07, sliderScale = 1) {
    // A ray can hit the inset print/core through a cap seam. Every layer belongs
    // to this same key; opaque backing must not swallow the click.
    group.traverse(child => { if (child.isMesh) child.userData.control = name; });
    controls.set(name, { group, axis, rest: group.position[axis], travel, sliderScale, pressed: false, until: 0 });
  }

  const body = createConsole({
    model, data: decodeTypedArray(shells[model.id], Uint8Array), device, materials,
    loadDrive: () => decodeTypedArray(model.id === '1000' ? drive1000 : driveSlim, Uint8Array),
    addControl, state: system.state,
  });
  const { analogGroup, analogHome, powerIndicators, umd, slide, powerGroup, wlanGroup } = body;
  const analogInput = new AnalogStick(model.stickTravel);
  const analogPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -analogHome.z);
  const localRay = new THREE.Ray(), inverseDevice = new THREE.Matrix4(), analogPoint = new THREE.Vector3();
  const wlanDrag = createSliderDrag({group:wlanGroup, axis:'x', min:-.23, max:.23});
  const powerDrag = createSliderDrag({group:powerGroup, axis:'y', min:-.26, max:.27});

  // Borrow one durable native framebuffer texture across all shell rebuilds.
  const lcdMaterial = new THREE.MeshBasicMaterial({ map: runtimeDisplay.texture, toneMapped: false, color: 0x000000 });
  // An unpowered LCD shows the polarizer and a soft reflection of the studio.
  // Leave the original unlit video material in charge whenever the LCD is on.
  const polarizer = new THREE.MeshStandardMaterial({
    color: 0x23252a, metalness: .18, roughness: .235, envMapIntensity: .58,
  });
  shellFinish.resources.push(polarizer, lcdMaterial);
  const panel = new THREE.PlaneGeometry(model.lcd.width, model.lcd.height);
  const lcd = new THREE.Mesh(panel, lcdMaterial);
  lcd.position.set(0, model.lcd.y, model.lcd.z);
  body.screen.add(lcd);
  const glassTexture = texture(512, 300, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(222,235,255,.07)');
    g.addColorStop(.24, 'rgba(222,235,255,.022)');
    g.addColorStop(.245, 'rgba(255,255,255,.004)');
    g.addColorStop(.8, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(180,190,205,.016)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const glassMaterial = new THREE.MeshBasicMaterial({ map: glassTexture, transparent: true, depthWrite: false, toneMapped: false });
  const glass = new THREE.Mesh(panel, glassMaterial);
  glass.position.copy(lcd.position); glass.position.z += .001;
  body.screen.add(glass);

  // Soft suspended-object shadow. The texture remains part of this offline file.
  const shadowMap = texture(512, 128, (ctx, w, h) => {
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(1, .25);
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, w / 2);
    g.addColorStop(0, 'rgba(45,45,45,.22)'); g.addColorStop(.35, 'rgba(45,45,45,.14)'); g.addColorStop(1, 'rgba(45,45,45,0)');
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -w / 2, w, w); ctx.restore();
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(20.2, 2.8), new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false, opacity: .65 }));
  shadow.position.set(0, -4.36, -2.5);
  if (slide) shadow.scale.x = model.width / 16.94;
  scene.add(shadow);

  function drawScreen() {
    lcd.material = isOn && !system.state.displayOff ? lcdMaterial : polarizer;
    lcdMaterial.color.setScalar(brightness);
    screenDirty = false;
  }

  function toast(message) {
    const el = $('#toast'); el.textContent = message; el.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 2400);
  }
  function syncSystem(result = {}) {
    brightness = system.brightness;
    if (!isOn || system.state.hold) { analogInput.reset(); analogInput.update(0, true); }
    screenDirty = true; updatePowerState();
    if (result.message) { $('#screen-state').textContent = result.message; toast(result.message); }
    loop?.invalidate();
  }
  function setHold(value) {
    syncSystem(system.setHold(value));
    // Locking never leaves a queued key repeat or a long-press action behind.
    if (value) releaseAll();
  }
  function updatePowerState() {
    const status = runtimeSession.state.status;
    const powerLabel = isOn ? '待机' : status === 'paused' ? '唤醒' : status === 'starting' || status === 'booting' ? '启动中' : status === 'error' ? '重试' : '开机';
    $('#power').setAttribute('aria-pressed', String(isOn)); $('#power').setAttribute('aria-label', powerLabel);
    $('#power-label').textContent = powerLabel;
    $('#status-led').classList.toggle('on', isOn);
    $('#status-label').textContent = status.toUpperCase();
    const descriptions = { off: 'PSP 已关闭。开机连接本机 PPSSPP 原版 XMB。', starting: '正在连接本机 PSP 运行时。', booting: '正在启动原版 XMB。', running: 'PSP 运行中。屏幕和声音来自本机 PPSSPP。', paused: 'PSP 已暂停，上推电源键继续。', error: '运行时连接失败，点击电源重试。' };
    $('#screen-state').textContent = descriptions[status];
    powerIndicators.setOn(isOn);
    powerIndicators.setHold(system.state.hold);
  }
  function updateSound() {
    $('#sound').setAttribute('aria-pressed', String(soundEnabled));
    $('#sound').setAttribute('aria-label', soundEnabled ? '静音 PSP 原生声音' : '开启 PSP 原生声音');
    $('#sound').title = soundEnabled ? '静音 PSP 原生声音' : '开启 PSP 原生声音';
    $('#sound-waves').setAttribute('d', soundEnabled ? 'M15.5 8a6 6 0 0 1 0 8M18.5 5a10 10 0 0 1 0 14' : 'm16 9 5 6m0-6-5 6');
  }
  const controlLabels = {up:'↑',down:'↓',left:'←',right:'→',triangle:'△',circle:'○',cross:'×',square:'□',
    l:'L',r:'R',ps:model.legacyKeys?'HOME':'PS',volumeUp:'音量 +',volumeDown:'音量 −',display:'DISPLAY',note:'♪',
    select:'SELECT',start:'START',power:'POWER',hold:'HOLD',wlan:'WLAN',umd:'UMD',umdOpen:'OPEN',batteryRelease:'电池盖卡扣'};
  function updateSlideLabel() {
    const button = $('#slide');
    button.textContent = slide.isOpen ? '合上' : '滑开';
    button.setAttribute('aria-expanded', String(slide.isOpen));
    $('#umd-state').textContent = slide.isOpen ? 'PSP Go 滑盖已打开。' : 'PSP Go 滑盖已合上。';
  }
  function toggleSlide() {
    if (!slide || slide.dragging) return;
    slide.setOpen(!slide.isOpen, reducedMotion);
    updateSlideLabel();
    loop?.invalidate();
  }
  if (slide) listen($('#slide'), 'click', toggleSlide);
  function dispatchHardware(name, phase) {
    if (name === 'wlan') {
      if (phase === 'release') syncSystem(system.setWlan(!system.state.wlan));
      return;
    }
    if (phase === 'release') return;
    if (name === 'power') {
      if (system.state.hold) { setHold(false); return; }
      if (!['tap', 'long'].includes(phase)) return;
      releaseAll();
      if (phase === 'long') {
        runtimeSession.stop().then(() => runtimeSession.setPaused('power', false)).catch(reportRuntimeError);
        return;
      }
      const status = runtimeSession.state.status;
      if (status === 'running') runtimeSession.setPaused('power', true).catch(reportRuntimeError);
      else if (status === 'paused') runtimeSession.setPaused('power', false).catch(reportRuntimeError);
      else runtimeSession.setPaused('power', false).then(() => runtimeSession.start()).catch(reportRuntimeError);
      return;
    }
    if (name === 'hold') { setHold(!system.state.hold); return; }
    if (umd && (name === 'umd' || name === 'umdOpen')) {
      umd.setOpen(name === 'umdOpen' || !umd.isOpen, reducedMotion);
      system.umdOpen = umd.isOpen; screenDirty = true;
      $('#umd-state').textContent = umd.isOpen ? 'UMD 仓已打开。再次点击仓盖可关闭。' : 'UMD 仓已关闭。';
      toast($('#umd-state').textContent + ' 仅机械开合，不改变原生介质。'); return;
    }
    if (name === 'batteryRelease') { toast('电池盖卡扣已按下（暂未模拟拆盖）'); return; }
    if (system.state.hold || !['volumeUp', 'volumeDown', 'display', 'note'].includes(name)) return;
    if (name === 'volumeUp' || name === 'volumeDown') {
      system.state.volume = THREE.MathUtils.clamp(system.state.volume + (name === 'volumeUp' ? 1 : -1), 0, 30);
      sendRuntimeCommand({ type: 'volume', value: system.state.volume / 30 });
      syncSystem({ message: `音量 ${system.state.volume} / 30` });
    } else if (name === 'display') {
      if (phase === 'long') system.state.displayOff = !system.state.displayOff;
      else if (phase === 'tap') { system.state.displayOff = false; system.state.brightnessLevel = (system.state.brightnessLevel + 1) % 3; }
      syncSystem({ message: system.state.displayOff ? '宿主背光已关闭' : `宿主亮度 ${system.state.brightnessLevel + 1} / 3` });
    } else if (name === 'note' && (phase === 'long' || (phase === 'tap' && system.state.muted))) {
      system.state.muted = !system.state.muted; soundEnabled = !system.state.muted;
      sendRuntimeCommand({ type: 'mute', value: system.state.muted }); updateSound();
    }
  }
  function reportRuntimeError(error) { if (!disposed) toast(`PSP 连接失败：${error?.message || error}。点击电源重试。`); }
  function sendRuntimeCommand(command) {
    if (['running', 'paused'].includes(runtimeSession.state.status)) runtimeSession.command(command).catch(reportRuntimeError);
  }
  hardware = createHardwareInput({
    onAction: dispatchHardware,
    onPressed(name, pressed) {
      if (gameButtons.has(name)) {
        const owner = 'hardware:' + name;
        if (!pressed) runtimeInput.release(owner);
        else if (!system.state.hold && runtimeSession.state.status === 'running') {
          runtimeInput.press(name, owner);
          if (system.state.displayOff) { system.state.displayOff = false; screenDirty = true; }
        }
      }
      const control = controls.get(name);
      if (control) { control.pressed = pressed; if (pressed) control.until = performance.now() + 80; }
      const held = Object.keys(controlLabels).filter(key => hardware?.isPressed(key));
      $('#hardware-state').textContent = (controlLabels[name] || name) + (pressed ? ' 按下' : ' 松开') + (held.length ? '；按住：' + held.map(key => controlLabels[key]).join(' + ') : '');
      loop?.invalidate();
    },
  });
  // Accessible page power control has the same short/long semantics as the rail.
  let lastPowerActivation = -Infinity;
  const powerButton = $('#power');
  listen(powerButton, 'pointerdown', event => {
    if (event.button !== 0) return;
    powerButton.setPointerCapture(event.pointerId);
    hardware.press('power', 'toolbar:' + event.pointerId); lastPowerActivation = performance.now();
  });
  listen(powerButton, 'pointerup', event => { hardware.release('toolbar:' + event.pointerId); lastPowerActivation = performance.now(); });
  listen(powerButton, 'pointercancel', event => hardware.cancel('toolbar:' + event.pointerId));
  listen(powerButton, 'lostpointercapture', event => hardware.cancel('toolbar:' + event.pointerId));
  listen(powerButton, 'keydown', event => {
    if (!['Enter',' '].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation(); hardware.press('power', 'toolbar-key:' + event.code);
  });
  listen(powerButton, 'keyup', event => {
    if (!['Enter',' '].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation(); hardware.release('toolbar-key:' + event.code); lastPowerActivation = performance.now();
  });
  listen(powerButton, 'click', event => {
    if (event.detail === 0 && performance.now() - lastPowerActivation > 100) {
      hardware.press('power', 'assistive'); hardware.release('assistive');
    }
  });
  function stopRotation() {
    autoRotate = false; $('#rotate').setAttribute('aria-pressed', 'false');
  }
  function setView(view) {
    releaseAll();
    stopRotation();
    const angles = {
      front: [0, 0, 0], back: [-.12, Math.PI + .18, .035],
      // Look over the Go's display from behind. The screen hides the volume
      // keys and shoulders at the original PSP's shallower top angle.
      top: [topAngle(model), -.04, 0], bottom: [-1.08, .04, 0],
    };
    const [x, desiredY, z] = angles[view] || angles.front;
    targetX = x;
    targetY = currentY + Math.atan2(Math.sin(desiredY - currentY), Math.cos(desiredY - currentY));
    targetZ = z;
    targetZoom = 1;
    for (const [name, id] of Object.entries({front:'front',back:'back',top:'top-view',bottom:'bottom-view'})) {
      $('#' + id).classList.toggle('active', view === name);
      $('#' + id).setAttribute('aria-pressed', String(view === name));
    }
    if (reducedMotion) { currentX = targetX; currentY = targetY; currentZ = targetZ; zoom = targetZoom; }
  }
  function clearPreset() {
    for (const id of ['front', 'back', 'top-view', 'bottom-view']) { $('#' + id).classList.remove('active'); $('#' + id).setAttribute('aria-pressed', 'false'); }
  }
  function setFinish(value) {
    finish = getFinish(value, model.id);
    shellFinish.update(finish, umd?.doorMaterial);
    materials.trim.color.set(finish.trim);
    materials.sideFrame.color.set(finish.frame);
    materials.recess.color.set(finish.recess);
    umd?.inlayMaterial.color.set(finish.inlay);
    body.updateFinish(finish);
    document.dispatchEvent(new CustomEvent('psp-finish-change', {
      detail: { id: finish.id, modelId: model.id, name: finish.name, english: finish.english, swatch: finish.swatch },
    }));
  }

  function returnToDevice(view = 'front') {
    setView(view);
    viewport.focus({ preventScroll: true });
  }
  listen($('#front'), 'click', () => setView('front'));
  listen($('#back'), 'click', () => setView('back'));
  listen($('#top-view'), 'click', () => setView('top'));
  listen($('#bottom-view'), 'click', () => setView('bottom'));
  listen($('.brand'), 'click', e => { e.preventDefault(); returnToDevice('front'); });
  listen($('#rotate'), 'click', () => {
    if (isOn) { toast('运行中可拖动机身查看，自动旋转已暂停'); return; }
    autoRotate = !autoRotate; $('#rotate').setAttribute('aria-pressed', String(autoRotate)); clearPreset();
  });
  listen($('#sound'), 'click', () => {
    soundEnabled = !soundEnabled; system.state.muted = !soundEnabled;
    sendRuntimeCommand({ type: 'mute', value: !soundEnabled }); updateSound();
  });
  listen(document, 'psp-finish-select', event => setFinish(event.detail.id));
  shellFinish.mapGeometry(device, umd?.doorMaterial);
  addButtonContact(device, model);
  setFinish(finish.id);
  updatePowerState(); updateSound();
  $('#rotate').setAttribute('aria-pressed', String(autoRotate));
  if (slide) updateSlideLabel();
  else $('#umd-state').textContent = 'UMD 仓已关闭。';
  $('#analog-state').textContent = '摇杆 X 0.00，Y 0.00';
  const analogStateElement = $('#analog-state');
  // Local transforms of the housing and its details never change. Only the
  // device, controls, analog nub and hinged lid need per-frame composition.
  device.traverse(object => { object.updateMatrix(); object.matrixAutoUpdate = false; });
  const movingParts = slide ? [body.chassis, body.screen] : [umd.pivot];
  for (const object of [device, analogGroup, ...movingParts]) object.matrixAutoUpdate = true;
  for (const control of controls.values()) control.group.matrixAutoUpdate = true;
  const pickControl = createControlPicker(device, raycaster);
  function toggleHelp(force) {
    const open = force ?? $('#help-panel').hidden;
    $('#help-panel').hidden = !open; $('#help').setAttribute('aria-expanded', String(open));
    if (open) $('#close-help').focus(); else $('#help').focus();
  }
  listen($('#help'), 'click', () => toggleHelp());
  listen($('#close-help'), 'click', () => toggleHelp(false));
  listen(document, 'pointerdown', e => {
    if (!$('#help-panel').hidden && !$('#help-panel').contains(e.target) && !$('#help').contains(e.target)) {
      $('#help-panel').hidden = true; $('#help').setAttribute('aria-expanded', 'false');
    }
  });

  function pointerRay(e) {
    const rect = viewport.getBoundingClientRect();
    pointerNdc.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointerNdc, camera);
    device.updateWorldMatrix(true, true);
  }
  function pointOnAnalog(e) {
    pointerRay(e);
    inverseDevice.copy(body.chassis.matrixWorld).invert();
    localRay.copy(raycaster.ray).applyMatrix4(inverseDevice);
    return localRay.intersectPlane(analogPlane, analogPoint);
  }
  function hitTest(e) {
    pointerRay(e);
    return pickControl();
  }
  function pinchDistance() {
    const a = [...pointers.values()];
    return a.length > 1 ? Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y) : 0;
  }
  function preparePanelDrag(record) {
    // Project the rail onto the screen so a tilted Go still slides along
    // its actual guides. A sideways gesture continues to orbit the device.
    if (!slide || !raycaster.intersectObject(lcd, false).length) return;
    const from = lcd.localToWorld(new THREE.Vector3()).project(camera);
    const to = lcd.localToWorld(new THREE.Vector3(0, model.slideTravel / 2, 0)).project(camera);
    const axis = new THREE.Vector2((to.x - from.x) * viewport.clientWidth / 2,
      (from.y - to.y) * viewport.clientHeight / 2);
    if (axis.length() >= 12) record.panel = { axis, start: slide.amount, active: false };
  }
  function movePanel(record, dx, dy) {
    const { axis, start } = record.panel;
    const along = dx * axis.x + dy * axis.y;
    if (!record.panel.active) {
      if (Math.abs(along) < Math.abs(dx * axis.y - dy * axis.x) || (slide.isOpen ? along >= 0 : along <= 0)) {
        record.panel = null;
        return false;
      }
      record.panel.active = true;
      targetX = currentX; targetY = currentY; targetZ = currentZ; targetZoom = zoom;
    }
    slide.dragTo(start + along / axis.lengthSq());
    return true;
  }
  function beginSlider(record) {
    const power = record.hit === 'power';
    record.slider = power ? powerDrag : wlanDrag;
    record.sliderStart = power ? (system.state.hold ? -.26 : 0) : (system.state.wlan ? .23 : -.23);
    record.wasHeld = power && system.state.hold;
    const rail = power ? powerGroup : wlanGroup;
    const origin = rail.localToWorld(new THREE.Vector3()).project(camera);
    const end = rail.localToWorld(new THREE.Vector3(power ? 0 : 1, power ? 1 : 0, 0)).project(camera);
    const rect = viewport.getBoundingClientRect();
    record.sliderAxis = new THREE.Vector2((end.x - origin.x) * rect.width / 2, -(end.y - origin.y) * rect.height / 2);
    record.slider.begin(raycaster.ray, record.sliderStart);
    // An almost edge-on side rail has an unstable ray/plane intersection.
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(rail.matrixWorld);
    record.projectSlider = Math.abs(normal.dot(raycaster.ray.direction)) < .25;
  }
  function moveSlider(record, e) {
    pointerRay(e);
    let value = record.projectSlider ? null : record.slider.move(raycaster.ray);
    if (value === null) {
      const axis = record.sliderAxis;
      if (axis.lengthSq() < 1) return;
      value = record.sliderStart + ((e.clientX - record.startPointerX) * axis.x + (e.clientY - record.startPointerY) * axis.y) / axis.lengthSq();
    }
    record.sliderValue = THREE.MathUtils.clamp(value, record.hit === 'power' ? -.26 : -.23, record.hit === 'power' ? .27 : .23);
    if (record.hit !== 'power') return;
    if (record.consumed) return;
    if (record.sliderValue < -.12) {
      hardware.cancel(record.owner);
      if (!system.state.hold) setHold(true);
    } else {
      if (system.state.hold) setHold(false);
      if (record.sliderValue > .12) hardware.press('power', record.owner);
      else hardware.cancel(record.owner);
    }
  }
  listen(viewport, 'pointerdown', e => {
    if (e.button !== 0 && e.pointerType !== 'touch') return;
    const hit = hitTest(e);
    // Hardware gestures remain independent: a second button never starts a pinch.
    if (pointers.size && (!hit || !gesture?.hit) && (hit || gesture?.hit)) return;
    if (['analog', 'power', 'wlan'].includes(hit) && [...pointers.values()].some(p => p.hit === hit)) return;
    if (pointers.size >= 5 || (!hit && pointers.size >= 2)) return;
    cancelAnimationFrame(hoverFrame); hoverFrame = 0; hoverEvent = null;
    viewport.focus({ preventScroll: true });
    stopRotation();
    const record = { pointerId: e.pointerId, owner: 'pointer:' + e.pointerId, x: e.clientX, y: e.clientY,
      startPointerX: e.clientX, startPointerY: e.clientY, startX: targetX, startY: targetY, hit, moved: false, floatY: device.position.y };
    pointers.set(e.pointerId, record);
    viewport.setPointerCapture(e.pointerId);
    if (!hit && pointers.size === 2) {
      if (slide) {
        slide.release(true, reducedMotion);
        for (const pointer of pointers.values()) pointer.panel = null;
      }
      gesture = { pinching: true, distance: pinchDistance(), zoom: targetZoom, floatY: device.position.y };
      return;
    }
    if (!hit && slide) preparePanelDrag(record);
    if (!gesture) gesture = record;
    if (hit) lastHardwarePointerAt = performance.now();
    if (hit) {
      targetX = currentX; targetY = currentY; targetZ = currentZ; targetZoom = zoom;
    }
    if (hit === 'analog') {
      if (system.state.hold || !isOn) return;
      analogKeys.clear(); analogInput.release('keyboard'); runtimeInput.releaseAxis('analog:keyboard');
      const point = pointOnAnalog(e);
      if (point) analogInput.begin(e.pointerId, point.x, point.y);
    } else if (hit) {
      if (hit === 'power' || hit === 'wlan') beginSlider(record);
      if (!record.wasHeld) hardware.press(hit, record.owner);
    }
    viewport.classList.add('dragging');
  });
  listen(viewport, 'pointermove', e => {
    if (!pointers.has(e.pointerId)) {
      if (!gesture) {
        hoverEvent = { clientX: e.clientX, clientY: e.clientY };
        if (!hoverFrame) hoverFrame = requestAnimationFrame(() => {
          hoverFrame = 0;
          if (!disposed && !contextLost && hoverEvent) viewport.classList.toggle('over-button', !!hitTest(hoverEvent));
        });
      }
      return;
    }
    loop?.invalidate();
    const record = pointers.get(e.pointerId);
    record.x = e.clientX; record.y = e.clientY;
    if (!gesture) return;
    if (gesture.pinching) {
      if (pointers.size === 2) targetZoom = THREE.MathUtils.clamp(gesture.zoom * pinchDistance() / Math.max(1, gesture.distance), .7, 1.65);
      return;
    }
    if (record.hit === 'analog') {
      const point = pointOnAnalog(e);
      if (point && analogInput.move(e.pointerId, point.x, point.y)) sendAnalog('analog:pointer:' + e.pointerId);
      return;
    }
    const dx = e.clientX - record.startPointerX, dy = e.clientY - record.startPointerY;
    if (Math.hypot(dx, dy) > 4) record.moved = true;
    if (record.moved && record.panel && movePanel(record, dx, dy)) return;
    if (record.slider && record.moved) { moveSlider(record, e); return; }
    if (record.hit) return;
    if (record.moved) {
      clearPreset();
      targetY = record.startY + dx * .008;
      targetX = THREE.MathUtils.clamp(record.startX + dy * .006, -1.15, Math.max(record.startX, slide ? 2.1 : 1.15));
      targetZ *= .96;
      if (reducedMotion) { currentX = targetX; currentY = targetY; currentZ = targetZ; }
    }
  }, {}, false);
  listen(viewport, 'pointerleave', () => {
    cancelAnimationFrame(hoverFrame); hoverFrame = 0; hoverEvent = null;
    viewport.classList.remove('over-button');
  }, {}, false);
  function endPointer(e, cancelled = false) {
    const record = pointers.get(e.pointerId);
    if (!record) return;
    pointers.delete(e.pointerId);
    if (record.panel?.active) {
      slide.release(cancelled, reducedMotion);
      updateSlideLabel();
      lastHardwarePointerAt = performance.now();
    }
    if (record.hit) lastHardwarePointerAt = performance.now();
    if (record.hit === 'analog') {
      analogInput.release(e.pointerId);
      runtimeInput.releaseAxis('analog:pointer:' + e.pointerId);
    }
    if (cancelled) hardware.cancel(record.owner);
    else if (record.hit === 'wlan' && record.moved) {
      hardware.cancel(record.owner);
      syncSystem(system.setWlan((record.sliderValue ?? record.sliderStart) > 0));
    } else if (record.hit === 'power' && record.wasHeld && !record.moved) setHold(false);
    else hardware.release(record.owner);
    record.slider?.reset();
    if (gesture?.pointerId === e.pointerId || gesture?.pinching) {
      gesture = [...pointers.values()][0] || null;
      if (gesture && !gesture.hit) {
        gesture.startPointerX = gesture.x; gesture.startPointerY = gesture.y;
        gesture.startX = targetX; gesture.startY = targetY;
      }
    }
    if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
    if (!pointers.size) { gesture = null; viewport.classList.remove('dragging'); }
  }
  listen(viewport, 'pointerup', e => endPointer(e));
  listen(viewport, 'pointercancel', e => endPointer(e, true));
  listen(viewport, 'lostpointercapture', e => endPointer(e, true));
  listen(viewport, 'wheel', e => {
    e.preventDefault();
    if (!gesture?.hit) targetZoom = THREE.MathUtils.clamp(targetZoom * Math.exp(-e.deltaY * .00065), .7, 1.65);
  }, { passive: false });
  listen(viewport, 'dblclick', e => {
    // An opening lid can move away from the second click; remember the first.
    if (performance.now() - lastHardwarePointerAt < 650) return;
    if (!hitTest(e)) setView('front');
  });
  const keyMap = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right', x: 'cross', o: 'circle', i: 'triangle', j: 'square', q: 'l', e: 'r', p: 'power', u: 'umd', home: 'ps',
    enter:'start', backspace:'select', '-':'volumeDown', '=':'volumeUp', '+':'volumeUp', b:'display', n:'note', v:'wlan', h:'hold' };
  function moveAnalogWithKeys() {
    if (!analogKeys.size) { analogInput.release('keyboard'); runtimeInput.releaseAxis('analog:keyboard'); return; }
    if (system.state.hold || !isOn) return;
    if (analogInput.pointerId === null) {
      analogInput.update(0, true);
      analogInput.begin('keyboard', 0, 0);
    }
    analogInput.move('keyboard',
      (Number(analogKeys.has('arrowright')) - Number(analogKeys.has('arrowleft'))) * analogInput.radius,
      (Number(analogKeys.has('arrowup')) - Number(analogKeys.has('arrowdown'))) * analogInput.radius);
    sendAnalog('analog:keyboard');
  }
  function sendAnalog(owner) {
    if (!system.state.hold && isOn) runtimeInput.setAxis(owner, analogInput.x / analogInput.radius, analogInput.y / analogInput.radius);
  }
  listen(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (e.key === 'Enter' && e.target.closest('button,a,[role="button"]')) return;
    if (e.key === 'Escape') { if (!$('#help-panel').hidden) toggleHelp(false); else setView('front'); return; }
    const key = e.key.toLowerCase(), name = keyMap[key];
    if (e.shiftKey && key.startsWith('arrow')) {
      e.preventDefault();
      hardware.cancel('key:' + (e.code || key));
      if (analogInput.pointerId !== null && analogInput.pointerId !== 'keyboard') return;
      analogKeys.add(key); moveAnalogWithKeys(); return;
    }
    if (!name) return;
    e.preventDefault();
    if (e.repeat) return;
    if (name === 'umd' && slide) { toggleSlide(); return; }
    if (name === 'umd' && !umd.isOpen) setView('back');
    hardware.press(name, 'key:' + (e.code || key));
  });
  listen(window, 'keyup', e => {
    if (e.key === 'Shift') { analogKeys.clear(); analogInput.release('keyboard'); runtimeInput.releaseAxis('analog:keyboard'); }
    else if (analogKeys.delete(e.key.toLowerCase())) { moveAnalogWithKeys(); }
    hardware.release('key:' + (e.code || e.key.toLowerCase()));
  });
  function releaseAll() {
    cancelAnimationFrame(hoverFrame); hoverFrame = 0; hoverEvent = null;
    hardware?.cancelAll();
    runtimeInput.clear();
    for (const c of controls.values()) { c.pressed = false; c.until = 0; }
    powerDrag.reset(); wlanDrag.reset();
    slide?.release(true, reducedMotion);
    analogInput.reset();
    analogKeys.clear();
    const captured = [...pointers.keys()];
    pointers.clear(); gesture = null; viewport.classList.remove('dragging');
    for (const id of captured) if (viewport.hasPointerCapture(id)) viewport.releasePointerCapture(id);
  }
  listen(window, 'blur', releaseAll);
  listen(motionQuery, 'change', e => { reducedMotion = e.matches; screenDirty = true; if (reducedMotion) stopRotation(); });
  let baseDistance = 28, openDistance = 28;
  let lastWidth = 0, lastHeight = 0;
  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (w <= 0 || h <= 0 || (w === lastWidth && h === lastHeight)) return;
    lastWidth = w; lastHeight = h;
    // Supersample even at DPR 1: MSAA alone misses narrow glossy highlights.
    // Bound both the pixel budget and the GPU renderbuffer dimensions.
    const maxDimension = renderer.capabilities.maxTextureSize;
    const ratio = Math.min(2, Math.sqrt(4_000_000 / Math.max(1, w * h)), maxDimension / w, maxDimension / h);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h); camera.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const mobile = w < 760;
    const fit = (width, height) => Math.max(width / (2 * tan * camera.aspect * (mobile ? .92 : .82)),
      height / (2 * tan * (mobile ? .86 : .85)));
    baseDistance = slide ? fit(model.width + .72, model.height + .65) : fit(17.8, 7.8);
    if (slide) openDistance = fit(model.width + .72, model.height + model.slideTravel + .75);
    camera.position.set(0, mobile ? -.03 : .15, baseDistance / zoom);
    camera.lookAt(0, mobile ? -.03 : .15, 0);
    camera.updateProjectionMatrix();
    loop?.invalidate();
  }
  resizeObserver = new ResizeObserver(resize); resizeObserver.observe(viewport); resize();
  drawScreen(performance.now());
  $('#loading').hidden = true;

  const screenNormal = new THREE.Vector3(), viewDirection = new THREE.Vector3();
  // Preserve the subtle float at 30 fps. Gestures and moving hardware run at
  // display refresh rate; a reduced-motion still scene does no idle GPU work.
  function frame(now) {
    if (disposed || contextLost) return Infinity;
    const dt = Math.min(.05, (now - lastFrame) / 1000); lastFrame = now;
    hardware.update(now);
    let moving = hardware.isActive;
    if (autoRotate && !gesture && !reducedMotion) { targetY += dt * .24; moving = true; }
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 10);
    function approach(value, target, factor = ease) {
      if (Math.abs(target - value) < .0001) return target;
      moving = true;
      return value + (target - value) * factor;
    }
    currentX = approach(currentX, targetX); currentY = approach(currentY, targetY); currentZ = approach(currentZ, targetZ);
    zoom = approach(zoom, targetZoom);
    device.rotation.set(currentX, currentY, currentZ);
    device.position.y = gesture ? gesture.floatY : reducedMotion ? 0 : Math.sin(now * .00065) * .065;
    shadow.material.opacity = .64 - (reducedMotion ? 0 : Math.sin(now * .00065) * .025);
    for (const [name, c] of controls) {
      let target = c.rest - (c.pressed || now < c.until ? c.travel : 0);
      if (name === 'power' || name === 'wlan') {
        const drag = [...pointers.values()].find(p => p.hit === name && p.moved);
        target = drag?.sliderValue ?? (name === 'wlan' ? (system.state.wlan ? .23 : -.23) : system.state.hold ? -.26 : c.pressed ? .27 : 0);
        target *= c.sliderScale;
      }
      c.group.position[c.axis] = approach(c.group.position[c.axis], target, reducedMotion ? 1 : 1 - Math.exp(-dt * 24));
      if (now < c.until) moving = true;
    }
    body.alignSwitches();
    analogInput.update(dt, reducedMotion);
    const motion = slide || umd;
    motion.update(dt, reducedMotion);
    if (analogInput.x !== 0 || analogInput.y !== 0 || motion.isAnimating) moving = true;
    // Keep both halves in view throughout a slide or door swing.
    if (slide) {
      camera.position.z = THREE.MathUtils.lerp(baseDistance, openDistance, slide.amount) / zoom;
      shadow.position.y = -.78 - (model.height + slide.amount * model.slideTravel) / 2;
    } else {
      camera.position.z = baseDistance / zoom * (1 + Math.sin(umd.pivot.rotation.x) * .28);
    }
    analogGroup.position.x = analogHome.x + analogInput.x;
    analogGroup.position.y = analogHome.y + analogInput.y;
    const analogState = `摇杆 X ${(analogInput.x / analogInput.radius).toFixed(2)}，Y ${(analogInput.y / analogInput.radius).toFixed(2)}`;
    if (analogStateElement.textContent !== analogState) analogStateElement.textContent = analogState;
    screenNormal.set(0, 0, 1).applyQuaternion(device.quaternion);
    viewDirection.copy(camera.position).sub(device.position);
    const screenVisible = screenNormal.dot(viewDirection) > 0;
    lcdVisible = screenVisible;
    lcd.visible = screenVisible;
    if (screenDirty) drawScreen();
    renderer.render(scene, camera);
    if (moving || gesture) return 0;
    if (!reducedMotion) return 1000 / 30;
    return Infinity;
  }
  loop = createRenderLoop(frame);
  unsubscribeFrames = runtimeDisplay.onFrame(() => {
    if (!disposed && isOn && lcdVisible && !system.state.displayOff && !document.hidden) loop.invalidate();
  });
  let previousRuntimeStatus;
  unsubscribeRuntime = runtimeSession.subscribe(state => {
    const wasOn = isOn; isOn = state.status === 'running';
    if (wasOn && !isOn) releaseAll();
    if (isOn && !wasOn) stopRotation();
    if (isOn && previousRuntimeStatus !== 'running') {
      sendRuntimeCommand({ type: 'volume', value: system.state.volume / 30 });
      sendRuntimeCommand({ type: 'mute', value: system.state.muted });
    }
    if (state.status === 'error' && previousRuntimeStatus !== 'error') reportRuntimeError(state.error || '本机运行时未连接');
    previousRuntimeStatus = state.status;
    screenDirty = true; updatePowerState(); loop.invalidate();
  });
  listen(document, 'visibilitychange', () => {
    loop.suspend(); releaseAll();
    runtimeSession.setPaused('visibility', document.hidden).catch(reportRuntimeError);
    if (!document.hidden && !disposed && !contextLost) { lastFrame = performance.now(); screenDirty = true; loop.resume(); }
  });
  listen(renderer.domElement, 'webglcontextlost', e => {
    e.preventDefault(); contextLost = true; loop.suspend(); releaseAll(); $('#failure').hidden = false;
    $('#failure strong').textContent = '3D 画面已暂停';
    $('#failure span').textContent = '正在等待显卡连接恢复。';
  });
  listen(renderer.domElement, 'webglcontextrestored', () => {
    try {
      sharedEnvironment?.dispose(); sharedEnvironment = null;
      sharedEnvironment = createStudioEnvironment(renderer);
      scene.environment = sharedEnvironment.texture;
      contextLost = false; screenDirty = true; lastFrame = performance.now();
      $('#failure').hidden = true;
      if (!document.hidden && !disposed) loop.resume();
    } catch (error) {
      console.error('PSP graphics recovery failed', error);
      $('#failure').hidden = false;
      $('#failure span').textContent = '显卡资源暂时不足，请刷新页面重试。';
    }
  });
  function dispose() {
    if (disposed) return;
    disposed = true;
    releaseAll(); eventScope.abort();
    unsubscribeRuntime(); unsubscribeFrames();
    loop.dispose(); resizeObserver.disconnect();
    clearTimeout(toastTimer); $('#toast').classList.remove('visible');
    viewport.classList.remove('over-button', 'dragging');
    disposeSceneResources(scene, shellFinish.resources, borrowedMedia);
    renderer.renderLists.dispose();
  }
  listen(window, 'pagehide', event => {
    if (event.persisted) { loop.suspend(); releaseAll(); }
    else dispose();
  });
  listen(window, 'pageshow', () => {
    if (!disposed && !contextLost && !document.hidden) { lastFrame = performance.now(); screenDirty = true; loop.resume(); }
  });
  if (document.hidden) loop.suspend(); else loop.invalidate();
  return { dispose, setFinish,
    snapshot: () => ({finishId:finish.id, autoRotate, topPreset: $('#top-view').classList.contains('active'),
      zoom, targetZoom, targetX, targetY, targetZ, currentX, currentY, currentZ}),
  };
  } catch (error) {
    eventScope.abort(); loop?.dispose(); resizeObserver?.disconnect(); cancelAnimationFrame(hoverFrame);
    unsubscribeRuntime(); unsubscribeFrames(); runtimeInput.clear();
    disposeSceneResources(scene, shellFinish?.resources ?? [], borrowedMedia); renderer.renderLists.dispose();
    throw error;
  }
}
