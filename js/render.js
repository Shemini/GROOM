"use strict";
// INIT
// =================================================================
function init(){
  player.xpToNext = xpForLevel(player.level);
  playerStamina = PLAYER_STAMINA_MAX;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, window.innerWidth/window.innerHeight, 0.1, 500);
  raycaster.camera = camera; // THREE.Sprite raycasting throws without this set; costs nothing to set regardless

  renderer = new THREE.WebGLRenderer({ antialias:false, logarithmicDepthBuffer:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.insertBefore(renderer.domElement, document.body.firstChild);

  clock = new THREE.Clock();

  minimapCanvasEl = el('minimapCanvas');
  minimapCtx = minimapCanvasEl.getContext('2d');

  ambientLight = new THREE.AmbientLight(new THREE.Color(settings.ambientColor), settings.ambientIntensity);
  scene.add(ambientLight);

  sunLight = new THREE.DirectionalLight(new THREE.Color(settings.sunColor), settings.sunIntensity);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  sunLight.target = new THREE.Object3D();
  scene.add(sunLight);
  scene.add(sunLight.target);
  // Positioned/oriented once the level's real size is known — see configureSunShadow().

  flashLight = new THREE.PointLight(0xfff2c0, 0, 12, 2);
  camera.add(flashLight);
  scene.add(camera);

  buildSky();
  buildPostProcess();
  buildTrajectoryMarker();

  window.addEventListener('resize', onResize);
  window.addEventListener('resize', ()=>{ if(typeof scaleLevelUpPanel==='function') scaleLevelUpPanel(); if(typeof scalePausePanel==='function') scalePausePanel(); });
  document.addEventListener('keydown', e => { keys[e.code]=true; handleKeyDown(e); });
  document.addEventListener('keyup', e => { keys[e.code]=false; });
  document.addEventListener('mousemove', onMouseMove);
  renderer.domElement.addEventListener('mousedown', e => { if(e.button===0) mouseDown=true; });
  document.addEventListener('mouseup', e => { if(e.button===0) mouseDown=false; });
  document.addEventListener('pointerlockchange', onPointerLockChange);
  renderer.domElement.addEventListener('wheel', onWheel, { passive:false });

  startBtn.addEventListener('click', ()=>{ if(startBtn.disabled) return; stopTitleAudio(); requestLock(); });
  initPauseMenu();   // Resume is an explicit button now, so stray clicks don't unpause
  el('btnToggleLock').addEventListener('click', toggleCursorLock);
  // Restart in place: reloading re-downloaded the whole level and replayed the title.
  el('restartBtn').addEventListener('click', restartRun);

  levelUpCardsEl.addEventListener('click', e=>{
    const card = e.target.closest('.lvlCard'); if(!card) return;
    if(!levelUpArmed()) return;   // a shot fired as the screen appeared must not pick a card
    const ctype = card.dataset.ctype;
    if(ctype==='stat') chooseLevelUpCard({ctype:'stat', key:card.dataset.key, rarity:card.dataset.rarity});
    else if(ctype==='weapon') chooseLevelUpCard({ctype:'weapon', widx:parseInt(card.dataset.widx,10)});
    else if(ctype==='newWeapon') chooseLevelUpCard({ctype:'newWeapon', widx:parseInt(card.dataset.widx,10)});
    else if(ctype==='statEvolve') chooseLevelUpCard({ctype:'statEvolve', key:card.dataset.key});
    else chooseLevelUpCard({ctype:'evolve', widx:parseInt(card.dataset.widx,10)});
  });
  rerollBtnEl.addEventListener('click', doReroll);
  swapCardsEl.addEventListener('click', e=>{
    const card = e.target.closest('.lvlCard'); if(card) confirmSwap(parseInt(card.dataset.slot,10));
  });
  el('dbgMoney').addEventListener('click', ()=>{ player.money+=1000; updateHUD(); });
  el('dbgLevel').addEventListener('click', ()=>{ player.pendingLevelUps++; maybeShowLevelUp(); });
  el('dbgHeal').addEventListener('click', ()=>{ player.health=player.maxHealth; updateHUD(); });
  el('dbgWave').addEventListener('click', ()=>{
    for(let i=zombies.length-1;i>=0;i--){ if(zombies[i].hpBar) zombies[i].hpBar.remove(); scene.remove(zombies[i].group); zombies.splice(i,1); }
  });

  applyStaticTranslations();   // before anything is shown, so the first frame is already localised
  initMenus();                 // saved sensitivity and volume, before anything can use them
  initLanding();
  refreshLandingText();
  wireSettingsUI();
  applySettingsToUI();
  updateToolPanelVisibility();
  loadFace();
  initHUD();
  initFPV();
  loadAssets();
  updateHUD();
  animate();
}

function requestLock(){ initAudio(); loadWeaponAudio(); renderer.domElement.requestPointerLock(); }

function toggleCursorLock(){
  if(gameState==='playing'){
    gameState = 'settings';
    document.exitPointerLock();
    updateLockButtonLabel();
  } else if(gameState==='settings' || gameState==='menu'){
    requestLock();
  }
}
// The tuning panels are development tools, so they're kept out of the way while actually
// playing and reappear whenever the cursor is released (B, pause, or a level-up screen).
function updateToolPanelVisibility(){
  const playing = (gameState === 'playing');
  const settings = el('settingsPanel');
  if(!DEV_MODE){
    // Live game: neither panel is ever shown.
    if(settings) settings.style.display = 'none';
    const d = el('debugPanel');
    if(d){ d.classList.add('hidden'); d.style.display = 'none'; }
    return;
  }
  // Only on the deliberate cursor-unlock screen (B). Pause, level-up and the title screen all
  // have their own UI, and the tuning panel was cluttering every one of them.
  if(settings) settings.style.display = (gameState === 'settings') ? '' : 'none';
  const dbg = el('debugPanel');
  // The debug panel also has its own backtick toggle; don't override that when it's hidden.
  if(dbg && !dbg.classList.contains('hidden')) dbg.style.display = playing ? 'none' : '';
}

function updateLockButtonLabel(){
  const btn = el('btnToggleLock');
  if(btn) btn.textContent = gameState==='playing' ? 'UNLOCK CURSOR [B]' : 'LOCK CURSOR [B]';
}

function onPointerLockChange(){
  isLocked = document.pointerLockElement === renderer.domElement;
  if(isLocked){
    startOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    if(gameState==='menu'){ gameState='playing'; directorStart(); }
    else if(gameState==='paused' || gameState==='settings'){ gameState='playing'; }
  } else if(gameState==='playing'){
    gameState = 'paused';
    pauseOverlay.classList.remove('hidden');
    openPauseMenu();
  }
  updateLockButtonLabel();
  updateToolPanelVisibility();
}

let wheelAccum = 0;
const WHEEL_NOTCH = 40;   // accumulated deltaY that counts as one step
function onWheel(e){
  if(gameState !== 'playing') return;
  e.preventDefault();
  wheelAccum += e.deltaY;
  while(Math.abs(wheelAccum) >= WHEEL_NOTCH){
    const dir = wheelAccum > 0 ? 1 : -1;
    wheelAccum -= dir*WHEEL_NOTCH;
    cycleWeapon(dir);   // wheel down advances, wheel up goes back
  }
}

function onMouseMove(e){
  if(!isLocked) return;
  const sens = settings.mouseSensitivity;

  // Clamp the per-event delta. Browsers coalesce pointer movement during a frame hitch and
  // then deliver it as one enormous value, which snaps the view instantly — the jumpiness is
  // that, not the sensitivity. Capping the step keeps a stall costing a bit of view rotation
  // instead of flinging the camera somewhere unrecoverable.
  let mx = e.movementX, my = e.movementY;
  if(!isFinite(mx) || !isFinite(my)) return;
  const cap = MOUSE_DELTA_CAP;
  if(mx >  cap) mx =  cap; else if(mx < -cap) mx = -cap;
  if(my >  cap) my =  cap; else if(my < -cap) my = -cap;

  fpvAddMouseDelta(mx*sens*60, my*sens*60);
  euler.setFromQuaternion(camera.quaternion);
  euler.y -= mx * sens;
  euler.x -= my * sens;
  euler.x = Math.max(-Math.PI/2+0.02, Math.min(Math.PI/2-0.02, euler.x));
  camera.quaternion.setFromEuler(euler);
}

function handleKeyDown(e){
  // Test keys while the boss is being tuned: J recites (or makes it rise if it's down),
  // K takes a whole round off it, for reaching the defeat without playing five rounds.
  if(BOSS_DEBUG_KEYS && gameState==='playing'){
    if(e.code==='KeyJ' && typeof bossDebugRecite === 'function'){ bossDebugRecite(); return; }
    if(e.code==='KeyK' && typeof bossDebugTakeRound === 'function'){ bossDebugTakeRound(); return; }
  }
  if(typeof directorDebugKey === 'function' && directorDebugKey(e.code)) return;
  if(typeof mysteryBoxDebugKey === 'function' && mysteryBoxDebugKey(e.code)) return;
  // Jump. Queued here and taken by the next movement update, so a tap is never missed between
  // frames; preventDefault stops the page scrolling when the pointer isn't locked.
  if(e.code==='Space' && gameState==='playing'){ e.preventDefault(); playerJumpQueued = true; }
  // Esc closes the settings panel first, wherever it was opened from.
  if(e.code==='Escape' && typeof settingsModalOpen === 'function' && settingsModalOpen()){ closeSettingsModal(); return; }
  // A second Esc leaves the pause screen, without waiting on the browser's relock cooldown.
  if(e.code==='Escape' && gameState==='paused'){ resumeFromPause(); return; }
  if(e.code==='KeyR' && gameState==='playing') startReload();
  if(e.code==='KeyM' && gameState!=='loading' && gameState!=='menu') toggleMute();
  // Developer tools: only with DEV_MODE (config.js).
  if(DEV_MODE && e.code==='KeyB') toggleCursorLock();
  if(DEV_MODE && e.code==='Backquote'){ debugPanelEl.classList.toggle('hidden'); debugPanelEl.style.display=''; updateToolPanelVisibility(); }
  if(e.code==='KeyE' && gameState==='playing' && currentInteractable){
    if(currentInteractable.type==='station') interactStation(currentInteractable.station);
    else if(currentInteractable.type==='box') interactBox();
    else if(currentInteractable.type==='guitarrista') hireGuitarrista();
  }
  // The level-up screen is pointer-driven but keyboard-operable: 1/2/3 pick a card, R rerolls.
  if(gameState==='levelup'){
    if(!levelUpArmed()) return;   // ignore the keys still held from the fight
    if(['Digit1','Digit2','Digit3'].includes(e.code)){
      const i = parseInt(e.code.slice(-1),10)-1;
      const card = levelUpCardsEl.children[i];
      if(card) card.click();
      return;
    }
    if(e.code==='KeyR'){ doReroll(); return; }
    return;
  }

  if(['Digit1','Digit2','Digit3','Digit4'].includes(e.code) && gameState==='playing'){
    const slotIdx = parseInt(e.code.slice(-1),10)-1;
    const wIdx = player.slots[slotIdx];
    if(wIdx!==null) switchWeapon(wIdx);
  }
}
// Wheel cycling walks the occupied slots in order, so it skips empty ones and wraps around
// rather than stalling at the ends.
function cycleWeapon(dir){
  if(gameState !== 'playing') return;
  const owned = [];
  for(let i=0;i<player.slots.length;i++) if(player.slots[i] !== null) owned.push(player.slots[i]);
  if(owned.length < 2) return;
  let at = owned.indexOf(player.currentWeapon);
  if(at === -1) at = 0;
  const next = owned[(at + dir + owned.length) % owned.length];
  if(next !== player.currentWeapon) switchWeapon(next);
}

function switchWeapon(idx){ player.currentWeapon = idx; player.reloading = false; updateHUD(); }

function onResize(){
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  rebuildRenderTarget();
  if(typeof fpvLayoutLayers === 'function') fpvLayoutLayers();
  updatePixelAutoLabel();
}

// =================================================================
// SKY
// =================================================================
function buildSky(){
  const geo = new THREE.SphereGeometry(400, 24, 16);
  skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      skyColor: { value: new THREE.Color(settings.skyColor) },
      horizonColor: { value: new THREE.Color(settings.horizonColor) },
      horizonSharpness: { value: settings.horizonSharpness },
    },
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 skyColor; uniform vec3 horizonColor; uniform float horizonSharpness;
      varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -1.0, 1.0);
        float t = pow(max(0.0, 1.0 - h), horizonSharpness);
        vec3 color = mix(skyColor, horizonColor, t);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.BackSide, depthWrite:false, depthTest:false,
  });
  skyMesh = new THREE.Mesh(geo, skyMaterial);
  skyMesh.renderOrder = -1;
  scene.add(skyMesh);
}

