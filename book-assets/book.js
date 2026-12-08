/* Victoria — «Don't Text That» sales page + thank-you page */
var BOOK_CONFIG = {
  /* Stripe Payment Link for the book (with «The Algorithm» added as a cross-sell).
     Empty = demo mode: buttons open the thank-you page preview. */
  checkoutUrl: "https://buy.stripe.com/3cI00l0le9gMh12g7t0Jq06",
  ga4Id: "",          /* e.g. "G-XXXXXXX" */
  metaPixelId: "",    /* e.g. "1234567890" */
  applyUrl: "https://victoriadatecoach.com/?utm_source=book&utm_medium=thanks&utm_campaign=book_buyer#apply"
};

(function () {
  var C = BOOK_CONFIG, d = document;

  /* ---------- analytics (loaded only if IDs are set) ---------- */
  if (C.ga4Id) {
    var g = d.createElement("script"); g.async = true; g.src = "https://www.googletagmanager.com/gtag/js?id=" + C.ga4Id; d.head.appendChild(g);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
    gtag("js", new Date()); gtag("config", C.ga4Id);
  }
  if (C.metaPixelId) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,d,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq("init", C.metaPixelId); fbq("track", "PageView");
  }
  function track(meta, ga, params, opts) {
    var p = {}; Object.keys(params || {}).forEach(function (k) { if (k !== "ga") p[k] = params[k]; });
    try { if (window.fbq) fbq("track", meta, p, opts || {}); } catch (e) {}
    try { if (window.gtag) gtag("event", ga, params && params.ga ? params.ga : {}); } catch (e) {}
  }

  /* ---------- UTM keep-alive ---------- */
  var qs = new URLSearchParams(location.search), utm = {};
  ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach(function (k) { if (qs.get(k)) utm[k] = qs.get(k); });
  try { if (Object.keys(utm).length) sessionStorage.setItem("vs_book_utm", JSON.stringify(utm)); else utm = JSON.parse(sessionStorage.getItem("vs_book_utm") || "{}"); } catch (e) {}

  /* ---------- sales page ---------- */
  if (d.body.classList.contains("page-book")) {
    var bookItem = { item_id: "dont-text-that", item_name: "Don't Text That", price: 49, quantity: 1 };
    track("ViewContent", "view_item", { content_ids: ["dont-text-that"], content_type: "product", value: 49, currency: "USD", ga: { currency: "USD", value: 49, items: [bookItem] } });

    function checkoutHref() {
      if (!C.checkoutUrl) return "/book/thanks/?demo=1";
      var u = new URL(C.checkoutUrl);
      /* Stripe Payment Links keep utm_* and client_reference_id (letters, digits, - and _ only) */
      Object.keys(utm).forEach(function (k) { u.searchParams.set(k, utm[k]); });
      var ref = [utm.utm_source, utm.utm_medium, utm.utm_campaign].filter(Boolean).join("__").replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 190);
      if (ref) u.searchParams.set("client_reference_id", ref);
      return u.toString();
    }
    var busy = false;
    d.addEventListener("click", function (e) {
      var a = e.target.closest("a.buy"); if (!a) return;
      e.preventDefault(); if (busy) return; busy = true; setTimeout(function () { busy = false; }, 1500);
      track("InitiateCheckout", "begin_checkout", { content_ids: ["dont-text-that"], value: 49, currency: "USD", num_items: 1, ga: { currency: "USD", value: 49, items: [bookItem] } });
      var href = checkoutHref();
      setTimeout(function () { location.href = href; }, 150);
    });

    /* sticky bar after the first screen (mobile) */
    var sticky = d.getElementById("sticky"), hero = d.getElementById("hero"), buy = d.getElementById("buy");
    if (sticky && "IntersectionObserver" in window) {
      var heroOut = false, buyIn = false;
      function upd() { var on = heroOut && !buyIn; sticky.classList.toggle("on", on); sticky.setAttribute("aria-hidden", on ? "false" : "true"); sticky.querySelector("a").tabIndex = on ? 0 : -1; }
      new IntersectionObserver(function (en) { heroOut = !en[0].isIntersecting; upd(); }).observe(hero);
      var seen = new Map();
      var io = new IntersectionObserver(function (en) { en.forEach(function (x) { seen.set(x.target, x.isIntersecting); }); buyIn = Array.from(seen.values()).some(Boolean); upd(); }, { threshold: .2 });
      io.observe(buy.querySelector(".price-card")); d.querySelectorAll(".final .cta-block").forEach(function (el) { io.observe(el); });
    }

    /* coaching link keeps the source */
    var cl = d.querySelector("[data-coach]");
    if (cl) { var cu = new URL(cl.href); cu.searchParams.set("utm_source", utm.utm_source || "book"); cu.searchParams.set("utm_medium", "book_page"); cu.searchParams.set("utm_campaign", utm.utm_campaign || "book"); cl.href = cu.toString(); }
  }

  /* ---------- thank-you page ---------- */
  if (d.body.classList.contains("page-thanks")) {
    var nameEl = d.getElementById("tyName"), b1 = d.getElementById("dlBook"), b2 = d.getElementById("dlAlgo"),
        state = d.getElementById("tyState"), apply = d.getElementById("tyApply");
    if (apply) apply.href = C.applyUrl;
    var sid = qs.get("session_id");

    function render(o) {
      if (o.first_name) { nameEl.textContent = o.first_name; d.getElementById("tyNameWrap").hidden = false; }
      b1.href = o.links.book; b1.hidden = false;
      if (o.links.algorithm) { b2.href = o.links.algorithm; b2.hidden = false; var ac = d.getElementById("tyAlgoCover"); if (ac) ac.hidden = false; }
      state.hidden = true;
      var items = [{ item_id: "dont-text-that", item_name: "Don't Text That", price: 49, quantity: 1 }];
      if (o.links.algorithm) items.push({ item_id: "the-algorithm", item_name: "The Algorithm", price: 18, quantity: 1 });
      var key = "vs_purchase_" + (o.order_id || "demo");
      if (!o.demo && !localStorage.getItem(key)) {
        track("Purchase", "purchase", { content_ids: items.map(function (i) { return i.item_id; }), content_type: "product", value: o.value, currency: "USD", ga: { transaction_id: o.order_id, currency: "USD", value: o.value, items: items } }, { eventID: o.order_id });
        try { localStorage.setItem(key, "1"); } catch (e) {}
      }
    }

    if (qs.get("demo") === "1" || !sid) {
      render({ demo: true, first_name: "", value: 67, links: { book: "#", algorithm: "#" } });
      var note = d.getElementById("tyDemo"); if (note) note.hidden = false;
    } else {
      var tries = 0;
      (function load() {
        fetch("/api/order?session_id=" + encodeURIComponent(sid)).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (r) {
            if (r.ok && r.j.paid) return render(r.j);
            if (++tries < 6) return setTimeout(load, 1500);
            state.textContent = "We couldn’t confirm your payment yet. Your download links are on their way by email. If nothing arrives in 10 minutes, just reply to that email or write to hello@victoriadatecoach.com";
          })
          .catch(function () { if (++tries < 6) setTimeout(load, 1500); });
      })();
    }
  }
})();
