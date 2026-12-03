/* Victoria — lead magnet landings: form, tracking, sticky CTA.
   ============ SET THESE BEFORE LAUNCH ============ */
var LM_CONFIG = {
  // One webhook (Make / Zapier / n8n / own API) that receives every lead as JSON and:
  // 1) adds/updates the contact in the email platform with tags lm-<magnet> + source-<utm_source>
  //    (repeat sign-up = update fields + add tag + resend guide, never an error)
  // 2) appends a backup row to Google Sheet «Leads»
  // 3) notifies Vika (email/Telegram) if instagram is filled
  // 4) adds country by IP (server side)
  endpoint: "",            // e.g. "https://hook.us1.make.com/xxxx"
  ga4Id: "",               // e.g. "G-XXXXXXX"
  metaPixelId: "",         // e.g. "1234567890"
  privacyUrl: "https://victoriadatecoach.com/privacypolicy",
  applyUrl: "https://victoriadatecoach.com/?utm_source=guide&utm_medium=thanks&utm_campaign={magnet}#apply"
};
/* ================================================= */

(function(){
  var MAGNET = document.body.getAttribute('data-magnet');      // confident | upgrade
  var PAGE = document.body.getAttribute('data-page');          // landing | thanks
  var LOADED = Date.now();

  /* ---------- analytics (loads only if IDs are set) ---------- */
  if (LM_CONFIG.ga4Id) {
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + LM_CONFIG.ga4Id; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function(){ dataLayer.push(arguments); };
    gtag('js', new Date()); gtag('config', LM_CONFIG.ga4Id);
  }
  if (LM_CONFIG.metaPixelId) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
    s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', LM_CONFIG.metaPixelId); fbq('track', 'PageView');
  }
  function track(ev, p){ p = p || {}; p.lead_magnet = MAGNET;
    try { if (window.gtag) gtag('event', ev, p); } catch(e){}
    try { if (window.dataLayer && !window.gtag) dataLayer.push(Object.assign({event: ev}, p)); } catch(e){} }

  /* ---------- storage helpers ---------- */
  function store(){ try { return window.localStorage; } catch(e){ return null; } }
  function sget(k){ var st = store(); try { return st ? st.getItem(k) : null; } catch(e){ return null; } }
  function sset(k,v){ var st = store(); try { st && st.setItem(k, v); } catch(e){} }
  function setCookie(n,v,d){ document.cookie = n + '=' + encodeURIComponent(v) + ';max-age=' + (d*86400) + ';path=/;SameSite=Lax'; }
  function getCookie(n){ var m = document.cookie.match('(?:^|; )' + n + '=([^;]*)'); return m ? decodeURIComponent(m[1]) : ''; }

  /* ---------- UTM: from URL, kept 30 days ---------- */
  var UTM = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
  var qs = new URLSearchParams(location.search);
  if (UTM.some(function(k){ return qs.get(k); })) UTM.forEach(function(k){ setCookie('lm_' + k, qs.get(k) || '', 30); });
  function utm(){ var o = {}; UTM.forEach(function(k){ o[k] = getCookie('lm_' + k); }); return o; }
  function device(){ return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop'; }

  function send(data){
    var payload = Object.assign({
      lead_magnet: data.lead_magnet || MAGNET,
      page_url: location.href.split('#')[0],
      referrer: document.referrer || '',
      submitted_at: new Date().toISOString(),
      device: device(),
      consent_text: 'I agree to receive the guide and emails from Victoria. Unsubscribe anytime',
      consent_at: new Date().toISOString()
    }, utm(), data);
    if (!LM_CONFIG.endpoint) { console.warn('[LM] endpoint is not set, demo mode', payload); return Promise.resolve({ demo: true }); }
    return fetch(LM_CONFIG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r; });
  }

  if (PAGE === 'landing') landing(); else thanks();

  /* ================= LANDING ================= */
  function landing(){
    var ov = document.getElementById('ov'), sheet = document.getElementById('sheet'), form = document.getElementById('lmform');
    var sticky = document.getElementById('sticky'), lastFocus = null, started = false;

    function open(src){ lastFocus = document.activeElement; ov.classList.add('on'); sheet.classList.add('on');
      sheet.setAttribute('aria-hidden','false'); document.body.style.overflow = 'hidden'; sticky && sticky.classList.remove('on');
      track('cta_click', { block: src });
      setTimeout(function(){ var f = form.querySelector('[name=first_name]'); if (f && window.innerWidth > 860) f.focus(); }, 260); }
    function close(){ ov.classList.remove('on'); sheet.classList.remove('on'); sheet.setAttribute('aria-hidden','true');
      document.body.style.overflow = ''; onScroll(); lastFocus && lastFocus.focus && lastFocus.focus(); }
    document.querySelectorAll('[data-cta]').forEach(function(b){ b.addEventListener('click', function(e){ e.preventDefault(); open(b.getAttribute('data-cta')); }); });
    ov.addEventListener('click', close);
    document.getElementById('x').addEventListener('click', close);
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && sheet.classList.contains('on')) close(); });

    /* sticky button: after the man scrolls past the first button, hidden while another CTA is on screen */
    var first = document.querySelector('[data-cta="1"]'), others = document.querySelectorAll('[data-cta="2"],[data-cta="3"]');
    function vis(el){ var r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }
    function onScroll(){ if (!sticky || sheet.classList.contains('on')) return;
      var past = first.getBoundingClientRect().bottom < 0, anyVis = Array.prototype.some.call(others, vis);
      sticky.classList.toggle('on', past && !anyVis); }
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();

    /* form */
    form.addEventListener('focusin', function(){ if (!started){ started = true; track('form_start'); } });
    var ig = form.querySelector('[name=instagram]');
    function cleanIg(v){ v = (v || '').trim(); if (!v) return '';
      v = v.replace(/^https?:\/\//i,'').replace(/^(www\.)?instagram\.com\//i,'').split(/[/?#]/)[0].replace(/^@+/,'');
      return v ? '@' + v : ''; }
    ig.addEventListener('blur', function(){ ig.value = cleanIg(ig.value); });

    function fieldErr(name, bad){ var w = form.querySelector('[data-f="' + name + '"]'); if (w) w.classList.toggle('bad', bad); return !bad; }
    form.querySelectorAll('input').forEach(function(i){ i.addEventListener('input', function(){ var w = i.closest('[data-f]'); w && w.classList.remove('bad'); }); i.addEventListener('change', function(){ var w = i.closest('[data-f]'); w && w.classList.remove('bad'); }); });

    form.addEventListener('submit', function(e){
      e.preventDefault();
      var fn = form.first_name.value.trim().replace(/\s+/g,' ');
      var em = form.email.value.trim().toLowerCase();
      var ok = true;
      ok = fieldErr('first_name', !/^[A-Za-zÀ-ÖØ-öø-ÿĀ-žА-Яа-яЁё' .-]{2,40}$/.test(fn) || (fn.replace(/[^A-Za-zÀ-ÖØ-öø-ÿĀ-žА-Яа-яЁё]/g,'').length < 2)) && ok;
      ok = fieldErr('email', !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) && ok;
      ok = fieldErr('consent', !form.consent.checked) && ok;
      if (!ok){ var b = form.querySelector('.bad input'); b && b.focus(); return; }
      if (form.website.value) return;                                 // honeypot: silently drop bots
      var btn = form.querySelector('button[type=submit]'), err = document.getElementById('ferr');
      err.hidden = true;
      var wait = Math.max(0, 3000 - (Date.now() - LOADED));            // min 3 s after page load
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Sending…';
      setTimeout(function(){
        var data = { first_name: fn, email: em, instagram: cleanIg(ig.value), situation: form.situation.value, consent: true };
        send(data).then(function(){
          track('form_submit');
          sset('lm_first_name', fn); sset('lm_email', em); sset('lm_magnet', MAGNET);
          var base = location.pathname.replace(/index\.html$/,''); if (base.slice(-1) !== '/') base += '/';
          location.href = base + 'thanks/' + (location.protocol === 'file:' || /\/index\.html$/.test(location.pathname) ? 'index.html' : '');
        }).catch(function(){
          btn.disabled = false; btn.innerHTML = 'Send me the guide';
          err.hidden = false;
        });
      }, wait);
    });
  }

  /* ================= THANK YOU ================= */
  function thanks(){
    var name = sget('lm_first_name') || '';
    var n = document.getElementById('tyname');
    if (n) n.textContent = name ? ', ' + name : '';
    document.querySelectorAll('[data-dl]').forEach(function(a){ a.addEventListener('click', function(){ track('guide_download'); }); });
    // Lead event once per submit (guarded so a page refresh does not double count)
    var key = 'lm_lead_fired_' + MAGNET, stamp = sget('lm_email') + '|' + MAGNET;
    if (sget(key) !== stamp) {
      sset(key, stamp);
      try { if (window.fbq) fbq('track', 'Lead', { lead_magnet: MAGNET }); } catch(e){}
      track('generate_lead');
    }
    var apply = document.getElementById('apply');
    if (apply) apply.href = LM_CONFIG.applyUrl.replace('{magnet}', MAGNET);
    var x = document.getElementById('xsell');
    if (x) x.addEventListener('click', function(){
      var em = sget('lm_email'), other = x.getAttribute('data-other');
      var ok = document.getElementById('xok');
      if (!em) { location.href = x.getAttribute('data-href'); return; }
      x.disabled = true; x.innerHTML = '<span class="spin"></span> Sending…';
      send({ first_name: sget('lm_first_name') || '', email: em, lead_magnet: other, consent: true, source: 'thanks_cross_sell' })
        .then(function(){ x.hidden = true; ok.hidden = false; track('cross_sell', { other: other }); })
        .catch(function(){ location.href = x.getAttribute('data-href'); });
    });
  }
})();
