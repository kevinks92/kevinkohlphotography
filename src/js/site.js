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
    if (form.querySelector("[name=_gotcha]").value) { e.preventDefault(); return; }
    var mailto = form.getAttribute("data-mailto");
    var data = new FormData(form);
    if (mailto) {
      // No form provider configured yet: compose an email instead.
      e.preventDefault();
      var lines = [];
      data.forEach(function (v, k) { if (k.charAt(0) !== "_" && v) lines.push(k + ": " + v); });
      location.href = "mailto:" + mailto + "?subject=" + encodeURIComponent("Inquiry: " + (data.get("type") || "")) +
        "&body=" + encodeURIComponent(lines.join("\n"));
      return;
    }
    e.preventDefault();
    var button = form.querySelector("button[type=submit]");
    button.disabled = true;
    status.textContent = "Sending…";
    fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        form.classList.add("is-sent");
        status.textContent = form.getAttribute("data-success") || "Thank you — that's arrived.";
        status.setAttribute("tabindex", "-1");
        status.focus();
      })
      .catch(function () {
        button.disabled = false;
        status.textContent = "That didn't send. Please try again, or email me directly.";
      });
  });
})();
