/* AG Toolkit "Fit to upload limit" embed widget (/tools/embed/).
   By Anmol Gupta. Runs fully in the visitor's browser. Files are never uploaded.
   No analytics, no cookies, no network calls other than loading its own scripts. */
(function () {
  'use strict';
  var KB = 1000; // matches AG Toolkit: 200 KB = 200,000 bytes
  var MAX_PAGES = 60;
  var $ = function (id) { return document.getElementById(id); };
  // Normal embeds read ?limit=... from the URL. The builder preview on /tools/embed-on-your-site/
  // shows this page through iframe srcdoc (the site CSP does not allow framing pages), and a srcdoc
  // document has no query string, so the options are passed in <base href="...?..."> instead.
  function readParams() {
    if (location.search) return new URLSearchParams(location.search);
    if (location.protocol === 'about:' || location.href === 'about:srcdoc') {
      try { return new URL(document.baseURI).searchParams; } catch (e) { /* ignore */ }
    }
    return new URLSearchParams('');
  }
  var params = readParams();
  var state = { target: 200 * KB, file: null, kind: null, outUrl: null, busy: false, accept: '' };

  function fmt(b) {
    if (b >= 1000 * KB) return (b / (1000 * KB)).toFixed(2) + ' MB';
    if (b >= KB) return (b / KB).toFixed(1) + ' KB';
    return b + ' B';
  }
  function parseSize(v) {
    if (!v) return null;
    var m = String(v).trim().toLowerCase().match(/^([0-9]*\.?[0-9]+)\s*(kb|k|mb|m)?$/);
    if (!m) return null;
    var n = parseFloat(m[1]);
    if (!(n > 0)) return null;
    var unit = m[2] || 'kb';
    var bytes = Math.round(n * (unit[0] === 'm' ? 1000 * KB : KB));
    if (bytes < 5 * KB) bytes = 5 * KB;
    if (bytes > 100 * 1000 * KB) bytes = 100 * 1000 * KB;
    return bytes;
  }
  function label(bytes) {
    if (bytes % (1000 * KB) === 0) return (bytes / (1000 * KB)) + ' MB';
    if (bytes >= 1000 * KB) return (bytes / (1000 * KB)).toFixed(2) + ' MB';
    return Math.round(bytes / KB) + ' KB';
  }
  function fileLabel(bytes) { return label(bytes).replace(/\s+/g, '').toLowerCase(); }

  /* ---------- target limit ---------- */
  function setTarget(bytes, source) {
    state.target = bytes;
    var chips = document.querySelectorAll('.chip');
    var matched = false;
    chips.forEach(function (c) {
      var on = parseInt(c.getAttribute('data-bytes'), 10) === bytes;
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) matched = true;
    });
    if (source !== 'custom') {
      $('custom').value = matched ? '' : (bytes >= 1000 * KB ? bytes / (1000 * KB) : bytes / KB);
      $('unit').value = bytes >= 1000 * KB && !matched ? 'mb' : 'kb';
    }
    $('limitText').textContent = label(bytes);
    document.title = 'Fit a PDF or image under ' + label(bytes) + ' | AG Toolkit by Anmol Gupta';
  }

  /* ---------- file detection ---------- */
  function detect(file, head) {
    var b = new Uint8Array(head);
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
    if (b[0] === 0xff && b[1] === 0xd8) return 'image';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image';
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'image';
    if (/^image\//.test(file.type)) return 'image';
    if (file.type === 'application/pdf') return 'pdf';
    return null;
  }

  function canvasBlob(canvas, type, q) {
    return new Promise(function (res) { canvas.toBlob(function (b) { res(b); }, type, q); });
  }

  /* ---------- images ---------- */
  function loadImage(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return loadImageEl(file); });
    }
    return loadImageEl(file);
  }
  function loadImageEl(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('This image could not be read.')); };
      img.src = url;
    });
  }
  function drawScaled(img, scale, bg) {
    var w = Math.max(1, Math.round((img.width || img.naturalWidth) * scale));
    var h = Math.max(1, Math.round((img.height || img.naturalHeight) * scale));
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    if (bg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return c;
  }
  async function bestQualityUnder(canvas, type, target) {
    var hi = 0.95, lo = 0.05;
    var top = await canvasBlob(canvas, type, hi);
    if (top && top.size <= target) return { blob: top, q: hi };
    var best = null;
    for (var i = 0; i < 7; i++) {
      var mid = (hi + lo) / 2;
      var b = await canvasBlob(canvas, type, mid);
      if (b && b.size <= target) { best = { blob: b, q: mid }; lo = mid; } else { hi = mid; }
    }
    return best;
  }
  async function compressImage(file, target, progress) {
    var img = await loadImage(file);
    var isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    if (file.size <= target) return { blob: file, ext: isPng ? 'png' : (/\.webp$/i.test(file.name) || file.type === 'image/webp' ? 'webp' : 'jpg'), kept: true, scale: 1 };
    var scales = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.42, 0.35, 0.28, 0.22, 0.16, 0.12];
    var smallest = null;
    for (var s = 0; s < scales.length; s++) {
      progress(s / scales.length);
      var c = drawScaled(img, scales[s], true);
      var r = await bestQualityUnder(c, 'image/jpeg', target);
      if (r) return { blob: r.blob, ext: 'jpg', scale: scales[s], q: r.q, fromPng: isPng };
      var low = await canvasBlob(c, 'image/jpeg', 0.05);
      if (low && (!smallest || low.size < smallest.blob.size)) smallest = { blob: low, ext: 'jpg', scale: scales[s], q: 0.05, fromPng: isPng };
    }
    return Object.assign({ over: true }, smallest);
  }

  /* ---------- PDF libraries (loaded only when a PDF is chosen) ---------- */
  var pdfjsReady = null;
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function ensurePdfLibs() {
    if (!pdfjsReady) {
      pdfjsReady = Promise.all([
        window.pdfjsLib ? null : loadScript('/js/vendor/pdf.min.js'),
        window.PDFLib ? null : loadScript('/js/vendor/pdf-lib.min.js')
      ]).then(function () {
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('/js/vendor/pdf.worker.min.js', document.baseURI).href;
      // In the builder's srcdoc preview the document URL is about:srcdoc, which pdf.js cannot use
      // as a base for its worker. Load the worker code on the main thread there instead.
      if (location.protocol === 'about:') return loadScript('/js/vendor/pdf.worker.min.js');
      return null;
      });
    }
    return pdfjsReady;
  }

  function nameOf(v) { return v ? String(v) : ''; }

  /* Collect JPEG (DCTDecode) images that can be safely re-encoded in the browser. */
  function collectJpegImages(doc) {
    var L = PDFLib;
    var list = [];
    var objs = doc.context.enumerateIndirectObjects();
    for (var i = 0; i < objs.length; i++) {
      var ref = objs[i][0], obj = objs[i][1];
      if (!(obj instanceof L.PDFRawStream)) continue;
      var d = obj.dict;
      if (nameOf(d.get(L.PDFName.of('Subtype'))) !== '/Image') continue;
      var f = d.get(L.PDFName.of('Filter'));
      if (f instanceof L.PDFArray) { if (f.size() !== 1) continue; f = f.get(0); }
      if (nameOf(f) !== '/DCTDecode') continue;
      if (d.get(L.PDFName.of('Decode'))) continue;
      var im = d.get(L.PDFName.of('ImageMask'));
      if (im && String(im) === 'true') continue;
      var cs = nameOf(d.lookup(L.PDFName.of('ColorSpace')));
      var gray = cs === '/DeviceGray';
      if (!(cs === '/DeviceRGB' || gray)) continue;
      var bpc = d.get(L.PDFName.of('BitsPerComponent'));
      if (bpc && String(bpc) !== '8') continue;
      var w = parseInt(String(d.get(L.PDFName.of('Width'))), 10);
      var h = parseInt(String(d.get(L.PDFName.of('Height'))), 10);
      if (!(w > 0 && h > 0)) continue;
      list.push({ ref: ref, stream: obj, w: w, h: h, gray: gray, bytes: obj.contents });
    }
    return list;
  }

  async function decodeJpeg(bytes) {
    var blob = new Blob([bytes], { type: 'image/jpeg' });
    if (window.createImageBitmap) {
      try { return await createImageBitmap(blob); } catch (e) { /* fall back */ }
    }
    return loadImageEl(blob);
  }

  function drawImageScaled(img, w, h, gray) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    if (gray) {
      var id = ctx.getImageData(0, 0, w, h), p = id.data;
      for (var i = 0; i < p.length; i += 4) {
        var g = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) | 0;
        p[i] = p[i + 1] = p[i + 2] = g;
      }
      ctx.putImageData(id, 0, 0);
    }
    return c;
  }

  /* Re-encode the JPEG images inside the PDF at lower quality / resolution.
     Page content, fonts and text are untouched, so text stays selectable. */
  async function recompressImages(buf, images, decoded, scale, q) {
    var L = PDFLib;
    var doc = await L.PDFDocument.load(buf.slice(0), { ignoreEncryption: false, updateMetadata: false });
    var changed = 0;
    for (var i = 0; i < images.length; i++) {
      var im = images[i];
      var img = decoded[i];
      if (!img) continue;
      var w = Math.max(1, Math.round(im.w * scale)), h = Math.max(1, Math.round(im.h * scale));
      if (scale < 1 && Math.max(im.w, im.h) < 300) { w = im.w; h = im.h; } // keep small logos/stamps sharp
      var c = drawImageScaled(img, w, h, im.gray);
      var blob = await canvasBlob(c, 'image/jpeg', q);
      c.width = c.height = 0;
      if (!blob) continue;
      var nb = new Uint8Array(await blob.arrayBuffer());
      if (nb.length >= im.bytes.length) continue; // never make an image bigger
      var dict = im.stream.dict.clone(doc.context);
      dict.set(L.PDFName.of('Width'), L.PDFNumber.of(w));
      dict.set(L.PDFName.of('Height'), L.PDFNumber.of(h));
      dict.set(L.PDFName.of('Length'), L.PDFNumber.of(nb.length));
      dict.set(L.PDFName.of('Filter'), L.PDFName.of('DCTDecode'));
      dict.set(L.PDFName.of('ColorSpace'), L.PDFName.of(im.gray ? 'DeviceGray' : 'DeviceRGB'));
      dict.delete(L.PDFName.of('DecodeParms'));
      doc.context.assign(im.ref, L.PDFRawStream.of(dict, nb));
      changed++;
    }
    if (!changed) return null;
    var out = await doc.save({ useObjectStreams: true });
    return new Blob([out], { type: 'application/pdf' });
  }

  async function renderPdf(pdf, scale, q) {
    var out = await PDFLib.PDFDocument.create();
    for (var i = 1; i <= pdf.numPages; i++) {
      var page = await pdf.getPage(i);
      var base = page.getViewport({ scale: 1 });
      var vp = page.getViewport({ scale: scale });
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.floor(vp.width));
      c.height = Math.max(1, Math.floor(vp.height));
      var ctx = c.getContext('2d', { alpha: false });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      var jpg = await canvasBlob(c, 'image/jpeg', q);
      var img = await out.embedJpg(await jpg.arrayBuffer());
      var p = out.addPage([base.width, base.height]);
      p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
      c.width = c.height = 0;
    }
    out.setProducer('AG Toolkit by Anmol Gupta');
    out.setCreator('AG Toolkit by Anmol Gupta');
    var bytes = await out.save({ useObjectStreams: true });
    return new Blob([bytes], { type: 'application/pdf' });
  }

  function encryptedError() {
    return new Error('This PDF is password-protected or encrypted. Remove the password first (for example with the Unlock PDF tool), then try again.');
  }

  async function compressPdf(file, target, progress) {
    await ensurePdfLibs();
    var buf = await file.arrayBuffer();
    var pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false }).promise;
    } catch (e) {
      if (e && e.name === 'PasswordException') throw encryptedError();
      throw new Error('This PDF could not be read. It may be damaged.');
    }
    if (pdf.numPages > MAX_PAGES) throw new Error('This tool handles PDFs up to ' + MAX_PAGES + ' pages. This PDF has ' + pdf.numPages + ' pages. Split it into smaller parts first, then try again.');
    var src;
    try {
      src = await PDFLib.PDFDocument.load(buf.slice(0), { ignoreEncryption: false, updateMetadata: false });
    } catch (e) {
      if (e && (e.name === 'EncryptedPDFError' || /encrypt/i.test(e.message || ''))) throw encryptedError();
      throw new Error('This PDF could not be read. It may be damaged.');
    }
    if (src.isEncrypted) throw encryptedError();
    var pages = pdf.numPages;

    if (file.size <= target) return { blob: file, kept: true, pages: pages };

    // Step 1: lossless re-save (keeps text selectable) if that alone fits.
    var lossless = null;
    try {
      var re = await src.save({ useObjectStreams: true });
      lossless = new Blob([re], { type: 'application/pdf' });
      if (re.length <= target) return { blob: lossless, lossless: true, pages: pages };
    } catch (e) { /* continue */ }
    progress(0.08);

    // Step 2: recompress JPEG images inside the PDF (text, fonts and layout stay as they are).
    var images = [];
    try { images = collectJpegImages(src); } catch (e) { images = []; }
    var bestKeep = lossless && lossless.size < file.size ? lossless : null;
    if (images.length) {
      var decoded = [];
      for (var k = 0; k < images.length; k++) {
        try { decoded.push(await decodeJpeg(images[k].bytes)); } catch (e) { decoded.push(null); }
      }
      var steps = [[1, 0.8], [1, 0.68], [1, 0.56], [0.85, 0.6], [0.72, 0.55], [0.6, 0.5], [0.5, 0.45], [0.4, 0.42], [0.32, 0.38]];
      for (var s = 0; s < steps.length; s++) {
        progress(0.1 + 0.45 * s / steps.length);
        var b = null;
        try { b = await recompressImages(buf, images, decoded, steps[s][0], steps[s][1]); } catch (e) { b = null; }
        if (b && (!bestKeep || b.size < bestKeep.size)) bestKeep = b;
        if (b && b.size <= target) return { blob: b, images: true, pages: pages, jpegImages: images.length };
      }
    }
    progress(0.58);

    // Step 3: last resort, rebuild pages as images (text is no longer selectable).
    var rsteps = [[1.6, 0.8], [1.4, 0.72], [1.2, 0.66], [1.05, 0.6], [0.9, 0.55], [0.78, 0.5], [0.66, 0.45], [0.55, 0.4], [0.45, 0.35], [0.36, 0.3]];
    var smallest = null;
    for (var r = 0; r < rsteps.length; r++) {
      progress(0.6 + 0.4 * r / rsteps.length);
      var rb = await renderPdf(pdf, rsteps[r][0], rsteps[r][1]);
      if (!smallest || rb.size < smallest.size) smallest = rb;
      if (rb.size <= target) return { blob: rb, raster: true, pages: pages };
    }
    var pick = smallest;
    if (bestKeep && bestKeep.size < pick.size) return { blob: bestKeep, keptStructure: true, over: true, pages: pages };
    return { blob: pick, raster: true, over: true, pages: pages };
  }

  /* ---------- UI ---------- */
  function showProgress(on, frac) {
    $('prog').style.display = on ? 'block' : 'none';
    $('progBar').style.width = Math.round((frac || 0) * 100) + '%';
  }
  function clearResult() {
    $('res').style.display = 'none';
    $('res').removeAttribute('data-status');
    if (state.outUrl) { URL.revokeObjectURL(state.outUrl); state.outUrl = null; }
  }
  function typeName(kind, file) {
    if (kind === 'pdf') return 'PDF';
    if (file.type === 'image/png') return 'PNG';
    if (file.type === 'image/webp') return 'WebP';
    return 'JPG';
  }
  async function pick(file) {
    if (!file) return;
    clearResult();
    $('msg').textContent = '';
    var head = await file.slice(0, 16).arrayBuffer();
    var kind = detect(file, head);
    if (!kind) { $('msg').textContent = 'Please choose a PDF, JPG, PNG or WebP file.'; state.file = null; $('run').disabled = true; $('fileInfo').textContent = ''; return; }
    if (state.accept && state.accept !== kind) {
      $('msg').textContent = state.accept === 'pdf' ? 'This tool is set to accept PDF files only. Please choose a PDF.' : 'This tool is set to accept images only (JPG, PNG or WebP). Please choose an image.';
      state.file = null; $('run').disabled = true; $('fileInfo').textContent = '';
      return;
    }
    state.file = file; state.kind = kind;
    $('fileInfo').textContent = file.name + ' · ' + typeName(kind, file) + ' · ' + fmt(file.size);
    $('run').disabled = false;
  }
  async function run() {
    if (!state.file || state.busy) return;
    state.busy = true; $('run').disabled = true; clearResult(); $('msg').textContent = '';
    showProgress(true, 0.02);
    var t0 = performance.now();
    try {
      var target = state.target;
      var r = state.kind === 'pdf' ? await compressPdf(state.file, target, function (f) { showProgress(true, f); })
                                   : await compressImage(state.file, target, function (f) { showProgress(true, f); });
      var blob = r.blob;
      var pass = blob.size <= target;
      state.outUrl = URL.createObjectURL(blob);
      var base = state.file.name.replace(/\.[^.]+$/, '');
      var ext = state.kind === 'pdf' ? 'pdf' : (r.ext || 'jpg');
      $('dl').href = state.outUrl;
      $('dl').download = base + '-under-' + fileLabel(target) + '.' + ext;
      $('res').className = 'res ' + (pass ? 'pass' : 'over');
      $('resTitle').textContent = pass ? 'Ready: under ' + label(target) : 'Could not get under ' + label(target);
      $('szBefore').textContent = fmt(state.file.size);
      $('szAfter').textContent = fmt(blob.size);
      $('szLimit').textContent = label(target);
      var notes = [];
      var mode = 'image';
      if (state.kind === 'pdf') {
        if (r.kept) { notes.push('The original file was already under the limit, so it is returned unchanged. Text stays selectable.'); mode = 'kept'; }
        else if (r.lossless) { notes.push('Re-saved without changing the pages, so text stays selectable.'); mode = 'lossless'; }
        else if (r.images) { notes.push('The images inside the PDF were recompressed and the page content was kept, so any text in the PDF stays selectable.'); mode = 'images'; }
        else if (r.raster) { notes.push('Pages were rebuilt as images to reach the limit, so text is no longer selectable. Check small text before uploading.'); mode = 'raster'; }
        else if (r.keptStructure) { notes.push('The smallest version found keeps the original text, so text stays selectable.'); mode = 'images'; }
      } else {
        if (r.kept) notes.push('The original image was already under the limit, so it is returned unchanged.');
        if (!r.kept && r.scale < 1) notes.push('Image resized to ' + Math.round(r.scale * 100) + '% of its original width.');
        if (r.fromPng && !r.kept) notes.push('Saved as JPG, which is smaller than PNG for photos.');
      }
      if (!pass) notes.push('This is the smallest version found. Removing pages, or exporting again from the original app, may help.');
      notes.push('Done in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s, in your browser.');
      $('resNote').textContent = notes.join(' ');
      $('res').style.display = 'block';
      $('res').setAttribute('data-status', pass ? 'pass' : 'over');
      $('res').setAttribute('data-bytes', String(blob.size));
      $('res').setAttribute('data-mode', mode);
    } catch (e) {
      $('msg').textContent = (e && e.message) || 'Something went wrong with this file.';
    } finally {
      state.busy = false; $('run').disabled = !state.file; showProgress(false);
    }
  }

  function init() {
    var theme = (params.get('theme') || '').toLowerCase();
    if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    var t = parseSize(params.get('limit')) || parseSize(params.get('size'));
    setTarget(t || 200 * KB);
    if (params.get('credit') === '0' || params.get('credit') === 'off') $('credit').hidden = true;
    var accept = (params.get('type') || '').toLowerCase();
    if (accept === 'pdf' || accept === 'image') state.accept = accept;
    if (accept === 'pdf') { $('file').accept = 'application/pdf,.pdf'; $('types').textContent = 'PDF'; $('title').textContent = 'Fit a PDF under '; }
    if (accept === 'image') { $('file').accept = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'; $('types').textContent = 'JPG, PNG or WebP image'; $('title').textContent = 'Fit an image under '; }

    document.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () { setTarget(parseInt(c.getAttribute('data-bytes'), 10)); });
    });
    function custom() {
      var v = parseFloat($('custom').value);
      if (v > 0) setTarget(parseSize(v + ($('unit').value === 'mb' ? 'mb' : 'kb')), 'custom');
    }
    $('custom').addEventListener('input', custom);
    $('unit').addEventListener('change', custom);

    var drop = $('drop');
    $('file').addEventListener('change', function (e) { pick(e.target.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer.files.length) pick(e.dataTransfer.files[0]); });
    $('run').addEventListener('click', run);
    document.documentElement.setAttribute('data-ready', '1');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
