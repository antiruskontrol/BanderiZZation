'use strict';
(function() {
  if (location.search.indexOf('safe=1') !== -1) return;
  if (typeof AI_PRESETS !== 'undefined') {
    AI_PRESETS.defender  = { deadZone: 14, aiAccel: 0.35, aiMaxSpeed: 3.2, shootChance: 0.25, jitter: 0 };
    AI_PRESETS.aggressor = { deadZone: 6,  aiAccel: 0.45, aiMaxSpeed: 3.8, shootChance: 0.75, jitter: 0 };
    AI_PRESETS.chaos     = { deadZone: 10, aiAccel: 0.40, aiMaxSpeed: 3.5, shootChance: 0.50, jitter: 0.22 };
  }
    window.detectedRefreshRate = 60;
  (function detectHz() {
    let cnt = 0, t0 = performance.now();
    function tick(now) {
      cnt++;
      if (now - t0 >= 500) {
        const hz = Math.round((cnt * 1000) / (now - t0));
        window.detectedRefreshRate = hz > 130 ? 144 : (hz > 95 ? 120 : (hz > 70 ? 75 : 60));
      } else { requestAnimationFrame(tick); }
    }
    requestAnimationFrame(tick);
  })();
  const cam = { rotX: 0, targetRotX: 0, rotZ: 0, targetRotZ: 0, panX: 0, targetPanX: 0, panY: 0, targetPanY: 0, userZoom: 1, targetUserZoom: 1, dirZoomMul: 1, targetDirZoomMul: 1, dragMode: null, lx: 0, ly: 0, manualUntil: 0, smoothBallX: 0, smoothBallY: 0, smoothSpeed: 5 };
  const dirState = { mode: 'off', timer: 0, shot: 'follow', orbitDir: 1 };
  const telemetry = { matchFrames: 0, rallyFrames: 0, maxRallyFrames: 0, lastScoreSum: 0, curSpeed: 0, maxSpeed: 0, p1Pts: 0, p2Pts: 0, p1Sets: 0, p2Sets: 0, setNum: 1, serveSide: 'p1', savedThisMatch: false };
  let arenaOnly = false;
  const rig = document.getElementById('camera-rig');
  const vp = document.getElementById('viewport-3d');
  const replayBar = document.getElementById('replay-bar');
  let botShootTimers = { p1: 45, p2: 45 };
  if (vp) { vp.style.position = 'relative'; vp.style.cursor = 'grab'; }

  // ============================================================
  // БАЗА РЕКОРДІВ ТА АВТОЗБЕРЕЖЕННЯ 10 МАТЧІВ З 3D-РЕПЛЕЯМИ
  // ============================================================
  const REC_DB_KEY = 'retrotennis.hallOfFame.v2';
  function loadHallOfFame() {
    try {
      const raw = JSON.parse(localStorage.getItem(REC_DB_KEY));
      if (raw && typeof raw === 'object') {
        return {
          bestSpeed: raw.bestSpeed || { val: 0, info: '-' },
          bestRally: raw.bestRally || { frames: 0, info: '-' },
          bestMatch: raw.bestMatch || { frames: 0, info: '-' },
          history: Array.isArray(raw.history) ? raw.history : new Array()
        };
      }
    } catch (e) {}
    return { bestSpeed: { val: 0, info: '-' }, bestRally: { frames: 0, info: '-' }, bestMatch: { frames: 0, info: '-' }, history: new Array() };
  }
  function saveHallOfFame(db) {
    while (db.history.length > 0) {
      try { localStorage.setItem(REC_DB_KEY, JSON.stringify(db)); return; }
      catch (e) {
        let trimmed = false;
        for (let i = db.history.length - 1; i >= 0; i--) {
          const it = db.history.at(i);
          if (it && it.replay) { delete it.replay; trimmed = true; break; }
        }
        if (!trimmed) db.history.pop();
      }
    }
  }
  function packFramesForStorage(frames) {
    const packed = new Array();
    for (let i = 0; i < frames.length; i += 2) {
      const f = frames.at(i); if (!f) continue;
      const bFlat = new Array();
      for (let j = 0; j < f.b.length; j++) { const pt = f.b.at(j); bFlat.push(pt.x, pt.y, pt.s || 5.5); }
      packed.push(new Array(f.p1y, f.p1h, f.p2y, f.p2h, bFlat, f.p1p, f.p2p, f.p1s, f.p2s, f.sn, f.sv, f.mf, f.rf, f.cs, f.ms));
    }
    return packed;
  }
  function unpackStoredFrames(packed) {
    const out = new Array();
    if (!Array.isArray(packed)) return out;
    for (let i = 0; i < packed.length; i++) {
      const row = packed.at(i); if (!row) continue;
      const bFlat = row.at(4) || new Array();
      const ballsArr = new Array();
      for (let j = 0; j + 2 < bFlat.length; j += 3) ballsArr.push({ x: bFlat.at(j), y: bFlat.at(j + 1), s: bFlat.at(j + 2) });
      out.push({
        p1y: row.at(0), p1h: row.at(1), p2y: row.at(2), p2h: row.at(3),
        b: ballsArr, l: new Array(),
        p1p: row.at(5), p2p: row.at(6), p1s: row.at(7), p2s: row.at(8), sn: row.at(9) || 1, sv: row.at(10) || 'p1',
        mf: row.at(11) || (i * 2), rf: row.at(12) || 0, cs: row.at(13) || 5, ms: row.at(14) || 5
      });
    }
    return out;
  }
  function recordCompletedMatchToDB(framesList) {
    if (telemetry.savedThisMatch || telemetry.matchFrames < 60) return;
    telemetry.savedThisMatch = true;
    const db = loadHallOfFame();
    const p1Title = typeof playerName === 'function' ? playerName('p1') : 'P1';
    const p2Title = typeof playerName === 'function' ? playerName('p2') : 'P2';
    const vsLabel = p1Title + ' vs ' + p2Title;
    const scoreLabel = match.p1Sets + ':' + match.p2Sets + ' (' + match.setScore.p1 + ':' + match.setScore.p2 + ')';
    const kmh = toKmh(telemetry.maxSpeed);
    const maxRally = Math.max(telemetry.maxRallyFrames, telemetry.rallyFrames);
    const nowStr = new Date().toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    if (kmh > (db.bestSpeed.val || 0)) db.bestSpeed = { val: kmh, info: vsLabel + ' (' + nowStr + ')' };
    if (maxRally > (db.bestRally.frames || 0)) db.bestRally = { frames: maxRally, info: vsLabel + ' (' + nowStr + ')' };
    if (telemetry.matchFrames > (db.bestMatch.frames || 0)) db.bestMatch = { frames: telemetry.matchFrames, info: vsLabel + ' (' + nowStr + ')' };
    db.history.unshift({
      date: nowStr, vs: vsLabel, score: scoreLabel,
      dur: formatMatchClock(telemetry.matchFrames), rally: formatRallyClock(maxRally), spd: kmh + ' \u043a\u043c/\u0433',
      hue: settings.hue || 0, mode: match.mode,
      replay: packFramesForStorage(framesList)
    });
    if (db.history.length > 10) db.history.length = 10;
    saveHallOfFame(db);
  }

  // Стилі (без важких тіней на кожному кадрі, щоб не навантажувати GPU)
  if (!document.getElementById('retroTelemetryStyle')) {
    const st = document.createElement('style');
    st.id = 'retroTelemetryStyle';
    st.textContent = '#telemetry-hud { width: 880px; max-width: 98vw; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 10px; padding: 5px 12px; margin-bottom: 4px; border: 1px solid rgba(0,255,85,0.5); background: rgba(6,12,8,0.92); border-radius: 6px; font-family: monospace; } .seg-box { display: flex; align-items: baseline; gap: 5px; } .seg-lbl { font-size: 10px; opacity: 0.72; letter-spacing: 0.5px; text-transform: uppercase; } .seg-val { font-size: 15px; font-weight: bold; letter-spacing: 1.5px; padding: 1px 6px; border-radius: 3px; background: #020804; border: 1px solid rgba(255,255,255,0.14); font-variant-numeric: tabular-nums; } .seg-green { color: #00ff66; } .seg-cyan { color: #00eeff; } .seg-gold { color: #ffee00; } .seg-red { color: #ff5544; } #replay-bar.compact-player { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 80; width: 680px; max-width: 94vw; background: rgba(8, 12, 10, 0.92); border: 1px solid #ffee00; box-shadow: 0 4px 24px rgba(0,0,0,0.85); padding: 6px 12px; border-radius: 8px; } #recordsModal { position: fixed; inset: 0; background: rgba(0,0,0,0.92); z-index: 200; display: none; align-items: center; justify-content: center; padding: 16px; } #recordsModal.open { display: flex; } .rec-card { max-width: 840px; width: 100%; background: #060b08; border: 2px solid #ffee00; border-radius: 8px; padding: 18px; font-family: monospace; color: #00ff66; } .rec-top-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin: 12px 0 16px; } .rec-stat { border: 1px solid rgba(0,255,102,0.4); background: rgba(0,255,102,0.05); padding: 10px; border-radius: 6px; text-align: center; } .rec-stat b { display: block; font-size: 20px; color: #ffee00; margin: 4px 0; } .rec-stat small { font-size: 10px; opacity: 0.75; } .rec-table { width: 100%; border-collapse: collapse; font-size: 11px; } .rec-table th, .rec-table td { border-bottom: 1px solid rgba(0,255,102,0.2); padding: 6px 5px; text-align: left; } .rec-table th { color: #ffee00; }';
    document.head.appendChild(st);
  }

  if (!document.getElementById('recordsModal')) {
    const modal = document.createElement('div'); modal.id = 'recordsModal';
    const card = document.createElement('div'); card.className = 'rec-card';
    const title = document.createElement('h2'); title.style.cssText = 'margin:0; text-align:center; color:#ffee00; letter-spacing:3px;'; title.textContent = '\u0422\u0410\u0411\u041b\u0418\u0426\u042f \u0420\u0415\u041a\u041e\u0420\u0414\u0406\u0412 & \u0410\u0420\u0425\u0406\u0412 3D-\u041c\u0410\u0422\u0427\u0406\u0412';
    const topGrid = document.createElement('div'); topGrid.className = 'rec-top-grid'; topGrid.id = 'recTopGrid';
    const tblWrap = document.createElement('div'); tblWrap.style.cssText = 'max-height: 280px; overflow-y: auto; border: 1px solid rgba(0,255,102,0.3); border-radius: 4px; padding: 4px;';
    const tbl = document.createElement('table'); tbl.className = 'rec-table'; tbl.id = 'recHistoryTable';
    tblWrap.appendChild(tbl);
    const btnRow = document.createElement('div'); btnRow.style.cssText = 'display:flex; justify-content:space-between; margin-top:14px;';
const clearBtn = document.createElement('button'); clearBtn.className = 'mini-btn'; clearBtn.style.color = '#ff5544'; clearBtn.textContent = '\u041e\u0447\u0438\u0441\u0442\u0438\u0442\u0438 \u0430\u0440\u0445\u0456\u0432';
clearBtn.onclick = function() { localStorage.removeItem(REC_DB_KEY); renderRecordsModal(); };
const closeBtn = document.createElement('button'); closeBtn.className = 'action-btn primary'; closeBtn.textContent = '\u0417\u0430\u043a\u0440\u0438\u0442\u0438 (Esc)';
closeBtn.onclick = function() { modal.classList.remove('open'); };
btnRow.appendChild(clearBtn); btnRow.appendChild(closeBtn);
card.appendChild(title); card.appendChild(topGrid); card.appendChild(tblWrap); card.appendChild(btnRow);
modal.appendChild(card); document.body.appendChild(modal);
}
function makeSegBox(labelText, valId, colorClass, initVal) {
const box = document.createElement('div'); box.className = 'seg-box';
const lbl = document.createElement('span'); lbl.className = 'seg-lbl'; lbl.textContent = labelText;
const val = document.createElement('span'); val.className = 'seg-val ' + colorClass; val.id = valId; val.textContent = initVal;
box.appendChild(lbl); box.appendChild(val); return box;
}
// Попередньо кешовані посилання на вузли табло (нуль створення DOM під час гри!)
const uiRefs = {};
const sbEl = document.getElementById('scoreboard');
const oldHud = document.getElementById('telemetry-hud');
if (oldHud) oldHud.remove();
if (sbEl && sbEl.parentElement) {
const hud = document.createElement('div'); hud.id = 'telemetry-hud';
const scoreBox = makeSegBox('\u0420\u0430\u0445\u0443\u043d\u043e\u043a:', 'segScoreBox', 'seg-gold', '');
const sVal = scoreBox.lastChild;
const sp1 = document.createElement('span'); sp1.textContent = '0';
const ssep = document.createElement('span'); ssep.textContent = ' : ';
const sp2 = document.createElement('span'); sp2.textContent = '0';
sVal.appendChild(sp1); sVal.appendChild(ssep); sVal.appendChild(sp2);
const setsBox = makeSegBox('\u0421\u0435\u0442\u0438:', 'segSetsBox', 'seg-gold', '');
const stVal = setsBox.lastChild;
const st1 = document.createElement('span'); st1.textContent = '0';
const stsep = document.createElement('span'); stsep.textContent = ' \u2013 ';
const st2 = document.createElement('span'); st2.textContent = '0';
stVal.appendChild(st1); stVal.appendChild(stsep); stVal.appendChild(st2);
const srvBox = makeSegBox('\u041f\u043e\u0434\u0430\u0447\u0430:', 'segServeBox', 'seg-green', '\u25c0 P1');
const mBox = makeSegBox('\u041c\u0430\u0442\u0447:', 'segMatchClock', 'seg-green', '00:00.0');
const rBox = makeSegBox('\u0420\u043e\u0437\u0456\u0433\u0440\u0430\u0448:', 'segRallyClock', 'seg-cyan', '00.0\u0441');
const cBox = makeSegBox('\u0428\u0432\u0438\u0434\u043a\u0456\u0441\u0442\u044c:', 'segCurSpeed', 'seg-gold', '0 \u043a\u043c/\u0433');
const xBox = makeSegBox('\u041c\u0430\u043a\u0441:', 'segMaxSpeed', 'seg-red', '0 \u043a\u043c/\u0433');
hud.appendChild(scoreBox); hud.appendChild(setsBox); hud.appendChild(srvBox);
hud.appendChild(mBox); hud.appendChild(rBox); hud.appendChild(cBox); hud.appendChild(xBox);
sbEl.parentElement.insertBefore(hud, sbEl);
uiRefs.sp1 = sp1; uiRefs.sp2 = sp2; uiRefs.st1 = st1; uiRefs.st2 = st2;
uiRefs.srv = srvBox.lastChild; uiRefs.m = mBox.lastChild; uiRefs.r = rBox.lastChild;
uiRefs.c = cBox.lastChild; uiRefs.x = xBox.lastChild;
}
function formatMatchClock(frames) {
const totalTenths = Math.floor((frames / 60) * 10);
const tenths = totalTenths % 10;
const totalSec = Math.floor(totalTenths / 10);
const sec = totalSec % 60;
const min = Math.floor(totalSec / 60);
return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + '.' + tenths;
}
function formatRallyClock(frames) {
const totalTenths = Math.floor((frames / 60) * 10);
const tenths = totalTenths % 10;
const sec = Math.floor(totalTenths / 10);
return String(sec).padStart(2, '0') + '.' + tenths + '\u0441';
}
function toKmh(rawSpeed) { return Math.round((rawSpeed || 0) * 18); }
let lastUiUpdateTick = 0;
function updateTelemetryUI(force) {
// Оновлюємо текст табло ~15 разів/сек замість 60, щоб не гальмувати браузер
const now = performance.now();
if (!force && now - lastUiUpdateTick < 65) return;
lastUiUpdateTick = now;
const c1 = (typeof colors !== 'undefined' && colors.leftPaddle) ? colors.leftPaddle : '#00ff55';
const c2 = (typeof colors !== 'undefined' && colors.rightPaddle) ? colors.rightPaddle : '#00eeff';
if (uiRefs.sp1) { uiRefs.sp1.style.color = c1; uiRefs.sp1.textContent = String(telemetry.p1Pts); }
if (uiRefs.sp2) { uiRefs.sp2.style.color = c2; uiRefs.sp2.textContent = String(telemetry.p2Pts); }
if (uiRefs.st1) { uiRefs.st1.style.color = c1; uiRefs.st1.textContent = String(telemetry.p1Sets); }
if (uiRefs.st2) { uiRefs.st2.style.color = c2; uiRefs.st2.textContent = String(telemetry.p2Sets); }
if (uiRefs.srv) {
const isP1 = (telemetry.serveSide === 'p1');
const pName = (typeof playerName === 'function') ? playerName(telemetry.serveSide) : (isP1 ? 'P1' : 'P2');
uiRefs.srv.style.color = isP1 ? c1 : c2;
uiRefs.srv.textContent = isP1 ? ('\u25c0 ' + pName) : (pName + ' \u25b6');
}
if (uiRefs.m) uiRefs.m.textContent = formatMatchClock(telemetry.matchFrames);
if (uiRefs.r) uiRefs.r.textContent = formatRallyClock(telemetry.rallyFrames);
if (uiRefs.c) uiRefs.c.textContent = toKmh(telemetry.curSpeed) + ' \u043a\u043c/\u0433';
if (uiRefs.x) uiRefs.x.textContent = toKmh(telemetry.maxSpeed) + ' \u043a\u043c/\u0433';
}
let tvBadge = document.getElementById('tvDirectorBadge');
if (vp && !tvBadge) {
tvBadge = document.createElement('div'); tvBadge.id = 'tvDirectorBadge';
tvBadge.style.cssText = 'position:absolute; top:14px; left:18px; z-index:20; pointer-events:none; font-family:monospace; font-size:11px; padding:3px 8px; border-radius:4px; background:rgba(0,0,0,0.75); border:1px solid #00eeff; color:#00eeff; display:none; letter-spacing:1px;';
vp.appendChild(tvBadge);
}
let fsExitHint = document.getElementById('fsExitHint');
if (vp && !fsExitHint) {
fsExitHint = document.createElement('div'); fsExitHint.id = 'fsExitHint';
fsExitHint.style.cssText = 'position:absolute; top:56px; right:18px; z-index:20; pointer-events:none; font-family:monospace; font-size:11px; padding:3px 8px; border-radius:4px; background:rgba(0,0,0,0.65); border:1px solid rgba(255,255,255,0.25); color:rgba(255,255,255,0.75); display:none;';
fsExitHint.textContent = 'F: \u0412\u0438\u0445\u0456\u0434 \u00b7 \u041b\u041a\u041c: \u041f\u0430\u043d \u00b7 Shift+\u041a\u043e\u043b\u0435\u0441\u043e: \u0417\u0443\u043c \u00b7 \u041f\u041a\u041c: 3D \u00b7 R: \u0421\u043a\u0438\u043d\u0443\u0442\u0438';
vp.appendChild(fsExitHint);
}
const camResetBtn = document.getElementById('camResetBtn');
if (camResetBtn && camResetBtn.parentElement) {
if (!document.getElementById('instantReplayBtn')) { const b1 = document.createElement('button'); b1.className = 'mini-btn'; b1.id = 'instantReplayBtn'; b1.textContent = '\u041f\u043e\u0432\u0442\u043e\u0440'; camResetBtn.parentElement.appendChild(b1); }
if (!document.getElementById('aiCamBtn')) { const b2 = document.createElement('button'); b2.className = 'mini-btn'; b2.id = 'aiCamBtn'; b2.textContent = 'CAM: OFF'; b2.title = 'AI-Operator & Director (C)'; camResetBtn.parentElement.appendChild(b2); }
if (!document.getElementById('arenaFsBtn')) { const b3 = document.createElement('button'); b3.className = 'mini-btn'; b3.id = 'arenaFsBtn'; b3.textContent = '\u26f6 \u0410\u0440\u0435\u043d\u0430 (F)'; camResetBtn.parentElement.appendChild(b3); }
if (!document.getElementById('recordsTopBtn')) { const b4 = document.createElement('button'); b4.className = 'mini-btn'; b4.id = 'recordsTopBtn'; b4.style.color = '#ffee00'; b4.textContent = '\u0420\u0435\u043a\u043e\u0440\u0434\u0438'; b4.onclick = openRecordsModal; camResetBtn.parentElement.appendChild(b4); }
}
const startBtnEl = document.getElementById('startBtn');
if (startBtnEl && startBtnEl.parentElement && !document.getElementById('menuRecordsBtn')) {
const mRecBtn = document.createElement('button'); mRecBtn.id = 'menuRecordsBtn'; mRecBtn.className = 'action-btn';
mRecBtn.style.cssText = 'display:block; margin:10px auto 0;'; mRecBtn.textContent = '\u0422\u0410\u0411\u041b\u0418\u0426\u042f \u0420\u0415\u041a\u041e\u0420\u0414\u0406\u0412 (TOP-10)';
mRecBtn.onclick = openRecordsModal; startBtnEl.parentElement.appendChild(mRecBtn);
}
function getFitArenaScale() {
if (!arenaOnly) return 1.0;
const sx = (window.innerWidth * 0.94) / WIDTH;
const sy = (window.innerHeight * 0.86) / HEIGHT;
return Math.max(0.8, Math.min(sx, sy));
}
function toggleArenaOnly(forceState) {
arenaOnly = (typeof forceState === 'boolean') ? forceState : !arenaOnly;
const hideIds = new Array('topbar', 'controls', 'scoreboard', 'tuning-panel');
for (let i = 0; i < hideIds.length; i++) { const el = document.getElementById(hideIds.at(i)); if (el) el.style.display = arenaOnly ? 'none' : ''; }
const tHud = document.getElementById('telemetry-hud');
if (tHud) {
if (arenaOnly) { tHud.style.position = 'fixed'; tHud.style.top = '10px'; tHud.style.bottom = ''; tHud.style.left = '50%'; tHud.style.transform = 'translateX(-50%)'; tHud.style.zIndex = '60'; tHud.style.width = 'auto'; }
else { tHud.style.position = ''; tHud.style.top = ''; tHud.style.bottom = ''; tHud.style.left = ''; tHud.style.transform = ''; tHud.style.zIndex = ''; tHud.style.width = ''; }
}
if (vp) {
if (arenaOnly) { vp.style.position = 'fixed'; vp.style.inset = '0'; vp.style.width = '100vw'; vp.style.height = '100vh'; vp.style.display = 'flex'; vp.style.alignItems = 'center'; vp.style.justifyContent = 'center'; vp.style.background = '#000'; vp.style.zIndex = '50'; }
else { vp.style.position = 'relative'; vp.style.inset = ''; vp.style.width = ''; vp.style.height = ''; vp.style.display = ''; vp.style.alignItems = ''; vp.style.justifyContent = ''; vp.style.background = ''; vp.style.zIndex = ''; }
}
if (fsExitHint) fsExitHint.style.display = arenaOnly ? 'block' : 'none';
try {
if (arenaOnly && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function() {});
else if (!arenaOnly && document.fullscreenElement) document.exitFullscreen().catch(function() {});
} catch (e) {}
}
document.addEventListener('fullscreenchange', function() { if (!document.fullscreenElement && arenaOnly) toggleArenaOnly(false); });
const arenaBtn = document.getElementById('arenaFsBtn'); if (arenaBtn) arenaBtn.onclick = function() { toggleArenaOnly(); };
// Компактний плеєр реплею (видимий і у вікні, і в повноекранці F!)
if (replayBar) {
replayBar.classList.add('compact-player');
if (!document.getElementById('replayScrubber')) {
const sw = document.createElement('div'); sw.style.cssText = 'width:100%; display:flex; align-items:center; gap:8px; margin-bottom:4px;';
const lbl1 = document.createElement('span'); lbl1.style.cssText = 'font-size:11px; color:#ffee00; font-weight:bold;'; lbl1.textContent = 'REPLAY:';
const inp1 = document.createElement('input'); inp1.type = 'range'; inp1.id = 'replayScrubber'; inp1.min = '0'; inp1.max = '100'; inp1.value = '0'; inp1.style.cssText = 'flex:1; width:auto; cursor:pointer;';
const lbl2 = document.createElement('span'); lbl2.id = 'replayTimeLabel'; lbl2.style.cssText = 'font-size:11px; min-width:75px; text-align:right; color:#00eeff;'; lbl2.textContent = '0s / 0s';
sw.appendChild(lbl1); sw.appendChild(inp1); sw.appendChild(lbl2);
replayBar.insertBefore(sw, replayBar.firstChild);
}
if (!document.getElementById('replayRecordsBtn')) {
const rRec = document.createElement('button'); rRec.className = 'action-btn'; rRec.id = 'replayRecordsBtn'; rRec.textContent = '\u0420\u0435\u043a\u043e\u0440\u0434\u0438';
rRec.onclick = openRecordsModal;
replayBar.appendChild(rRec);
}
}
function updateAiCamBtn() {
const btn = document.getElementById('aiCamBtn'); if (!btn) return;
const lbl = { off: 'CAM: \u0420\u0423\u0427\u041d\u0410', tv: 'AI \u0420\u0415\u0416\u0418\u0421\u0415\u0420: \u0415\u0424\u0406\u0420', ball: 'AI CAM: \u0417\u0410 \u041c\u02bc\u042f\u0427\u0415\u041c', orbit: 'AI CAM: \u0414\u0420\u041e\u041d 360\u00b0' };
btn.textContent = lbl[dirState.mode] || 'AI CAM';
btn.style.background = dirState.mode === 'off' ? '' : '#ffee00'; btn.style.color = dirState.mode === 'off' ? '' : '#000'; btn.style.fontWeight = dirState.mode === 'off' ? '' : 'bold';
if (tvBadge) tvBadge.style.display = (dirState.mode === 'off' || gameState === 'MENU') ? 'none' : 'block';
}
function cycleAiCamMode() {
const modes = new Array('off', 'tv', 'ball', 'orbit');
dirState.mode = modes.at((modes.indexOf(dirState.mode) + 1) % modes.length);
dirState.timer = 0; cam.manualUntil = 0; updateAiCamBtn();
if (dirState.mode === 'ball') cam.targetRotZ = Math.round(cam.rotZ / 360) * 360;
else if (dirState.mode !== 'off' && cam.targetRotX < 25) cam.targetRotX = 46;
}
function setCam(rx, rz, uz, stopAi, resetPan) {
if (stopAi && dirState.mode !== 'off') { dirState.mode = 'off'; updateAiCamBtn(); }
cam.targetRotX = rx;
cam.targetRotZ = (rz === 0) ? (Math.round(cam.rotZ / 360) * 360) : rz;
if (typeof uz === 'number') cam.targetUserZoom = uz;
cam.targetDirZoomMul = 1.0;
if (resetPan) { cam.targetPanX = 0; cam.targetPanY = 0; }
}
function applySmartBallFocus(bx, by, speed, baseTurn) {
const focusWeight = Math.max(0.12, Math.min(1.0, 1.0 - (speed - 5.0) / 4.2));
const halfBias = Math.tanh(bx * 2.0);
cam.targetRotZ = baseTurn; cam.targetPanX = -halfBias * 135 * focusWeight; cam.targetPanY = -by * 40 * focusWeight;
cam.targetDirZoomMul = 0.96 + 0.08 * focusWeight; cam.targetRotX = 34 + 14 * focusWeight;
return focusWeight;
}
function stepAiDirector() {
if (dirState.mode === 'off' || gameState === 'MENU') { cam.targetDirZoomMul = 1.0; if (tvBadge) tvBadge.style.display = 'none'; return; }
if (tvBadge) tvBadge.style.display = 'block';
const isManualPause = cam.dragMode !== null || performance.now() < cam.manualUntil;
const tag = gameState === 'REPLAY' ? 'REPLAY' : 'LIVE';
if (isManualPause) { if (tvBadge) { tvBadge.style.borderColor = '#ffee00'; tvBadge.style.color = '#ffee00'; tvBadge.textContent = '\u25cf ' + tag + ' | \u0420\u0423\u0427\u041d\u0418\u0419 \u041a\u041e\u041d\u0422\u0420\u041e\u041b\u042c'; } return; }
let fb = null, maxS = 5, foundBall = false;
for (let i = 0; i < balls.length; i++) { const b = balls.at(i); if (!b) continue; const s = (typeof b.vx === 'number') ? Math.hypot(b.vx, b.vy) * (b.speedMod || 1) : 5.5; if (!foundBall || s >= maxS) { maxS = s; fb = b; foundBall = true; } }
const rawBx = fb ? ((fb.x / WIDTH) - 0.5) * 2 : 0, rawBy = fb ? ((fb.y / HEIGHT) - 0.5) * 2 : 0;
cam.smoothBallX += (rawBx - cam.smoothBallX) * 0.045; cam.smoothBallY += (rawBy - cam.smoothBallY) * 0.045; cam.smoothSpeed += (maxS - cam.smoothSpeed) * 0.04;
const bx = cam.smoothBallX, by = cam.smoothBallY, spd = cam.smoothSpeed;
// Точне визначення СЕТ-ПОЙНТУ та МАТЧ-ПОЙНТУ
const p1At6 = (telemetry.p1Pts >= 6 && telemetry.p1Pts > telemetry.p2Pts);
const p2At6 = (telemetry.p2Pts >= 6 && telemetry.p2Pts > telemetry.p1Pts);
const isMatchPt = (p1At6 && telemetry.p1Sets >= 1) || (p2At6 && telemetry.p2Sets >= 1);
const isSetPt = !isMatchPt && (p1At6 || p2At6);
const isClutch = isMatchPt || isSetPt;
const multi = balls.length > 1, fast = spd > 8.4;
const bt = Math.round(cam.rotZ / 360) * 360; let shotLabel = '';
if (dirState.mode === 'orbit') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 46 + Math.sin(performance.now() * 0.0004) * 7; cam.targetRotZ += 0.16 * dirState.orbitDir; cam.targetDirZoomMul = 0.96; shotLabel = '\u0414\u0420\u041e\u041d 360\u00b0'; }
else if (dirState.mode === 'ball') { const fw = applySmartBallFocus(bx, by, spd, bt); const sideTxt = bx < -0.15 ? 'P1' : (bx > 0.15 ? 'P2' : '\u0426\u0415\u041d\u0422\u0420'); shotLabel = fw > 0.55 ? ('\u0424\u041e\u041a\u0423\u0421: ' + sideTxt) : '\u0428\u0412\u0418\u0414\u041a\u0418\u0419 \u041e\u0413\u041b\u042f\u0414'; }
else {
dirState.timer--;
if (dirState.timer <= 0) {
if (isClutch) { dirState.shot = 'drama'; dirState.timer = 420; }
else if (multi || fast) { dirState.shot = 'action'; dirState.timer = 320; }
else { const pool = new Array('follow', 'orbit', 'wide', 'corner'); dirState.shot = pool.at(Math.floor(Math.random() * pool.length)); dirState.orbitDir = Math.random() < 0.5 ? 1 : -1; dirState.timer = 420 + Math.floor(Math.random() * 240); }
}
if (dirState.shot === 'drama') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 58; cam.targetRotZ = bt + Math.sin(performance.now() * 0.0006) * 16; cam.targetDirZoomMul = 1.02; shotLabel = isMatchPt ? '\u041c\u0410\u0422\u0427-\u041f\u041e\u0419\u041d\u0422' : '\u0421\u0415\u0422-\u041f\u041e\u0419\u041d\u0422'; }
else if (dirState.shot === 'action') { applySmartBallFocus(bx, by, spd, bt); shotLabel = '\u0428\u0412\u0418\u0414\u041a\u0418\u0419 \u041f\u041b\u0410\u041d'; }
else if (dirState.shot === 'orbit') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 45; cam.targetRotZ += 0.14 * dirState.orbitDir; cam.targetDirZoomMul = 0.96; shotLabel = '\u041e\u0411\u041b\u0406\u0422 \u0410\u0420\u0415\u041d\u0418'; }
else if (dirState.shot === 'corner') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 52; cam.targetRotZ = bt + (dirState.orbitDir * 20) - bx * 8; cam.targetDirZoomMul = 0.98; shotLabel = '\u041a\u0423\u0422\u041e\u0412\u0410 \u041a\u0410\u041c\u0415\u0420\u0410'; }
else if (dirState.shot === 'wide') { cam.targetPanX = 0; cam.targetPanY = 0; cam.targetRotX = 32; cam.targetRotZ = bt; cam.targetDirZoomMul = 1.0; shotLabel = '\u0417\u0410\u0413\u0410\u041b\u042c\u041d\u0418\u0419 \u041f\u041b\u0410\u041d'; }
else { applySmartBallFocus(bx, by, spd, bt); shotLabel = '\u0422\u0412-\u0422\u0420\u0415\u041a\u0406\u041d\u0413'; }
}
if (tvBadge) { tvBadge.style.borderColor = '#ff4455'; tvBadge.style.color = '#ffffff'; tvBadge.textContent = '\u25cf ' + tag + ' | ' + shotLabel; }
}
window.updateCamera3D = function() {
if (!rig) return; stepAiDirector();
const sm = dirState.mode === 'off' ? 0.14 : 0.026;
const panSm = dirState.mode === 'off' ? 0.16 : 0.042;
cam.rotX += (cam.targetRotX - cam.rotX) * sm; cam.rotZ += (cam.targetRotZ - cam.rotZ) * sm;
cam.panX += (cam.targetPanX - cam.panX) * panSm; cam.panY += (cam.targetPanY - cam.panY) * panSm;
cam.userZoom += (cam.targetUserZoom - cam.userZoom) * 0.14; cam.dirZoomMul += (cam.targetDirZoomMul - cam.dirZoomMul) * 0.03;
const finalScale = getFitArenaScale() * cam.userZoom * cam.dirZoomMul * (1 - (cam.rotX / 75) * 0.10);
rig.style.transform = 'translate3d(' + cam.panX.toFixed(1) + 'px, ' + cam.panY.toFixed(1) + 'px, 0px) scale(' + finalScale.toFixed(4) + ') rotateX(' + cam.rotX.toFixed(2) + 'deg) rotateZ(' + cam.rotZ.toFixed(2) + 'deg)';
};
if (vp) {
vp.addEventListener('wheel', function(e) { e.preventDefault(); const d = Math.sign(e.deltaY); if (e.shiftKey || e.ctrlKey) cam.targetUserZoom = Math.max(0.45, Math.min(2.4, cam.targetUserZoom - d * 0.08)); else { cam.manualUntil = performance.now() + 3500; cam.targetRotX = Math.max(0, Math.min(75, cam.targetRotX + d * 5)); } }, { passive: false });
vp.addEventListener('contextmenu', function(e) { e.preventDefault(); });
vp.addEventListener('mousedown', function(e) { if (e.button === 0 && !e.ctrlKey) { cam.dragMode = 'pan'; cam.lx = e.clientX; cam.ly = e.clientY; vp.style.cursor = 'grabbing'; cam.manualUntil = performance.now() + 3500; } else if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { cam.dragMode = 'rot'; cam.lx = e.clientX; cam.ly = e.clientY; cam.manualUntil = performance.now() + 4000; } });
}
window.addEventListener('blur', function() { cam.dragMode = null; if (vp) vp.style.cursor = 'grab'; }); window.addEventListener('mousemove', function(e) { if (!cam.dragMode) return; if (e.buttons === 0) { cam.dragMode = null; if (vp) vp.style.cursor = 'grab'; return; } const dx = e.clientX - cam.lx, dy = e.clientY - cam.ly; cam.lx = e.clientX; cam.ly = e.clientY; if (cam.dragMode === 'pan') { cam.manualUntil = performance.now() + 3500; cam.targetPanX = Math.max(-700, Math.min(700, cam.targetPanX + dx)); cam.targetPanY = Math.max(-500, Math.min(500, cam.targetPanY + dy)); } else if (cam.dragMode === 'rot') { cam.manualUntil = performance.now() + 4000; cam.targetRotZ += dx * 0.45; cam.targetRotX = Math.max(0, Math.min(78, cam.targetRotX - dy * 0.4)); } });
window.addEventListener('mouseup', function() { cam.dragMode = null; if (vp) vp.style.cursor = 'grab'; });
document.getElementById('cam2dBtn').onclick = function() { setCam(0, 0, 1.0, true, true); };
document.getElementById('cam3dBtn').onclick = function() { setCam(48, 0, 1.0, true, true); };
document.getElementById('camResetBtn').onclick = function() { setCam(0, 0, 1.0, true, true); };
const aiCamBtnEl = document.getElementById('aiCamBtn'); if (aiCamBtnEl) aiCamBtnEl.onclick = cycleAiCamMode; updateAiCamBtn();
document.addEventListener('keydown', function(e) {
if (e.code === 'Escape') { const m = document.getElementById('recordsModal'); if (m && m.classList.contains('open')) { m.classList.remove('open'); return; } }
if (gameState === 'MENU') return;
if (e.code === 'KeyR') setCam(0, 0, 1.0, true, true);
if (e.code === 'KeyC') cycleAiCamMode();
if (e.code === 'KeyF') { e.preventDefault(); toggleArenaOnly(); }
if (e.code === 'Space' && gameState === 'REPLAY') { e.preventDefault(); document.getElementById('replaySpeedBtn').click(); }
if (e.code === 'Equal' || e.code === 'NumpadAdd') cam.targetUserZoom = Math.min(2.4, cam.targetUserZoom + 0.1);
if (e.code === 'Minus' || e.code === 'NumpadSubtract') cam.targetUserZoom = Math.max(0.45, cam.targetUserZoom - 0.1);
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
function boostBotAI(side, pName, level) {
const p = paddles[side], pr = AI_PRESETS[pName || 'defender'], lvl = (level || 5) / 10, left = side === 'p1';
const hx = left ? p.x + PADDLE_WIDTH : p.x;
let tgt = null, minT = Infinity;
for (let i = 0; i < balls.length; i++) { const b = balls.at(i); if (!b) continue; if (left ? b.vx < 0 : b.vx > 0) { const t = Math.abs(hx - b.x) / (Math.abs(b.vx) || 1); if (t < minT) { minT = t; tgt = b; } } }
let tgtBonus = null, minBonusT = Infinity;
if (typeof bonuses !== 'undefined' && Array.isArray(bonuses)) {
for (let j = 0; j < bonuses.length; j++) { const bn = bonuses.at(j); if (!bn) continue; const comingToMe = left ? (bn.vx < 0 && bn.x >= p.x) : (bn.vx > 0 && bn.x <= p.x + PADDLE_WIDTH); if (comingToMe) { const bt = Math.abs(hx - bn.x) / (Math.abs(bn.vx) || 1); if (bt < minBonusT) { minBonusT = bt; tgtBonus = bn; } } }
}
let aimY = HEIGHT / 2;
if (tgt && (minT < 55 || !tgtBonus || lvl < 0.35)) {
const pred = predictBallY(tgt, hx), w = Math.max(0, (lvl - 0.3) / 0.7);
aimY = tgt.y * (1 - w) + pred * w;
if (lvl >= 0.7 && Math.abs(tgt.x - hx) < 140) aimY += (pName === 'aggressor' ? 0.34 : 0.22) * p.h * (aimY > HEIGHT / 2 ? -1 : 1);
} else if (tgtBonus && lvl >= 0.35) { aimY = tgtBonus.y; }
else if (tgt) { const pred = predictBallY(tgt, hx), w = Math.max(0, (lvl - 0.3) / 0.7); aimY = tgt.y * (1 - w) + pred * w; }
const diff = aimY - (p.y + p.h / 2), dz = Math.max(2, (1 - lvl) * 18), maxS = 2.8 + Math.pow(lvl, 1.35) * 6.6, acc = 0.28 + Math.pow(lvl, 1.2) * 0.62;
if (Math.abs(diff) > dz) p.vy += Math.sign(diff) * acc; else p.vy *= 0.75;
p.vy *= FRICTION; p.vy = Math.max(-maxS, Math.min(maxS, p.vy)); p.y = Math.max(0, Math.min(HEIGHT - p.h, p.y + p.vy));
if (p.ammo > 0 && p.laserCooldown <= 0) { botShootTimers[side]--; if (botShootTimers[side] <= 0) { if (Math.random() < pr.shootChance * (0.4 + lvl * 0.6)) fireLaser(side); botShootTimers[side] = Math.max(25, 90 - lvl * 55 + Math.random() * 40); } }
}
const rec = { frames: new Array(), idx: 0, spd: 1, acc: 0, lastTick: 0, stepMul: 1, isRec: false, mr: null, chunks: new Array() };
  // Захист від "паралельної" вертикальної траєкторії (5 відскоків від бортів підряд -> м'який вихід із циклу)
  function guardParallelBalls() {
    if (!Array.isArray(balls) || gameState !== 'PLAYING') return;
    for (let i = 0; i < balls.length; i++) {
      const b = balls.at(i);
      if (!b || typeof b.vx !== 'number' || typeof b.vy !== 'number') continue;
      const spd = Math.hypot(b.vx, b.vy);
      if (spd < 0.5) continue;
      const curSignY = Math.sign(b.vy);
      if (typeof b._lastSignY === 'number' && curSignY !== 0 && curSignY !== b._lastSignY) {
        // Відбувся відскок від верхнього чи нижнього борту
        if (Math.abs(b.vx) < 1.35) {
          b._wallLoopCount = (b._wallLoopCount || 0) + 1;
          if (b._wallLoopCount >= 5) {
            b._wallLoopCount = 0;
            // Обираємо безпечний напрямок по X (якщо м'яч біля краю — штовхаємо в центр, інакше зберігаємо поточний знак)
            let dirX = Math.sign(b.vx);
            if (dirX === 0 || b.x < 120) dirX = 1;
            else if (b.x > WIDTH - 120) dirX = -1;
            const targetVx = Math.min(spd * 0.42, Math.max(1.85, Math.abs(b.vx) + 0.85));
            const newVyMag = Math.sqrt(Math.max(1.0, spd * spd - targetVx * targetVx));
            b.vx = dirX * targetVx;
            b.vy = curSignY * newVyMag;
            if (typeof spawnParticles === 'function') spawnParticles(b.x, b.y, '#ffee00', 8);
          }
        } else {
          b._wallLoopCount = 0;
        }
      } else if (Math.abs(b.vx) >= 1.35) {
        b._wallLoopCount = 0;
      }
      if (curSignY !== 0) b._lastSignY = curSignY;
    }
  }
  window.runBot1AndRecord = function() {
    guardParallelBalls();
    if (Array.isArray(balls) && balls.length > 5) { balls.length = 5; }
if (match.mode === '0p') { boostBotAI('p1', settings.ai1Preset, settings.ai1Level); boostBotAI('p2', settings.aiPreset, settings.aiLevel); }
else if (match.mode === '1p') { boostBotAI('p2', settings.aiPreset, settings.aiLevel); }
telemetry.matchFrames++;
const scoreSum = (match.p1Sets + match.p2Sets) * 100 + match.setScore.p1 + match.setScore.p2;
if (scoreSum !== telemetry.lastScoreSum) { if (telemetry.rallyFrames > telemetry.maxRallyFrames) telemetry.maxRallyFrames = telemetry.rallyFrames; telemetry.rallyFrames = 0; telemetry.lastScoreSum = scoreSum; telemetry.forceScoreSync = true; }
else { telemetry.rallyFrames++; }
let topSpd = 0;
for (let i = 0; i < balls.length; i++) { const b = balls.at(i); if (!b) continue; const s = Math.hypot(b.vx || 0, b.vy || 0) * (b.speedMod || 1); if (s > topSpd) topSpd = s; }
telemetry.curSpeed = topSpd;
if (topSpd > telemetry.maxSpeed) telemetry.maxSpeed = topSpd;
telemetry.p1Pts = match.setScore.p1; telemetry.p2Pts = match.setScore.p2;
telemetry.p1Sets = match.p1Sets; telemetry.p2Sets = match.p2Sets;
telemetry.setNum = match.setNumber; telemetry.serveSide = match.server;
updateTelemetryUI(!!telemetry.forceScoreSync); telemetry.forceScoreSync = false;
if (rec.frames.length < 18000) {
rec.frames.push({ p1y: +paddles.p1.y.toFixed(2), p1h: Math.round(paddles.p1.h), p2y: +paddles.p2.y.toFixed(2), p2h: Math.round(paddles.p2.h), b: balls.map(function(b) { return { x: +b.x.toFixed(2), y: +b.y.toFixed(2), s: +(Math.hypot(b.vx || 0, b.vy || 0) * (b.speedMod || 1)).toFixed(1) }; }), l: lasers.map(function(l) { return { x: Math.round(l.x), y: Math.round(l.y), m: l.mode }; }), p1p: telemetry.p1Pts, p2p: telemetry.p2Pts, p1s: telemetry.p1Sets, p2s: telemetry.p2Sets, sn: telemetry.setNum, sv: telemetry.serveSide, mf: telemetry.matchFrames, rf: telemetry.rallyFrames, cs: +telemetry.curSpeed.toFixed(2), ms: +telemetry.maxSpeed.toFixed(2) });
}
};
function startReplayMode() { if (!rec.frames.length) return; rec.idx = 0; rec.spd = 1; rec.acc = 0; rec.lastTick = performance.now(); gameState = 'REPLAY'; replayBar.classList.add('visible'); const sb = document.getElementById('replaySpeedBtn'); sb.style.display = 'inline-block'; sb.textContent = '1x'; const sc = document.getElementById('replayScrubber'); if (sc) { sc.max = Math.max(1, rec.frames.length - 1); sc.value = 0; } if (dirState.mode === 'off' && cam.targetRotX === 0) { dirState.mode = 'tv'; updateAiCamBtn(); } renderFrameAt(0); }
window.onMatchStarted = function() { replayBar.classList.remove('visible'); rec.frames = new Array(); rec.stepMul = 1; telemetry.matchFrames = 0; telemetry.rallyFrames = 0; telemetry.maxRallyFrames = 0; telemetry.lastScoreSum = 0; telemetry.curSpeed = 0; telemetry.maxSpeed = 0; telemetry.savedThisMatch = false; telemetry.p1Pts = 0; telemetry.p2Pts = 0
; telemetry.p1Sets = 0; telemetry.p2Sets = 0; telemetry.setNum = 1; telemetry.serveSide = match.server || 'p1'; updateTelemetryUI(true); if (match.mode === '0p' && dirState.mode === 'off') { dirState.mode = 'tv'; updateAiCamBtn(); } };
window.onMatchFinished = function() { if (telemetry.rallyFrames > telemetry.maxRallyFrames) telemetry.maxRallyFrames = telemetry.rallyFrames; recordCompletedMatchToDB(rec.frames); replayBar.classList.add('visible'); document.getElementById('replaySpeedBtn').style.display = 'none'; };
function renderFrameAt(idx) {
const f = rec.frames.at(idx); if (!f) return;
paddles.p1.y = f.p1y; paddles.p1.h = f.p1h; paddles.p2.y = f.p2y; paddles.p2.h = f.p2h;
balls = f.b.map(function(pt) { return { x: pt.x, y: pt.y, vx: pt.s || 5.5, vy: 0, speedMod: 1, trail: new Array() }; });
lasers = (f.l || new Array()).map(function(lz) { return { x: lz.x, y: lz.y, mode: lz.m }; });
const p1p = (typeof f.p1p === 'number') ? f.p1p : 0, p2p = (typeof f.p2p === 'number') ? f.p2p : 0;
const p1s = (typeof f.p1s === 'number') ? f.p1s : 0, p2s = (typeof f.p2s === 'number') ? f.p2s : 0;
const sn = f.sn || 1;
scoreEl.textContent = p1p + ' : ' + p2p;
telemetry.p1Pts = p1p; telemetry.p2Pts = p2p; telemetry.p1Sets = p1s; telemetry.p2Sets = p2s; telemetry.setNum = sn; telemetry.serveSide = f.sv || 'p1';
if (typeof f.mf === 'number') { telemetry.matchFrames = f.mf; telemetry.rallyFrames = f.rf || 0; telemetry.curSpeed = f.cs || 0; telemetry.maxSpeed = f.ms || 0; }
updateTelemetryUI(true);
const fpsDiv = 60 / (rec.stepMul || 1); const c = Math.floor(idx / fpsDiv), t = Math.floor(rec.frames.length / fpsDiv);
statusEl.textContent = 'REPLAY \u00b7 \u0421\u0435\u0442 ' + sn + '/3 \u00b7 \u0421\u0435\u0442\u0438: ' + p1s + '\u2013' + p2s + ' [' + c + 's / ' + t + 's]';
const sc = document.getElementById('replayScrubber'), lb = document.getElementById('replayTimeLabel'); if (sc) sc.value = idx; if (lb) lb.textContent = c + 's / ' + t + 's';
}
function renderRecordsModal() {
const db = loadHallOfFame();
const tg = document.getElementById('recTopGrid');
const tb = document.getElementById('recHistoryTable');
if (!tg || !tb) return;
tg.innerHTML = '';
const cards = new Array(
{ t: '\u041d\u0410\u0419\u0428\u0412\u0418\u0414\u0428\u0418\u0419 \u041c\u02bc\u042f\u0427', v: (db.bestSpeed.val || 0) + ' \u043a\u043c/\u0433', i: db.bestSpeed.info },
{ t: '\u041d\u0410\u0419\u0414\u041e\u0412\u0428\u0418\u0419 \u0420\u041e\u0417\u0406\u0413\u0420\u0410\u0428', v: formatRallyClock(db.bestRally.frames || 0), i: db.bestRally.info },
{ t: '\u041d\u0410\u0419\u0414\u041e\u0412\u0428\u0418\u0419 \u041c\u0410\u0422\u0427', v: formatMatchClock(db.bestMatch.frames || 0), i: db.bestMatch.info }
);
for (let k = 0; k < cards.length; k++) {
const c = cards.at(k); const d = document.createElement('div'); d.className = 'rec-stat';
const sp = document.createElement('span'); sp.style.fontSize = '11px'; sp.textContent = c.t;
const b = document.createElement('b'); b.textContent = c.v;
const sm = document.createElement('small'); sm.textContent = c.i;
d.appendChild(sp); d.appendChild(b); d.appendChild(sm); tg.appendChild(d);
}
tb.innerHTML = '';
const thead = document.createElement('tr');
const cols = new Array('#', 'Дата', 'Учасники', 'Рахунок', 'Час', 'Розіграш', 'Пік', '3D-Повтор');
for (let c = 0; c < cols.length; c++) { const th = document.createElement('th'); th.textContent = cols.at(c); thead.appendChild(th); }
tb.appendChild(thead);
if (!db.history.length) {
const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 8; td.style.textAlign = 'center'; td.style.opacity = '0.6'; td.textContent = '\u0429\u0435 \u043d\u0435\u043c\u0430\u0454 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u0438\u0445 \u043c\u0430\u0442\u0447\u0456\u0432. \u0417\u0456\u0433\u0440\u0430\u0439\u0442\u0435 \u043f\u0435\u0440\u0448\u0438\u0439 \u043c\u0430\u0442\u0447!'; tr.appendChild(td); tb.appendChild(tr);
} else {
for (let r = 0; r < db.history.length; r++) {
const item = db.history.at(r); const tr = document.createElement('tr');
const vals = new Array(String(r + 1), item.date, item.vs, item.score, item.dur, item.rally, item.spd);
for (let v = 0; v < vals.length; v++) { const td = document.createElement('td'); td.textContent = vals.at(v); tr.appendChild(td); }
const tdAct = document.createElement('td');
if (Array.isArray(item.replay) && item.replay.length > 0) {
const playBtn = document.createElement('button'); playBtn.className = 'mini-btn'; playBtn.style.cssText = 'color:#00ff66; border-color:#00ff66; font-weight:bold;';
playBtn.textContent = '\u25b6 \u0414\u0438\u0432\u0438\u0442\u0438\u0441\u044c';
playBtn.onclick = function() {
const unpacked = unpackStoredFrames(item.replay);
if (!unpacked.length) return;
rec.frames = unpacked; rec.stepMul = 2;
if (typeof item.hue === 'number' && typeof updateColors === 'function') updateColors(item.hue);
if (item.mode) match.mode = item.mode;
document.getElementById('recordsModal').classList.remove('open');
menuEl.classList.add('hidden');
startReplayMode();
};
tdAct.appendChild(playBtn);
} else { tdAct.textContent = '\u2014'; tdAct.style.opacity = '0.4'; }
tr.appendChild(tdAct); tb.appendChild(tr);
}
}
}
function openRecordsModal() { renderRecordsModal(); const m = document.getElementById('recordsModal'); if (m) m.classList.add('open'); }
window.stepReplay = function() {
    if (!rec.frames.length) return;
    if (rec.spd > 0) {
      const hzRatio = (window.detectedRefreshRate || 60) / 60;
      const step = (rec.spd / (rec.stepMul || 1)) / hzRatio;
      rec.acc += step;
      while (rec.acc >= 1) {
        rec.idx = (rec.idx + 1) % rec.frames.length;
        rec.acc -= 1;
      }
    }
    renderFrameAt(rec.idx, rec.spd > 0 ? rec.acc : 0);
  };
const ib = document.getElementById('instantReplayBtn'); if (ib) ib.onclick = startReplayMode; document.getElementById('watchReplayBtn').onclick = startReplayMode;
const se = document.getElementById('replayScrubber'); if (se) se.oninput = function() { rec.spd = 0; document.getElementById('replaySpeedBtn').textContent = 'PAUSE'; rec.idx = +se.value; renderFrameAt(rec.idx, rec.spd > 0 ? rec.acc : 0); };
document.getElementById('replaySpeedBtn').onclick = function(e) { const seq = new Array(1, 2, 0.5, 0); rec.spd = seq.at((seq.indexOf(rec.spd) + 1) % seq.length); rec.lastTick = performance.now(); e.target.textContent = rec.spd === 0 ? 'PAUSE' : (rec.spd + 'x'); };
const dvb = document.getElementById('downloadVideoBtn'); dvb.textContent = 'REC (.webm)'; dvb.onclick = function() { if (gameState !== 'REPLAY') startReplayMode(); if (rec.isRec) { if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); rec.isRec = false; dvb.textContent = 'REC (.webm)'; return; } try { rec.chunks = new Array(); const st = canvas.captureStream(30); rec.mr = new MediaRecorder(st, { mimeType: 'video/webm' }); rec.mr.ondataavailable = function(e) { if (e.data && e.data.size > 0) rec.chunks.push(e.data); }; rec.mr.onstop = function() { const url = URL.createObjectURL(new Blob(rec.chunks, { type: 'video/webm' })); const a = document.createElement('a'); a.href = url; a.download = 'retro_tennis_' + Date.now() + '.webm'; a.click(); }; rec.mr.start(); rec.isRec = true; dvb.textContent = 'STOP & SAVE'; } catch (e) {} };
document.getElementById('downloadJsonBtn').onclick = function() { if (!rec.frames.length) return; const url = URL.createObjectURL(new Blob([JSON.stringify({ frames: rec.frames })], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'retro_tennis_3d_' + Date.now() + '.json'; a.click(); };
document.getElementById('loadReplayFile').onchange = function(e) { const f = e.target.files.item(0); if (!f) return; const r = new FileReader(); r.onload = function() { const d = JSON.parse(r.result); if (d.frames && d.frames.length) { rec.frames = d.frames; menuEl.classList.add('hidden'); startReplayMode(); } }; r.readAsText(f); };
document.getElementById('toMenuBtn').onclick = function() { if (arenaOnly) toggleArenaOnly(false); if (rec.isRec && rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); rec.isRec = false; replayBar.classList.remove('visible'); backToMenu(); };
})();
