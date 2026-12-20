'use strict';
(function() {
  if (location.search.indexOf('safe=1') !== -1) return;
  if (typeof AI_PRESETS !== 'undefined') {
    AI_PRESETS.defender  = { deadZone: 14, aiAccel: 0.35, aiMaxSpeed: 3.2, shootChance: 0.25, jitter: 0 };
    AI_PRESETS.aggressor = { deadZone: 6,  aiAccel: 0.45, aiMaxSpeed: 3.8, shootChance: 0.75, jitter: 0 };
    AI_PRESETS.chaos     = { deadZone: 10, aiAccel: 0.40, aiMaxSpeed: 3.5, shootChance: 0.50, jitter: 0.22 };
  }
  const cam = { rotX: 0, targetRotX: 0, rotZ: 0, targetRotZ: 0, panX: 0, targetPanX: 0, panY: 0, targetPanY: 0, zoom: 1, targetZoom: 1, dragMode: null, lx: 0, ly: 0, manualUntil: 0, smoothBallX: 0, smoothBallY: 0, smoothSpeed: 5 };
  const dirState = { mode: 'off', timer: 0, shot: 'follow', orbitDir: 1 };
  let arenaOnly = false;
  const rig = document.getElementById('camera-rig');
  const vp = document.getElementById('viewport-3d');
  const replayBar = document.getElementById('replay-bar');
  let botShootTimers = { p1: 45, p2: 45 };
  if (vp) { vp.style.position = 'relative'; vp.style.cursor = 'grab'; }
  let tvBadge = document.getElementById('tvDirectorBadge');
  if (vp && !tvBadge) {
    tvBadge = document.createElement('div');
    tvBadge.id = 'tvDirectorBadge';
    tvBadge.style.cssText = 'position:absolute; top:14px; left:18px; z-index:20; pointer-events:none; font-family:monospace; font-size:11px; padding:3px 8px; border-radius:4px; background:rgba(0,0,0,0.75); border:1px solid #00eeff; color:#00eeff; display:none; letter-spacing:1px;';
    vp.appendChild(tvBadge);
  }
  let fsExitHint = document.getElementById('fsExitHint');
  if (vp && !fsExitHint) {
    fsExitHint = document.createElement('div');
    fsExitHint.id = 'fsExitHint';
    fsExitHint.style.cssText = 'position:absolute; top:14px; right:18px; z-index:20; pointer-events:none; font-family:monospace; font-size:11px; padding:3px 8px; border-radius:4px; background:rgba(0,0,0,0.65); border:1px solid rgba(255,255,255,0.25); color:rgba(255,255,255,0.75); display:none;';
    fsExitHint.textContent = 'F: \u0412\u0438\u0445\u0456\u0434 \u0437 \u0435\u043a\u0440\u0430\u043d\u0443 \u00b7 \u041b\u041a\u041c: \u041f\u0430\u043d \u00b7 \u041f\u041a\u041c: 3D \u00b7 R: \u0421\u043a\u0438\u043d\u0443\u0442\u0438';
    vp.appendChild(fsExitHint);
  }
  const camResetBtn = document.getElementById('camResetBtn');
  if (camResetBtn && camResetBtn.parentElement) {
    if (!document.getElementById('instantReplayBtn')) {
      const b1 = document.createElement('button'); b1.className = 'mini-btn'; b1.id = 'instantReplayBtn'; b1.textContent = '\u041f\u043e\u0432\u0442\u043e\u0440';
      camResetBtn.parentElement.appendChild(b1);
    }
    if (!document.getElementById('aiCamBtn')) {
      const b2 = document.createElement('button'); b2.className = 'mini-btn'; b2.id = 'aiCamBtn'; b2.textContent = 'CAM: OFF'; b2.title = 'AI-Operator & Director (C)';
      camResetBtn.parentElement.appendChild(b2);
    }
    if (!document.getElementById('arenaFsBtn')) {
      const b3 = document.createElement('button'); b3.className = 'mini-btn'; b3.id = 'arenaFsBtn'; b3.textContent = '\u26f6 \u0410\u0440\u0435\u043d\u0430 (F)'; b3.title = '\u041f\u043e\u0432\u043d\u043e\u0435\u043a\u0440\u0430\u043d\u043d\u0438\u0439 \u0440\u0435\u0436\u0438\u043c \u0442\u0456\u043b\u044c\u043a\u0438 \u0430\u0440\u0435\u043d\u0430 (F)';
      camResetBtn.parentElement.appendChild(b3);
    }
  }
  function toggleArenaOnly(forceState) {
    arenaOnly = (typeof forceState === 'boolean') ? forceState : !arenaOnly;
    const hideIds = new Array('topbar', 'controls', 'scoreboard', 'tuning-panel');
    for (let i = 0; i < hideIds.length; i++) {
      const el = document.getElementById(hideIds.at(i));
      if (el) el.style.display = arenaOnly ? 'none' : '';
    }
    if (vp) {
      if (arenaOnly) {
        vp.style.position = 'fixed'; vp.style.inset = '0'; vp.style.width = '100vw'; vp.style.height = '100vh';
        vp.style.display = 'flex'; vp.style.alignItems = 'center'; vp.style.justifyContent = 'center'; vp.style.background = '#000'; vp.style.zIndex = '50';
      } else {
        vp.style.position = 'relative'; vp.style.inset = ''; vp.style.width = ''; vp.style.height = '';
        vp.style.display = ''; vp.style.alignItems = ''; vp.style.justifyContent = ''; vp.style.background = ''; vp.style.zIndex = '';
      }
    }
    if (fsExitHint) fsExitHint.style.display = arenaOnly ? 'block' : 'none';
    try {
      if (arenaOnly && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function() {});
      else if (!arenaOnly && document.fullscreenElement) document.exitFullscreen().catch(function() {});
    } catch (e) {}
  }
  document.addEventListener('fullscreenchange', function() {
    if (!document.fullscreenElement && arenaOnly) toggleArenaOnly(false);
  });
  const arenaBtn = document.getElementById('arenaFsBtn');
  if (arenaBtn) arenaBtn.onclick = function() { toggleArenaOnly(); };
  if (replayBar && !document.getElementById('replayScrubber')) {
    const sw = document.createElement('div'); sw.style.cssText = 'width:100%; display:flex; align-items:center; gap:8px; margin-bottom:4px;';
    const lbl1 = document.createElement('span'); lbl1.style.cssText = 'font-size:11px; color:#ffee00;'; lbl1.textContent = 'Timeline:';
    const inp1 = document.createElement('input'); inp1.type = 'range'; inp1.id = 'replayScrubber'; inp1.min = '0'; inp1.max = '100'; inp1.value = '0'; inp1.style.cssText = 'flex:1; width:auto; cursor:pointer;';
    const lbl2 = document.createElement('span'); lbl2.id = 'replayTimeLabel'; lbl2.style.cssText = 'font-size:11px; min-width:80px; text-align:right;'; lbl2.textContent = '0s / 0s';
    sw.appendChild(lbl1); sw.appendChild(inp1); sw.appendChild(lbl2);
    replayBar.insertBefore(sw, replayBar.firstChild);
  }
  function updateAiCamBtn() {
    const btn = document.getElementById('aiCamBtn'); if (!btn) return;
    const lbl = { off: 'CAM: \u0420\u0423\u0427\u041d\u0410', tv: 'AI \u0420\u0415\u0416\u0418\u0421\u0415\u0420: \u0415\u0424\u0406\u0420', ball: 'AI CAM: \u0417\u0410 \u041c\'\u042f\u0427\u0415\u041c', orbit: 'AI CAM: \u0414\u0420\u041e\u041d 360\u00b0' };
    btn.textContent = lbl[dirState.mode] || 'AI CAM';
    btn.style.background = dirState.mode === 'off' ? '' : '#ffee00';
    btn.style.color = dirState.mode === 'off' ? '' : '#000';
    btn.style.fontWeight = dirState.mode === 'off' ? '' : 'bold';
    if (tvBadge) tvBadge.style.display = (dirState.mode === 'off' || gameState === 'MENU') ? 'none' : 'block';
  }
  function cycleAiCamMode() {
    const modes = new Array('off', 'tv', 'ball', 'orbit');
    dirState.mode = modes.at((modes.indexOf(dirState.mode) + 1) % modes.length);
    dirState.timer = 0; cam.manualUntil = 0; updateAiCamBtn();
    if (dirState.mode === 'ball') {
      cam.targetRotZ = Math.round(cam.rotZ / 360) * 360;
    } else if (dirState.mode !== 'off' && cam.targetRotX < 25) {
      cam.targetRotX = 46; cam.targetZoom = 0.88;
    }
  }
  function setCam(rx, rz, z, stopAi, resetPan) {
    if (stopAi && dirState.mode !== 'off') { dirState.mode = 'off'; updateAiCamBtn(); }
    cam.targetRotX = rx;
    cam.targetRotZ = (rz === 0) ? (Math.round(cam.rotZ / 360) * 360) : rz;
    cam.targetZoom = z;
    if (resetPan) { cam.targetPanX = 0; cam.targetPanY = 0; }
  }
  // Нова логіка трекінгу м'яча: без обертання арени, фокус на половині при малій швидкості та мінімальний акцент при великій
  function applySmartBallFocus(bx, by, speed, baseTurn) {
    // Швидкість 5 -> focusWeight = 1.0 (повний фокус на половину); Швидкість >= 9 -> focusWeight = 0.12 (мінімальний акцент)
    const focusWeight = Math.max(0.12, Math.min(1.0, 1.0 - (speed - 5.0) / 4.2));
    // М'який S-подібний акцент на ліву (-1) або праву (+1) половину столу
    const halfBias = Math.tanh(bx * 2.2);
    cam.targetRotZ = baseTurn; // Арена не обертається!
    cam.targetPanX = -halfBias * 145 * focusWeight;
    cam.targetPanY = -by * 45 * focusWeight;
    cam.targetZoom = 0.90 + 0.28 * focusWeight;
    cam.targetRotX = 34 + 14 * focusWeight;
    return focusWeight;
  }
  function stepAiDirector() {
    if (dirState.mode === 'off' || gameState === 'MENU') { if (tvBadge) tvBadge.style.display = 'none'; return; }
    if (tvBadge) tvBadge.style.display = 'block';
    const isManualPause = cam.dragMode !== null || performance.now() < cam.manualUntil;
    const tag = gameState === 'REPLAY' ? 'REPLAY' : 'LIVE';
    if (isManualPause) {
      if (tvBadge) { tvBadge.style.borderColor = '#ffee00'; tvBadge.style.color = '#ffee00'; tvBadge.textContent = '\u25cf ' + tag + ' | \u0420\u0423\u0427\u041d\u0418\u0419 \u041a\u041e\u041d\u0422\u0420\u041e\u041b\u042c'; }
      return;
    }
    let fb = null, maxS = 5;
    let foundBall = false;
    for (let i = 0; i < balls.length; i++) {
      const b = balls.at(i); if (!b) continue;
      const s = (typeof b.vx === 'number') ? Math.hypot(b.vx, b.vy) * (b.speedMod || 1) : 5.5;
      if (!foundBall || s >= maxS) { maxS = s; fb = b; foundBall = true; }
    }
    const rawBx = fb ? ((fb.x / WIDTH) - 0.5) * 2 : 0;
    const rawBy = fb ? ((fb.y / HEIGHT) - 0.5) * 2 : 0;
    cam.smoothBallX += (rawBx - cam.smoothBallX) * 0.09;
    cam.smoothBallY += (rawBy - cam.smoothBallY) * 0.09;
    cam.smoothSpeed += (maxS - cam.smoothSpeed) * 0.08;
    const bx = cam.smoothBallX, by = cam.smoothBallY, spd = cam.smoothSpeed;
    const mp = (match.setScore.p1 >= 6 || match.setScore.p2 >= 6);
    const multi = balls.length > 1;
    const fast = spd > 8.2;
    const bt = Math.round(cam.rotZ / 360) * 360;
    let shotLabel = '';
    if (dirState.mode === 'orbit') {
      cam.targetPanX = 0; cam.targetPanY = 0;
      cam.targetRotX = 48 + Math.sin(performance.now() * 0.0007) * 9;
      cam.targetRotZ += 0.28 * dirState.orbitDir;
      cam.targetZoom = 0.88;
      shotLabel = '\u0414\u0420\u041e\u041d 360\u00b0';
    } else if (dirState.mode === 'ball') {
      const fw = applySmartBallFocus(bx, by, spd, bt);
      const sideTxt = bx < -0.15 ? 'P1' : (bx > 0.15 ? 'P2' : '\u0426\u0415\u041d\u0422\u0420');
      shotLabel = fw > 0.55 ? ('\u0424\u041e\u041a\u0423\u0421: ' + sideTxt) : '\u0428\u0412\u0418\u0414\u041a\u0418\u0419 \u041e\u0413\u041b\u042f\u0414';
    } else {
      dirState.timer--;
      if (dirState.timer <= 0) {
        if (mp) { dirState.shot = 'drama'; dirState.timer = 240; }
        else if (multi || fast) { dirState.shot = 'action'; dirState.timer = 180; }
        else {
          const pool = new Array('follow', 'orbit', 'wide', 'corner');
          dirState.shot = pool.at(Math.floor(Math.random() * pool.length));
          dirState.orbitDir = Math.random() < 0.5 ? 1 : -1;
          dirState.timer = 240 + Math.floor(Math.random() * 180);
        }
      }
      if (dirState.shot === 'drama') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 63; cam.targetRotZ = bt + Math.sin(performance.now() * 0.001) * 20; cam.targetZoom = 0.95; shotLabel = '\u041c\u0410\u0422\u0427-\u041f\u041e\u0419\u041d\u0422'; }
      else if (dirState.shot === 'action') { applySmartBallFocus(bx, by, spd, bt); shotLabel = '\u0428\u0412\u0418\u0414\u041a\u0418\u0419 \u041f\u041b\u0410\u041d'; }
      else if (dirState.shot === 'orbit') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 46; cam.targetRotZ += 0.22 * dirState.orbitDir; cam.targetZoom = 0.87; shotLabel = '\u041e\u0411\u041b\u0406\u0422 \u0410\u0420\u0415\u041d\u0418'; }
      else if (dirState.shot === 'corner') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 54; cam.targetRotZ = bt + (dirState.orbitDir * 24) - bx * 10; cam.targetZoom = 0.90; shotLabel = '\u041a\u0423\u0422\u041e\u0412\u0410 \u041a\u0410\u041c\u0415\u0420\u0410'; }
      else if (dirState.shot === 'wide') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 32; cam.targetRotZ = bt; cam.targetZoom = 0.93; shotLabel = '\u0417\u0410\u0413\u0410\u041b\u042c\u041d\u0418\u0419 \u041f\u041b\u0410\u041d'; }
      else { applySmartBallFocus(bx, by, spd, bt); shotLabel = '\u0422\u0412-\u0422\u0420\u0415\u041a\u0406\u041d\u0413'; }
    }
    if (tvBadge) { tvBadge.style.borderColor = '#ff4455'; tvBadge.style.color = '#ffffff'; tvBadge.textContent = '\u25cf ' + tag + ' | ' + shotLabel; }
  }
  window.updateCamera3D = function() {
    if (!rig) return; stepAiDirector();
    const sm = dirState.mode === 'off' ? 0.16 : 0.07;
    cam.rotX += (cam.targetRotX - cam.rotX) * sm;
    cam.rotZ += (cam.targetRotZ - cam.rotZ) * sm;
    cam.panX += (cam.targetPanX - cam.panX) * 0.12;
    cam.panY += (cam.targetPanY - cam.panY) * 0.12;
    cam.zoom += (cam.targetZoom - cam.zoom) * sm;
    rig.style.transform = 'translate(' + cam.panX.toFixed(1) + 'px, ' + cam.panY.toFixed(1) + 'px) scale(' + cam.zoom.toFixed(4) + ') rotateX(' + cam.rotX.toFixed(2) + 'deg) rotateZ(' + cam.rotZ.toFixed(2) + 'deg)';
  };
  if (vp) {
    vp.addEventListener('wheel', function(e) { e.preventDefault(); cam.manualUntil = performance.now() + 3500; const d = Math.sign(e.deltaY); if (e.shiftKey) cam.targetZoom = Math.max(0.45, Math.min(1.8, cam.targetZoom - d * 0.08)); else { cam.targetRotX = Math.max(0, Math.min(75, cam.targetRotX + d * 5)); cam.targetZoom = 1 - (cam.targetRotX / 75) * 0.16; } }, { passive: false });
    vp.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    vp.addEventListener('mousedown', function(e) {
      if (e.button === 0 && !e.ctrlKey) { cam.dragMode = 'pan'; cam.lx = e.clientX; cam.ly = e.clientY; vp.style.cursor = 'grabbing'; cam.manualUntil = performance.now() + 3500; }
      else if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { cam.dragMode = 'rot'; cam.lx = e.clientX; cam.ly = e.clientY; cam.manualUntil = performance.now() + 4000; }
    });
  }
  window.addEventListener('mousemove', function(e) {
    if (!cam.dragMode) return;
    const dx = e.clientX - cam.lx, dy = e.clientY - cam.ly;
    cam.lx = e.clientX; cam.ly = e.clientY;
    if (cam.dragMode === 'pan') {
      cam.manualUntil = performance.now() + 3500;
      cam.targetPanX = Math.max(-600, Math.min(600, cam.targetPanX + dx));
      cam.targetPanY = Math.max(-450, Math.min(450, cam.targetPanY + dy));
    } else if (cam.dragMode === 'rot') {
      cam.manualUntil = performance.now() + 4000;
      cam.targetRotZ += dx * 0.45;
      cam.targetRotX = Math.max(0, Math.min(78, cam.targetRotX - dy * 0.4));
    }
  });
  window.addEventListener('mouseup', function() { cam.dragMode = null; if (vp) vp.style.cursor = 'grab'; });
  document.getElementById('cam2dBtn').onclick = function() { setCam(0, 0, 1, true, true); };
  document.getElementById('cam3dBtn').onclick = function() { setCam(48, 0, 0.88, true, true); };
  document.getElementById('camResetBtn').onclick = function() { setCam(0, 0, 1, true, true); };
  const aiCamBtnEl = document.getElementById('aiCamBtn'); if (aiCamBtnEl) aiCamBtnEl.onclick = cycleAiCamMode; updateAiCamBtn();
  document.addEventListener('keydown', function(e) {
    if (gameState === 'MENU') return;
    if (e.code === 'KeyR') setCam(0, 0, 1, true, true);
    if (e.code === 'KeyC') cycleAiCamMode();
    if (e.code === 'KeyF') { e.preventDefault(); toggleArenaOnly(); }
  });
  const ai1P = document.getElementById('ai1Preset'), ai1S = document.getElementById('ai1Slider'), ai1V = document.getElementById('ai1Value');
  const mAi1P = document.getElementById('menuAi1Preset'), mAi1S = document.getElementById('menuAi1Slider'), mAi1V = document.getElementById('menuAi1Value');
  function syncBot1() { ai1P.value = mAi1P.value = settings.ai1Preset || 'aggressor'; ai1S.value = mAi1S.value = settings.ai1Level || 5; ai1V.textContent = mAi1V.textContent = settings.ai1Level || 5; const is0p = settings.mode === '0p'; document.getElementById('menuAI1Controls').style.display = is0p ? 'flex' : 'none'; document.getElementById('p1AiTopGroup').style.display = is0p ? 'flex' : 'none'; if (typeof updateModeUI === 'function') updateModeUI(); }
  ai1P.onchange = function() { settings.ai1Preset = ai1P.value; syncBot1(); saveSettings(); };
  ai1S.oninput = function() { settings.ai1Level = +ai1S.value; syncBot1(); saveSettings(); };
  mAi1P.onchange = function() { settings.ai1Preset = mAi1P.value; syncBot1(); saveSettings(); };
  mAi1S.oninput = function() { settings.ai1Level = +mAi1S.value; syncBot1(); saveSettings(); };
  document.querySelectorAll('.mode-btn').forEach(function(b) { b.addEventListener('click', syncBot1); }); syncBot1();
  function predictBallY(b, tx) { const vx = b.vx * (b.speedMod || 1), vy = b.vy * (b.speedMod || 1); if (Math.abs(vx) < 0.05) return b.y; const t = (tx - b.x) / vx; if (t <= 0) return b.y; const minY = BALL_SIZE / 2, maxY = HEIGHT - BALL_SIZE / 2, span = maxY - minY, per = span * 2; let ry = (((b.y - minY) + vy * t) % per + per) % per; if (ry > span) ry = per - ry; return minY + ry; }
  function boostBotAI(side, pName, level) { const p = paddles[side], pr = AI_PRESETS[pName || 'defender'], lvl = (level || 5) / 10, left = side === 'p1'; let tgt = null, minT = Infinity; for (let i = 0; i < balls.length; i++) { const b = balls.at(i); if (!b) continue; if (left ? b.vx < 0 : b.vx > 0) { const t = Math.abs((left ? p.x + PADDLE_WIDTH : p.x) - b.x) / (Math.abs(b.vx) || 1); if (t < minT) { minT = t; tgt = b; } } } let aimY = HEIGHT / 2; if (tgt) { const hx = left ? p.x + PADDLE_WIDTH : p.x, pred = predictBallY(tgt, hx), w = Math.max(0, (lvl - 0.3) / 0.7); aimY = tgt.y * (1 - w) + pred * w; if (lvl >= 0.7 && Math.abs(tgt.x - hx) < 140) aimY += (pName === 'aggressor' ? 0.34 : 0.22) * p.h * (aimY > HEIGHT / 2 ? -1 : 1); } const diff = aimY - (p.y + p.h / 2), dz = Math.max(2, (1 - lvl) * 18), maxS = 2.8 + Math.pow(lvl, 1.35) * 6.6, acc = 0.28 + Math.pow(lvl, 1.2) * 0.62; if (Math.abs(diff) > dz) p.vy += Math.sign(diff) * acc; else p.vy *= 0.75; p.vy *= FRICTION; p.vy = Math.max(-maxS, Math.min(maxS, p.vy)); p.y = Math.max(0, Math.min(HEIGHT - p.h, p.y + p.vy)); if (p.ammo > 0 && p.laserCooldown <= 0) { botShootTimers[side]--; if (botShootTimers[side] <= 0) { if (Math.random() < pr.shootChance * (0.4 + lvl * 0.6)) fireLaser(side); botShootTimers[side] = Math.max(25, 90 - lvl * 55 + Math.random() * 40); } } }
  const rec = { frames: new Array(), idx: 0, spd: 1, acc: 0, isRec: false, mr: null, chunks: new Array() };
  window.runBot1AndRecord = function() { if (match.mode === '0p') { boostBotAI('p1', settings.ai1Preset, settings.ai1Level); boostBotAI('p2', settings.aiPreset, settings.aiLevel); } else if (match.mode === '1p') { boostBotAI('p2', settings.aiPreset, settings.aiLevel); } if (rec.frames.length < 18000) { rec.frames.push({ p1y: Math.round(paddles.p1.y), p1h: Math.round(paddles.p1.h), p2y: Math.round(paddles.p2.y), p2h: Math.round(paddles.p2.h), b: balls.map(function(b) { return { x: Math.round(b.x), y: Math.round(b.y), s: +(Math.hypot(b.vx || 0, b.vy || 0) * (b.speedMod || 1)).toFixed(1) }; }), l: lasers.map(function(l) { return { x: Math.round(l.x), y: Math.round(l.y), m: l.mode }; }), sc: match.setScore.p1 + ' : ' + match.setScore.p2, st: 'REPLAY \u00b7 Set ' + match.setNumber + '/3 \u00b7 ' + match.p1Sets + '-' + match.p2Sets }); } };
  function startReplayMode() { if (!rec.frames.length) return; rec.idx = 0; rec.spd = 1; rec.acc = 0; gameState = 'REPLAY'; replayBar.classList.add('visible'); const sb = document.getElementById('replaySpeedBtn'); sb.style.display = 'inline-block'; sb.textContent = '1x'; const sc = document.getElementById('replayScrubber'); if (sc) { sc.max = Math.max(1, rec.frames.length - 1); sc.value = 0; } if (dirState.mode === 'off' && cam.targetRotX === 0) { dirState.mode = 'tv'; updateAiCamBtn(); } }
  window.onMatchStarted = function() { replayBar.classList.remove('visible'); rec.frames = new Array(); if (match.mode === '0p' && dirState.mode === 'off') { dirState.mode = 'tv'; updateAiCamBtn(); } };
  window.onMatchFinished = function() { replayBar.classList.add('visible'); document.getElementById('replaySpeedBtn').style.display = 'none'; };
  function renderFrameAt(idx) { const f = rec.frames.at(idx); if (!f) return; paddles.p1.y = f.p1y; paddles.p1.h = f.p1h; paddles.p2.y = f.p2y; paddles.p2.h = f.p2h; balls = f.b.map(function(pt) { return { x: pt.x, y: pt.y, vx: pt.s || 5.5, vy: 0, speedMod: 1, trail: new Array() }; }); lasers = f.l.map(function(lz) { return { x: lz.x, y: lz.y, mode: lz.m }; }); scoreEl.textContent = f.sc; const c = Math.floor(idx / 60), t = Math.floor(rec.frames.length / 60); statusEl.textContent = f.st + ' [' + c + 's / ' + t + 's]'; const sc = document.getElementById('replayScrubber'), lb = document.getElementById('replayTimeLabel'); if (sc) sc.value = idx; if (lb) lb.textContent = c + 's / ' + t + 's'; }
  window.stepReplay = function() { if (!rec.frames.length) return; if (rec.spd > 0) { rec.acc += rec.spd; let g = 0; while (rec.acc >= 1 && g < 4) { rec.idx = (rec.idx + 1) % rec.frames.length; rec.acc -= 1; g++; } } renderFrameAt(rec.idx); };
  const ib = document.getElementById('instantReplayBtn'); if (ib) ib.onclick = startReplayMode; document.getElementById('watchReplayBtn').onclick = startReplayMode;
  const se = document.getElementById('replayScrubber'); if (se) se.oninput = function() { rec.spd = 0; document.getElementById('replaySpeedBtn').textContent = 'PAUSE'; rec.idx = +se.value; renderFrameAt(rec.idx); };
  document.getElementById('replaySpeedBtn').onclick = function(e) { const seq = new Array(1, 2, 0.5, 0); rec.spd = seq.at((seq.indexOf(rec.spd) + 1) % seq.length); e.target.textContent = rec.spd === 0 ? 'PAUSE' : (rec.spd + 'x'); };
  const dvb = document.getElementById('downloadVideoBtn'); dvb.textContent = 'REC (.webm)'; dvb.onclick = function() { if (gameState !== 'REPLAY') startReplayMode(); if (rec.isRec) { if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); rec.isRec = false; dvb.textContent = 'REC (.webm)'; return; } try { rec.chunks = new Array(); const st = canvas.captureStream(30); rec.mr = new MediaRecorder(st, { mimeType: 'video/webm' }); rec.mr.ondataavailable = function(e) { if (e.data && e.data.size > 0) rec.chunks.push(e.data); }; rec.mr.onstop = function() { const url = URL.createObjectURL(new Blob(rec.chunks, { type: 'video/webm' })); const a = document.createElement('a'); a.href = url; a.download = 'retro_tennis_' + Date.now() + '.webm'; a.click(); }; rec.mr.start(); rec.isRec = true; dvb.textContent = 'STOP & SAVE'; } catch (e) {} };
  document.getElementById('downloadJsonBtn').onclick = function() { if (!rec.frames.length) return; const url = URL.createObjectURL(new Blob([JSON.stringify({ frames: rec.frames })], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'retro_tennis_3d_' + Date.now() + '.json'; a.click(); };
  document.getElementById('loadReplayFile').onchange = function(e) { const f = e.target.files.item(0); if (!f) return; const r = new FileReader(); r.onload = function() { const d = JSON.parse(r.result); if (d.frames && d.frames.length) { rec.frames = d.frames; menuEl.classList.add('hidden'); startReplayMode(); } }; r.readAsText(f); };
  document.getElementById('toMenuBtn').onclick = function() { if (arenaOnly) toggleArenaOnly(false); if (rec.isRec && rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); rec.isRec = false; replayBar.classList.remove('visible'); backToMenu(); };
})();
