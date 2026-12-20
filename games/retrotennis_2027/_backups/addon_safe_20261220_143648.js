'use strict';
(function() {
  const cam = { rotX: 0, targetRotX: 0, rotZ: 0, targetRotZ: 0, zoom: 1, targetZoom: 1, drag: false, lx: 0, ly: 0 };
  const rig = document.getElementById('camera-rig');
  const vp = document.getElementById('viewport-3d');
  const replayBar = document.getElementById('replay-bar');
  let bot1ShootTimer = 60;

  function setCam(rx, rz, z) { cam.targetRotX = rx; cam.targetRotZ = rz; cam.targetZoom = z; }
  window.updateCamera3D = function() {
    if (!rig) return;
    cam.rotX += (cam.targetRotX - cam.rotX) * 0.14;
    cam.rotZ += (cam.targetRotZ - cam.rotZ) * 0.14;
    cam.zoom += (cam.targetZoom - cam.zoom) * 0.14;
    rig.style.transform = 'scale(' + cam.zoom.toFixed(4) + ') rotateX(' + cam.rotX.toFixed(2) + 'deg) rotateZ(' + cam.rotZ.toFixed(2) + 'deg)';
  };

  if (vp) {
    vp.addEventListener('wheel', function(e) {
      e.preventDefault();
      const d = Math.sign(e.deltaY);
      if (e.shiftKey) cam.targetZoom = Math.max(0.55, Math.min(1.45, cam.targetZoom - d * 0.08));
      else {
        cam.targetRotX = Math.max(0, Math.min(68, cam.targetRotX + d * 5));
        cam.targetZoom = 1 - (cam.targetRotX / 68) * 0.16;
      }
    }, { passive: false });
    vp.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    vp.addEventListener('mousedown', function(e) {
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { cam.drag = true; cam.lx = e.clientX; cam.ly = e.clientY; }
    });
  }
  window.addEventListener('mousemove', function(e) {
    if (!cam.drag) return;
    cam.targetRotZ = Math.max(-85, Math.min(85, cam.targetRotZ + (e.clientX - cam.lx) * 0.35));
    cam.targetRotX = Math.max(0, Math.min(72, cam.targetRotX - (e.clientY - cam.ly) * 0.35));
    cam.lx = e.clientX; cam.ly = e.clientY;
  });
  window.addEventListener('mouseup', function() { cam.drag = false; });

  document.getElementById('cam2dBtn').onclick = function() { setCam(0, 0, 1); };
  document.getElementById('cam3dBtn').onclick = function() { setCam(46, 0, 0.88); };
  document.getElementById('camResetBtn').onclick = function() { setCam(0, 0, 1); };
  document.addEventListener('keydown', function(e) { if (e.code === 'KeyR' && gameState !== 'MENU') setCam(0, 0, 1); });

  // Контролі Бота P1
  const ai1P = document.getElementById('ai1Preset'), ai1S = document.getElementById('ai1Slider'), ai1V = document.getElementById('ai1Value');
  const mAi1P = document.getElementById('menuAi1Preset'), mAi1S = document.getElementById('menuAi1Slider'), mAi1V = document.getElementById('menuAi1Value');
  function syncBot1() {
    ai1P.value = mAi1P.value = settings.ai1Preset || 'aggressor';
    ai1S.value = mAi1S.value = settings.ai1Level || 5;
    ai1V.textContent = mAi1V.textContent = settings.ai1Level || 5;
    document.getElementById('menuAI1Controls').style.display = settings.mode === '0p' ? 'flex' : 'none';
    document.getElementById('p1AiTopGroup').style.display = settings.mode === '0p' ? 'flex' : 'none';
  }
  ai1P.onchange = function() { settings.ai1Preset = ai1P.value; syncBot1(); saveSettings(); };
  ai1S.oninput = function() { settings.ai1Level = +ai1S.value; syncBot1(); saveSettings(); };
  mAi1P.onchange = function() { settings.ai1Preset = mAi1P.value; syncBot1(); saveSettings(); };
  mAi1S.oninput = function() { settings.ai1Level = +mAi1S.value; syncBot1(); saveSettings(); };
  document.querySelectorAll('.mode-btn').forEach(function(b) { b.addEventListener('click', syncBot1); });
  syncBot1();

  // ШІ для Бота P1 + Запис матчу
  const rec = { frames: new Array(), mr: null, chunks: new Array(), url: null, idx: 0, spd: 1, acc: 0 };

  window.runBot1AndRecord = function() {
    if (match.mode === '0p') {
      const p = paddles.p1;
      const preset = AI_PRESETS[settings.ai1Preset || 'aggressor'];
      const lvl = (settings.ai1Level || 5) / 10;
      let target = null;
      for (let i = 0; i < balls.length; i++) {
        const b = balls.item ? balls.item(i) : balls.at(i);
        if (b && b.vx < 0 && (!target || b.x < target.x)) target = b;
      }
      const targetY = target ? target.y : HEIGHT / 2;
      const center = p.y + p.h / 2;
      let deadZone = preset.deadZone + (1 - lvl) * 15;
      if (preset.jitter) deadZone += (Math.random() - 0.5) * preset.jitter * 40;
      const accel = preset.aiAccel + lvl * 0.15;
      const maxV = preset.aiMaxSpeed + lvl * 1.0;
      if (center < targetY - deadZone) p.vy += accel;
      else if (center > targetY + deadZone) p.vy -= accel;
      p.vy *= FRICTION;
      p.vy = Math.max(-maxV, Math.min(maxV, p.vy));
      p.y = Math.max(0, Math.min(HEIGHT - p.h, p.y + p.vy));

      if (p.ammo > 0 && p.laserCooldown <= 0) {
        bot1ShootTimer--;
        if (bot1ShootTimer <= 0) {
          if (Math.random() < preset.shootChance * lvl) fireLaser('p1');
          bot1ShootTimer = 60 + Math.random() * 60;
        }
      }
    }

    if (rec.frames.length < 36000) {
      rec.frames.push({
        p1y: Math.round(paddles.p1.y), p1h: Math.round(paddles.p1.h),
        p2y: Math.round(paddles.p2.y), p2h: Math.round(paddles.p2.h),
        b: balls.map(function(b) { return { x: Math.round(b.x), y: Math.round(b.y) }; }),
        l: lasers.map(function(l) { return { x: Math.round(l.x), y: Math.round(l.y), m: l.mode }; }),
        sc: match.setScore.p1 + ' : ' + match.setScore.p2,
        st: 'РЕПЛЕЙ · Сет ' + match.setNumber + '/3 · Сети: ' + match.p1Sets + '–' + match.p2Sets
      });
    }
  };

  window.onMatchStarted = function() {
    replayBar.classList.remove('visible');
    rec.frames = new Array();
    rec.chunks = new Array();
    if (rec.url) { URL.revokeObjectURL(rec.url); rec.url = null; }
    try {
      const stream = canvas.captureStream(60);
      rec.mr = new MediaRecorder(stream, { mimeType: 'video/webm' });
      rec.mr.ondataavailable = function(e) { if (e.data && e.data.size > 0) rec.chunks.push(e.data); };
      rec.mr.onstop = function() { rec.url = URL.createObjectURL(new Blob(rec.chunks, { type: 'video/webm' })); };
      rec.mr.start(500);
    } catch (e) {}
  };

  window.onMatchFinished = function() {
    if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop();
    replayBar.classList.add('visible');
    document.getElementById('replaySpeedBtn').style.display = 'none';
  };

  window.stepReplay = function() {
    if (!rec.frames.length) return;
    rec.acc += rec.spd;
    let guard = 0;
    while (rec.acc >= 1 && guard < 10) {
      rec.idx = (rec.idx + 1) % rec.frames.length;
      rec.acc -= 1;
      guard++;
    }
    const f = rec.frames.at(rec.idx);
    if (!f) return;
    paddles.p1.y = f.p1y; paddles.p1.h = f.p1h;
    paddles.p2.y = f.p2y; paddles.p2.h = f.p2h;
    balls = f.b.map(function(pt) { return { x: pt.x, y: pt.y, trail: new Array() }; });
    lasers = f.l.map(function(lz) { return { x: lz.x, y: lz.y, mode: lz.m }; });
    scoreEl.textContent = f.sc;
    statusEl.textContent = f.st + ' [' + Math.floor(rec.idx / 60) + 'с / ' + Math.floor(rec.frames.length / 60) + 'с]';
  };

  document.getElementById('watchReplayBtn').onclick = function() {
    if (!rec.frames.length) return;
    rec.idx = 0; rec.spd = 1; rec.acc = 0; gameState = 'REPLAY';
    document.getElementById('replaySpeedBtn').style.display = 'inline-block';
    document.getElementById('replaySpeedBtn').textContent = 'Швидкість: 1x';
    if (cam.targetRotX === 0) setCam(42, 0, 0.88);
  };
  document.getElementById('replaySpeedBtn').onclick = function(e) {
    rec.spd = rec.spd === 1 ? 2 : (rec.spd === 2 ? 0.5 : 1);
    e.target.textContent = 'Швидкість: ' + rec.spd + 'x';
  };
  document.getElementById('downloadVideoBtn').onclick = function() {
    if (!rec.url) return alert('Відео ще формується.');
    const a = document.createElement('a'); a.href = rec.url; a.download = 'retro_tennis_' + Date.now() + '.webm'; a.click();
  };
  document.getElementById('downloadJsonBtn').onclick = function() {
    if (!rec.frames.length) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ frames: rec.frames })], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'retro_tennis_3d_' + Date.now() + '.json'; a.click();
  };
  document.getElementById('loadReplayFile').onchange = function(e) {
    const file = e.target.files.item(0); if (!file) return;
    const r = new FileReader();
    r.onload = function() {
      const data = JSON.parse(r.result);
      if (data.frames && data.frames.length) {
        rec.frames = data.frames; rec.idx = 0; rec.acc = 0; gameState = 'REPLAY';
        menuEl.classList.add('hidden'); replayBar.classList.add('visible');
        document.getElementById('replaySpeedBtn').style.display = 'inline-block';
        setCam(42, 0, 0.88);
      }
    };
    r.readAsText(file);
  };
  document.getElementById('toMenuBtn').onclick = function() {
    replayBar.classList.remove('visible');
    backToMenu();
  };
})();