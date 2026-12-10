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
      el("div", { class: "modal-title" }, "🎬 Відеостудія: Видалення лого, свій логотип (скрол 0.01) та блюр реклами"),
      el("div", { class: "window-controls" }, "<button id='closeStudioBtn' title='Закрити'>✕</button>")
    );

    const body = el("div", { class: "studio-body" });
    const left = el("div");
    left.append(
      el("div", { class: "studio-row", style: "margin-bottom:8px;margin-top:0;" }, "<input type='file' id='studioFileInput' accept='video/*' style='flex:1;padding:6px;'><span id='studioResLabel' style='color:#94a3b8;font-size:0.8rem;'>Відео не вибрано</span>"),
      el("div", { class: "studio-stage-wrap" }, "<video id='studioVideo' controls playsinline crossorigin='anonymous'></video><div id='studioOverlay'></div>"),
      el("p", { style: "color:#94a3b8;font-size:0.8rem;margin:6px 0 0 0;" }, "💡 Перетягуй рамки мишкою. Наведи на наш логотип і крути коліщатко миші для масштабу (крок 0.01). Подвійний клік — видалити рамку."),
      el("div", { class: "studio-site-library" },
        "<div class='studio-lib-header'>" +
          "<h4>📺 Фільми та мультфільми вже на сайті (натисни для завантаження в плеєр)</h4>" +
          "<div style='display:flex;gap:6px;'>" +
            "<select id='studioLibFilter' style='width:auto;padding:4px 8px;font-size:0.8rem;'><option value='all'>Усі</option><option value='movies'>Кіноскоп</option><option value='cartoons'>Мультоскоп</option></select>" +
            "<button type='button' class='studio-btn gray' id='refreshSiteLibBtn' style='padding:4px 8px;'>🔄</button>" +
          "</div>" +
        "</div>" +
        "<div id='studioLibList' class='studio-lib-list'><span style='color:#94a3b8;font-size:0.82rem;'>Завантаження списку...</span></div>"
      )
    );

    const right = el("div", { class: "studio-panel" });
    right.append(
      el("div", { class: "studio-section" }, "<h4>1. Чужий логотип (на весь фільм)</h4><div class='studio-row'><button type='button' class='studio-btn red' id='addDelogoBtn'>+ Зона затирання</button><select id='delogoMode' style='width:auto;padding:5px;'><option value='boxblur'>Сильний блюр</option><option value='delogo'>Delogo (згладжування)</option></select><button type='button' class='studio-btn gray' id='clearDelogoBtn'>Очистити</button></div>"),
      el("div", { class: "studio-section" }, "<h4>2. Спливаюча реклама / рядок (по таймкодах)</h4><div class='studio-row'><button type='button' class='studio-btn yellow' id='addAdZoneBtn'>+ Зона реклами</button><button type='button' class='studio-btn gray' id='addAdTimeBtn'>+ Інтервал часу</button></div><div id='adTimesList'></div>"),
      el("div", { class: "studio-section" }, "<h4>3. Наш логотип (banderlogo.png)</h4><div class='studio-row'><button type='button' class='studio-btn green' id='toggleOurLogoBtn'>Увімк / Вимк наш лого</button><span class='studio-scale-badge' id='ourLogoScaleLabel' title='Крути скрол над логотипом'>Масштаб: 1.00x</span></div><div class='studio-row'><label style='margin:0;display:inline-flex;align-items:center;gap:4px;'>Прозорість: <input type='range' id='ourLogoOpacity' min='20' max='100' value='85' style='width:95px;'></label></div>"),
      el("div", { class: "studio-section" }, "<h4>4. Команда для PowerShell (FFmpeg)</h4><div class='studio-row' style='margin-bottom:6px;'><button type='button' class='studio-btn purple' id='genFfmpegBtn' style='flex:1;'>⚡ Згенерувати та скопіювати команду</button></div><textarea id='ffmpegCmdOutput' readonly placeholder='Тут зявиться команда для запуску в PowerShell у папці з фільмом...'></textarea><span id='studioCopyStatus' style='color:#4ade80;font-size:0.8rem;'></span>")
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

  function updateLogoScaleUI(logoBox) {
    if (scaleLabel) scaleLabel.textContent = "Масштаб: " + ourLogoScale.toFixed(2) + "x";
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
      btnSnapStart.title = "Взяти поточний час відео";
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
      btnSnapEnd.title = "Взяти поточний час відео";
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
        const delta = e.deltaY < 0 ? 0.01 : -0.01;
        ourLogoScale = Math.max(0.10, Math.min(3.50, Math.round((ourLogoScale + delta) * 100) / 100));
        updateLogoScaleUI(boxObj);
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
if (scaleLabel) scaleLabel.textContent = "Масштаб: " + ourLogoScale.toFixed(2) + "x";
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
libList.innerHTML = "Помилка завантаження списку: " + err.message + "";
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
resLabel.textContent = "Отримуємо потік для: " + item.videoFileName + "...";
currentFileName = item.videoFileName;
try {
const apiBase = "https://banderizzation-backend." + "onrender.com";
const resp = await fetch(apiBase + encodeURIComponent(item.videoFileName));
const data = await resp.json();
if (!data.url) throw new Error(data.error || "Не отримано URL");
video.src = data.url;
video.onloadedmetadata = () => {
resLabel.textContent = video.videoWidth + "x" + video.videoHeight + " | " + fmtTime(video.duration);
};
} catch (e) {
resLabel.textContent = "Помилка відео (відкрий через сайт або вибери файл локально): " + e.message;
}
};
libList.appendChild(row);
});
}
if (libFilter) libFilter.addEventListener("change", renderSiteLibrary);
if (refreshLibBtn) refreshLibBtn.addEventListener("click", loadSiteLibrary);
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
document.getElementById("addDelogoBtn").addEventListener("click", () => createBox("delogo", "Чуже лого", 78, 5, 16, 10));
document.getElementById("clearDelogoBtn").addEventListener("click", () => {
boxes.filter(b => b.type !== "ourlogo").forEach(b => b.el.remove());
boxes = boxes.filter(b => b.type === "ourlogo");
});
document.getElementById("addAdZoneBtn").addEventListener("click", () => createBox("adblur", "Реклама (таймкод)", 10, 78, 80, 14));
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
updateLogoScaleUI(boxes.find(b => b.type === "ourlogo"));
ourLogoActive = true;
}
});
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
