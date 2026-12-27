/* DONIA · القراءة الصوتية v2 (voice-v2)
   ملف واحد يستعمله التطبيق وكل مختبراته.
   - تُنطق الكلمات فقط: تُحذف الرموز التعبيرية والروابط والرموز والأسهم وعلامات التنسيق.
   - يُختار أوضح صوت حسب لغة النص (عربي، فرنسي، إنجليزي).
   - يُقسَّم النص الطويل إلى جمل قصيرة، لأن Chrome على Android يقطع الصوت في الفقرات الطويلة.
   - زر عائم للإيقاف المؤقت والاستئناف والإيقاف وتغيير السرعة.
   النص المعروض على الشاشة لا يتغيّر. يحلّ محلّ tts-clean-v1. */
(function () {
  'use strict';
  if (window.DONIA_VOICE) return;

  /* ---------- التنظيف ---------- */
  var TLD = 'com|net|org|online|info|io|ai|app|dev|tech|site|store|shop|edu|gov|me|co|dz|fr|ma|tn|sa|ae|eg|uk|us|ly|gl|be|xyz|link|page';
  var RE_DOMAIN = new RegExp('\\b[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:' + TLD + ')\\b(?:\\/[^\\s]*)?', 'gi');
  var RE_PICTO, RE_LETTER;
  try {
    RE_PICTO = new RegExp('\\p{Extended_Pictographic}', 'gu');
    RE_LETTER = new RegExp('[\\p{L}\\p{N}]', 'u');
  } catch (e) {
    RE_PICTO = /[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;
    RE_LETTER = /[A-Za-z0-9\u00C0-\u024F\u0600-\u06FF\u0660-\u0669]/;
  }
  var RE_JOINERS = /\uFE0E|\uFE0F|\u200D|\u20E3|\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDDE6-\uDDFF]|\uDB40[\uDC20-\uDC7F]/g;
  var RE_SYMBOLS = /[\u2190-\u21FF\u2300-\u23FF\u2460-\u24FF\u2500-\u27BF\u27F0-\u27FF\u2900-\u297F\u2B00-\u2BFF\u2022\u2023\u2027\u2043\u2219\u00B7\u2039\u203A\u00AB\u00BB\u2122\u00A9\u00AE\u2605\u2606]/g;
  var RE_AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  var RE_LAT = /[A-Za-z\u00C0-\u024F]/g;

  function clean(t) {
    var s = String(t == null ? '' : t);
    s = s.replace(/<[^>]+>/g, ' ');
    s = s.replace(/```[\s\S]*?```/g, ' ');
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    s = s.replace(/\b(?:https?|ftp):\/\/[^\s<>"'\])]+/gi, ' ');
    s = s.replace(/\bwww\.[^\s<>"'\])]+/gi, ' ');
    s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, ' ');
    s = s.replace(RE_DOMAIN, ' ');
    s = s.replace(RE_JOINERS, '');
    s = s.replace(RE_PICTO, ' ');
    s = s.replace(RE_SYMBOLS, ' ');
    s = s.replace(/-{1,2}>|<-{1,2}|=>/g, ' ');
    s = s.replace(/^[ \t]*#{1,6}[ \t]*/gm, '');
    s = s.replace(/^[ \t]*>+[ \t]?/gm, '');
    s = s.replace(/^[ \t]*[-*+][ \t]+/gm, '');
    s = s.replace(/[<>]=?/g, function (m, off, str) {
      var a = str.slice(0, off).replace(/\s+$/, '').slice(-1), b = str.slice(off + m.length).replace(/^\s+/, '').charAt(0);
      return (a && b && RE_LETTER.test(a) && RE_LETTER.test(b)) ? ' ' + m + ' ' : ' ';
    });
    s = s.replace(/[*_~#|`\\^\[\]{}]+/g, ' ');
    s = s.replace(/[ \t]+[-\u2013\u2014][ \t]+/g, ', ');
    s = s.replace(/([^\s.!?\u061F\u060C,:;])[ \t]*\n+/g, '$1. ');
    s = s.replace(/\s+/g, ' ');
    s = s.replace(/\s+([.,!?\u061F\u060C:;])/g, '$1');
    s = s.replace(/([.,!?\u061F\u060C:;])(?:\s*[.,\u060C:;])+/g, '$1');
    s = s.replace(/^[\s.,!?\u061F\u060C:;-]+/, '').trim();
    return RE_LETTER.test(s) ? s : '';
  }

  function detect(t) {
    var s = String(t || '');
    var a = (s.match(RE_AR) || []).length, l = (s.match(RE_LAT) || []).length;
    if (a && a >= l * 0.4) return 'ar';
    var fr = (s.match(/[àâçéèêëîïôûùüœæ]/gi) || []).length +
      (s.match(/\b(le|la|les|des|du|est|et|pour|une|un|que|qui|vous|nous|avec|dans|sur|pas|élève|virgule|bonjour|merci)\b/gi) || []).length;
    var en = (s.match(/\b(the|and|is|are|for|you|with|this|that|of|to|in|on|not|student|point|hello|thanks)\b/gi) || []).length;
    return en > fr ? 'en' : 'fr';
  }

  /* تقسيم النص إلى جمل قصيرة (160 حرفًا على الأكثر) */
  var MAX = 160;
  function split(t) {
    var out = [];
    String(t).split(/(?<=[.!?\u061F\u2026;:])\s+|\n+/).forEach(function (s) {
      s = s.trim(); if (!s) return;
      if (s.length <= MAX) { out.push(s); return; }
      var parts = s.split(/(?<=[,\u060C])\s+/), cur = '';
      parts.forEach(function (p) {
        if (p.length > MAX) {
          if (cur) { out.push(cur); cur = ''; }
          var w = p.split(' '), buf = '';
          w.forEach(function (x) { if ((buf + ' ' + x).length > MAX && buf) { out.push(buf); buf = x; } else buf = buf ? buf + ' ' + x : x; });
          if (buf) cur = buf;
          return;
        }
        if ((cur + ' ' + p).length > MAX && cur) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p;
      });
      if (cur) out.push(cur);
    });
    return out.filter(function (x) { return RE_LETTER.test(x); });
  }

  var api = { clean: clean, detect: detect, split: split };
  window.DONIA_VOICE = api;
  window.DONIA_TTS_CLEAN = { clean: clean, detect: detect };

  var ss = window.speechSynthesis;
  if (!ss || !window.SpeechSynthesisUtterance || typeof ss.speak !== 'function') {
    api.supported = false;
    api.say = function (t, o) { if (o && o.onend) setTimeout(o.onend, 0); };
    return;
  }
  api.supported = true;

  var nSpeak = ss.speak.bind(ss), nCancel = ss.cancel.bind(ss);

  /* ---------- اختيار أوضح صوت ---------- */
  var REGION = { ar: ['ar-sa', 'ar-eg', 'ar-ae', 'ar-ma', 'ar-dz'], fr: ['fr-fr', 'fr-ca', 'fr-be'], en: ['en-us', 'en-gb'] };
  function voices() { try { return ss.getVoices() || []; } catch (e) { return []; } }
  function score(v, p) {
    var name = String(v.name || ''), lang = String(v.lang || '').toLowerCase().replace('_', '-'), s = 0;
    var reg = REGION[p] || [], ri = reg.indexOf(lang);
    if (ri >= 0) s += 6 - ri;
    if (/natural|neural|wavenet|premium|enhanced|online/i.test(name)) s += 8;
    if (/google/i.test(name)) s += 5;
    if (/microsoft/i.test(name)) s += 2;
    if (!v.localService) s += 1;
    if (/compact|eloquence|espeak/i.test(name)) s -= 6;
    return s;
  }
  function best(p) {
    var m = voices().filter(function (v) { return String(v.lang || '').toLowerCase().indexOf(p) === 0; });
    if (!m.length) return null;
    m.sort(function (a, b) { return score(b, p) - score(a, p); });
    return m[0];
  }
  api.bestVoice = best;
  api.hasVoice = function (p) { return !!best(String(p || 'ar').slice(0, 2).toLowerCase()); };

  /* ---------- السرعة ---------- */
  var RATES = [0.8, 1, 1.25];
  var factor = 1;
  try { var sv = parseFloat(localStorage.getItem('donia_voice_rate')); if (RATES.indexOf(sv) >= 0) factor = sv; } catch (e) {}
  function setRate(f) { factor = f; try { localStorage.setItem('donia_voice_rate', String(f)); } catch (e) {} ui(); }

  /* ---------- طابور النطق ---------- */
  var jobs = [], cur = null, tok = 0, paused = false;

  // يُطلق حدث النهاية أو البداية على الجملة الأصلية، فيعمل onend و addEventListener معًا
  function fire(u, type) {
    setTimeout(function () {
      var h = u['on' + type], called = false;
      try {
        if (typeof h === 'function') u['on' + type] = function (e) { called = true; return h.call(u, e); };
        u.dispatchEvent(new Event(type));
      } catch (e) {}
      try { if (typeof h === 'function') { u['on' + type] = h; if (!called) h.call(u, { type: type, utterance: u }); } } catch (e) {}
    }, 0);
  }

  function next() {
    if (cur || paused) return;
    var u = jobs.shift();
    if (!u) { ui(); return; }
    var text = clean(u.text);
    var parts = text ? split(text) : [];
    if (!parts.length) { fire(u, 'end'); next(); return; }
    var want = detect(text);
    var voice = u.voice || null;
    var vl = String((voice && voice.lang) || u.lang || '').toLowerCase().slice(0, 2);
    // نُبقي الصوت الذي اختاره الأستاذ إذا كانت لغته تطابق لغة النص
    if (!voice || (vl === 'ar') !== (want === 'ar') || (want !== 'ar' && vl !== want)) {
      voice = best(want);
    }
    cur = { u: u, parts: parts, i: 0, voice: voice, lang: voice ? voice.lang : ({ ar: 'ar-SA', fr: 'fr-FR', en: 'en-US' })[want], started: false };
    play();
  }

  function play() {
    if (!cur || paused) return;
    if (cur.i >= cur.parts.length) { var done = cur.u; cur = null; fire(done, 'end'); ui(); next(); return; }
    var my = ++tok, c = cur, u = c.u;
    var p = new SpeechSynthesisUtterance(c.parts[c.i]);
    if (c.voice) p.voice = c.voice;
    p.lang = c.lang;
    p.rate = Math.max(0.5, Math.min(2, (u.rate || 1) * factor));
    if (u.pitch) p.pitch = u.pitch;
    if (u.volume != null) p.volume = u.volume;
    p.onstart = function () { if (!c.started) { c.started = true; fire(u, 'start'); } };
    var adv = function () { if (my !== tok || paused || cur !== c) return; c.i++; play(); };
    p.onend = adv;
    p.onerror = function (e) { var er = e && e.error; if (er === 'interrupted' || er === 'canceled') return; adv(); };
    // Chrome على Android يتوقف أحيانًا دون إطلاق onend: حارس زمني حسب طول الجملة
    var guard = setTimeout(function () { if (my === tok && !paused && cur === c && !ss.speaking) adv(); }, 4000 + c.parts[c.i].length * 140 / p.rate);
    p.addEventListener('end', function () { clearTimeout(guard); });
    nSpeak(p);
    ui();
  }

  ss.speak = function (u) {
    if (!u || typeof u.text !== 'string') return nSpeak(u);
    jobs.push(u); next();
  };
  ss.cancel = function () {
    tok++; jobs = []; cur = null; paused = false; nCancel(); ui();
  };
  function pause() { if (!cur || paused) return; paused = true; tok++; nCancel(); ui(); }
  function resume() { if (!paused) return; paused = false; if (cur) play(); else next(); }
  try { ss.pause = pause; ss.resume = resume; } catch (e) {}

  api.pause = pause; api.resume = resume;
  api.stop = function () { ss.cancel(); };
  api.isBusy = function () { return !!cur || paused || jobs.length > 0; };
  api.setRate = setRate; api.getRate = function () { return factor; };
  api.say = function (text, o) {
    o = o || {};
    var u = new SpeechSynthesisUtterance(String(text || ''));
    if (o.lang) u.lang = o.lang;
    if (o.rate) u.rate = o.rate;
    if (o.onend) u.onend = o.onend;
    if (!o.queue) ss.cancel();
    ss.speak(u);
    return u;
  };

  /* ---------- الزر العائم ---------- */
  var bar = null, hideT = 0;
  function build() {
    if (bar || !document.body) return;
    var st = document.createElement('style');
    st.textContent = '#dv-bar{position:fixed;top:calc(12px + env(safe-area-inset-top));left:50%;transform:translate(-50%,-140%);z-index:99990;display:flex;gap:6px;align-items:center;padding:6px 8px;border-radius:999px;background:rgba(15,23,32,.92);color:#fff;box-shadow:0 8px 26px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.14);transition:transform .25s ease;font-family:inherit;direction:rtl}' +
      '#dv-bar.show{transform:translate(-50%,0)}#dv-bar button{all:unset;cursor:pointer;min-width:38px;height:38px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;background:rgba(255,255,255,.08)}' +
      '#dv-bar button:hover,#dv-bar button:focus-visible{background:rgba(255,255,255,.2)}#dv-bar .dv-lbl{font-size:12px;opacity:.8;padding:0 6px}#dv-bar .dv-wave{width:18px;height:14px;display:flex;gap:2px;align-items:flex-end}' +
      '#dv-bar .dv-wave i{flex:1;background:#2ee59d;border-radius:2px;animation:dvw 1s ease-in-out infinite}#dv-bar .dv-wave i:nth-child(2){animation-delay:.2s}#dv-bar .dv-wave i:nth-child(3){animation-delay:.4s}#dv-bar.paused .dv-wave i{animation:none;height:30%}' +
      '@keyframes dvw{0%,100%{height:25%}50%{height:100%}}@media (prefers-reduced-motion:reduce){#dv-bar .dv-wave i{animation:none;height:60%}}';
    document.head.appendChild(st);
    bar = document.createElement('div');
    bar.id = 'dv-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'التحكم في القراءة الصوتية');
    bar.innerHTML = '<span class="dv-wave" aria-hidden="true"><i></i><i></i><i></i></span><span class="dv-lbl">قراءة</span>' +
      '<button type="button" data-a="pp" aria-label="إيقاف مؤقت">⏸</button><button type="button" data-a="rate" aria-label="السرعة">1×</button><button type="button" data-a="stop" aria-label="إيقاف">⏹</button>';
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'pp') { paused ? resume() : pause(); }
      else if (a === 'stop') { ss.cancel(); }
      else if (a === 'rate') { var i = RATES.indexOf(factor); setRate(RATES[(i + 1) % RATES.length]); if (cur && !paused) { tok++; nCancel(); play(); } }
    });
    document.body.appendChild(bar);
  }
  function ui() {
    if (!document.body) return;
    build(); if (!bar) return;
    var busy = !!cur || paused;
    clearTimeout(hideT);
    if (busy) bar.classList.add('show');
    else hideT = setTimeout(function () { bar.classList.remove('show'); }, 900);
    bar.classList.toggle('paused', paused);
    var pp = bar.querySelector('[data-a="pp"]');
    pp.textContent = paused ? '▶' : '⏸';
    pp.setAttribute('aria-label', paused ? 'استئناف' : 'إيقاف مؤقت');
    bar.querySelector('.dv-lbl').textContent = paused ? 'متوقف' : 'قراءة';
    bar.querySelector('[data-a="rate"]').textContent = (factor === 1 ? '1' : String(factor)) + '×';
  }
  try { ss.addEventListener('voiceschanged', function () {}); } catch (e) {}
  window.addEventListener('pagehide', function () { try { ss.cancel(); } catch (e) {} });
})();
