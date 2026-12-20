'use strict';
(function() {
  if (location.search.indexOf('safe=1') !== -1) return;

  // 1. Покращуємо пресети ШІ, щоб на 8-10 рівнях боти грали як кіберспортсмени
  if (typeof AI_PRESETS !== 'undefined') {
    AI_PRESETS.defender  = { deadZone: 14, aiAccel: 0.35, aiMaxSpeed: 3.2, shootChance: 0.25, jitter: 0 };
    AI_PRESETS.aggressor = { deadZone: 6,  aiAccel: 0.45, aiMaxSpeed: 3.8, shootChance: 0.75, jitter: 0 };
    AI_PRESETS.chaos     = { deadZone: 10, aiAccel: 0.40, aiMaxSpeed: 3.5, shootChance: 0.50, jitter: 0.22 };
  }

  const cam = { rotX: 0, targetRotX: 0, rotZ: 0, targetRotZ: 0, zoom: 1, targetZoom: 1, drag: false, lx: 0, ly: 0 };
  const rig = document.getElementById('camera-rig');
  const vp = document.getElementById('viewport-3d');
  const replayBar = document.getElementById('replay-bar');
  let botShootTimers = { p1: 45, p2: 45 };

  // Кнопка миттєвого повтору у верхній панелі
  const camResetBtn = document.getElementById('camResetBtn');
  if (camResetBtn && camResetBtn.parentElement && !document.getElementById('instantReplayBtn')) {
    const instantRepBtn = document.createElement('button');
    instantRepBtn.className = 'mini-btn';
    instantRepBtn.id = 'instantReplayBtn';
    instantRepBtn.textContent = 'Повтор';
    instantRepBtn.title = 'Дивитись 3D-повтор прямо зараз';
    camResetBtn.parentElement.appendChild(instantRepBtn);
  }

  // Таймлайн-перемотування в панелі повтору
  if (replayBar && !document.getElementById('replayScrubber')) {
    const scrubWrap = document.createElement('div');
    scrubWrap.style.cssText = 'width:100%; display:flex; align-items:center; gap:8px; margin-bottom:4px;';
    scrubWrap.innerHTML = '<span style="font-size:11px; color:#ffee00;">Таймлайн:</span><input type="range" id="replayScrubber" min="0" max="100" value="0" style="flex:1; width:auto; cursor:pointer;"><span id="replayTimeLabel" style="font-size:11px; min-width:80px; text-align:right;">0с / 0с</span>';
    replayBar.insertBefore(scrubWrap, replayBar.firstChild);
  }

  function setCam(rx, rz, z) {
    cam.targetRotX = rx;
    // Плавне повернення до найближчого кратного 360 кута, щоб стіл не розкручувався назад через 5 обертів
    if (rz === 0) {
      const turns = Math.round(cam.rotZ / 360);
      cam.targetRotZ = turns * 360;
    } else {
      cam.targetRotZ = rz;
    }
    cam.targetZoom = z;
  }

  window.updateCamera3D = function() {
    if (!rig) return;
    cam.rotX += (cam.targetRotX - cam.rotX) * 0.15;
    cam.rotZ += (cam.targetRotZ - cam.rotZ) * 0.15;
    cam.zoom += (cam.targetZoom - cam.zoom) * 0.15;
    rig.style.transform = 'scale(' + cam.zoom.toFixed(4) + ') rotateX(' + cam.rotX.toFixed(2) + 'deg) rotateZ(' + cam.rotZ.toFixed(2) + 'deg)';
  };

  if (vp) {
    vp.addEventListener('wheel', function(e) {
      e.preventDefault();
      const d = Math.sign(e.deltaY);
      if (e.shiftKey) {
        cam.targetZoom = Math.max(0.5, Math.min(1.6, cam.targetZoom - d * 0.08));
      } else {
        cam.targetRotX = Math.max(0, Math.min(75, cam.targetRotX + d * 5));
        cam.targetZoom = 1 - (cam.targetRotX / 75) * 0.16;
      }
    }, { passive: false });
    vp.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    vp.addEventListener('mousedown', function(e) {
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
        cam.drag = true;
        cam.lx = e.clientX;
        cam.ly = e.clientY;
      }
    });
  }
  window.addEventListener('mousemove', function(e) {
    if (!cam.drag) return;
    // Нескінченне обертання на 360+ градусів без обмежувачів!
    cam.targetRotZ += (e.clientX - cam.lx) * 0.45;
    cam.targetRotX = Math.max(0, Math.min(78, cam.targetRotX - (e.clientY - cam.ly) * 0.4));
    cam.lx = e.clientX;
    cam.ly = e.clientY;
  });
  window.addEventListener('mouseup', function() { cam.drag = false; });

  document.getElementById('cam2dBtn').onclick = function() { setCam(0, 0, 1); };
  document.getElementById('cam3dBtn').onclick = function() { setCam(48, 0, 0.88); };
  document.getElementById('camResetBtn').onclick = function() { setCam(0, 0, 1); };
  document.addEventListener('keydown', function(e) { if (e.code === 'KeyR' && gameState !== 'MENU') setCam(0, 0, 1); });

  // Контролі Бота P1
  const ai1P = document.getElementById('ai1Preset'), ai1S = document.getElementById('ai1Slider'), ai1V = document.getElementById('ai1Value');
  const mAi1P = document.getElementById('menuAi1Preset'), mAi1S = document.getElementById('menuAi1Slider'), mAi1V = document.getElementById('menuAi1Value');
  function syncBot1() {
    ai1P.value = mAi1P.value = settings.ai1Preset || 'aggressor';
    ai1S.value = mAi1S.value = settings.ai1Level || 5;
    ai1V.textContent = mAi1V.textContent = settings.ai1Level || 5;
    const is0p = settings.mode === '0p';
    document.getElementById('menuAI1Controls').style.display = is0p ? 'flex' : 'none';
    document.getElementById('p1AiTopGroup').style.display = is0p ? 'flex' : 'none';
    if (typeof updateModeUI === 'function') updateModeUI();
  }
  ai1P.onchange = function() { settings.ai1Preset = ai1P.value; syncBot1(); saveSettings(); };
  ai1S.oninput = function() { settings.ai1Level = +ai1S.value; syncBot1(); saveSettings(); };
  mAi1P.onchange = function() { settings.ai1Preset = mAi1P.value; syncBot1(); saveSettings(); };
  mAi1S.oninput = function() { settings.ai1Level = +mAi1S.value; syncBot1(); saveSettings(); };
  document.querySelectorAll('.mode-btn').forEach(function(b) { b.addEventListener('click', syncBot1); });
  syncBot1();

  // Прогнозування траєкторії м'яча з урахуванням відскоків від стін
  function predictBallY(b, targetX) {
    const vx = b.vx * (b.speedMod || 1);
    const vy = b.vy * (b.speedMod || 1);
    if (Math.abs(vx) < 0.05) return b.y;
    const time = (targetX - b.x) / vx;
    if (time <= 0) return b.y;

    const minY = BALL_SIZE / 2;
    const maxY = HEIGHT - BALL_SIZE / 2;
    const span = maxY - minY;
    let rawY = (b.y - minY) + vy * time;
    const period = span * 2;
    rawY = ((rawY % period) + period) % period;
    if (rawY > span) rawY = period - rawY;
    return minY + rawY;
  }

  // Професійний ШІ-бустер для обох ботів (особливо відчутно на рівнях 6–10)
  function boostBotAI(side, presetName, level) {
    const p = paddles[side];
    const preset = AI_PRESETS[presetName || 'defender'];
    const lvl = (level || 5) / 10;
    const isLeft = side === 'p1';

    let target = null;
    let minTime = Infinity;
    for (let i = 0; i < balls.length; i++) {
      const b = balls.at(i);
      if (!b) continue;
      const incoming = isLeft ? (b.vx < 0) : (b.vx > 0);
      if (incoming) {
        const dist = Math.abs((isLeft ? p.x + PADDLE_WIDTH : p.x) - b.x);
        const t = dist / (Math.abs(b.vx) || 1);
        if (t < minTime) { minTime = t; target = b; }
      }
    }

    let aimY = HEIGHT / 2;
    if (target) {
      const hitX = isLeft ? (p.x + PADDLE_WIDTH) : p.x;
      // На високих рівнях бот прораховує точний відскок, на низьких — дивиться лише на поточний Y
      const predicted = predictBallY(target, hitX);
      const predictWeight = Math.max(0, (lvl - 0.3) / 0.7);
      aimY = target.y * (1 - predictWeight) + predicted * predictWeight;

      // Агресор та високі рівні навмисно б'ють краєм ракетки, щоб закрутити м'яч!
      if (lvl >= 0.7 && Math.abs(target.x - hitX) < 140) {
        const edgeShift = (presetName === 'aggressor' ? 0.34 : 0.22) * p.h * (aimY > HEIGHT / 2 ? -1 : 1);
        aimY += edgeShift;
      }
    } else if (lvl >= 0.6) {
      // Повернення в тактичну позицію центру коли м'яч летить від бота
      aimY = HEIGHT / 2;
    }

    const center = p.y + p.h / 2;
    const diff = aimY - center;
    const deadZone = Math.max(2, (1 - lvl) * 18);

    // Реальна швидкість та прискорення, що масштабуються до MAX_SPEED (9.0) на 10-му рівні
    const proMaxSpeed = 2.8 + Math.pow(lvl, 1.35) * 6.6; // на 10 lvl = 9.4!
    const proAccel = 0.28 + Math.pow(lvl, 1.2) * 0.62;    // на 10 lvl = 0.90!

    if (Math.abs(diff) > deadZone) {
      p.vy += Math.sign(diff) * proAccel;
    } else {
      p.vy *= 0.75; // чітка фіксація в точці удару без проскакування
    }

    p.vy *= FRICTION;
    p.vy = Math.max(-proMaxSpeed, Math.min(proMaxSpeed, p.vy));
    p.y = Math.max(0, Math.min(HEIGHT - p.h, p.y + p.vy));

    // Розумна стрільба лазером
    if (p.ammo > 0 && p.laserCooldown <= 0) {
      botShootTimers[side]--;
      if (botShootTimers[side] <= 0) {
        if (Math.random() < preset.shootChance * (0.4 + lvl * 0.6)) fireLaser(side);
        botShootTimers[side] = Math.max(25, 90 - lvl * 55 + Math.random() * 40);
      }
    }
  }

  // Запис кадрів + Експорт
  const rec = { frames: new Array(), idx: 0, spd: 1, acc: 0, isRecordingVideo: false, mr: null, chunks: new Array() };

  window.runBot1AndRecord = function() {
    if (match.mode === '0p') {
      boostBotAI('p1', settings.ai1Preset, settings.ai1Level);
      boostBotAI('p2', settings.aiPreset, settings.aiLevel);
    } else if (match.mode === '1p') {
      boostBotAI('p2', settings.aiPreset, settings.aiLevel);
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
if (!rec.frames.length) {
alert('Немає записаних кадрів. Зіграйте хоча б кілька секунд!');
return;
}
rec.idx = 0;
rec.spd = 1;
rec.acc = 0;
gameState = 'REPLAY';
replayBar.classList.add('visible');
const spdBtn = document.getElementById('replaySpeedBtn');
spdBtn.style.display = 'inline-block';
spdBtn.textContent = 'Швидкість: 1x';
const scrub = document.getElementById('replayScrubber');
if (scrub) {
scrub.max = Math.max(1, rec.frames.length - 1);
scrub.value = 0;
}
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
rec.spd = 0;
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
const dlVidBtn = document.getElementById('downloadVideoBtn');
dlVidBtn.textContent = '🔴 Записати відео (.webm)';
dlVidBtn.onclick = function() {
if (gameState !== 'REPLAY') startReplayMode();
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
const a = document.createElement('a');
a.href = url;
a.download = 'retro_tennis_3d_' + Date.now() + '.json';
a.click();
};
document.getElementById('loadReplayFile').onchange = function(e) {
const file = e.target.files.item(0);
if (!file) return;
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