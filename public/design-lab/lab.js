/* Design lab helper: a "Like" tag on every [data-part] section, saved in localStorage so the
   gallery (index.html) can list your picks across versions. Not part of the real app. */
(function () {
  var KEY = "pehchaan-lab-likes";
  var version = document.body.getAttribute("data-version");
  var vname = document.body.getAttribute("data-vname") || version;
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
  }
  function save(o) { localStorage.setItem(KEY, JSON.stringify(o)); }

  var css = document.createElement("style");
  css.textContent =
    ".lab-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:flex;gap:6px;align-items:center;padding:6px;border-radius:999px;background:rgba(20,20,24,.92);color:#fff;font:500 13px/1 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25)}" +
    ".lab-bar a,.lab-bar span{color:#fff;text-decoration:none;padding:8px 12px;border-radius:999px}" +
    ".lab-bar a:hover{background:rgba(255,255,255,.14)}" +
    ".lab-bar .lab-cur{background:#fff;color:#111;font-weight:700}" +
    ".lab-tag{position:absolute;top:12px;right:12px;z-index:50;display:inline-flex;gap:6px;align-items:center;padding:7px 12px;border-radius:999px;border:1px solid rgba(0,0,0,.15);background:rgba(255,255,255,.95);color:#111;font:600 12px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12)}" +
    ".lab-tag:hover{transform:translateY(-1px)}" +
    ".lab-tag.on{background:#16a34a;color:#fff;border-color:#16a34a}" +
    ".lab-tag b{opacity:.55;font-weight:700}" +
    "[data-part=Nav]>.lab-tag{top:auto;bottom:-16px;right:50%;transform:translateX(50%)}" +
    /* Narrow screens: the mockups are desktop-first, so stack their two-column parts. */
    "@media (max-width:900px){.hero .wrap,.copilot .wrap,.copilot .box,.orb,.head{grid-template-columns:1fr!important;display:grid}" +
    ".hero h1,footer.cta h2{font-size:46px!important}.hero h1 .serif{font-size:52px!important}" +
    ".head h2,.copilot h2,.start h2{font-size:34px!important}nav.top .links{display:none!important}" +
    ".collage{height:520px;max-width:560px}.orb .core{margin:0 auto}.phone,.arch{margin-top:20px}.sticker.s1,.stk1{left:-10px!important}}" +
    "@media (max-width:700px){.steps .grid,.designs .grid,.langs,.stats{grid-template-columns:1fr!important}}";
  document.head.appendChild(css);

  document.querySelectorAll("[data-part]").forEach(function (sec) {
    var part = sec.getAttribute("data-part");
    var id = version + "|" + part;
    if (getComputedStyle(sec).position === "static") sec.style.position = "relative";
    var tag = document.createElement("button");
    tag.type = "button";
    tag.className = "lab-tag";
    function paint() {
      var on = !!load()[id];
      tag.classList.toggle("on", on);
      tag.innerHTML = (on ? "♥ Liked" : "♡ Like") + " <b>" + version + " · " + part + "</b>";
    }
    tag.addEventListener("click", function () {
      var o = load();
      if (o[id]) delete o[id]; else o[id] = true;
      save(o);
      paint();
    });
    paint();
    sec.appendChild(tag);
  });

  var bar = document.createElement("nav");
  bar.className = "lab-bar";
  var html = '<a href="index.html">← All versions</a>';
  ["1", "2", "3", "4", "5"].forEach(function (n) {
    html += n === version ? '<span class="lab-cur">' + n + " · " + vname + "</span>" : '<a href="v' + n + '.html">' + n + "</a>";
  });
  bar.innerHTML = html;
  document.body.appendChild(bar);
})();