// =================================================================
// POST PROCESS: pixelation + color grading + LUT, sky excluded via depth
// =================================================================
// Steps per channel for a given total colour depth. Green gets the extra bit where there is
// one, matching how human vision is most sensitive to it — the same reasoning behind the
// classic RGB565 and RGB332 layouts.
function colorLevelsFor(depth){
  if(depth <= 4)  return new THREE.Vector3(2, 4, 2);        // 1/2/1 bits  = 16 colours
  if(depth <= 8)  return new THREE.Vector3(8, 8, 4);        // 3/3/2 bits  = 256 colours
  if(depth <= 16) return new THREE.Vector3(32, 64, 32);     // 5/6/5 bits  = 65,536 colours
  return new THREE.Vector3(256, 256, 256);                  // 8/8/8 bits  = full, no banding
}

function buildPostProcess(){
  quadScene = new THREE.Scene();
  quadCamera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);

  const lutTex = new THREE.TextureLoader().load('./LUT_V01.png');
  lutTex.minFilter = THREE.LinearFilter;
  lutTex.magFilter = THREE.LinearFilter;
  lutTex.wrapS = lutTex.wrapT = THREE.ClampToEdgeWrapping;
  lutTex.flipY = false;

  quadMaterial = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: null },
      tLUT: { value: lutTex },
      brightness: { value: settings.brightness },
      contrast: { value: settings.contrast },
      hue: { value: settings.hue },
      saturation: { value: settings.saturation },
      tint: { value: new THREE.Vector3(settings.tintR, settings.tintG, settings.tintB) },
      lutStrength: { value: settings.lutStrength },
      colorLevels: { value: colorLevelsFor(settings.colorDepth) },
      lowResSize: { value: new THREE.Vector2(1,1) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform sampler2D tLUT;
      uniform float brightness, contrast, hue, saturation, lutStrength;
      uniform vec3 tint;
      uniform vec3 colorLevels;   // steps per channel, e.g. 32/64/32 for 16-bit RGB565
      uniform vec2 lowResSize;
      varying vec2 vUv;

      vec3 rgb2hsv(vec3 c){
        vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
        vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
        float d = q.x - min(q.w, q.y);
        float e = 1.0e-10;
        return vec3(abs(q.z + (q.w - q.y) / (6.0*d+e)), d/(q.x+e), q.x);
      }
      vec3 hsv2rgb(vec3 c){
        vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
        vec3 p = abs(fract(c.xxx + K.xyz)*6.0 - K.www);
        return c.z * mix(K.xxx, clamp(p-K.xxx, 0.0, 1.0), c.y);
      }
      vec3 applyLUT(vec3 color){
        color = clamp(color, 0.0, 1.0);
        float blueIndex = color.b * 15.0;
        float b0 = floor(blueIndex);
        float b1 = min(b0+1.0, 15.0);
        float mixF = blueIndex - b0;
        vec2 texSize = vec2(256.0, 16.0);
        float tileSize = 16.0;
        vec2 uv0 = vec2((b0*tileSize + color.r*15.0 + 0.5) / texSize.x, (color.g*15.0+0.5)/texSize.y);
        vec2 uv1 = vec2((b1*tileSize + color.r*15.0 + 0.5) / texSize.x, (color.g*15.0+0.5)/texSize.y);
        vec3 c0 = texture2D(tLUT, uv0).rgb;
        vec3 c1 = texture2D(tLUT, uv1).rgb;
        return mix(c0, c1, mixF);
      }

      // Ordered 4x4 Bayer, built from a 2x2 pattern arithmetically. Without dithering the low
      // depths band badly across gradients like the sky; with it they read as intentional
      // texture instead. Computed on the LOW-RES texel grid, not screen pixels, so the dither
      // pattern scales with the pixelation rather than crawling underneath it.
      float bayer2(vec2 a){ a = floor(a); return fract(a.x*0.5 + a.y*a.y*0.75); }
      vec3 quantize(vec3 c, vec2 uv){
        vec2 cell = floor(uv * lowResSize);
        float d = (bayer2(0.5*cell)*0.25 + bayer2(cell)) - 0.5;
        vec3 steps = max(colorLevels - 1.0, vec3(1.0));
        c = clamp(c + d/steps, 0.0, 1.0);
        return floor(c*steps + 0.5)/steps;
      }

      void main(){
        vec3 raw = texture2D(tDiffuse, vUv).rgb;
        float depth = texture2D(tDepth, vUv).r;

        if(depth > 0.9999){
          // sky / background — left ungraded, but still quantised so the whole frame shares
          // one colour depth rather than the sky staying smooth against a banded world
          gl_FragColor = vec4(quantize(raw, vUv), 1.0);
          return;
        }

        vec3 color = raw;
        color += brightness;
        color = (color - 0.5) * (1.0+contrast) + 0.5;
        vec3 hsv = rgb2hsv(clamp(color,0.0,1.0));
        hsv.x = fract(hsv.x + hue/360.0);
        color = hsv2rgb(hsv);
        float gray = dot(color, vec3(0.299,0.587,0.114));
        color = mix(vec3(gray), color, saturation);
        color *= tint;
        color = clamp(color, 0.0, 1.0);

        vec3 graded = applyLUT(color);
        color = mix(color, graded, lutStrength);

        gl_FragColor = vec4(quantize(clamp(color,0.0,1.0), vUv), 1.0);
      }
    `
  });

  quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2), quadMaterial);
  quadScene.add(quadMesh);
  rebuildRenderTarget();
}

// Pixel size adapted to the screen. A fixed value looks right on one monitor and wrong on
// another: at 6px a 2540-wide screen renders ~420 columns, but a 1920 screen at the same size
// gets only ~320 and turns muddy. Targeting a column count instead keeps the chunkiness
// consistent across resolutions.
function autoPixelSize(){
  const w = window.innerWidth || 1920;
  return Math.max(1, Math.min(16, Math.round(w / PIXEL_TARGET_COLUMNS)));
}
function effectivePixelSize(){
  return settings.autoPixel ? autoPixelSize() : settings.pixelSize;
}

function rebuildRenderTarget(){
  if(renderTarget) renderTarget.dispose();
  const px = effectivePixelSize();
  const w = Math.max(2, Math.floor(window.innerWidth / px));
  const h = Math.max(2, Math.floor(window.innerHeight / px));
  const depthTexture = new THREE.DepthTexture(w,h);
  depthTexture.type = THREE.UnsignedShortType;
  renderTarget = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat,
    depthTexture: depthTexture, depthBuffer: true,
  });
  quadMaterial.uniforms.tDiffuse.value = renderTarget.texture;
  quadMaterial.uniforms.lowResSize.value.set(w, h);
  quadMaterial.uniforms.tDepth.value = depthTexture;
}

let lastAppliedColorDepth = null;
// Keeps the shader in step with settings.colorDepth no matter what changed it — the dropdown,
// the RESET button, or a console tweak. Relying on the change event alone meant a single
// missed listener left the shader stuck on whatever it booted with.
function syncColorDepthUniform(){
  if(!quadMaterial) return;
  if(settings.colorDepth === lastAppliedColorDepth) return;
  lastAppliedColorDepth = settings.colorDepth;
  quadMaterial.uniforms.colorLevels.value.copy(colorLevelsFor(settings.colorDepth));
}

function renderFrame(){
  syncColorDepthUniform();
  skyMesh.position.copy(camera.position);
  renderer.setRenderTarget(renderTarget);
  renderer.render(scene, camera);
  renderFPV(renderer);   // into the same target, so the weapon is pixelated and graded too
  renderer.setRenderTarget(null);
  renderer.render(quadScene, quadCamera);
}

// =================================================================
// SETTINGS UI
// =================================================================

function applySettingsToUI(){
  const setRange = (id, val, labelId, fmt) => {
    const input = el(id); if(input) input.value = val;
    if(labelId){ const lab = el(labelId); if(lab) lab.textContent = fmt ? fmt(val) : val.toFixed(2); }
  };
  setRange('mouseSensitivity', settings.mouseSensitivity, 'vMouseSensitivity', v=>v.toFixed(4));
  setRange('faceAnimSpeed', settings.faceAnimSpeed, 'vFaceAnimSpeed');
  setRange('brightness', settings.brightness, 'vBrightness');
  setRange('contrast', settings.contrast, 'vContrast');
  setRange('hue', settings.hue, 'vHue', v=>Math.round(v)+'\u00b0');
  setRange('saturation', settings.saturation, 'vSaturation');
  setRange('pixelSize', effectivePixelSize(), 'vPixelSize', v=>String(Math.round(v)));
  setRange('lutStrength', settings.lutStrength, 'vLutStrength');
  setRange('horizonSharpness', settings.horizonSharpness, 'vHorizonSharpness', v=>v.toFixed(1));
  setRange('sunIntensity', settings.sunIntensity, 'vSunIntensity');
  setRange('ambientIntensity', settings.ambientIntensity, 'vAmbientIntensity');
  setRange('contactShadowOpacity', settings.contactShadowOpacity, 'vContactShadowOpacity');
  if(el('colorDepth')) el('colorDepth').value = String(settings.colorDepth);
  if(el('tintR')) el('tintR').value = settings.tintR;
  if(el('tintG')) el('tintG').value = settings.tintG;
  if(el('tintB')) el('tintB').value = settings.tintB;
  if(el('skyColor')) el('skyColor').value = settings.skyColor;
  if(el('horizonColor')) el('horizonColor').value = settings.horizonColor;
  if(el('sunColor')) el('sunColor').value = settings.sunColor;
  if(el('ambientColor')) el('ambientColor').value = settings.ambientColor;
  if(el('contactShadowColor')) el('contactShadowColor').value = settings.contactShadowColor;

  if(quadMaterial){
    quadMaterial.uniforms.brightness.value = settings.brightness;
    quadMaterial.uniforms.contrast.value = settings.contrast;
    quadMaterial.uniforms.hue.value = settings.hue;
    quadMaterial.uniforms.saturation.value = settings.saturation;
    quadMaterial.uniforms.tint.value.set(settings.tintR, settings.tintG, settings.tintB);
    quadMaterial.uniforms.lutStrength.value = settings.lutStrength;
  }
  if(skyMaterial){
    skyMaterial.uniforms.skyColor.value.set(settings.skyColor);
    skyMaterial.uniforms.horizonColor.value.set(settings.horizonColor);
    skyMaterial.uniforms.horizonSharpness.value = settings.horizonSharpness;
  }
  if(sunLight){ sunLight.color.set(settings.sunColor); sunLight.intensity = settings.sunIntensity; }
  if(ambientLight){ ambientLight.color.set(settings.ambientColor); ambientLight.intensity = settings.ambientIntensity; }
  if(typeof zombies !== 'undefined'){
    zombies.forEach(z=>{ z.blob.material.color.set(settings.contactShadowColor); z.blob.material.opacity = settings.contactShadowOpacity; });
  }
  rebuildRenderTarget();
}

function wireSettingsUI(){
  const bind = (id, uniformKey, fmt) => {
    const input = el(id), label = el('v'+id.charAt(0).toUpperCase()+id.slice(1));
    input.addEventListener('input', ()=>{
      const v = parseFloat(input.value);
      settings[id] = v;
      if(id==='pixelSize'){ settings.autoPixel = false; rebuildRenderTarget(); updatePixelAutoLabel(); }
      else if(quadMaterial.uniforms[uniformKey||id]) quadMaterial.uniforms[uniformKey||id].value = v;
      if(label) label.textContent = fmt ? fmt(v) : v.toFixed(2);
    });
  };
  bind('mouseSensitivity', null, v=>v.toFixed(4));
  bind('faceAnimSpeed');
  bind('brightness'); bind('contrast'); bind('hue', 'hue', v=>Math.round(v)+'°');
  bind('saturation'); bind('pixelSize', null, v=>Math.round(v)); bind('lutStrength');

  ['tintR','tintG','tintB'].forEach(id=>{
    el(id).addEventListener('input', ()=>{
      settings[id] = parseFloat(el(id).value);
      quadMaterial.uniforms.tint.value.set(settings.tintR, settings.tintG, settings.tintB);
    });
  });

  el('btnPixelAuto').addEventListener('click', ()=>{
    settings.autoPixel = true;
    rebuildRenderTarget();
    updatePixelAutoLabel();
  });

  const onColorDepth = ()=>{
    const v = parseInt(el('colorDepth').value, 10);
    if(!isNaN(v)) settings.colorDepth = v;
  };
  el('colorDepth').addEventListener('change', onColorDepth);
  el('colorDepth').addEventListener('input', onColorDepth); // some browsers only emit one of these

  el('skyColor').addEventListener('input', ()=>{
    settings.skyColor = el('skyColor').value;
    skyMaterial.uniforms.skyColor.value.set(settings.skyColor);
  });
  el('horizonColor').addEventListener('input', ()=>{
    settings.horizonColor = el('horizonColor').value;
    skyMaterial.uniforms.horizonColor.value.set(settings.horizonColor);
  });
  el('horizonSharpness').addEventListener('input', ()=>{
    const v = parseFloat(el('horizonSharpness').value);
    settings.horizonSharpness = v;
    skyMaterial.uniforms.horizonSharpness.value = v;
    el('vHorizonSharpness').textContent = v.toFixed(1);
  });

  el('sunColor').addEventListener('input', ()=>{
    settings.sunColor = el('sunColor').value;
    sunLight.color.set(settings.sunColor);
  });
  el('sunIntensity').addEventListener('input', ()=>{
    const v = parseFloat(el('sunIntensity').value);
    settings.sunIntensity = v; sunLight.intensity = v;
    el('vSunIntensity').textContent = v.toFixed(2);
  });
  el('ambientColor').addEventListener('input', ()=>{
    settings.ambientColor = el('ambientColor').value;
    ambientLight.color.set(settings.ambientColor);
  });
  el('ambientIntensity').addEventListener('input', ()=>{
    const v = parseFloat(el('ambientIntensity').value);
    settings.ambientIntensity = v; ambientLight.intensity = v;
    el('vAmbientIntensity').textContent = v.toFixed(2);
  });
  el('contactShadowColor').addEventListener('input', ()=>{
    settings.contactShadowColor = el('contactShadowColor').value;
    zombies.forEach(z=>z.blob.material.color.set(settings.contactShadowColor));
  });
  el('contactShadowOpacity').addEventListener('input', ()=>{
    const v = parseFloat(el('contactShadowOpacity').value);
    settings.contactShadowOpacity = v;
    zombies.forEach(z=>z.blob.material.opacity = v);
    el('vContactShadowOpacity').textContent = v.toFixed(2);
  });

  el('btnReset').addEventListener('click', ()=>{
    Object.assign(settings, DEFAULT_SETTINGS);
    applySettingsToUI();
  });

  el('btnCopy').addEventListener('click', ()=>{
    const json = JSON.stringify(settings, null, 2);
    const box = el('jsonOut');
    box.style.display='block'; box.value=json; box.select();
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(json).catch(()=>{});
  });

  el('btnAddPoint').addEventListener('click', ()=>{
    const x = parseFloat(camera.position.x.toFixed(2));
    const z = parseFloat(camera.position.z.toFixed(2));
    capturedNodes.push({ id: 'node'+(capturedNodes.length+1), x, z });
    refreshPointsList();
  });
  el('btnClearPoints').addEventListener('click', ()=>{
    capturedNodes = [];
    refreshPointsList();
  });
  el('btnExportPoints').addEventListener('click', ()=>{
    if(capturedNodes.length===0) return;
    const body = capturedNodes.map(n=>`  { id:'${n.id}', x:${n.x}, z:${n.z} },`).join('\n');
    const text = `const NAV_NODES = [\n${body}\n];\n`;
    const blob = new Blob([text], {type:'text/javascript'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'nav_nodes.js';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

let capturedNodes = [];
function refreshPointsList(){
  const box = document.getElementById('pointsOut');
  const countEl = document.getElementById('pointCount');
  if(countEl) countEl.textContent = capturedNodes.length;
  if(box) box.value = capturedNodes.map(n=>`{ id:'${n.id}', x:${n.x}, z:${n.z} },`).join('\n');
}

function updatePixelAutoLabel(){
  const b = el('btnPixelAuto');
  if(b) b.textContent = settings.autoPixel ? ('AUTO ('+autoPixelSize()+')') : 'SET AUTO';
  const lab = el('vPixelSize');
  if(lab) lab.textContent = String(effectivePixelSize());
  const s = el('pixelSize');
  if(s) s.value = effectivePixelSize();
}

function updatePosReadout(){
  const el2 = document.getElementById('posReadout');
  if(!el2 || !camera) return;
  el2.textContent = `x: ${camera.position.x.toFixed(2)}, z: ${camera.position.z.toFixed(2)}`;
}

// =================================================================
