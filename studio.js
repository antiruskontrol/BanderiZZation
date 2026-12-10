(function () {
  function mountStudioModal() {
    if (document.getElementById("videoStudioModal")) return;
    const wrap = document.createElement("div");
    wrap.id = "videoStudioModal";
    wrap.className = "modal-overlay";

    const el = (tag, attrs, html) => {
      const n = document.createElement(tag);
      if (attrs) Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (html) n.innerHTML = html;
      return n;
    };

    const win = el("div", { class: "studio-window" });
    const hdr = el("div", { class: "modal-header" });
    hdr.append(
      
      el("div", { class: "window-controls" }, "<button id='closeStudioBtn' title='Закрити'>✕</button>")
    );

    const body = el("div", { class: "studio-body" });
    const left = el("div", { class: "studio-left-col" });
    left.append(
      el("div", { class: "studio-row", style: "margin-bottom:6px;margin-top:0;" }, "<input type='file' id='studioFileInput' accept='video/*' style='flex:1;padding:5px;'><span id='studioResLabel' style='color:#94a3b8;font-size:0.78rem;'>Відео не вибрано</span>"),
      el("div", { class: "studio-stage-wrap" }, "<video id='studioVideo' controls playsinline></video><div id='studioOverlay'></div>"),
      
      el("div", { class: "studio-site-library" },
        "<div class='studio-lib-header'>" +
          "<div style='display:flex;gap:5px;'>" +
            "<select id='studioLibFilter' style='width:auto;padding:3px 7px;font-size:0.78rem;'><option value='all'>Усі</option><option value='movies'>Кіноскоп</option><option value='cartoons'>Мультоскоп</option></select>" +
            "<button type='button' class='studio-btn gray' id='refreshSiteLibBtn' style='padding:3px 7px;'>🔄</button>" +
          "</div>" +
        "</div>" +
        "<div id='studioLibList' class='studio-lib-list'><span style='color:#94a3b8;font-size:0.8rem;'>Завантаження списку...</span></div>"
      )
    );

    const right = el("div", { class: "studio-panel" });
    right.append(
      el("div", { class: "studio-section" }, "<div class='studio-row'><button type='button' class='studio-btn red' id='addDelogoBtn'>+ Зона затирання</button><select id='delogoMode' style='width:auto;padding:4px;'><option value='boxblur'>Сильний блюр</option><option value='delogo'>Delogo (згладжування)</option></select><button type='button' class='studio-btn gray' id='clearDelogoBtn'>Очистити</button></div>"),
      el("div", { class: "studio-section" }, "<div class='studio-row'><button type='button' class='studio-btn yellow' id='addAdZoneBtn'>+ Зона реклами</button><button type='button' class='studio-btn gray' id='addAdTimeBtn'>+ Інтервал часу</button></div><div id='adTimesList'></div>"),
      el("div", { class: "studio-section" }, "<div class='studio-row'><button type='button' class='studio-btn green' id='toggleOurLogoBtn'>Увімк / Вимк</button><button type='button' class='studio-btn gray' id='logoScaleDownBtn' title='-0.01'>-</button><span class='studio-scale-badge' id='ourLogoScaleLabel'>1.00x</span><button type='button' class='studio-btn gray' id='logoScaleUpBtn' title='+0.01'>+</button></div><div class='studio-row'><label style='margin:0;display:inline-flex;align-items:center;gap:4px;'>Прозорість: <input type='range' id='ourLogoOpacity' min='20' max='100' value='85' style='width:100px;'></label></div>"),
      el("div", { class: "studio-section" }, "<div class='studio-row' style='margin-bottom:5px;'><button type='button' class='studio-btn purple' id='genFfmpegBtn' style='flex:1;'>⚡ Згенерувати та скопіювати команду</button></div><textarea id='ffmpegCmdOutput' readonly placeholder='Тут зявиться команда для запуску в PowerShell у папці з фільмом...'></textarea><span id='studioCopyStatus' style='color:#4ade80;font-size:0.78rem;'></span>")
    );

    body.append(left, right);
    win.append(hdr, body);
    wrap.append(win);
    document.body.appendChild(wrap);
  }

  mountStudioModal();

  const openBtn = document.getElementById("openStudioBtn");
const closeBtn = document.getElementById("closeStudioBtn");
const modal = document.getElementById("videoStudioModal");
const fileInput = document.getElementById("studioFileInput");
const video = document.getElementById("studioVideo");
const overlay = document.getElementById("studioOverlay");
const resLabel = document.getElementById("studioResLabel");
const adTimesList = document.getElementById("adTimesList");
const cmdOut = document.getElementById("ffmpegCmdOutput");
const copyStatus = document.getElementById("studioCopyStatus");
const scaleLabel = document.getElementById("ourLogoScaleLabel");
const libList = document.getElementById("studioLibList");
const libFilter = document.getElementById("studioLibFilter");
const refreshLibBtn = document.getElementById("refreshSiteLibBtn");
if (!openBtn || !modal) return;
let currentFileName = "input.mp4";
let boxes = new Array();
let adIntervals = [{ start: "00:05:00", end: "00:05:30" }];
let ourLogoActive = false;
let ourLogoScale = 1.00;
const BASE_LOGO_W_PCT = 14;
const BASE_LOGO_H_PCT = 12;
let siteVideosCache = new Array();
const fmtTime = (sec) => {
const s = Math.max(0, Math.floor(sec || 0));
return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
.map(v => String(v).padStart(2, "0")).join(":");
};
const parseSec = (str) => {
const p = String(str || "0").trim().split(":").map(Number);
if (p.length === 3) return (p[0] || 0) * 3600 + (p[1] || 0) * 60 + (p[2] || 0);
if (p.length === 2) return (p[0] || 0) * 60 + (p[1] || 0);
return p[0] || 0;
};
function adjustLogoScale(delta) {
ourLogoScale = Math.max(0.10, Math.min(3.50, Math.round((ourLogoScale + delta) * 100) / 100));
if (scaleLabel) scaleLabel.textContent = ourLogoScale.toFixed(2) + "x";
const logoBox = boxes.find(b => b.type === "ourlogo");
if (logoBox) {
logoBox.el.style.width = (BASE_LOGO_W_PCT * ourLogoScale).toFixed(2) + "%";
logoBox.el.style.height = (BASE_LOGO_H_PCT * ourLogoScale).toFixed(2) + "%";
}
}
function renderIntervals() {
adTimesList.innerHTML = "";
adIntervals.forEach((item, idx) => {
const row = document.createElement("div");
row.className = "studio-time-item";
const lbl1 = document.createElement("span");
lbl1.textContent = "#" + (idx + 1) + " з";
const inpStart = document.createElement("input");
inpStart.type = "text";
inpStart.value = item.start;
inpStart.onchange = () => { adIntervals[idx].start = inpStart.value; };
const btnSnapStart = document.createElement("button");
btnSnapStart.type = "button";
btnSnapStart.className = "studio-btn gray";
btnSnapStart.textContent = "⏱";
btnSnapStart.onclick = () => { adIntervals[idx].start = fmtTime(video.currentTime); renderIntervals(); };
const lbl2 = document.createElement("span");
lbl2.textContent = "по";
const inpEnd = document.createElement("input");
inpEnd.type = "text";
inpEnd.value = item.end;
inpEnd.onchange = () => { adIntervals[idx].end = inpEnd.value; };
const btnSnapEnd = document.createElement("button");
btnSnapEnd.type = "button";
btnSnapEnd.className = "studio-btn gray";
btnSnapEnd.textContent = "⏱";
btnSnapEnd.onclick = () => { adIntervals[idx].end = fmtTime(video.currentTime); renderIntervals(); };
const btnDel = document.createElement("button");
btnDel.type = "button";
btnDel.className = "studio-btn red";
btnDel.textContent = "✕";
btnDel.onclick = () => { adIntervals.splice(idx, 1); renderIntervals(); };
row.append(lbl1, inpStart, btnSnapStart, lbl2, inpEnd, btnSnapEnd, btnDel);
adTimesList.appendChild(row);
});
}
function createBox(type, label, xPct, yPct, wPct, hPct) {
const el = document.createElement("div");
el.className = "studio-box " + type;
el.style.left = xPct + "%";
el.style.top = yPct + "%";
el.style.width = wPct + "%";
el.style.height = hPct + "%";
if (type === "ourlogo") {
const img = document.createElement("img");
img.src = "banderlogo.png";
img.alt = "Logo";
el.appendChild(img);
} else {
const sp = document.createElement("span");
sp.textContent = label;
el.appendChild(sp);
}
const handle = document.createElement("div");
handle.className = "studio-resize-handle";
el.appendChild(handle);
overlay.appendChild(el);
const boxObj = { type, el };
boxes.push(boxObj);
if (type === "ourlogo") {
el.addEventListener("wheel", (e) => {
e.preventDefault();
e.stopPropagation();
const step = e.shiftKey ? 0.05 : 0.01;
adjustLogoScale(e.deltaY < 0 ? step : -step);
}, { passive: false });
}
el.addEventListener("mousedown", (e) => {
e.stopPropagation();
const rect = overlay.getBoundingClientRect();
const startX = e.clientX;
const startY = e.clientY;
const startL = el.offsetLeft;
const startT = el.offsetTop;
const startW = el.offsetWidth;
const startH = el.offsetHeight;
const isResize = e.target.classList.contains("studio-resize-handle");
const onMove = (ev) => {
const dx = ev.clientX - startX;
const dy = ev.clientY - startY;
if (!isResize) {
const nl = Math.max(0, Math.min(rect.width - startW, startL + dx));
const nt = Math.max(0, Math.min(rect.height - startH, startT + dy));
el.style.left = (nl / rect.width * 100).toFixed(2) + "%";
el.style.top = (nt / rect.height * 100).toFixed(2) + "%";
} else {
const nw = Math.max(16, Math.min(rect.width - startL, startW + dx));
const nh = Math.max(14, Math.min(rect.height - startT, startH + dy));
el.style.width = (nw / rect.width * 100).toFixed(2) + "%";
el.style.height = (nh / rect.height * 100).toFixed(2) + "%";
if (type === "ourlogo") {
ourLogoScale = Math.round(((nw / rect.width * 100) / BASE_LOGO_W_PCT) * 100) / 100;
if (scaleLabel) scaleLabel.textContent = ourLogoScale.toFixed(2) + "x";
}
}
};
const onUp = () => {
window.removeEventListener("mousemove", onMove);
window.removeEventListener("mouseup", onUp);
};
window.addEventListener("mousemove", onMove);
window.addEventListener("mouseup", onUp);
});
el.addEventListener("dblclick", () => {
el.remove();
boxes = boxes.filter(b => b !== boxObj);
if (type === "ourlogo") ourLogoActive = false;
});
}
async function loadSiteLibrary() {
if (!libList) return;
libList.innerHTML = "Завантажуємо список із бази сайту...";
const sbUrl = "https://bmwzzvrmkupwimhvzzqe." + "supabase.co";
const sbKey = "sb_publishable_AlkDR5OTAyQjce5VYnLFOg_RlENaNLu";
const headers = { apikey: sbKey, Authorization: "Bearer " + sbKey };
try {
const [resM, resC] = await Promise.all([
fetch(sbUrl + "/rest/v1/movies?select=id,title,videoFileName&order=id.desc", { headers }),
fetch(sbUrl + "/rest/v1/cartoons?select=id,title,videoFileName&order=id.desc", { headers })
]);
const movies = resM.ok ? (await resM.json()).map(x => ({ ...x, table: "movies" })) : new Array();
const cartoons = resC.ok ? (await resC.json()).map(x => ({ ...x, table: "cartoons" })) : new Array();
siteVideosCache = [...movies, ...cartoons].filter(x => x.videoFileName);
renderSiteLibrary();
} catch (err) {
libList.innerHTML = "Помилка бази: " + err.message + "";
}
}
function renderSiteLibrary() {
if (!libList) return;
const filterVal = libFilter ? libFilter.value : "all";
const filtered = filterVal === "all"
? siteVideosCache
: siteVideosCache.filter(item => item.table === filterVal);
if (filtered.length === 0) {
libList.innerHTML = "Немає записів у цій категорії.";
return;
}
libList.innerHTML = "";
filtered.forEach(item => {
const row = document.createElement("div");
row.className = "studio-lib-item";
const titleSpan = document.createElement("span");
titleSpan.className = "studio-lib-title";
titleSpan.textContent = (item.title || item.videoFileName) + " (" + item.videoFileName + ")";
const badge = document.createElement("span");
badge.className = "studio-lib-badge " + item.table;
badge.textContent = item.table === "movies" ? "Кіноскоп" : "Мультоскоп";
row.append(titleSpan, badge);
row.onclick = async () => {
libList.querySelectorAll(".studio-lib-item").forEach(el => el.classList.remove("active"));
row.classList.add("active");
resLabel.textContent = "Отримуємо потік: " + item.videoFileName + "...";
currentFileName = item.videoFileName;
try {
const endpoint = new URL("https://banderizzation-backend.onrender.com/api/video-url");
endpoint.searchParams.set("file", item.videoFileName);
const resp = await fetch(endpoint.toString());
const data = await resp.json();
if (!data.url) throw new Error(data.error || "Не отримано URL");
video.src = data.url;
video.onloadedmetadata = () => {
resLabel.textContent = video.videoWidth + "x" + video.videoHeight + " | " + fmtTime(video.duration);
};
} catch (e) {
resLabel.textContent = "Помилка потоку: " + e.message;
}
};
libList.appendChild(row);
});
}
if (libFilter) libFilter.addEventListener("change", renderSiteLibrary);
if (refreshLibBtn) refreshLibBtn.addEventListener("click", loadSiteLibrary);
overlay.addEventListener("mousedown", (e) => {
    if (!drawMode || e.target !== overlay) return;
    e.preventDefault();
    const rect = overlay.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    const label = drawMode === "delogo" ? "Чуже лого" : "Реклама";
    const temp = document.createElement("div");
    temp.className = "studio-box " + drawMode;
    temp.style.left = (startX / rect.width * 100).toFixed(2) + "%";
    temp.style.top = (startY / rect.height * 100).toFixed(2) + "%";
    temp.style.width = "0%";
    temp.style.height = "0%";
    overlay.appendChild(temp);

    const onMove = (ev) => {
      const curX = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
      const curY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
      const x = Math.min(startX, curX);
      const y = Math.min(startY, curY);
      const w = Math.abs(curX - startX);
      const h = Math.abs(curY - startY);
      temp.style.left = (x / rect.width * 100).toFixed(2) + "%";
      temp.style.top = (y / rect.height * 100).toFixed(2) + "%";
      temp.style.width = (w / rect.width * 100).toFixed(2) + "%";
      temp.style.height = (h / rect.height * 100).toFixed(2) + "%";
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      const xPct = parseFloat(temp.style.left);
      const yPct = parseFloat(temp.style.top);
      const wPct = parseFloat(temp.style.width);
      const hPct = parseFloat(temp.style.height);
      temp.remove();
      if (wPct > 1 && hPct > 1) { createBox(drawMode, label, xPct, yPct, wPct, hPct); } else { createBox(drawMode, label, Math.max(0, xPct - 5), Math.max(0, yPct - 4), 12, 9); }
      setDrawMode(null);
      if (copyStatus) copyStatus.textContent = "✅ Ділянку виділено! Можеш підправити краї або згенерувати команду.";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  openBtn.addEventListener("click", () => {
modal.style.display = "flex";
renderIntervals();
if (siteVideosCache.length === 0) loadSiteLibrary();
});
closeBtn.addEventListener("click", () => {
modal.style.display = "none";
video.pause();
});
fileInput.addEventListener("change", (e) => {
const f = e.target.files[0];
if (!f) return;
currentFileName = f.name;
video.src = URL.createObjectURL(f);
video.onloadedmetadata = () => {
resLabel.textContent = video.videoWidth + "x" + video.videoHeight + " | " + fmtTime(video.duration);
};
});
let drawMode = null;
  const setDrawMode = (mode) => {
    drawMode = (drawMode === mode) ? null : mode;
    overlay.classList.toggle("drawing", !!drawMode);
    document.getElementById("addDelogoBtn").classList.toggle("active-draw", drawMode === "delogo");
    document.getElementById("addAdZoneBtn").classList.toggle("active-draw", drawMode === "adblur");
    if (drawMode && copyStatus) copyStatus.textContent = "🖱️ Затисни ліву кнопку миші на кадрі відео та розтягни прямокутник!";
  };
  document.getElementById("addDelogoBtn").addEventListener("click", () => setDrawMode("delogo"));
document.getElementById("clearDelogoBtn").addEventListener("click", () => {
boxes.filter(b => b.type !== "ourlogo").forEach(b => b.el.remove());
boxes = boxes.filter(b => b.type === "ourlogo");
});
document.getElementById("addAdZoneBtn").addEventListener("click", () => setDrawMode("adblur"));
document.getElementById("addAdTimeBtn").addEventListener("click", () => {
const cur = video.currentTime || 0;
adIntervals.push({ start: fmtTime(cur), end: fmtTime(cur + 25) });
renderIntervals();
});
document.getElementById("toggleOurLogoBtn").addEventListener("click", () => {
if (ourLogoActive) {
boxes.filter(b => b.type === "ourlogo").forEach(b => b.el.remove());
boxes = boxes.filter(b => b.type !== "ourlogo");
ourLogoActive = false;
} else {
ourLogoScale = 1.00;
createBox("ourlogo", "Наш лого", 4, 4, BASE_LOGO_W_PCT, BASE_LOGO_H_PCT);
adjustLogoScale(0);
ourLogoActive = true;
}
});
document.getElementById("logoScaleDownBtn").addEventListener("click", () => adjustLogoScale(-0.01));
document.getElementById("logoScaleUpBtn").addEventListener("click", () => adjustLogoScale(0.01));
document.getElementById("ourLogoOpacity").addEventListener("input", (e) => {
const logoBox = boxes.find(b => b.type === "ourlogo");
if (logoBox) logoBox.el.style.opacity = (e.target.value / 100).toFixed(2);
});
document.getElementById("genFfmpegBtn").addEventListener("click", () => {
const vw = video.videoWidth || 1280;
const vh = video.videoHeight || 720;
const vRect = video.getBoundingClientRect();
const delogoMode = document.getElementById("delogoMode").value;
const opacity = (document.getElementById("ourLogoOpacity").value / 100).toFixed(2);
const getCoords = (el) => {
const r = el.getBoundingClientRect();
const x = Math.max(0, Math.round(((r.left - vRect.left) / vRect.width) * vw));
const y = Math.max(0, Math.round(((r.top - vRect.top) / vRect.height) * vh));
let w = Math.max(8, Math.round((r.width / vRect.width) * vw));
let h = Math.max(8, Math.round((r.height / vRect.height) * vh));
if (w % 2 !== 0) w--;
if (h % 2 !== 0) h--;
return { x, y, w, h };
};
let filters = new Array();
let lastLabel = "[0:v]";
let step = 0;
boxes.filter(b => b.type === "delogo").forEach(b => {
const { x, y, w, h } = getCoords(b.el);
step++;
const next = "[v" + step + "]";
if (delogoMode === "delogo") {
filters.push(lastLabel + "delogo=x=" + x + ":y=" + y + ":w=" + w + ":h=" + h + next);
} else {
const blurL = "[bl" + step + "]";
filters.push(lastLabel + "split=2[base" + step + "][tmp" + step + "];[tmp" + step + "]crop=" + w + ":" + h + ":" + x + ":" + y + ",boxblur=18:3" + blurL + ";[base" + step + "]" + blurL + "overlay=" + x + ":" + y + next);
}
lastLabel = next;
});
const enableExpr = adIntervals
.map(iv => "between(t," + parseSec(iv.start) + "," + parseSec(iv.end) + ")")
.join("+");
boxes.filter(b => b.type === "adblur").forEach(b => {
if (!enableExpr) return;
const { x, y, w, h } = getCoords(b.el);
step++;
const blurL = "[adbl" + step + "]";
const next = "[v" + step + "]";
filters.push(lastLabel + "split=2[adbase" + step + "][adtmp" + step + "];[adtmp" + step + "]crop=" + w + ":" + h + ":" + x + ":" + y + ",boxblur=22:4" + blurL + ";[adbase" + step + "]" + blurL + "overlay=" + x + ":" + y + ":enable='" + enableExpr + "'" + next);
lastLabel = next;
});
const ourBox = boxes.find(b => b.type === "ourlogo");
let inputs = '-i "' + currentFileName + '"';
if (ourBox) {
const { x, y, w } = getCoords(ourBox.el);
inputs += ' -i "C:\Users\Dell\Documents\GitHub\BanderiZZation\banderlogo.png"';
step++;
const next = "[v" + step + "]";
filters.push("[1:v]scale=" + w + ":-1,format=rgba,colorchannelmixer=aa=" + opacity + "[wm];" + lastLabel + "[wm]overlay=" + x + ":" + y + next);
lastLabel = next;
}
const outName = "clean_" + currentFileName.replace(/.[^.]+$/, "") + ".mp4";
const cmd = filters.length === 0
? "# Додай хоча б одну зону або наш логотип!"
: 'ffmpeg -y ' + inputs + ' -filter_complex "' + filters.join(";") + '" -map "' + lastLabel + '" -map 0:a? -c:v libx264 -crf 20 -preset fast -c:a copy "' + outName + '"';
cmdOut.value = cmd;
navigator.clipboard.writeText(cmd).then(() => {
copyStatus.textContent = "✅ Команду скопійовано! Встав її в PowerShell у папці з відео.";
}).catch(() => {
copyStatus.textContent = "Скопіюй команду з поля вище та запусти в PowerShell.";
});
});
})();




// ===================================================================

// ===================================================================
// ПОВНОЕКРАННИЙ РЕДАКТОР ВИДАЛЕННЯ ЛОГОТИПІВ (ESC / ENTER) + ЗБЕРЕЖЕННЯ
// ===================================================================
(function initFullscreenDelogo() {
  const studioModal = document.getElementById("videoStudioModal");
  const studioVideo = document.getElementById("studioVideo");
  const addDelogoBtn = document.getElementById("addDelogoBtn");
  const studioOverlay = document.getElementById("studioOverlay");
  const copyStatus = document.getElementById("studioCopyStatus");
  if (!studioModal || !studioVideo || !addDelogoBtn) return;

  addDelogoBtn.textContent = "✂️ Видалити лого (На весь екран)";
  const genBtn = document.getElementById("genFfmpegBtn");
  const saveToSiteBtn = document.createElement("button");
  saveToSiteBtn.type = "button";
  saveToSiteBtn.className = "studio-btn green";
  saveToSiteBtn.style.flex = "1";
  saveToSiteBtn.textContent = "💾 Застосувати блюр у плеєрі сайту";
  if (genBtn && genBtn.parentElement) {
    genBtn.parentElement.appendChild(saveToSiteBtn);
  }

  const fsWrap = document.createElement("div");
  fsWrap.id = "fsDelogoOverlay";
  fsWrap.innerHTML =
    "<div class='fs-delogo-toolbar'>" +
      "<div class='fs-delogo-hint'>🖱️ Обведи логотип мишкою → натисни <kbd>Enter</kbd> щоб заблюрити (<kbd>Esc</kbd> — відміна)</div>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;'>" +
        "<button type='button' class='studio-btn yellow' id='fsAddMoreBtn'>+ Видалити ще лого</button>" +
        "<button type='button' class='studio-btn gray' id='fsClearAllBtn'>Очистити всі</button>" +
        "<button type='button' class='studio-btn green' id='fsDoneBtn'>✅ Готово (повернутись в адмінку)</button>" +
      "</div>" +
    "</div>" +
    "<div class='fs-delogo-stage' id='fsDelogoStage'>" +
      "<canvas id='fsDelogoCanvas'></canvas>" +
      "<div id='fsDelogoBoxesLayer'></div>" +
    "</div>";
  document.body.appendChild(fsWrap);

  const fsStage = document.getElementById("fsDelogoStage");
  const fsCanvas = document.getElementById("fsDelogoCanvas");
  const fsLayer = document.getElementById("fsDelogoBoxesLayer");
  const ctx = fsCanvas.getContext("2d");

  let savedMasks = new Array();
  let draftBox = null;
  let isDrawing = false;
  let sx = 0, sy = 0;

  function syncLayerSize() {
    const r = fsCanvas.getBoundingClientRect();
    fsLayer.style.width = r.width + "px";
    fsLayer.style.height = r.height + "px";
  }

  function renderFsBoxes() {
    fsLayer.innerHTML = "";
    savedMasks.forEach((m, idx) => {
      const box = document.createElement("div");
      box.className = "fs-mask-box confirmed";
      box.style.left = m.x + "%";
      box.style.top = m.y + "%";
      box.style.width = m.w + "%";
      box.style.height = m.h + "%";

      const del = document.createElement("button");
      del.type = "button";
      del.className = "fs-mask-del";
      del.textContent = "✕";
      del.onclick = (e) => {
        e.stopPropagation();
        savedMasks.splice(idx, 1);
        renderFsBoxes();
      };
      box.appendChild(del);
      fsLayer.appendChild(box);
    });
  }

    function alignMainOverlayToVideo() {
    if (!studioOverlay || !studioVideo || !studioVideo.parentElement) return;
    const host = studioVideo.parentElement;
    const hw = host.clientWidth, hh = host.clientHeight;
    if (!hw || !hh) return;
    const aspect = (studioVideo.videoWidth && studioVideo.videoHeight) ? (studioVideo.videoWidth / studioVideo.videoHeight) : (4 / 3);
    let rw = hw, rh = hh, rx = 0, ry = 0;
    if (hw / hh > aspect) { rw = hh * aspect; rx = (hw - rw) / 2; }
    else { rh = hw / aspect; ry = (hh - rh) / 2; }
    studioOverlay.style.left = rx + "px";
    studioOverlay.style.top = ry + "px";
    studioOverlay.style.width = rw + "px";
    studioOverlay.style.height = rh + "px";
    studioOverlay.style.right = "auto";
    studioOverlay.style.bottom = "auto";
  }
  studioVideo.addEventListener("loadedmetadata", alignMainOverlayToVideo);
  window.addEventListener("resize", alignMainOverlayToVideo);
  setInterval(alignMainOverlayToVideo, 500);

  function syncMasksToMainStudio() {
    if (!studioOverlay) return;
    alignMainOverlayToVideo();
    studioOverlay.querySelectorAll(".studio-box.delogo").forEach(el => el.remove());
    savedMasks.forEach((m, idx) => {
      const el = document.createElement("div");
      el.className = "studio-box delogo";
      el.style.left = m.x + "%";
      el.style.top = m.y + "%";
      el.style.width = m.w + "%";
      el.style.height = m.h + "%";
      el.style.cursor = "move";
      el.style.pointerEvents = "auto";
      el.innerHTML = "<span>" + (idx + 1) + "</span>";
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const r = studioOverlay.getBoundingClientRect();
        const startX = e.clientX, startY = e.clientY;
        const origX = m.x, origY = m.y;
        const onMove = (ev) => {
          const dx = ((ev.clientX - startX) / r.width) * 100;
          const dy = ((ev.clientY - startY) / r.height) * 100;
          m.x = Math.max(0, Math.min(100 - m.w, +(origX + dx).toFixed(2)));
          m.y = Math.max(0, Math.min(100 - m.h, +(origY + dy).toFixed(2)));
          el.style.left = m.x + "%";
          el.style.top = m.y + "%";
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });
      studioOverlay.appendChild(el);
    });
  }

  function openFullscreenEditor() {
    studioVideo.pause();
    const vw = studioVideo.videoWidth || 1280;
    const vh = studioVideo.videoHeight || 720;
    fsCanvas.width = vw;
    fsCanvas.height = vh;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, vw, vh);
    try {
      ctx.drawImage(studioVideo, 0, 0, vw, vh);
    } catch (e) {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, vw, vh);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "24px sans-serif";
      ctx.fillText("Обведи місце логотипа (для живого кадру відкрий файл з диска)", 40, vh / 2);
    }
    fsWrap.style.display = "flex";
    setTimeout(() => {
      syncLayerSize();
      renderFsBoxes();
    }, 30);
  }

  function closeFullscreenEditor() {
    if (draftBox && parseFloat(draftBox.dataset.w || 0) > 0.5 && parseFloat(draftBox.dataset.h || 0) > 0.5) {
      savedMasks.push({ x: parseFloat(draftBox.dataset.x), y: parseFloat(draftBox.dataset.y), w: parseFloat(draftBox.dataset.w), h: parseFloat(draftBox.dataset.h) });
    }
    if (draftBox) { draftBox.remove(); draftBox = null; }
    isDrawing = false;
    fsWrap.style.display = "none";
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); }
    syncMasksToMainStudio();
  }

  addDelogoBtn.addEventListener("click", (e) => {
    e.stopImmediatePropagation();
    openFullscreenEditor();
  }, true);

  window.addEventListener("resize", () => {
    if (fsWrap.style.display === "flex") syncLayerSize();
  });

  fsStage.addEventListener("mousedown", (e) => {
    if (e.target.classList.contains("fs-mask-del")) return;
    const r = fsLayer.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    if (draftBox) { draftBox.remove(); draftBox = null; }

    isDrawing = true;
    sx = e.clientX - r.left;
    sy = e.clientY - r.top;

    draftBox = document.createElement("div");
    draftBox.className = "fs-mask-box";
    draftBox.style.left = (sx / r.width * 100).toFixed(2) + "%";
    draftBox.style.top = (sy / r.height * 100).toFixed(2) + "%";
    draftBox.style.width = "0%";
    draftBox.style.height = "0%";
    fsLayer.appendChild(draftBox);
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDrawing || !draftBox) return;
    const r = fsLayer.getBoundingClientRect();
    const cx = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const cy = Math.max(0, Math.min(r.height, e.clientY - r.top));
    const x = Math.min(sx, cx);
    const y = Math.min(sy, cy);
    const w = Math.abs(cx - sx);
    const h = Math.abs(cy - sy);

    draftBox.dataset.x = (x / r.width * 100).toFixed(2);
    draftBox.dataset.y = (y / r.height * 100).toFixed(2);
    draftBox.dataset.w = (w / r.width * 100).toFixed(2);
    draftBox.dataset.h = (h / r.height * 100).toFixed(2);

    draftBox.style.left = draftBox.dataset.x + "%";
    draftBox.style.top = draftBox.dataset.y + "%";
    draftBox.style.width = draftBox.dataset.w + "%";
    draftBox.style.height = draftBox.dataset.h + "%";
  });

  window.addEventListener("mouseup", () => {
    if (!isDrawing) return;
    isDrawing = false;
  });

  window.addEventListener("keydown", (e) => {
    if (fsWrap.style.display !== "flex") return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (draftBox) {
        draftBox.remove();
        draftBox = null;
        isDrawing = false;
      } else {
        closeFullscreenEditor();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (draftBox && parseFloat(draftBox.dataset.w || 0) > 0.5 && parseFloat(draftBox.dataset.h || 0) > 0.5) {
        savedMasks.push({
          x: parseFloat(draftBox.dataset.x),
          y: parseFloat(draftBox.dataset.y),
          w: parseFloat(draftBox.dataset.w),
          h: parseFloat(draftBox.dataset.h)
        });
        draftBox.remove();
        draftBox = null;
        renderFsBoxes();
      }
    }
  });

  document.getElementById("fsAddMoreBtn").addEventListener("click", () => {
    if (draftBox) { draftBox.remove(); draftBox = null; }
  });
  document.getElementById("fsClearAllBtn").addEventListener("click", () => {
    savedMasks = new Array();
    if (draftBox) { draftBox.remove(); draftBox = null; }
    renderFsBoxes();
  });
  document.getElementById("fsDoneBtn").addEventListener("click", closeFullscreenEditor);

  saveToSiteBtn.addEventListener("click", async () => {
    const activeItem = document.querySelector(".studio-lib-item.active");
    if (!activeItem) {
      if (copyStatus) copyStatus.textContent = "⚠️ Спочатку вибери фільм зі списку під плеєром, щоб зберегти для нього блюр!";
      return;
    }
    const labelText = activeItem.querySelector(".studio-lib-title").textContent;
    const pipeIdx = labelText.lastIndexOf("|"); const fileName = (pipeIdx !== -1 ? labelText.slice(pipeIdx + 1) : labelText).replace(/\)\s*$/, "").trim();
    const isCartoon = activeItem.querySelector(".studio-lib-badge").classList.contains("cartoons");
    const table = isCartoon ? "cartoons" : "movies";

    if (!fileName) return;
    saveToSiteBtn.disabled = true;
    saveToSiteBtn.textContent = "Зберігаємо...";

    const sbUrl = "https://bmwzzvrmkupwimhvzzqe." + "supabase.co";
    const sbKey = "sb_publishable_AlkDR5OTAyQjce5VYnLFOg_RlENaNLu";
    const headers = {
      apikey: sbKey,
      Authorization: "Bearer " + sbKey,
      "Content-Type": "application/json",
      Prefer: "return=representation"
    };

    try {
      let getRes = await fetch(sbUrl + "/rest/v1/" + table + "?videoFileName=eq." + encodeURIComponent(fileName) + "&select=id,description", { headers }); let rows = await getRes.json(); if (!rows || rows.length === 0) { const stem = fileName.replace(/\.[^.]+$/, "").slice(0, 28); getRes = await fetch(sbUrl + "/rest/v1/" + table + "?videoFileName=ilike." + encodeURIComponent("*" + stem + "*") + "&select=id,description", { headers }); rows = await getRes.json(); }
      if (!rows || rows.length === 0) throw new Error("Запис не знайдено в базі");

      const rec = rows[0];
      const tagStart = String.fromCharCode(60) + "!--BZ_MASKS:";
      const tagEnd = "--" + String.fromCharCode(62);
      let cleanDesc = rec.description || "";
      const sIdx = cleanDesc.indexOf(tagStart);
      if (sIdx !== -1) cleanDesc = cleanDesc.slice(0, sIdx).trim();

let ourLogoCfg = null;
const ourEl = studioOverlay ? studioOverlay.querySelector(".studio-box.ourlogo") : null;
if (ourEl) {
ourLogoCfg = {
x: parseFloat(ourEl.style.left),
y: parseFloat(ourEl.style.top),
w: parseFloat(ourEl.style.width),
opacity: parseFloat(ourEl.style.opacity || 0.85)
};
}
let finalMasks = Array.isArray(savedMasks) && savedMasks.length ? savedMasks : [];
if (!finalMasks.length && studioOverlay) {
  studioOverlay.querySelectorAll(".studio-box.delogo").forEach(b => {
    finalMasks.push({ x: parseFloat(b.style.left), y: parseFloat(b.style.top), w: parseFloat(b.style.width), h: parseFloat(b.style.height) });
  });
}
const payloadObj = { delogo: finalMasks, ourLogo: ourLogoCfg };
const newDesc = (finalMasks.length === 0 && !ourLogoCfg)
? cleanDesc
: (cleanDesc + "\n" + tagStart + JSON.stringify(payloadObj) + tagEnd).trim();
const updRes = await fetch(sbUrl + "/rest/v1/" + table + "?id=eq." + rec.id, {
method: "PATCH",
headers,
body: JSON.stringify({ description: newDesc })
});
if (!updRes.ok) throw new Error("Помилка оновлення бази");
if (copyStatus) copyStatus.textContent = "✅ Готово! Плеєр на сайті тепер автоматично блюрить вибрані логотипи для цього фільму!";
} catch (err) {
if (copyStatus) copyStatus.textContent = "❌ Помилка збереження: " + err.message;
} finally {
saveToSiteBtn.disabled = false;
saveToSiteBtn.textContent = "💾 Застосувати блюр у плеєрі сайту";
}
});
})();

