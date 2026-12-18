"use strict";
// =================================================================
// END OF RUN AND PLAYER SETTINGS
// =================================================================

// ---------- final score ----------
// Kills per minute of combat. "Combat" is only while there are enemies alive, so pausing and
// the gaps between waves don't count against you — but leaving a wave alive to bunch up does.
function runKillsPerMinute(){
  const minutes = runStats.combatTime / 60;
  return minutes > 0.05 ? player.kills / minutes : 0;
}
function runPaceMult(){
  return runKillsPerMinute() / SCORE_PACE_REFERENCE;
}
function runFinalScore(){
  return Math.round((player.points || 0) * runPaceMult());
}

function formatRunTime(sec){
  const s = Math.floor(sec), m = Math.floor(s/60), h = Math.floor(m/60);
  const pad = n => String(n).padStart(2, '0');
  return h > 0 ? h + ':' + pad(m%60) + ':' + pad(s%60) : m + ':' + pad(s%60);
}

// ---------- the end-of-run screen ----------
function showRunSummary(){
  const fmt = n => Math.round(n).toLocaleString();
  const kpm = runKillsPerMinute(), pace = runPaceMult();

  document.getElementById('runSummary').textContent = t('go.summary', { w:formatRunClock(runStats.runTime), l:player.level });
  document.getElementById('runScoreMath').innerHTML =
    t('go.points') + ' <b>' + fmt(player.points || 0) + '</b> &nbsp;×&nbsp; ' +
    t('go.pace') + ' <b>×' + pace.toFixed(2) + '</b> &nbsp;(' + kpm.toFixed(1) + ' ' + t('go.kpmShort') + ')';

  const stats = [
    [t('go.kills'), fmt(player.kills)],
    [t('go.kpm'), kpm.toFixed(1)],
    [t('go.level'), player.level],
    [t('go.time'), formatRunTime(runStats.runTime)],
  ];
  document.getElementById('runStatList').innerHTML = stats.map(s=>
    '<div class="runStat"><span>' + s[0] + '</span><b>' + s[1] + '</b></div>').join('');

  // Every weapon you carried, plus any you'd swapped away that still did damage, biggest first.
  const dmg = runStats.damageByWeapon;
  const ids = new Set(player.slots.filter(s=>s !== null && s !== undefined));
  Object.keys(dmg).forEach(k=>{ if(dmg[k] > 0) ids.add(+k); });
  const total = Object.values(dmg).reduce((a,b)=>a+b, 0);
  const rows = [...ids].map(i=>({ i, d: dmg[i] || 0 })).sort((a,b)=>b.d - a.d);
  const top = rows.length ? Math.max(1, rows[0].d) : 1;
  document.getElementById('runWeaponList').innerHTML = rows.length ? rows.map(r=>{
    const name = player.weaponEvolved[r.i] ? evolutionName(r.i) : weaponName(r.i);
    const src = hudIconFor(r.i);
    const pct = total > 0 ? Math.round(r.d/total*100) : 0;
    return '<div class="runWeapon">' + (src ? '<img src="' + src + '" alt="">' : '<span></span>') +
      '<div><div class="rwName">' + name + '</div><div class="rwBar"><i style="width:' + (r.d/top*100).toFixed(1) + '%"></i></div></div>' +
      '<div class="rwNum">' + fmt(r.d) + '<small>' + pct + '%</small></div></div>';
  }).join('') : '<div class="pEmpty">' + t('go.noDamage') + '</div>';

  // Shown first: the count-up below stops as soon as the screen is hidden, so starting it
  // while still hidden ended it after a single frame.
  gameOverOverlay.classList.remove('hidden');
  scaleStonePanel('runPanel', 1170, 820);

  // Counts up rather than appearing, so the number lands.
  const el2 = document.getElementById('runScore');
  const target = runFinalScore(), t0 = performance.now();

  // On the wedding site (mariaysabas.es/groom/): save the run to the player's account and
  // show the leaderboard. Elsewhere the board stays hidden.
  startRunBoard(target);
  const tick = ()=>{
    const k = Math.min(1, (performance.now() - t0)/1400);
    el2.textContent = fmt(target * (1 - Math.pow(1-k, 3)));
    if(k < 1 && !gameOverOverlay.classList.contains('hidden')) requestAnimationFrame(tick);
  };
  tick();
}

// =================================================================
// LEADERBOARD AND ACCOUNT (wedding site only)
// The site's /auth.js (loaded by index.html at mariaysabas.es/groom/) provides
// window.weddingScores: the player's login state, saving, and the leaderboard. Anywhere else
// it doesn't exist and none of this shows.
//
// Not logged in: the run isn't saved yet. The panel says so, with a button that opens the
// site's login in a new tab; logging in there is picked up here, and this run is saved then.
// =================================================================
let boardRun = null, boardUnsub = null;

function boardAvailable(){
  const ws = window.weddingScores;
  return !!(ws && typeof ws.leaderboard === 'function' && typeof ws.status === 'function' && ws.status().configured);
}

