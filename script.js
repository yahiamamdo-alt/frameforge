/* =========================================================
   FrameForge — all site behaviour in one file
   Sections: storage · helpers · cart · auth · header · nav ·
   product filters · budget finder · forms · cart page · about language
   ========================================================= */
(function () {
  "use strict";

  /* ---------- storage (localStorage with in-memory fallback) ---------- */
  var mem = {};
  var store = {
    get: function (k, d) {
      try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : d; }
      catch (e) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : d; }
    },
    set: function (k, v) {
      try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; }
    },
    del: function (k) {
      try { window.localStorage.removeItem(k); } catch (e) { delete mem[k]; }
    }
  };

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function money(n) { return "$" + Number(n).toLocaleString("en-US"); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var toastTimer;
  function toast(msg) {
    var t = $(".toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    void t.offsetWidth;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }
  function go(url, delay) { setTimeout(function () { window.location.href = url; }, delay || 0); }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PHONE_RE = /^\+?[0-9\s\-]{8,16}$/;

  function setErr(input, msg) {
    var f = input.closest(".field");
    if (!f) return !msg;
    var e = $(".err", f);
    if (msg) { f.classList.add("invalid"); if (e) e.textContent = msg; input.setAttribute("aria-invalid", "true"); }
    else { f.classList.remove("invalid"); input.removeAttribute("aria-invalid"); }
    return !msg;
  }
  function formMsg(form, kind, text) {
    var m = $(".form-msg", form);
    if (!m) return;
    m.className = "form-msg show " + kind;
    m.textContent = text;
  }
  function clearOnInput(form) {
    $$("input, select, textarea", form).forEach(function (el) {
      el.addEventListener("input", function () { setErr(el, ""); });
    });
  }

  /* ---------- cart ---------- */
  var CART_KEY = "ff_cart";
  function getCart() { return store.get(CART_KEY, []); }
  function saveCart(c) { store.set(CART_KEY, c); updateCartBadge(); }
  function cartCount() { return getCart().reduce(function (n, i) { return n + i.qty; }, 0); }
  function updateCartBadge() {
    var n = cartCount();
    $$(".cart-count").forEach(function (b) { b.textContent = n; });
  }
  function addToCart(item) {
    var c = getCart();
    var found = c.filter(function (i) { return i.id === item.id; })[0];
    if (found) found.qty += 1; else c.push({ id: item.id, name: item.name, price: item.price, img: item.img, qty: 1 });
    saveCart(c);
    toast(item.name + " added to your cart");
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-add]");
    if (!b) return;
    addToCart({ id: b.dataset.id, name: b.dataset.name, price: Number(b.dataset.price), img: b.dataset.img });
  });

  /* ---------- auth (demo: accounts live in this browser only) ---------- */
  function getUsers() { return store.get("ff_users", []); }
  function getSession() { return store.get("ff_session", null); }
  function hashPw(email, pw) {
    var data = new TextEncoder().encode("frameforge:" + email.toLowerCase() + ":" + pw);
    if (window.crypto && window.crypto.subtle) {
      return window.crypto.subtle.digest("SHA-256", data).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
      });
    }
    return Promise.resolve("plain:" + pw);
  }
  function renderAuthArea() {
    var box = $("#auth-area");
    if (!box) return;
    var s = getSession();
    if (s) {
      box.innerHTML = '<span class="hello">Hi, <b>' + esc(s.name.split(" ")[0]) + '</b></span>' +
        '<button class="btn btn-ghost btn-sm" type="button" id="signout">Sign out</button>';
      $("#signout").addEventListener("click", function () {
        store.del("ff_session");
        toast("You have been signed out");
        renderAuthArea();
      });
    } else {
      box.innerHTML = '<a class="btn btn-ghost btn-sm" href="signin.html">Sign in</a>' +
        '<a class="btn btn-gold btn-sm" href="signup.html">Sign up</a>';
    }
  }

  /* ---------- nav ---------- */
  function initNav() {
    var btn = $(".menu-btn"), nav = $("#main-nav");
    if (!btn || !nav) return;
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.focus(); }
    });
  }

  /* ---------- product list: filter + sort ---------- */
  function initProductGrid() {
    var grid = $("[data-grid]");
    if (!grid) return;
    var cards = $$(".card", grid);
    cards.forEach(function (c, i) { c.dataset.i = i; });
    var sortSel = $("#sort"), count = $("#count");
    var active = "all";
    function apply() {
      var shown = cards.filter(function (c) {
        var ok = active === "all" || (c.dataset.res || "").split(" ").indexOf(active) > -1;
        c.hidden = !ok;
        return ok;
      });
      var mode = sortSel ? sortSel.value : "default";
      var sorted = cards.slice().sort(function (a, b) {
        if (mode === "low") return a.dataset.price - b.dataset.price;
        if (mode === "high") return b.dataset.price - a.dataset.price;
        if (mode === "name") return a.dataset.name.localeCompare(b.dataset.name);
        return a.dataset.i - b.dataset.i;
      });
      sorted.forEach(function (c) { grid.appendChild(c); });
      if (count) count.textContent = shown.length + (shown.length === 1 ? " card" : " cards");
    }
    $$("[data-filter] button").forEach(function (b) {
      b.addEventListener("click", function () {
        active = b.dataset.res;
        $$("[data-filter] button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        apply();
      });
    });
    if (sortSel) sortSel.addEventListener("change", apply);
    apply();
  }

  /* ---------- home: budget finder ---------- */
  function initFinder() {
    var catEl = $("#catalog"), range = $("#budget");
    if (!catEl || !range) return;
    var cat = JSON.parse(catEl.textContent);
    var res = "1440p";
    var out = $("#budget-out"), pick = $("#pick");
    function render() {
      var budget = Number(range.value);
      out.textContent = money(budget);
      var ok = cat.filter(function (p) { return p.res.indexOf(res) > -1; });
      var fit = ok.filter(function (p) { return p.price <= budget; }).sort(function (a, b) { return b.price - a.price; })[0];
      var html;
      if (fit) {
        html = '<span class="k">Best match for ' + res + '</span>' +
          '<img src="img/' + esc(fit.img) + '.svg" alt="' + esc(fit.name) + ' graphics card" width="720" height="300">' +
          '<h3>' + esc(fit.name) + '</h3>' +
          '<p class="why">' + esc(fit.why) + '</p>' +
          '<div class="buy"><span class="price">' + money(fit.price) + '</span>' +
          '<span><a class="btn btn-ghost btn-sm" href="' + esc(fit.page) + '">See details</a> ' +
          '<button class="btn btn-gold btn-sm" type="button" data-add data-id="' + esc(fit.id) + '" data-name="' + esc(fit.name) + '" data-price="' + fit.price + '" data-img="' + esc(fit.img) + '">Add to cart</button></span></div>';
      } else {
        var cheapest = ok.sort(function (a, b) { return a.price - b.price; })[0];
        html = '<span class="k">Budget too low for ' + res + '</span>' +
          '<h3>Start at ' + money(cheapest.price) + '</h3>' +
          '<p class="why">The cheapest card we recommend for ' + res + ' is the ' + esc(cheapest.name) + '. Raise the slider to ' + money(cheapest.price) + ' to see it.</p>';
      }
      pick.innerHTML = html;
    }
    range.addEventListener("input", render);
    $$("#res-seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        res = b.dataset.res;
        $$("#res-seg button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        render();
      });
    });
    render();
  }

  /* ---------- sign up ---------- */
  function strength(pw) {
    var s = 0;
    if (pw.length >= 8) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/\d/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) s++;
    return pw ? Math.max(1, s) : 0;
  }
  function initPwToggles() {
    $$(".pw button").forEach(function (b) {
      b.addEventListener("click", function () {
        var inp = $("input", b.parentNode);
        var show = inp.type === "password";
        inp.type = show ? "text" : "password";
        b.textContent = show ? "Hide" : "Show";
        b.setAttribute("aria-pressed", show ? "true" : "false");
      });
    });
  }
  function initSignup() {
    var form = $("#signup-form");
    if (!form) return;
    clearOnInput(form);
    var pw = $("#su-pass"), meter = $("#strength");
    pw.addEventListener("input", function () { meter.dataset.s = strength(pw.value); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#su-name"), email = $("#su-email"), phone = $("#su-phone"), p2 = $("#su-pass2"), terms = $("#su-terms");
      var ok = true;
      ok = setErr(name, name.value.trim().length < 3 ? "Enter your full name (at least 3 letters)." : "") && ok;
      ok = setErr(email, !EMAIL_RE.test(email.value.trim()) ? "Enter a valid email address, like name@example.com." : "") && ok;
      ok = setErr(phone, phone.value.trim() && !PHONE_RE.test(phone.value.trim()) ? "Use digits only, for example +20 100 123 4567." : "") && ok;
      ok = setErr(pw, strength(pw.value) < 2 || pw.value.length < 8 ? "Use at least 8 characters with letters and numbers." : "") && ok;
      ok = setErr(p2, p2.value !== pw.value ? "The two passwords do not match." : "") && ok;
      if (!terms.checked) { ok = false; formMsg(form, "bad", "Please accept the terms to create your account."); }
      if (!ok) return;
      var users = getUsers();
      var mail = email.value.trim().toLowerCase();
      if (users.some(function (u) { return u.email === mail; })) {
        setErr(email, "An account with this email already exists. Try signing in.");
        return;
      }
      hashPw(mail, pw.value).then(function (h) {
        users.push({ name: name.value.trim(), email: mail, phone: phone.value.trim(), hash: h });
        store.set("ff_users", users);
        store.set("ff_session", { name: name.value.trim(), email: mail });
        formMsg(form, "ok", "Account created. Taking you to the store…");
        go("index.html", 1000);
      });
    });
  }

  /* ---------- sign in ---------- */
  function initSignin() {
    var form = $("#signin-form");
    if (!form) return;
    clearOnInput(form);
    var email = $("#si-email"), pw = $("#si-pass"), rem = $("#si-remember");
    var saved = store.get("ff_remember", "");
    if (saved) { email.value = saved; rem.checked = true; }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true;
      ok = setErr(email, !EMAIL_RE.test(email.value.trim()) ? "Enter the email you signed up with." : "") && ok;
      ok = setErr(pw, !pw.value ? "Enter your password." : "") && ok;
      if (!ok) return;
      var mail = email.value.trim().toLowerCase();
      var user = getUsers().filter(function (u) { return u.email === mail; })[0];
      if (!user) { formMsg(form, "bad", "We could not find an account with that email. Create one with Sign up."); return; }
      hashPw(mail, pw.value).then(function (h) {
        if (h !== user.hash) { formMsg(form, "bad", "That password is not correct. Try again."); return; }
        store.set("ff_session", { name: user.name, email: user.email });
        if (rem.checked) store.set("ff_remember", mail); else store.del("ff_remember");
        formMsg(form, "ok", "Welcome back, " + user.name.split(" ")[0] + ". Taking you to the store…");
        go("index.html", 900);
      });
    });
  }

  /* ---------- contact ---------- */
  function initContact() {
    var form = $("#contact-form");
    if (!form) return;
    clearOnInput(form);
    var s = getSession();
    if (s) { $("#ct-name").value = s.name; $("#ct-email").value = s.email; }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#ct-name"), email = $("#ct-email"), subj = $("#ct-subject"), msg = $("#ct-msg");
      var ok = true;
      ok = setErr(name, name.value.trim().length < 2 ? "Tell us your name." : "") && ok;
      ok = setErr(email, !EMAIL_RE.test(email.value.trim()) ? "Enter a valid email so we can reply." : "") && ok;
      ok = setErr(subj, !subj.value ? "Choose a subject." : "") && ok;
      ok = setErr(msg, msg.value.trim().length < 10 ? "Write at least 10 characters so we can help." : "") && ok;
      if (!ok) return;
      var all = store.get("ff_messages", []);
      all.push({ name: name.value.trim(), email: email.value.trim(), subject: subj.value, message: msg.value.trim(), at: new Date().toISOString() });
      store.set("ff_messages", all);
      form.reset();
      formMsg(form, "ok", "Thanks, " + name.value.trim().split(" ")[0] + ". Your message has been received.");
    });
  }

  /* ---------- cart page ---------- */
  var FREE_SHIP = 300, SHIP = 8;
  function initCartPage() {
    var root = $("#cart-root");
    if (!root) return;
    var view = $("#cart-view"), done = $("#order-done");

    function draw() {
      var c = getCart();
      if (!c.length) {
        view.innerHTML = '<div class="empty"><h2>Your cart is empty</h2><p>Pick a card from one of the brand pages and it will show up here.</p>' +
          '<a class="btn btn-gold" href="nvidia.html">Browse graphics cards</a></div>';
        return;
      }
      var sub = c.reduce(function (n, i) { return n + i.price * i.qty; }, 0);
      var ship = sub >= FREE_SHIP ? 0 : SHIP;
      var items = c.map(function (i) {
        return '<article class="cart-item" data-id="' + esc(i.id) + '">' +
          '<img src="img/' + esc(i.img) + '.svg" alt="" width="150" height="63">' +
          '<div><h3>' + esc(i.name) + '</h3><div class="u">' + money(i.price) + ' each</div>' +
          '<div class="qty" role="group" aria-label="Quantity for ' + esc(i.name) + '"><button type="button" data-act="dec" aria-label="Decrease quantity">−</button><output>' + i.qty + '</output><button type="button" data-act="inc" aria-label="Increase quantity">+</button></div>' +
          '<div><button class="link-btn" type="button" data-act="rm">Remove</button></div></div>' +
          '<div class="line-total"><span class="price">' + money(i.price * i.qty) + '</span></div></article>';
      }).join("");
      view.innerHTML =
        '<div class="cart-layout wrap"><div class="cart-list">' + items + '</div>' +
        '<aside class="panel summary" aria-label="Order summary"><h2>Order summary</h2>' +
        '<div style="margin-top:16px"><div class="sum-row"><span>Subtotal</span><span class="mono">' + money(sub) + '</span></div>' +
        '<div class="sum-row"><span>Delivery</span><span class="mono">' + (ship ? money(ship) : "Free") + '</span></div>' +
        '<div class="sum-row total"><span>Total</span><span>' + money(sub + ship) + '</span></div></div>' +
        '<p class="hint" style="margin-top:8px">' + (ship ? "Add " + money(FREE_SHIP - sub) + " more for free delivery." : "You qualify for free delivery.") + '</p>' +
        '<form id="checkout-form" novalidate style="margin-top:22px"><h3 style="margin-bottom:14px">Delivery details</h3>' +
        '<div class="field"><label for="co-name">Full name</label><input id="co-name" autocomplete="name" required><span class="err"></span></div>' +
        '<div class="field"><label for="co-phone">Mobile number</label><input id="co-phone" type="tel" autocomplete="tel" placeholder="+20 100 123 4567" required><span class="err"></span></div>' +
        '<div class="field"><label for="co-addr">Street address</label><input id="co-addr" autocomplete="street-address" required><span class="err"></span></div>' +
        '<div class="field"><label for="co-city">City</label><select id="co-city" required><option value="">Choose a city</option>' +
        ["Cairo", "Giza", "Alexandria", "Asyut", "Sohag", "Minya", "Mansoura", "Tanta", "Port Said", "Luxor", "Aswan", "Other"].map(function (x) { return "<option>" + x + "</option>"; }).join("") +
        '</select><span class="err"></span></div>' +
        '<div class="radio-row" role="radiogroup" aria-label="Payment method">' +
        '<label class="radio"><input type="radio" name="pay" value="Cash on delivery" checked> Cash on delivery</label>' +
        '<label class="radio"><input type="radio" name="pay" value="Bank transfer"> Bank transfer (details sent by email)</label></div>' +
        '<button class="btn btn-gold btn-block" type="submit">Place order · ' + money(sub + ship) + '</button>' +
        '<div class="form-msg" role="alert"></div>' +
        '<p class="note">Demo store: no payment is taken and no card details are collected.</p></form></aside></div>';
      var s = getSession();
      if (s) $("#co-name").value = s.name;
      var form = $("#checkout-form");
      clearOnInput(form);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var n = $("#co-name"), p = $("#co-phone"), a = $("#co-addr"), ci = $("#co-city");
        var ok = true;
        ok = setErr(n, n.value.trim().length < 3 ? "Enter the name for delivery." : "") && ok;
        ok = setErr(p, !PHONE_RE.test(p.value.trim()) ? "Enter a mobile number we can call." : "") && ok;
        ok = setErr(a, a.value.trim().length < 6 ? "Enter your street address." : "") && ok;
        ok = setErr(ci, !ci.value ? "Choose a city." : "") && ok;
        if (!ok) return;
        var id = "FF-" + Math.random().toString(36).slice(2, 8).toUpperCase();
        var orders = store.get("ff_orders", []);
        orders.push({ id: id, items: c, total: sub + ship, name: n.value.trim(), phone: p.value.trim(), address: a.value.trim(), city: ci.value, pay: $('input[name="pay"]:checked', form).value, at: new Date().toISOString() });
        store.set("ff_orders", orders);
        saveCart([]);
        view.hidden = true;
        done.hidden = false;
        $("#order-id").textContent = id;
        $("#order-name").textContent = n.value.trim().split(" ")[0];
        window.scrollTo(0, 0);
      });
    }

    view.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var id = b.closest(".cart-item").dataset.id;
      var c = getCart();
      var it = c.filter(function (i) { return i.id === id; })[0];
      if (!it) return;
      if (b.dataset.act === "inc") it.qty = Math.min(5, it.qty + 1);
      if (b.dataset.act === "dec") it.qty = Math.max(1, it.qty - 1);
      if (b.dataset.act === "rm") c = c.filter(function (i) { return i.id !== id; });
      saveCart(c);
      draw();
    });
    draw();
  }

  /* ---------- about page: English / Arabic ---------- */
  function initLang() {
    var body = $("#about-body");
    if (!body) return;
    var btns = $$(".lang-switch button");
    function set(l) {
      body.dataset.active = l;
      body.setAttribute("dir", l === "ar" ? "rtl" : "ltr");
      body.setAttribute("lang", l);
      btns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.set === l ? "true" : "false"); });
      store.set("ff_lang", l);
    }
    btns.forEach(function (b) { b.addEventListener("click", function () { set(b.dataset.set); }); });
    set(store.get("ff_lang", "en") === "ar" ? "ar" : "en");
  }

  /* ---------- boot ---------- */
  function boot() {
    renderAuthArea();
    updateCartBadge();
    initNav();
    initProductGrid();
    initFinder();
    initPwToggles();
    initSignup();
    initSignin();
    initContact();
    initCartPage();
    initLang();
    $$("[data-year]").forEach(function (y) { y.textContent = new Date().getFullYear(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