;(function(){
  function fitOverlay() {
    const v = document.getElementById("studioVideo");
    const ov = document.getElementById("studioOverlay");
    if (!v || !ov || !v.parentElement) return;
    const host = v.parentElement;
    const hw = host.clientWidth, hh = host.clientHeight;
    if (!hw || !hh) return;
    const ar = (v.videoWidth && v.videoHeight) ? (v.videoWidth / v.videoHeight) : (4 / 3);
    let rw = hw, rh = hh, rx = 0, ry = 0;
    if (hw / hh > ar) { rw = hh * ar; rx = (hw - rw) / 2; }
    else { rh = hw / ar; ry = (hh - rh) / 2; }
    ov.style.left = rx + "px";
    ov.style.top = ry + "px";
    ov.style.width = rw + "px";
    ov.style.height = rh + "px";
    ov.style.right = "auto";
    ov.style.bottom = "auto";
  }
  setInterval(fitOverlay, 300);
  window.addEventListener("resize", fitOverlay);
  const obs = new MutationObserver(() => {
    const ov = document.getElementById("studioOverlay");
    if (!ov) return;
    ov.querySelectorAll(".studio-box.delogo").forEach((el) => {
      if (el.dataset.dragReady) return;
      el.dataset.dragReady = "1";
      el.style.cursor = "move";
      el.style.pointerEvents = "auto";
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const r = ov.getBoundingClientRect();
        const sx = e.clientX, sy = e.clientY;
        const ox = parseFloat(el.style.left) || 0;
        const oy = parseFloat(el.style.top) || 0;
        const w = parseFloat(el.style.width) || 10;
        const h = parseFloat(el.style.height) || 10;
        const mv = (ev) => {
          const nx = Math.max(0, Math.min(100 - w, +(ox + ((ev.clientX - sx) / r.width) * 100).toFixed(2)));
          const ny = Math.max(0, Math.min(100 - h, +(oy + ((ev.clientY - sy) / r.height) * 100).toFixed(2)));
          el.style.left = nx + "%";
          el.style.top = ny + "%";
        };
        const up = () => {
          window.removeEventListener("mousemove", mv);
          window.removeEventListener("mouseup", up);
        };
        window.addEventListener("mousemove", mv);
        window.addEventListener("mouseup", up);
      });
    });
  });
  setTimeout(() => {
    const ov = document.getElementById("studioOverlay");
    if (ov) obs.observe(ov, { childList: true });
    fitOverlay();
  }, 500);
})();