'use strict';
(function() {
  if (location.search.indexOf('safe=1') !== -1) return;

  const cam = { rotX: 0, targetRotX: 0, rotZ: 0, targetRotZ: 0, zoom: 1, targetZoom: 1, drag: false, lx: 0, ly: 0 };
  const rig = document.getElementById('camera-rig');
  const vp = document.getElementById('viewport-3d');
  const replayBar = document.getElementById('replay-bar');
  let bot1ShootTimer = 60;

  // Додаємо кнопку миттєвого повтору у верхню панель керування
  const camResetBtn = document.getElementById('camResetBtn');
  if (camResetBtn && camResetBtn.parentElement) {
    const instantRepBtn = document.createElement('button');
    instantRepBtn.className = 'mini-btn';
    instantRepBtn.id = 'instantReplayBtn';
    instantRepBtn.textContent = 'Повтор';
    instantRepBtn.title = 'Дивитись 3D-повтор записаного відрізку прямо зараз';
    camResetBtn.parentElement.appendChild(instantRepBtn);
  }

  // Додаємо повзунок таймлайну в панель реплею
  if (replayBar) {
    const scrubWrap = document.createElement('div');
    scrubWrap.style.cssText = 'width:100%; display:flex; align-items:center; gap:8px; margin-bottom:4px;';
    scrubWrap.innerHTML = '<span style="font-size:11px; color:#ffee00;">Кадр:</span><input type="range" id="replayScrubber" min="0" max="100" value="0" style="flex:1; width:auto; cursor:pointer;"><span id="replayTimeLabel" style="font-size:11px; min-width:75px; text-align:right;">0с / 0с</span>';
    replayBar.insertBefore(scrubWrap, replayBar.firstChild);
  }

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

  // Запис кадрів + безпечний експорт відео за кліком
  const rec = { frames: new Array(), idx: 0, spd: 1, acc: 0, isRecordingVideo: false, mr: null, chunks: new Array() };

  window.runBot1AndRecord = function() {
    if (match.mode === '0p') {
      const p = paddles.p1;
      const preset = AI_PRESETS[settings.ai1Preset || 'aggressor'];
      const lvl = (settings.ai1Level || 5) / 10;
      let target = null;
      for (let i = 0; i < balls.length; i++) {
        const b = balls.at(i);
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

    if (rec.frames.length < 18000) {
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

  function startReplayMode() {
    if (!rec.frames.length) return alert('Немає записаних кадрів. Зіграйте хоча б кілька секунд!');
    rec.idx = 0;
    rec.spd = 1;
    rec.acc = 0;
    gameState = 'REPLAY';
    replayBar.classList.add('visible');
    const spdBtn = document.getElementById('replaySpeedBtn');
    spdBtn.style.display = 'inline-block';
    spdBtn.textContent = 'Швидкість: 1x';
    const scrub = document.getElementById('replayScrubber');
    if (scrub) { scrub.max = rec.frames.length - 1; scrub.value = 0; }
    if (cam.targetRotX === 0) setCam(42, 0, 0.88);
  }

  window.onMatchStarted = function() {
    replayBar.classList.remove('visible');
    rec.frames = new Array();
  };

  window.onMatchFinished = function() {
    replayBar.classList.add('visible');
    document.getElementById('replaySpeedBtn').style.display = 'none';
  };

  function renderFrameAt(idx) {
    const f = rec.frames.at(idx);
    if (!f) return;
    paddles.p1.y = f.p1y; paddles.p1.h = f.p1h;
    paddles.p2.y = f.p2y; paddles.p2.h = f.p2h;
    balls = f.b.map(function(pt) { return { x: pt.x, y: pt.y, trail: new Array() }; });
    lasers = f.l.map(function(lz) { return { x: lz.x, y: lz.y, mode: lz.m }; });
    scoreEl.textContent = f.sc;
    const secCur = Math.floor(idx / 60);
    const secTot = Math.floor(rec.frames.length / 60);
    statusEl.textContent = f.st + ' [' + secCur + 'с / ' + secTot + 'с]';
    const scrub = document.getElementById('replayScrubber');
    const lbl = document.getElementById('replayTimeLabel');
    if (scrub) scrub.value = idx;
    if (lbl) lbl.textContent = secCur + 'с / ' + secTot + 'с';
  }

  window.stepReplay = function() {
    if (!rec.frames.length) return;
    if (rec.spd > 0) {
      rec.acc += rec.spd;
      let guard = 0;
      while (rec.acc >= 1 && guard < 4) {
        rec.idx = (rec.idx + 1) % rec.frames.length;
        rec.acc -= 1;
        guard++;
      }
    }
    renderFrameAt(rec.idx);
  };

  const instBtn = document.getElementById('instantReplayBtn');
  if (instBtn) instBtn.onclick = startReplayMode;
  document.getElementById('watchReplayBtn').onclick = startReplayMode;

  const scrubEl = document.getElementById('replayScrubber');
  if (scrubEl) {
    scrubEl.oninput = function() {
      rec.spd = 0; // пауза при ручному перемотуванні
      document.getElementById('replaySpeedBtn').textContent = 'Пауза (▶)';
      rec.idx = +scrubEl.value;
      renderFrameAt(rec.idx);
    };
  }

  document.getElementById('replaySpeedBtn').onclick = function(e) {
    const seq = new Array(1, 2, 0.5, 0);
    const pos = seq.indexOf(rec.spd);
    rec.spd = seq.at((pos + 1) % seq.length);
    e.target.textContent = rec.spd === 0 ? 'Пауза (▶)' : ('Швидкість: ' + rec.spd + 'x');
  };

  // Запис відео .webm прямо під час перегляду повтору (за бажанням користувача)
  const dlVidBtn = document.getElementById('downloadVideoBtn');
  dlVidBtn.textContent = '🔴 Записати відео (.webm)';
  dlVidBtn.onclick = function() {
    if (gameState !== 'REPLAY') {
      startReplayMode();
    }
if (rec.isRecordingVideo) {
if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop();
rec.isRecordingVideo = false;
dlVidBtn.textContent = '🔴 Записати відео (.webm)';
return;
}
try {
rec.chunks = new Array();
const stream = canvas.captureStream(30);
rec.mr = new MediaRecorder(stream, { mimeType: 'video/webm' });
rec.mr.ondataavailable = function(e) { if (e.data && e.data.size > 0) rec.chunks.push(e.data); };
rec.mr.onstop = function() {
const url = URL.createObjectURL(new Blob(rec.chunks, { type: 'video/webm' }));
const a = document.createElement('a');
a.href = url;
a.download = 'retro_tennis_replay_' + Date.now() + '.webm';
a.click();
};
rec.mr.start();
rec.isRecordingVideo = true;
dlVidBtn.textContent = '⏹ Зупинити і зберегти (.webm)';
} catch (err) {
alert('Браузер заблокував запис canvas на локальному файлі. Використовуй збереження .json реплею.');
}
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
rec.frames = data.frames;
menuEl.classList.add('hidden');
startReplayMode();
}
};
r.readAsText(file);
};
document.getElementById('toMenuBtn').onclick = function() {
if (rec.isRecordingVideo && rec.mr && rec.mr.state !== 'inactive') rec.mr.stop();
rec.isRecordingVideo = false;
replayBar.classList.remove('visible');
backToMenu();
};
})();