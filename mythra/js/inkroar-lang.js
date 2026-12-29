/* Mythra: INKROAR English / 中文 edition switch.
   Adds a language switch to the INKROAR detail page and reader, swaps the reader
   page images to the Chinese edition, and shows a "中文 / Chinese" badge on cards.
   Data lives in catalog.json -> comic.editions (inkroar-part1). Does not touch app.min.js. */
(function () {
  "use strict";
  var ID = "inkroar-part1";
  var KEY = "mythra_inkroar_lang";
  var EN_DIR = "assets/comics/inkroar-part1/";
  var ZH_DIR = "assets/comics/inkroar-part1-zh/";
  var comic = null;
  var lang = "en";
  try { if (localStorage.getItem(KEY) === "zh") lang = "zh"; } catch (_) {}

  function zh() { return comic && comic.editions && comic.editions.zh; }
  function isZh() { return lang === "zh" && !!zh(); }

  function hashInfo() {
    var h = String(location.hash || "").replace(/^#\/?/, "");
    var parts = h.split("?")[0].split("/").filter(Boolean);
    var head = (parts[0] || "").toLowerCase();
    var id = parts[1] || "";
    try { id = decodeURIComponent(id); } catch (_) {}
    return { head: head, id: id };
  }

  function setText(el, txt, isZhLang) {
    if (!el) return;
    if (el.textContent !== txt) el.textContent = txt;
    if (isZhLang) { if (el.getAttribute("lang") !== "zh-Hans") el.setAttribute("lang", "zh-Hans"); }
    else if (el.hasAttribute("lang")) el.removeAttribute("lang");
  }

  /* ---------- badges on cards / hero ---------- */
  function addBadges() {
    var cards = document.querySelectorAll('.comic-card[data-comic-id="' + ID + '"] .cover-wrap');
    for (var i = 0; i < cards.length; i++) {
      if (!cards[i].querySelector(".ink-lang-badge")) {
        var s = document.createElement("span");
        s.className = "ink-lang-badge";
        s.innerHTML = '<span lang="zh-Hans">中文</span> / Chinese';
        s.title = "Available in English and 中文 (Chinese)";
        cards[i].appendChild(s);
      }
    }
    var posters = document.querySelectorAll('.hx-poster[data-hx-info="' + ID + '"]');
    for (var j = 0; j < posters.length; j++) {
      if (!posters[j].querySelector(".ink-lang-badge")) {
        var b = document.createElement("span");
        b.className = "ink-lang-badge ink-lang-badge-hero";
        b.innerHTML = '<span lang="zh-Hans">中文</span> / Chinese';
        posters[j].appendChild(b);
      }
    }
  }

  /* ---------- switch control ---------- */
  function switchHTML(where) {
    return '<div class="ink-lang ink-lang-' + where + '" role="group" aria-label="INKROAR edition language">' +
      '<span class="ink-lang-globe" aria-hidden="true">&#127760;</span>' +
      '<button type="button" class="ink-lang-opt" data-ink-lang="en" aria-pressed="false">English</button>' +
      '<button type="button" class="ink-lang-opt" data-ink-lang="zh" lang="zh-Hans" aria-pressed="false">中文</button>' +
      '</div>';
  }
  function syncSwitches() {
    var opts = document.querySelectorAll(".ink-lang-opt");
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute("data-ink-lang") === lang;
      opts[i].classList.toggle("active", on);
      opts[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  /* ---------- detail page ---------- */
  function applyDetail() {
    var view = document.getElementById("view-detail");
    var dc = document.getElementById("detailContent");
    if (!view || !dc || !zh()) return;
    var hi = hashInfo();
    var onDetail = view.classList.contains("active") && hi.id === ID && (hi.head === "comic" || hi.head === "detail");
    var info = dc.querySelector(".detail-info");
    if (!onDetail || !info) return;
    var sw = info.querySelector(".ink-lang-detail");
    if (!sw) {
      var holder = document.createElement("div");
      holder.innerHTML = '<div class="detail-lang-strip ink-lang-strip" id="inkLangStrip"><span class="dls-icon" aria-hidden="true">&#127760;</span>' +
        '<span class="dls-text"><b>Available in 2 Languages:</b> English <i aria-hidden="true">&middot;</i> <span lang="zh-Hans">中文</span> (Chinese)</span>' +
        switchHTML("detail") + '</div>';
      var strip = holder.firstChild;
      var actions = info.querySelector(".hero-actions");
      if (actions) info.insertBefore(strip, actions); else info.appendChild(strip);
    }
    var z = isZh();
    var d = z ? zh() : comic;
    setText(info.querySelector("h1"), d.title, z);
    var sub = info.querySelector(".detail-subtitle");
    if (sub && d.subtitle) setText(sub, d.subtitle, z);
    setText(info.querySelector(".detail-synopsis"), d.synopsis || "", z);
    var cover = dc.querySelector(".detail-cover-box img");
    if (cover) {
      var want = d.cover || comic.cover;
      if (cover.getAttribute("src") !== want) cover.setAttribute("src", want);
      cover.setAttribute("alt", d.title);
    }
    var head = dc.querySelector(".chapters-head h2");
    if (head) setText(head, z ? "故事章节（" + comic.chapters.length + "）" : "Story Chapters & Acts (" + comic.chapters.length + ")", z);
    var rows = dc.querySelectorAll(".chapter-row");
    for (var i = 0; i < rows.length; i++) {
      var sp = Number(rows[i].getAttribute("data-jump-page") || 0);
      var en = null, zz = null;
      for (var k = 0; k < comic.chapters.length; k++) if (Number(comic.chapters[k].startPage) === sp) { en = comic.chapters[k]; break; }
      if (!en) continue;
      for (var m = 0; m < zh().chapters.length; m++) if (Number(zh().chapters[m].num) === Number(en.num)) { zz = zh().chapters[m]; break; }
      var c = z && zz ? zz : en;
      setText(rows[i].querySelector(".ch-title"), c.title, z);
      var meta = c.date + " · " + c.pages + (c.summary ? " — " + c.summary : "");
      setText(rows[i].querySelector(".ch-meta"), meta, z);
      var cta = rows[i].querySelector(".ch-cta");
      if (cta) setText(cta, z ? "阅读 →" : "Open →", z);
    }
    syncSwitches();
  }

  /* ---------- reader ---------- */
  function readerOpen() {
    var rv = document.getElementById("readerView");
    return !!(rv && rv.classList.contains("active"));
  }
  function swapSrc(img, toZh) {
    var s = img.getAttribute("src") || "";
    var n = s;
    if (toZh) { if (s.indexOf(ZH_DIR) === -1) n = s.replace(EN_DIR, ZH_DIR); }
    else if (s.indexOf(ZH_DIR) !== -1) n = s.replace(ZH_DIR, EN_DIR);
    if (n !== s) img.setAttribute("src", n);
  }
  function applyReader() {
    var rv = document.getElementById("readerView");
    if (!rv || !zh()) return;
    var hi = hashInfo();
    var on = readerOpen() && (hi.head === "read" || hi.head === "reader") && hi.id === ID;
    var hud = rv.querySelector(".reader-hud");
    var wrap = document.getElementById("inkLangWrap");
    if (!on) { if (wrap) wrap.hidden = true; return; }
    if (!wrap && hud) {
      wrap = document.createElement("div");
      wrap.id = "inkLangWrap";
      wrap.className = "ink-lang-wrap";
      wrap.innerHTML = switchHTML("reader");
      var right = hud.querySelector(".hud-right");
      if (right) hud.insertBefore(wrap, right); else hud.appendChild(wrap);
    }
    if (wrap) wrap.hidden = false;
    var z = isZh();
    var imgs = rv.querySelectorAll("#flipBook img, #filmstrip img");
    for (var i = 0; i < imgs.length; i++) swapSrc(imgs[i], z);
    var t = document.getElementById("readerTitle");
    if (t && z) {
      var cur = t.textContent || "";
      var base = zh().title;
      var want = cur;
      if (/HARDCOVER\s*$/.test(cur)) want = base + " · HARDCOVER";
      else if (/Back Cover\s*$/.test(cur)) want = base + " · 封底";
      else want = base;
      if (cur !== want) t.textContent = want;
      if (t.getAttribute("lang") !== "zh-Hans") t.setAttribute("lang", "zh-Hans");
    } else if (t && t.getAttribute("lang") === "zh-Hans") {
      var c2 = t.textContent || "";
      var en = comic.title;
      if (/HARDCOVER\s*$/.test(c2)) t.textContent = en.toUpperCase() + " · HARDCOVER";
      else if (/Back Cover\s*$|封底\s*$/.test(c2)) t.textContent = en + " · Back Cover";
      else t.textContent = en;
      t.removeAttribute("lang");
    }
    syncSwitches();
  }

  var pending = false;
  function applyAll() {
    pending = false;
    try { addBadges(); applyDetail(); applyReader(); } catch (e) { if (window.console) console.warn("inkroar-lang", e); }
  }
  function schedule() {
    if (pending) return;
    pending = true;
    (window.requestAnimationFrame || window.setTimeout)(applyAll);
  }

  function setLang(code) {
    if (code !== "en" && code !== "zh") return;
    lang = code;
    try { localStorage.setItem(KEY, code); } catch (_) {}
    applyAll();
  }

  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-ink-lang]") : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    setLang(b.getAttribute("data-ink-lang"));
  }, true);

  function start(cat) {
    var list = (cat && cat.comics) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === ID) comic = list[i];
    if (!zh()) return;
    if (lang === "zh" && !zh()) lang = "en";
    var mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "src"], characterData: true });
    window.addEventListener("hashchange", schedule);
    window.addEventListener("popstate", schedule);
    window.addEventListener("resize", schedule);
    schedule();
  }

  fetch("data/catalog.json", { cache: "no-cache" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) { if (c) start(c); })
    .catch(function () {});
})();