function startRunBoard(score){
  stopRunBoard();
  const ws = window.weddingScores;
  const top = document.getElementById('runTop'), box = document.getElementById('runBoard');
  if(!boardAvailable()){
    if(top) top.classList.remove('withBoard');
    if(box) box.classList.add('hidden');
    // An older site script without the leaderboard: save the old way (it shows its own notice).
    if(ws && typeof ws.save === 'function' && typeof ws.leaderboard !== 'function') ws.save('groom', score, false);
    return;
  }
  top.classList.add('withBoard'); box.classList.remove('hidden');
  document.getElementById('runLeaders').innerHTML = '<div class="pEmpty">' + t('lb.loading') + '</div>';
  const run = boardRun = { score, saved:false, saving:false, result:null, req:0 };
  renderBoardAccount(run, ws.status());
  // Called now if the login state is already known, and again whenever it changes — such as
  // logging in from the other tab.
  boardUnsub = ws.onStatus(st=>{ if(run === boardRun) onBoardStatus(run, st); });
  if(!ws.status().ready) refreshBoard(run);
}

function stopRunBoard(){
  if(boardUnsub){ try{ boardUnsub(); }catch(e){} }
  boardUnsub = null; boardRun = null;
}

async function onBoardStatus(run, st){
  renderBoardAccount(run, st);
  if(st.approved && !run.saved && !run.saving){
    run.saving = true;
    renderBoardAccount(run, st);
    const r = await window.weddingScores.save('groom', run.score, false, { quiet:true });
    run.saving = false;
    if(run !== boardRun) return;
    run.saved = !!(r && r.saved); run.result = r;
    renderBoardAccount(run, window.weddingScores.status());
  }
  refreshBoard(run);
}

function renderBoardAccount(run, st){
  const box = document.getElementById('runAccount');
  if(!box) return;
  const ws = window.weddingScores;
  let msg = '', btn = null, cls = '';
  if(run.saved){
    cls = run.result && run.result.newBest ? 'best' : 'ok';
    msg = t(run.result && run.result.newBest ? 'lb.newBest' : 'lb.saved', { u: escapeBoardHtml(st.username) });
  } else if(run.saving){
    msg = t('lb.saving');
  } else if(!st.ready){
    msg = t('lb.checking');
  } else if(run.result && run.result.reason === 'error'){
    msg = t('lb.saveError');
  } else if(!st.loggedIn){
    msg = t('lb.login'); btn = t('lb.loginBtn');
  } else if(st.rejected){
    msg = t('lb.rejected');
  } else if(st.needsVerification){
    msg = t('lb.verify'); btn = t('lb.accountBtn');
  } else if(st.needsProfile){
    msg = t('lb.profile'); btn = t('lb.accountBtn');
  } else if(!st.approved){
    msg = t('lb.pending'); btn = t('lb.accountBtn');
  }
  box.className = cls;
  box.innerHTML = '<span>' + msg + '</span>' + (btn ? '<button class="pauseBtn primary" id="runLoginBtn">' + btn + '</button>' : '');
  const b = document.getElementById('runLoginBtn');
  if(b) b.addEventListener('click', e=>{
    e.stopPropagation();
    // A new tab, so this screen (and the run waiting to be saved) stays where it is.
    window.open((ws && ws.loginUrl) || '/cuenta', '_blank');
  });
}

async function refreshBoard(run){
  const el = document.getElementById('runLeaders');
  const req = ++run.req;
  try{
    const b = await window.weddingScores.leaderboard('groom', { top:5, score:run.score });
    if(run !== boardRun || req !== run.req) return;
    renderBoardRows(run, b);
  }catch(e){
    console.error('GROOM: leaderboard unavailable', e);
    if(run === boardRun && req === run.req) el.innerHTML = '<div class="pEmpty">' + t('lb.unavailable') + '</div>';
  }
}

