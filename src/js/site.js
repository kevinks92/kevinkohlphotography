// Small progressive enhancements. The site works without any of this.
(function () {
  // Phone menu toggle.
  var btn = document.querySelector(".menu-btn");
  var nav = document.getElementById("primary-nav");
  if (btn && nav) {
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Sticky header: tighten once the page has scrolled.
  var head = document.querySelector(".site-head");
  if (head) {
    var onScroll = function () { head.classList.toggle("is-scrolled", window.scrollY > 24); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // Fade-and-rise on scroll, with a short stagger for things that arrive
  // together (a row of gallery photos). Off under reduced motion.
  if (!reduce && "IntersectionObserver" in window) {
    document.documentElement.classList.add("motion");
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.style.setProperty("--rv-delay", Math.min(n++, 5) * 110 + "ms");
        e.target.classList.add("in");
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -4% 0px", threshold: 0.04 });
    document.querySelectorAll(".rv").forEach(function (el) { io.observe(el); });
  }

  // About: make the portrait exactly as tall as the text beside it.
  var aboutText = document.querySelector(".about-text");
  var aboutPhoto = document.querySelector(".about-photo");
  if (aboutText && aboutPhoto && "ResizeObserver" in window) {
    var plate = aboutPhoto.querySelector(".plate");
    var ar = plate ? String(plate.getAttribute("data-ar") || "4-5").split("-").map(Number) : [4, 5];
    var ratio = ar[1] ? ar[0] / ar[1] : ar[0] || 0.8;
    var fit = function () {
      if (window.matchMedia("(max-width: 900px)").matches) { aboutPhoto.style.removeProperty("--pw"); return; }
      aboutPhoto.style.setProperty("--pw", Math.round(aboutText.offsetHeight * ratio) + "px");
    };
    new ResizeObserver(fit).observe(aboutText);
    window.addEventListener("resize", fit);
    fit();
  }

  // Lightbox for gallery photographs: whole, uncropped, on white.
  // Arrow keys, swipe, Esc. Each .gallery / .jgallery is its own sequence.
  var links = Array.prototype.slice.call(document.querySelectorAll(".gallery a.lb, .jgallery a.lb"));
  var previews = Array.prototype.slice.call(document.querySelectorAll("[data-lb-set]"));
  if ((links.length || previews.length) && window.HTMLDialogElement) {
    var dlg = document.createElement("dialog");
    dlg.className = "lbx";
    dlg.setAttribute("aria-label", "Photograph viewer");
    dlg.innerHTML =
      '<div class="lbx__bar"><span class="micro lbx__count" aria-live="polite"></span>' +
      '<button class="lbx__btn lbx__close" type="button">Close</button></div>' +
      '<div class="lbx__stage"><button class="lbx__btn lbx__nav lbx__prev" type="button" aria-label="Previous photograph">←</button>' +
      '<picture><source type="image/avif"><source type="image/webp"><img alt=""></picture>' +
      '<button class="lbx__btn lbx__nav lbx__next" type="button" aria-label="Next photograph">→</button></div>' +
      '<p class="small lbx__cap"></p>';
    document.body.appendChild(dlg);
    var srcAvif = dlg.querySelector("source[type='image/avif']");
    var srcWebp = dlg.querySelector("source[type='image/webp']");
    var big = dlg.querySelector("img");
    var cap = dlg.querySelector(".lbx__cap");
    var count = dlg.querySelector(".lbx__count");
    var set = [], idx = 0, opener = null, setTitle = "";

    function show(i) {
      idx = (i + set.length) % set.length;
      var a = set[idx];
      var img = a.querySelector("img");
      big.classList.add("is-loading");
      var sA = a.querySelector("source[type='image/avif']");
      var sW = a.querySelector("source[type='image/webp']");
      srcAvif.srcset = sA ? sA.srcset : "";
      srcWebp.srcset = sW ? sW.srcset : "";
      big.srcset = img ? img.srcset : "";
      big.sizes = "100vw";
      big.src = a.getAttribute("href");
      big.width = +a.dataset.w || 0;
      big.height = +a.dataset.h || 0;
      big.alt = img ? img.alt : "";
      cap.textContent = a.dataset.caption || "";
      count.textContent = (setTitle ? setTitle + (set.length > 1 ? " · " : "") : "") + (set.length > 1 ? (idx + 1) + " / " + set.length : "");
      dlg.querySelectorAll(".lbx__nav").forEach(function (b) { b.hidden = set.length < 2; });
    }
    big.addEventListener("load", function () { big.classList.remove("is-loading"); });

    function open(list, i, from, title) {
      set = list; opener = from; setTitle = title || "";
      show(i);
      dlg.showModal();
      document.documentElement.style.overflow = "hidden";
    }
    links.forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        var list = Array.prototype.slice.call(a.closest(".gallery, .jgallery").querySelectorAll("a.lb"));
        open(list, list.indexOf(a), a, "");
      });
    });
    // Projects band: cover or title opens that project's photos. With no
    // photos uploaded yet, the link just goes to the project page.
    previews.forEach(function (t) {
      t.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        var box = document.querySelector('.lb-set[data-set="' + t.getAttribute("data-lb-set") + '"]');
        var list = box ? Array.prototype.slice.call(box.querySelectorAll("a.lb")) : [];
        if (!list.length) return;
        e.preventDefault();
        open(list, 0, t, box.getAttribute("data-title"));
      });
    });
    dlg.querySelector(".lbx__close").addEventListener("click", function () { dlg.close(); });
    dlg.querySelector(".lbx__prev").addEventListener("click", function () { show(idx - 1); });
    dlg.querySelector(".lbx__next").addEventListener("click", function () { show(idx + 1); });
    dlg.addEventListener("close", function () {
      document.documentElement.style.overflow = "";
      if (opener) opener.focus();
    });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); show(idx - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); show(idx + 1); }
    });
    // Click on the white around the photo closes it.
    dlg.querySelector(".lbx__stage").addEventListener("click", function (e) {
      if (e.target === e.currentTarget) dlg.close();
    });
    // Swipe.
    var x0 = null, y0 = null;
    dlg.addEventListener("pointerdown", function (e) { x0 = e.clientX; y0 = e.clientY; });
    dlg.addEventListener("pointerup", function (e) {
      if (x0 === null) return;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(idx + (dx < 0 ? 1 : -1));
    });
  }

  // Contact form.
  var form = document.querySelector("form.inq");
  if (!form) return;
  var status = form.querySelector(".inq__status");

  // Preselect the subject from ?type=… (Services "Inquire →" links).
  var type = new URLSearchParams(location.search).get("type");
  var select = form.querySelector("select[name=type]");
  if (type && select) {
    for (var i = 0; i < select.options.length; i++) {
      var o = select.options[i].text.toLowerCase();
      var t = type.toLowerCase();
      if (o === t || o.indexOf(t.split(/[ ,&]/)[0]) === 0) { select.selectedIndex = i; break; }
    }
  }

  form.addEventListener("submit", function (e) {
    var bot = form.querySelector("[name=botcheck]");
    if (bot && bot.checked) { e.preventDefault(); return; }
    var mailto = form.getAttribute("data-mailto");
    // Subject line tells inquiries and testimonials apart at a glance.
    var who = (form.querySelector("[name=name]") || {}).value || "";
    var what = (form.querySelector("[name=type]") || form.querySelector("[name=session]") || {}).value || "";
    var subjectBase = form.getAttribute("data-mail-subject") || "Website form";
    var subj = subjectBase + (what ? " (" + what + ")" : "") + (who ? " from " + who : "");
    var subjField = form.querySelector("input[name=subject]");
    if (subjField) subjField.value = subj;
    var data = new FormData(form);
    data.delete("botcheck");
    if (mailto) {
      // No form provider configured yet: compose an email instead.
      e.preventDefault();
      var lines = [];
      data.forEach(function (v, k) { if (k.charAt(0) !== "_" && k !== "subject" && v) lines.push(k + ": " + v); });
      location.href = "mailto:" + mailto + "?subject=" + encodeURIComponent(subj) +
        "&body=" + encodeURIComponent(lines.join("\n"));
      return;
    }
    e.preventDefault();
    var button = form.querySelector("button[type=submit]");
    button.disabled = true;
    status.textContent = form.getAttribute("data-sending") || "Sending…";
    fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok || res.j.success === false) throw new Error((res.j && res.j.message) || "failed");
        form.classList.add("is-sent");
        status.textContent = form.getAttribute("data-success") || "Thank you — that's arrived.";
        status.setAttribute("tabindex", "-1");
        status.focus();
      })
      .catch(function () {
        button.disabled = false;
        status.textContent = form.getAttribute("data-error") || "That didn't send. Please try again, or email me directly.";
      });
  });
})();

// skin gate as a pop-up on the Portfolio page. Without JS the links go to
// the /skin/ page instead. The gallery behind it stays noindex.
(function () {
  var triggers = document.querySelectorAll("[data-gate]");
  if (!triggers.length) return;
  var opener = null;
  Array.prototype.forEach.call(triggers, function (t) {
    var dlg = document.getElementById(t.getAttribute("data-gate"));
    if (!dlg || typeof dlg.showModal !== "function") return;
    t.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      opener = t;
      dlg.showModal();
      document.documentElement.style.overflow = "hidden";
    });
    if (dlg.dataset.wired) return;
    dlg.dataset.wired = "1";
    Array.prototype.forEach.call(dlg.querySelectorAll("[data-gate-close]"), function (b) {
      b.addEventListener("click", function () { dlg.close(); });
    });
    // A click on the dimmed backdrop (outside the panel) closes it too.
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", function () {
      document.documentElement.style.overflow = "";
      if (opener) opener.focus();
    });
  });
})();
