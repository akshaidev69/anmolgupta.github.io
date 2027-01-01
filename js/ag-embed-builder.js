/* Builder for the AG Toolkit "fit to upload limit" embed (/tools/embed-on-your-site/).
   By Anmol Gupta. Builds the iframe code and live preview. No tracking. */
(function () {
  'use strict';
  var BASE = 'https://iamanmolgupta.com/tools/embed/';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function limitParts() {
    var preset = $('b-preset').value;
    var n, unit;
    if (preset === 'custom') {
      n = parseFloat($('b-custom').value);
      unit = $('b-unit').value;
      if (!(n > 0)) n = 200;
    } else {
      var m = preset.match(/^([0-9.]+)(kb|mb)$/);
      n = parseFloat(m[1]); unit = m[2];
    }
    n = Math.round(n * 100) / 100;
    var kb = unit === 'mb' ? n * 1000 : n;
    if (kb < 5) { kb = 5; n = unit === 'mb' ? 0.005 : 5; }
    return { param: n + unit, label: n + ' ' + unit.toUpperCase() };
  }

  function build() {
    var lim = limitParts();
    var type = $('b-type').value;
    var theme = $('b-theme').value;
    var h = parseInt($('b-height').value, 10);
    if (!(h >= 360)) h = 360;
    if (h > 1400) h = 1400;
    var credit = $('b-credit').checked;
    $('b-custom-wrap').hidden = $('b-preset').value !== 'custom';

    var q = 'limit=' + encodeURIComponent(lim.param);
    if (type) q += '&type=' + type;
    if (theme === 'dark') q += '&theme=dark';
    if (!credit) q += '&credit=0';

    var what = type === 'pdf' ? 'a PDF' : (type === 'image' ? 'an image' : 'a PDF or image');
    var title = 'Fit ' + what + ' under ' + lim.label;
    var code = '<iframe src="' + BASE + '?' + q + '" width="100%" height="' + h + '" style="border:0;max-width:600px" loading="lazy" title="' + esc(title) + '"></iframe>';
    if (credit) code += '\n<p style="font-size:12px">Free tool by <a href="https://iamanmolgupta.com/tools/" rel="nofollow noopener" target="_blank">AG Toolkit by Anmol Gupta</a></p>';
    $('b-code').textContent = code;
    var prev = $('b-prev');
    prev.style.height = h + 'px';
    preview(q);
    $('b-copied').textContent = '';
  }

  function copy() {
    var text = $('b-code').textContent;
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      $('b-copied').textContent = ok ? 'Copied' : 'Select the code and copy it';
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { $('b-copied').textContent = 'Copied'; }, fallback);
    } else fallback();
  }

  /* Live preview. The site's CSP (frame-src) does not allow framing even same-origin pages,
     so the preview uses iframe srcdoc: the widget HTML is fetched from /tools/embed/ and shown
     with a <base> that carries the chosen options. Third-party sites embed the normal URL. */
  var widgetHtml = null, lastQ = null, pendingQ = null;
  function preview(q) {
    pendingQ = q;
    if (widgetHtml === null) {
      if (widgetHtml === false) return;
      widgetHtml = false;
      fetch('/tools/embed/', { credentials: 'omit' }).then(function (r) { return r.ok ? r.text() : Promise.reject(new Error('preview')); }).then(function (t) {
        widgetHtml = t; if (pendingQ !== null) preview(pendingQ);
      }).catch(function () {
        $('b-prev-note').textContent = 'The preview could not be loaded. The code below still works on your site.';
      });
      return;
    }
    if (widgetHtml === false || q === lastQ) return;
    lastQ = q;
    var base = '<base href="' + location.origin + '/tools/embed/?' + q.replace(/"/g, '') + '">';
    $('b-prev').srcdoc = widgetHtml.replace('<head>', '<head>' + base);
  }

  function init() {
    ['b-preset', 'b-custom', 'b-unit', 'b-type', 'b-theme', 'b-height', 'b-credit'].forEach(function (id) {
      $(id).addEventListener('input', build); $(id).addEventListener('change', build);
    });
    $('b-copy').addEventListener('click', copy);
    build();
    document.documentElement.setAttribute('data-builder-ready', '1');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