function escapeBoardHtml(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function renderBoardRows(run, b){
  const el = document.getElementById('runLeaders');
  const fmt = n => Math.round(n).toLocaleString();
  const row = (r, extra) => '<div class="lbRow' + (r.rank === 1 ? ' first' : '') + (r.me ? ' me' : '') + (extra || '') + '">' +
    '<span class="lbRank">#' + r.rank + '</span><span class="lbName">' + escapeBoardHtml(r.username) + '</span>' +
    '<span class="lbScore">' + fmt(r.best) + '</span></div>';
  let html = '';
  if(!b.top.length) html = '<div class="pEmpty">' + t('lb.empty') + '</div>';
  else html = b.top.map(r=>row(r)).join('');
  // You, if you're on the board but not in the top five.
  if(b.mine && !b.top.some(r=>r.me)){
    html += '<div class="lbGap">· · ·</div>' + row({ rank:b.mine.rank, username:b.mine.username, best:b.mine.best, me:true });
  }
  // A run that isn't saved: where it would land.
  if(!run.saved && b.scoreRank) html += '<div class="lbNote">' + t('lb.wouldPlace', { n:'<b>#' + b.scoreRank + '</b>' }) + '</div>';
  el.innerHTML = html;
}

function scaleStonePanel(id, w, h){
  const p = document.getElementById(id);
  if(!p) return;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = document.documentElement.clientHeight || window.innerHeight;
  p.style.transform = 'scale(' + (Math.round(Math.min(1, vw/w, vh/h)*1000)/1000) + ')';
}

// =================================================================
// SETTINGS
// =================================================================
const PREFS_KEY = 'groom.prefs';
const SENSITIVITY_DEFAULT = 0.0022;   // the slider's midpoint
const SENSITIVITY_RANGE = 4;          // ends of the slider: a quarter of it, and four times it
let masterVolume = 1;
let settingsReturnTo = null;          // 'pause' when opened from the pause menu

// The slider is logarithmic: equal steps feel like equal changes, and the middle is exactly
// the sensitivity the game has always used.
function sliderToSensitivity(v){ return SENSITIVITY_DEFAULT * Math.pow(SENSITIVITY_RANGE, (v - 50)/50); }
function sensitivityToSlider(s){ return Math.round(50 + 50*Math.log(s/SENSITIVITY_DEFAULT)/Math.log(SENSITIVITY_RANGE)); }

function getMasterVolume(){ return masterVolume; }

// Everything in game runs through one gain node; the title music uses plain audio elements,
// which are handled by the landing screen reading getMasterVolume().
function applyMasterVolume(){
  if(typeof masterGain !== 'undefined' && masterGain) masterGain.gain.value = muted ? 0 : 0.7*masterVolume;
  if(typeof refreshTitleVolume === 'function') refreshTitleVolume();
}

function loadPrefs(){
  try{
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if(typeof p.sensitivity === 'number' && p.sensitivity > 0) settings.mouseSensitivity = p.sensitivity;
    if(typeof p.volume === 'number') masterVolume = Math.max(0, Math.min(1, p.volume));
    if(typeof p.children === 'boolean') showChildren = p.children;
  }catch(e){}
}
function savePrefs(){
  try{ localStorage.setItem(PREFS_KEY, JSON.stringify({ sensitivity: settings.mouseSensitivity, volume: masterVolume, children: showChildren })); }catch(e){}
}

function refreshSettingsUI(){
  const sens = document.getElementById('setSens');
  if(sens) sens.value = sensitivityToSlider(settings.mouseSensitivity);
  const sv = document.getElementById('setSensVal');
  if(sv) sv.textContent = '×' + (settings.mouseSensitivity/SENSITIVITY_DEFAULT).toFixed(2);
  const vol = document.getElementById('setVol');
  if(vol) vol.value = Math.round(masterVolume*100);
  const vv = document.getElementById('setVolVal');
  if(vv) vv.textContent = Math.round(masterVolume*100) + '%';
  const kids = document.getElementById('setKids');
  if(kids){ kids.textContent = t(showChildren ? 'set.on' : 'set.off'); kids.classList.toggle('primary', showChildren); }
  const lang = document.getElementById('setLang');
  if(lang) lang.textContent = t('set.langName');
  // Keep the developer panel's raw slider in step with this one.
  const dev = document.getElementById('mouseSensitivity');
  if(dev) dev.value = settings.mouseSensitivity;
  const devVal = document.getElementById('vMouseSensitivity');
  if(devVal) devVal.textContent = settings.mouseSensitivity.toFixed(4);
}

function openSettingsModal(from){
  settingsReturnTo = from || null;
  refreshSettingsUI();
  document.getElementById('settingsModal').classList.remove('hidden');
  scaleStonePanel('playerSettingsPanel', 600, 660);
}
function closeSettingsModal(){
  document.getElementById('settingsModal').classList.add('hidden');
  savePrefs();
  settingsReturnTo = null;
}
function settingsModalOpen(){
  const m = document.getElementById('settingsModal');
  return m && !m.classList.contains('hidden');
}

function initMenus(){
  loadPrefs();
  applyMasterVolume();
  const stop = e=>e.stopPropagation();
  const on = (id, ev, fn)=>{ const n = document.getElementById(id); if(n) n.addEventListener(ev, e=>{ stop(e); fn(e); }); };

  on('setSens', 'input', e=>{ settings.mouseSensitivity = sliderToSensitivity(+e.target.value); refreshSettingsUI(); });
  on('setVol', 'input', e=>{ masterVolume = (+e.target.value)/100; applyMasterVolume(); refreshSettingsUI(); });
  on('setLang', 'click', ()=>{ cycleLanguage(); refreshSettingsUI(); });
  on('setKids', 'click', ()=>{
    showChildren = !showChildren;
    if(typeof reskinChildren === 'function') reskinChildren();
    savePrefs(); refreshSettingsUI();
  });
  on('setBack', 'click', closeSettingsModal);
  // Clicks inside the panel must not reach the title screen or the game behind it.
  ['settingsModal', 'gameOverOverlay'].forEach(id=>{ const n = document.getElementById(id); if(n) n.addEventListener('click', stop); });

  on('btnSettingsMenu', 'click', ()=>openSettingsModal('title'));
  window.addEventListener('resize', ()=>{
    if(settingsModalOpen()) scaleStonePanel('playerSettingsPanel', 600, 660);
    if(!gameOverOverlay.classList.contains('hidden')) scaleStonePanel('runPanel', 1170, 820);
  });
  refreshSettingsUI();
}
