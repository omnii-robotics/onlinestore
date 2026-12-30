(function () {
  "use strict";

  var S = window.SITE, TYPES = window.TYPES, APPS = window.APPLICATIONS,
      SUPPLIERS = window.SUPPLIERS, PRODUCTS = window.PRODUCTS,
      HEROES = window.HEROES || {},
      VIEWS = window.VIEWS || [],
      ROBOTS = window.ROBOTS || [], KINDS = window.ROBOT_KINDS || [],
      MAKERS = window.ROBOT_MAKERS || {};
  var BROWSE = (function () {
    var all = VIEWS.concat(TYPES);
    var order = window.BROWSE_ORDER || [];
    return all.slice().sort(function (x, y) {
      var i = order.indexOf(x.id), j = order.indexOf(y.id);
      return (i < 0 ? 99 : i) - (j < 0 ? 99 : j);
    });
  })();

  function find(id) {
    return PRODUCTS.concat(ROBOTS).filter(function (x) { return x.id === id; })[0];
  }
  function who(p) { return p.kind ? MAKERS[p.maker] : SUPPLIERS[p.supplier].name; }
  function what(p) {
    var k = p.kind ? KINDS.filter(function (x) { return x.id === p.kind; })[0] : type(p.type);
    return k ? k.name : (p.kind || p.type);
  }

  function variants(p) {
    if (!p.group) return [p];
    if (p.kind) {
      return ROBOTS.filter(function (x) { return x.group === p.group; }).slice().sort(function (a, b) {
        return (a.price === null ? 1e9 : a.price) - (b.price === null ? 1e9 : b.price);
      });
    }
    return PRODUCTS.filter(function (x) { return x.group === p.group; })
      .slice().sort(function (a, b) { return (a.price || 0) - (b.price || 0); });
  }
  function isLead(p) { return !p.group || variants(p)[0].id === p.id; }
  function fold(list) { return list.filter(isLead); }

  function selects(entry) {
    return entry.match || function (p) { return p.type === entry.id; };
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n) {
    if (n === null || n === undefined) return "Request a quote";
    return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function priceOf(p) { return (p.priceFrom ? "From " : "") + money(p.price); }
  function badges(p) {
    var b = [];
    if (p.hollow) b.push("Hollow shaft");
    if (p.rotor) b.push(p.rotor === "outer" ? "Outer rotor" : "Inner rotor");
    return b.length ? '<div class="attrs">' + b.map(function (x) {
      return '<span class="attr">' + esc(x) + "</span>";
    }).join("") + "</div>" : "";
  }
  function art(kind, alt) {
    return window.ART ? window.ART.render(kind, 1, { alt: alt || "" }) : "";
  }
  function shot(p, alt) {
    return p.img
      ? '<img src="' + esc(p.img) + '" alt="' + esc(alt || p.name) + '" loading="lazy">'
      : art(p.art, p.name);
  }
  function nmParts(v) {
    if (v === null || v === undefined) return null;
    if (Math.abs(v) >= 1) return [v, "N·m"];
    return [parseFloat((v * 1000).toPrecision(3)), "mN·m"];
  }
  function nm(v) {
    var x = nmParts(v);
    return x ? x[0] + " " + x[1] : v;
  }
  var ORIGIN = "https://" + S.domain;
  function canonical(href) {
    var el = document.querySelector('link[rel="canonical"]');
    if (el) { el.setAttribute("href", href); }
  }
  function noindex() {
    var m = document.createElement("meta");
    m.setAttribute("name", "robots");
    m.setAttribute("content", "noindex");
    document.head.appendChild(m);
  }

  function type(id) { return TYPES.filter(function (t) { return t.id === id; })[0]; }
  function real(p) { return !p.placeholder; }
  function countOf(entry) { return fold(PRODUCTS.filter(selects(entry))).length; }


  var Cart = (function () {
    var KEY = "omnii.cart.v1";
    function read() {
      try {
        var o = JSON.parse(localStorage.getItem(KEY) || "{}");
        return (o && typeof o === "object") ? o : {};
      } catch (e) { return {}; }
    }
    function save(o) {
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private window */ }
      badge();
    }
    return {
      all: read,
      count: function () {
        var o = read(), n = 0;
        Object.keys(o).forEach(function (k) { n += o[k]; });
        return n;
      },
      add: function (id, qty) {
        var o = read();
        o[id] = Math.min(999, (o[id] || 0) + (qty || 1));
        save(o);
      },
      set: function (id, qty) {
        var o = read();
        if (qty > 0) { o[id] = Math.min(999, qty); } else { delete o[id]; }
        save(o);
      },
      clear: function () { save({}); }
    };
  })();

  function cartRows() {
    var o = Cart.all();
    return Object.keys(o).map(function (key) {
      var k = key.split("~"), p = find(k[0]);
      return p ? { key: key, p: p, qty: o[key],
                   name: p.name + (k[1] ? ", " + k[1] + " hand" : "") } : null;
    }).filter(Boolean);
  }
  function modelOf(p) { return (/\((DG-[^),]+)/.exec(p.name) || [])[1] || ""; }
  function rowOf(p, name) {
    return (p.rows.filter(function (r) { return r[0] === name; })[0] || [])[1] || "";
  }

  function badge() {
    var el = document.querySelector("[data-cart-count]");
    if (!el) return;
    var n = Cart.count();
    el.textContent = n ? String(n) : "";
    el.hidden = !n;
  }

  function postForm(body) {
    if (!S.formEndpoint) {
      return Promise.reject(new Error("The form is not connected yet."));
    }
    return fetch(S.formEndpoint, {
      method: "POST", body: body, headers: { Accept: "application/json" }
    }).then(function (r) {
      if (r.ok) return true;
      return r.json().catch(function () { return {}; }).then(function (d) {
        throw new Error((d.errors || []).map(function (x) { return x.message; }).join(", ") ||
          "The form service returned " + r.status + ".");
      });
    });
  }


  function wordmark(id) {
    return '<svg class="wordmark" viewBox="-1 0 131 50" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#0d9488"/><stop offset="1" stop-color="#2563eb"/>' +
      '</linearGradient></defs>' +
      '<g fill="none" stroke="currentColor" stroke-width="6">' +
      '<path d="M28.69 24.88 A13.5 13.5 0 1 1 20.62 16.81" stroke-linecap="round"/>' +
      '<path d="M41 46 V26 A9 9 0 0 1 59 26 V46 M59 26 A9 9 0 0 1 77 26 V46"/>' +
      '<path d="M87 46 V26 A9 9 0 0 1 105 26 V46"/>' +
      '<path d="M115 46 V15 M125 46 V15"/></g>' +
      '<g fill="url(#' + id + ')"><circle cx="25.55" cy="19.95" r="4.4"/>' +
      '<circle cx="115" cy="6.2" r="3.9"/><circle cx="125" cy="6.2" r="3.9"/></g></svg>';
  }

  function renderChrome() {
    $("#site-header").innerHTML =
      '<header class="site-header"><div class="wrap hdr-bar">' +
        '<a class="brand" href="index.html" aria-label="' + esc(S.brand) + ' home">' +
          wordmark("omnii-ai-h") + "<span>ROBOTICS</span></a>" +
        '<nav class="hdr-nav" aria-label="Categories"><ul class="nav">' +
          ["humanoid", "hand", "arm", "solution"].filter(function (k) {
            return ROBOTS.some(function (r) { return r.kind === k; });
          }).map(function (k) {
            return '<li><a class="nav-link" href="robots.html#' + k + '">' +
              { humanoid: "Humanoids", arm: "Robot arms", hand: "Dexterous hands", solution: "Solutions" }[k] + "</a></li>";
          }).join("") +
          '<li><a class="nav-link" href="ai.html">AI</a></li>' +
          '<li><a class="nav-link" href="insights.html">Insights</a></li>' +
          '<li class="nav-start"><a class="nav-link" href="contact.html">Robot sourcing</a></li>' +
          '<li class="has-menu nav-quiet"><a class="nav-link" href="select.html">Actuators' +
            '<svg class="chev" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" ' +
            'fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>' +
            '<ul class="submenu">' + BROWSE.map(function (t) {
              return '<li><a href="select.html?t=' + esc(t.id) + '">' + esc(t.name) +
                '<span class="sub-note">' + esc(t.tease) + "</span></a></li>";
            }).join("") +
            '<li><a href="select.html"><b>Compare every actuator</b>' +
              '<span class="sub-note">One table, sorted on any column</span></a></li>' +
            "</ul></li>" +
        "</ul></nav>" +
        '<div class="header-tools">' +
          '<a class="hdr-link" href="services.html">Services</a>' +
          '<a class="hdr-link" href="contact.html">Robot sourcing</a>' +
          '<a class="cart-link" href="cart.html" aria-label="Your cart">Cart' +
            '<b data-cart-count hidden></b></a>' +
        "</div>" +
      "</div></header>";

    $("#site-footer").innerHTML =
      '<footer class="site-footer"><div class="wrap footer-grid">' +
        '<div class="footer-about"><a class="brand" href="index.html" aria-label="' +
          esc(S.brand) + ' home">' + wordmark("omnii-ai-f") + "<span>ROBOTICS</span></a>" +
          "<p class=\"muted\">Robots for physical AI, set up, maintained and repaired by " +
          "robotics and AI engineers in the US.</p></div>" +
        "<div><h4>Robots</h4><ul>" +
          ["humanoid", "hand", "arm", "solution"].map(function (id) {
            var k = KINDS.filter(function (x) { return x.id === id; })[0];
            return k ? '<li><a href="robots.html#' + id + '">' + esc(k.name) + "</a></li>" : "";
          }).join("") + "</ul></div>" +
        "<div><h4>Actuators</h4><ul>" +
          BROWSE.slice(0, 4).map(function (t) {
            return '<li><a href="select.html?t=' + esc(t.id) + '">' + esc(t.name) + "</a></li>";
          }).join("") +
          '<li><a href="select.html">All actuators</a></li>' +
        "</ul></div>" +
        "<div><h4>Help</h4><ul>" +
          '<li><a href="contact.html">Robot sourcing</a></li>' +
          '<li><a href="compatibility.html">What works with what</a></li>' +
          '<li><a href="services.html">Services</a></li>' +
          '<li><a href="ai.html">Robot AI</a></li>' +
          '<li><a href="insights.html">Insights</a></li>' +
          '<li><a href="services.html#purchasing">Buying for a university</a></li>' +
          '<li><a href="cart.html">Request a quote</a></li>' +
          (S.checkoutEndpoint ? '<li><a href="track.html">Track an order</a></li>' : "") +
          '<li><a href="part-numbers.html">Reading actuator part numbers</a></li>' +
          (S.email ? '<li><a href="mailto:' + esc(S.email) + '">' + esc(S.email) + "</a></li>" : "") +
        "</ul></div>" +
        "<div><h4>Company</h4><ul>" +
          '<li><a href="about.html">About</a></li>' +
          '<li><a href="shipping.html">Shipping and payment</a></li>' +
          '<li><a href="returns.html">Returns and warranty</a></li>' +
          '<li><a href="privacy.html">Privacy</a></li>' +
        "</ul></div>" +
      "</div>" +
      '<div class="wrap footer-legal"><span>&copy; ' + new Date().getFullYear() + " " + esc(S.brand) +
        "</span>" +
        '<span class="muted">Specifications are the makers&rsquo; own published ' +
          "figures. Where one is missing we leave it blank rather than fill it in." +
        "</span></div></footer>";
  }

  var HOME_MAKERS = ["myactuator", "edynam"];
  function renderActuators() {
    $("[data-actuators]").innerHTML = BROWSE.map(function (t) {
      var pick = selects(t), named = [];
      Object.keys(HEROES).forEach(function (k) {
        if (k.split(":")[1] === t.id) { named.push(HEROES[k]); }
      });
      var list = PRODUCTS.filter(function (p) {
        return pick(p) && p.img && HOME_MAKERS.indexOf(p.supplier) >= 0;
      });
      var ex = list.filter(function (p) { return named.indexOf(p.id) >= 0; })[0] ||
        list.sort(function (a, b) { return (b.price || 0) - (a.price || 0); })[0];
      return '<a class="act-tile" href="select.html?t=' + esc(t.id) + '">' +
        '<div class="act-plate">' + (ex ? shot(ex, t.name) : art(t.art, t.name)) + "</div>" +
        "<b>" + esc(t.name) + "</b><span>" + countOf(t) + " models</span></a>";
    }).join("");
  }

  function initSlides() {
    var host = $("[data-slides]");
    if (!host) return;
    var slides = host.querySelectorAll(".slide"), dots = $("[data-slide-dots]"), at = 0, timer = null;
    dots.innerHTML = Array.prototype.map.call(slides, function (_, i) {
      return '<button type="button" aria-label="Show picture ' + (i + 1) + '"' +
        (i ? "" : ' class="on"') + "></button>";
    }).join("");
    function show(i) {
      at = (i + slides.length) % slides.length;
      Array.prototype.forEach.call(slides, function (s, k) { s.classList.toggle("is-on", k === at); });
      Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle("on", k === at); });
    }
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function start() { if (!still && !timer) { timer = setInterval(function () { show(at + 1); }, 4500); } }
    function stop() { clearInterval(timer); timer = null; }
    Array.prototype.forEach.call(dots.children, function (d, i) {
      d.addEventListener("click", function () { stop(); show(i); start(); });
    });
    Array.prototype.forEach.call(host.querySelectorAll("[data-slide-step]"), function (b) {
      b.addEventListener("click", function () {
        stop(); show(at + Number(b.getAttribute("data-slide-step"))); start();
      });
    });
    host.addEventListener("mouseenter", stop);
    host.addEventListener("mouseleave", start);
    start();
  }


  function renderWhy() {
    var items = [
      ["Help choosing",
       "Tell us the task. We compare several makers, check that the parts work together, and say so when a cheaper one would do."],
      ["Technical support in the US",
       "Our engineers help you get the robot working on its SDK and ROS 2, then into teleoperation, data collection and model training."],
      ["Maintenance and repair",
       "Write to us, not the factory. We find the fault with you, then repair the robot or arrange a replacement with the maker."],
      ["Pay the way that suits you",
       "Pay online by card, by bank transfer, or with a purchase order. Every quote is in US dollars."]
    ];
    $("[data-why]").innerHTML = items.map(function (i) {
      return '<div class="why-item"><h3>' + esc(i[0]) + "</h3><p>" + esc(i[1]) + "</p></div>";
    }).join("") + '<p class="why-more"><a href="services.html">See what our services include</a></p>';
  }


  function robotsOf(kind) {
    return fold(ROBOTS.filter(function (r) { return r.kind === kind; }));
  }
  function robotCard(r) {
    var vs = variants(r);
    return '<a class="hit" href="product-' + esc(r.id) + '.html">' +
      '<div class="hit-art">' + shot(r) + "</div>" +
      '<div class="hit-name">' + esc(r.family || (r.group ? r.name.replace(" " + r.label, "") : r.name)) + "</div>" +
      '<div class="hit-sup">' + esc(who(r)) + "</div>" +
      '<div class="hit-torque">' + esc(r.short) + "</div>" +
      (vs.length > 1 ? '<div class="hit-dims">' + vs.length + " editions</div>" : "") +
      '<div class="hit-price">' + (vs.length > 1 && r.price !== null ? "From " : "") +
        priceOf(r) + "</div>" +
      "</a>";
  }

  var KIND_SHOT = { humanoid: "booster-t2-education", arm: "openarm-2-0-bimanual",
                    hand: "tesollo-dg-5f-s", solution: "fairino-palletizing-fr20-fixed" };
  var KIND_ORDER = ["humanoid", "hand", "arm", "solution"];
  function renderRobotKinds() {
    var host = $("[data-robot-kinds]");
    if (!host) return;
    host.innerHTML = KIND_ORDER.map(function (id) {
      var k = KINDS.filter(function (x) { return x.id === id; })[0];
      var list = robotsOf(id);
      if (!k || !list.length) return "";
      var ex = find(KIND_SHOT[id]) || list.filter(function (r) { return r.img; })[0];
      var makers = list.map(who).filter(function (m, i, a) { return a.indexOf(m) === i; });
      return '<a class="kind-tile" href="robots.html#' + esc(id) + '">' +
        '<div class="kind-plate">' + (ex && ex.img ? shot(ex, k.name) : art(id, k.name)) + "</div>" +
        "<h3>" + esc(k.name) + "</h3>" +
        "<p>" + esc(makers.join(", ")) + "</p>" +
        '<span class="kind-count">' + list.length + (list.length === 1 ? " model" : " models") +
        " →</span></a>";
    }).join("");
  }

  var HAND_FOR = {
    human: ["DG-5F-S", "DG-5F-S 15", "DG-5F-M"],
    shapes: ["DG-3F-M", "DG-4F"],
    simple: ["DG-2F", "DG-3F-M"],
    flat: ["DG-1F"]
  };
  function handFinder() {
    function pick(name, label, opts) {
      return '<label><span>' + esc(label) + '</span><select class="field" name="' + name + '">' +
        opts.map(function (o) {
          return '<option value="' + o[0] + '">' + esc(o[1]) + "</option>";
        }).join("") + "</select></label>";
    }
    return '<form class="hand-find" id="hand-finder" data-hand-find><h3>Find a hand in three questions</h3>' +
      '<div class="hand-find-q">' +
      pick("task", "What will it do?", [["", "Choose one"],
        ["human", "Human-like manipulation, teleoperation"],
        ["shapes", "Hold and assemble parts of many shapes"],
        ["simple", "Pick simple parts"], ["flat", "Pick flat or fragile parts by suction"]]) +
      pick("load", "How heavy is the object?", [["5", "Up to 5 kg"], ["7", "5 to 7 kg"],
        ["10", "7 to 10 kg"], ["99", "More than 10 kg"]]) +
      pick("on", "What will carry it?", [["light", "A humanoid or small arm"],
        ["big", "A cobot or industrial arm"], ["bench", "A bench stand"]]) +
      '</div><div data-hand-result aria-live="polite"></div></form>';
  }
  function helpCard() {
    return '<div class="hit hit-help"><div class="hit-name">Not sure which hand?</div>' +
      "<p>Tell us the task, the weight and the arm, and see which ones fit.</p>" +
      '<a class="btn btn-accent" href="#hand-finder">Answer 3 questions</a>' +
      '<a href="contact.html">Ask an engineer</a></div>';
  }
  function wireHandFinder() {
    var form = $("[data-hand-find]");
    if (!form) return;
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.addEventListener("change", function () {
      var out = $("[data-hand-result]"), load = Number(form.load.value);
      if (!form.task.value) { out.innerHTML = ""; return; }
      var suction = form.task.value === "flat";
      var fit = HAND_FOR[form.task.value].map(function (m) {
        return ROBOTS.filter(function (r) {
          return r.kind === "hand" && modelOf(r) === m.split(" ")[0] &&
            (/15 DoF/.test(r.name) === / 15/.test(m));
        })[0];
      }).filter(Boolean).map(function (r) {
        return { r: r, rated: parseFloat(rowOf(r, "Full-grasp payload (rated / max)")),
                 g: parseFloat(rowOf(r, "Weight")) };
      }).filter(function (x) { return suction || x.rated >= load; });
      if (form.on.value === "light") { fit.sort(function (a, b) { return a.g - b.g; }); }
      else if (form.task.value === "human") { fit.sort(function (a, b) { return b.rated - a.rated; }); }
      out.innerHTML = fit.slice(0, 2).map(function (x) {
        return '<a class="hand-hit" href="product-' + esc(x.r.id) + '.html">' + shot(x.r) +
          "<span><b>" + esc(x.r.name) + "</b><em>" +
          esc((suction ? "Tesollo does not publish a payload, so tell us the part"
                       : "Rated for " + x.rated + " kg in a full grasp") + ". Weighs " + x.g + " g" +
            (form.on.value === "light" && x.g > 1000
              ? ", so check that your arm can carry it." : ".")) +
          "</em></span></a>";
      }).join("") + '<p class="muted">' +
        (fit.length ? (suction ? "" : "A fingertip pinch holds much less than a full grasp. ")
                    : "None of these hands is rated for that weight. ") +
        '<a href="contact.html">Check it with an engineer</a>.</p>';
    });
  }

  function howToBuy() {
    var steps = [
      ["Choose the hand", "Start from the task: how many fingers, how heavy the object, and how " +
        "much weight your arm can carry at the wrist."],
      ["Check the arm", "Tell us your robot arm or humanoid. We check mounting, weight, power and " +
        "communication before you order."],
      ["Choose the control", "ROS 2 or the SDK for research. Plugins for Universal Robots and " +
        "Techman arms, or Modbus, for automation."],
      ["Add teleoperation", "Collecting data? The DG-5F-M and DG-5F-S work with MANUS data gloves. For other " +
        "hands, ask us what is supported."]
    ];
    return '<div class="how-buy"><h3>How to buy a robot hand</h3><ol class="step-grid">' +
      steps.map(function (s) {
        return "<li><b>" + esc(s[0]) + "</b><p>" + esc(s[1]) + "</p></li>";
      }).join("") + '</ol><p><a class="btn btn-line" href="guide-robot-hands.html">Read the hand buying guide</a> ' +
      '<a class="btn btn-line" href="compatibility.html">What works with what</a></p></div>';
  }
  function handOptions() {
    var k = KINDS.filter(function (x) { return x.id === "option"; })[0];
    var list = robotsOf("option");
    if (!k || !list.length) return "";
    return '<details class="more" id="option"><summary>' + esc(k.name) + " (" + list.length +
      ")</summary>" +
      '<p class="muted" style="margin:6px 0 18px">' + esc(k.when) + "</p>" +
      '<div class="hit-grid robot-hits">' + list.map(robotCard).join("") + "</div></details>";
  }

  function dataSetup() {
    var r = find("openarm-2-0-bimanual-leader");
    return '<a class="insight" style="margin:0 0 28px" href="data-collection.html">' + (r ? shot(r) : "") +
      "<span><b>Collect your own robot training data</b>" +
      "Leader arms and grippers, or data gloves and five-finger hands. What each one records, " +
      "and what it takes to set up.</span></a>";
  }

  function pageRobots() {
    var small = window.matchMedia("(max-width: 640px)").matches;
    $("[data-robots]").innerHTML = '<nav class="wrap jump" aria-label="On this page">' +
      KINDS.filter(function (k) { return k.id !== "option" && robotsOf(k.id).length; })
        .map(function (k) {
          return '<a class="chip" href="#' + esc(k.id) + '">' + esc(k.name) + "</a>";
        }).join("") + "</nav>" + KINDS.map(function (k) {
      var list = robotsOf(k.id);
      if (!list.length || k.id === "option") return "";
      var cols = list[0].key.map(function (x) { return x[0]; });
      if (k.id === "hand") { cols = cols.filter(function (c) { return c !== "Weight"; }); }
      return '<section class="section" id="' + esc(k.id) + '"><div class="wrap">' +
        '<div class="section-head"><h2>' + esc(k.name) + "</h2>" +
          '<p class="lede">' + esc(k.when) + "</p></div>" +
        (k.id === "hand" ? handFinder() : "") +
        (k.id === "solution" ? dataSetup() : "") +
        '<div class="hit-grid robot-hits">' + list.map(robotCard).join("") +
          (k.id === "hand" ? helpCard() : "") + "</div>" +
        (k.id === "solution" ? "" :
        '<details class="more"' + (small ? "" : " open") + "><summary>Compare the figures</summary>" +
        '<div class="compare-scroll"><table class="finder-table"><thead><tr>' +
          "<th>Model</th>" + cols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") +
          "<th>Price</th></tr></thead><tbody>" +
          list.map(function (r) {
            var vs = variants(r);
            return '<tr><td class="model"><span class="row-shot">' + shot(r) + "</span>" +
              '<a href="product-' + esc(r.id) + '.html">' +
                esc(r.family || (r.group ? r.name.replace(" " + r.label, "") : r.name)) + "</a></td>" +
              cols.map(function (c) {
                var x = r.key.filter(function (y) { return y[0] === c; })[0];
                return !x || x[1] === null ? '<td class="gap">\u2014</td>'
                  : "<td>" + esc(x[1] + (x[2] ? " " + x[2] : "")) + "</td>";
              }).join("") +
              '<td class="quote">' + esc((vs.length > 1 && r.price !== null ? "From " : "") +
                priceOf(r)) +
              "</td></tr>";
          }).join("") + "</tbody></table></div></details>") +
        (k.id === "hand" ? howToBuy() + handOptions() : "") +
        "</div></section>";
    }).join("");
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) {
      if (target.tagName === "DETAILS") { target.open = true; }
      target.scrollIntoView({ behavior: "instant" });
    }
    wireHandFinder();
  }


  var COLS = [
    ["name",   "Model",       function (p) { return p.name; }],
    ["sup",    "Supplier",    function (p) { return SUPPLIERS[p.supplier].name; }],
    ["type",   "Type",        function (p) { return type(p.type).name; }],
    ["torque", "Rated torque", function (p) { return p.spec.torque; },
                               function (p) { return nm(p.spec.torque); }],
    ["peak",   "Peak torque",  function (p) { return p.spec.peak; },
                               function (p) { return nm(p.spec.peak); }],
    ["od",     "OD mm",       function (p) { return p.spec.od; }],
    ["weight", "Weight g",    function (p) { return p.spec.weight; }],
    ["ratio",  "Ratio",       function (p) { return p.spec.ratio; }],
    ["hollow", "Hollow",      function (p) { return p.hollow ? "yes" : null; }],
    ["rated",  "Rated at",    function (p) { return p.spec.ratedAt; }],
    ["price",  "Price",       function (p) { return p.price; }]
  ];

  function supRank(id) {
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (PRODUCTS[i].supplier === id) return i;
    }
    return 1e9;
  }

  function pageSelect() {
    var picked = { type: "all", supplier: null }, sortKey = "torque", sortDir = 1;
    var query = "";

    function norm(t) { return String(t).toLowerCase().replace(/[^a-z0-9]/g, ""); }
    function hits(p) {
      if (!query) return true;
      return variants(p).some(function (v) {
        return norm(v.name + v.id).indexOf(query) >= 0;
      });
    }

    function entryOf() {
      return BROWSE.filter(function (b) { return b.id === picked.type; })[0];
    }
    function inType() {
      var e = entryOf();
      var pick = e ? selects(e) : null;
      return fold(PRODUCTS.filter(function (p) { return !pick || pick(p); }));
    }
    var view = function () {
      return inType().filter(function (p) {
        return (!picked.supplier || p.supplier === picked.supplier) && hits(p);
      }).slice().sort(function (a, b) {
        var col = COLS.filter(function (c) { return c[0] === sortKey; })[0];
        var x = col[2](a), y = col[2](b);
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        if (typeof x === "number") return (x - y) * sortDir;
        return String(x).localeCompare(String(y)) * sortDir;
      });
    };

    function brands() {
      var by = {};
      inType().forEach(function (p) { (by[p.supplier] = by[p.supplier] || []).push(p); });
      return Object.keys(by).sort(function (a, b) { return supRank(a) - supRank(b); })
        .map(function (id) { return { id: id, list: by[id] }; });
    }

    function span(list, get, unit, pre) {
      var v = list.map(get).filter(function (x) { return x !== null && x !== undefined; });
      if (!v.length) return null;
      var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
      return (pre || "") + (lo === hi ? lo : lo + " – " + hi) + (unit || "");
    }
    function torqueSpan(list) {
      var v = list.map(function (p) { return p.spec.torque; })
                  .filter(function (x) { return x !== null && x !== undefined; });
      if (!v.length) return null;
      var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
      var milli = Math.abs(hi) < 1, k = milli ? 1000 : 1;
      var f = function (x) { return parseFloat((x * k).toPrecision(3)); };
      return (lo === hi ? f(lo) : f(lo) + " – " + f(hi)) +
        (milli ? " mN·m" : " N·m");
    }

    function drawBrands() {
      var e = entryOf();
      $("[data-brands]").innerHTML = brands().map(function (g) {
        var ex = PRODUCTS.filter(function (p) {
          return p.id === HEROES[g.id + ":" + picked.type];
        })[0] || g.list.filter(function (p) { return p.img; })
          .sort(function (a, b) { return (b.price || 0) - (a.price || 0); })[0] || g.list[0];
        var priced = g.list.filter(function (p) { return p.price !== null && p.price !== undefined; });
        var from = priced.length
          ? Math.min.apply(null, priced.map(function (p) { return p.price; })) : null;
        var torque = torqueSpan(g.list);
        var od = span(g.list, function (p) { return p.spec.od; }, " mm", "Ф");
        return '<a class="brand-card" href="select.html?t=' + esc(picked.type) +
            "&s=" + esc(g.id) + '">' +
          '<div class="brand-art">' +
            shot(ex, SUPPLIERS[g.id].name + " " + e.name) + "</div>" +
          '<div class="brand-body"><h3>' + esc(SUPPLIERS[g.id].name) + "</h3>" +
            '<div class="brand-count">' + g.list.length +
              (g.list.length === 1 ? " model" : " models") + "</div>" +
            '<dl class="brand-span">' +
              (torque ? "<dt>Rated</dt><dd>" + esc(torque) + "</dd>" : "") +
              (od ? "<dt>Diameter</dt><dd>" + esc(od) + "</dd>" : "") +
            "</dl>" +
            '<div class="brand-from">' +
              (from === null ? "Quote only" : "From " + money(from)) + "</div>" +
          "</div></a>";
      }).join("");
    }

    function draw() {
      var rows = view();
      $("[data-count]").textContent = rows.length +
        (rows.length === 1 ? " model" : " models");
      var known = rows.filter(function (p) { return p.spec.torque !== null; }).length;
      $("[data-known]").textContent = "rated torque published for " + known;

      $("[data-table]").innerHTML =
        "<thead><tr>" + COLS.map(function (c) {
          return '<th data-sort="' + c[0] + '" class="' +
            (c[0] === sortKey ? "sorted" : "") + '">' + esc(c[1]) +
            (c[0] === sortKey ? (sortDir > 0 ? " ↑" : " ↓") : "") + "</th>";
        }).join("") + "</tr></thead><tbody>" +
        rows.map(function (p) {
          return '<tr><td class="model"><span class="row-shot">' + shot(p) + "</span>" +
            '<a href="product-' + esc(p.id) + '.html">' + esc(p.name) + "</a></td>" +
            COLS.slice(1).map(function (c) {
              var v = c[2](p);
              if (c[0] === "price") {
                var vs = variants(p);
                return '<td class="quote">' +
                  esc((vs.length > 1 ? "From " : "") + money(v)) + "</td>";
              }
              if (v === null || v === undefined) {
                return '<td class="gap" title="not published by the supplier">—</td>';
              }
              if (c[0] === "rated") {
                var soft = /unverified|unstated/.test(v);
                return '<td class="' + (soft ? "soft" : "") + '">' + esc(v) + "</td>";
              }
              return "<td>" + esc(c[3] ? c[3](p) : v) + "</td>";
            }).join("") + "</tr>";
        }).join("") + "</tbody>";

      Array.prototype.forEach.call(document.querySelectorAll("[data-sort]"), function (th) {
        th.addEventListener("click", function () {
          var k = th.getAttribute("data-sort");
          if (k === sortKey) { sortDir = -sortDir; } else { sortKey = k; sortDir = 1; }
          draw();
        });
      });
    }

    function render(forceTable) {
      var e = entryOf();
      var byBrand = !!(e && !picked.supplier && !forceTable) && !query;
      $("[data-brands]").hidden = !byBrand;
      $("[data-tablewrap]").hidden = byBrand;
      $("[data-head]").textContent = !e ? "Robotic actuators"
        : picked.supplier ? SUPPLIERS[picked.supplier].name + " · " + e.name
        : e.name;
      $("[data-lede]").innerHTML = !e
        ? "Every actuator we carry on one table. Sort on any column; a blank is a " +
          "figure the maker does not publish."
        : byBrand
          ? esc(e.when || e.tease || "") + " Pick a maker below, or " +
            '<a href="select.html?t=' + esc(e.id) + '&s=all">put all ' + inType().length +
            " on one table</a>."
          : '<a href="select.html?t=' + esc(e.id) + '">All makers of ' +
            esc(e.name.toLowerCase()) + "</a> &middot; " +
            '<a href="select.html">the whole catalogue</a>';
      if (query) {
        var n = view().length, term = findBox.value.trim();
        var bots = fold(ROBOTS.filter(function (r) {
          return variants(r).some(function (v) { return norm(v.name + v.id).indexOf(query) >= 0; });
        }));
        $("[data-head]").textContent = "Search";
        $("[data-lede]").innerHTML = (bots.length
          ? "Robots: " + bots.map(function (r) {
              return '<a href="product-' + esc(r.id) + '.html">' +
                esc(r.family || (r.group ? r.name.replace(" " + r.label, "") : r.name)) + "</a>";
            }).join(", ") + ". "
          : "") + (n
          ? esc(n + (n === 1 ? " model matches " : " models match ") + term) +
            '. <a href="select.html">Clear the search</a>.'
          : esc((bots.length ? "No actuator matches " : "Nothing matches ") + term) +
            ". Try a shorter piece of the number, or " +
            '<a href="select.html">browse the whole catalogue</a>.');
      }
      if (byBrand) { drawBrands(); } else { draw(); }
    }

    $("[data-filters]").innerHTML =
      '<div class="filter-row"><span class="filter-label">Type</span><div class="chips">' +
      [{ id: "all", name: "All" }].concat(BROWSE).map(function (t) {
        return '<button class="chip" type="button" data-t="' + esc(t.id) + '" aria-pressed="' +
          (t.id === "all") + '">' + esc(t.name) + "</button>";
      }).join("") + "</div></div>" +
      '<div class="filter-row"><span class="filter-label">Model</span>' +
      '<input class="find" type="search" data-find autocomplete="off" spellcheck="false" ' +
      'placeholder="Search a model number, e.g. AK80-9" ' +
      'aria-label="Search the catalog by model number"></div>';

    Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (b) {
      b.addEventListener("click", function () {
        picked.type = b.getAttribute("data-t");
        picked.supplier = null;
        Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (o) {
          o.setAttribute("aria-pressed", o.getAttribute("data-t") === picked.type);
        });
        render();
      });
    });

    var findBox = $("[data-find]");
    var redraw = render;
    var asked = new URLSearchParams(location.search).get("q");
    if (asked) { findBox.value = asked; query = norm(asked); }
    findBox.addEventListener("input", function () {
      query = norm(findBox.value);
      if (query) {
        picked.type = "all";
        picked.supplier = null;
        Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (o) {
          o.setAttribute("aria-pressed", o.getAttribute("data-t") === "all");
        });
      }
      redraw();
    });

    var q = new URLSearchParams(location.search);
    var pre = q.get("t"), sup = q.get("s"), app = q.get("a");
    var picked_app = APPS.filter(function (x) { return x.id === app; })[0];
    if (picked_app) {
      $("[data-brands]").hidden = true;
      $("[data-tablewrap]").hidden = false;
      $("[data-head]").textContent = picked_app.name;
      $("[data-lede]").innerHTML = esc(picked_app.why || picked_app.blurb) +
        ' <a href="select.html">See the whole catalogue</a>.';
      var pick = picked_app.match || function () { return true; };
      view = function () {
        return fold(PRODUCTS.filter(pick)).filter(hits).slice().sort(function (x, y) {
          var col = COLS.filter(function (c) { return c[0] === sortKey; })[0];
          var i = col[2](x), j = col[2](y);
          if (i === null || i === undefined) return 1;
          if (j === null || j === undefined) return -1;
          if (typeof i === "number") return (i - j) * sortDir;
          return String(i).localeCompare(String(j)) * sortDir;
        });
      };
      Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (o) {
        o.setAttribute("aria-pressed", "false");
      });
      redraw = draw;
      draw();
      return;
    }
    if (pre && BROWSE.some(function (t) { return t.id === pre; })) {
      picked.type = pre;
      Array.prototype.forEach.call(document.querySelectorAll("[data-t]"), function (o) {
        o.setAttribute("aria-pressed", o.getAttribute("data-t") === pre);
      });
      if (sup && SUPPLIERS[sup]) { picked.supplier = sup; }
    }
    render(sup === "all");
  }


  function fittingOptions(p) {
    var model = modelOf(p);
    return robotsOf("option").filter(function (o) {
      var f = rowOf(o, "Fits");
      return !/DG-/.test(f) || f.split(/, | and /).indexOf(model) > -1;
    });
  }
  function shortOption(o) {
    return o.name.replace(/^Tesollo /, "").replace(/^./, function (c) { return c.toUpperCase(); });
  }
  var TIP = '<path class="b" d="M22 58V34c0-9 4-16 10-16s10 7 10 16v24z"/><path d="M22 44h20"/>';
  var OPT_ICON = {
    "tesollo-6-axis-sensor": TIP + '<path class="a" d="M32 14V3m-3 4 3-4 3 4M18 36H6m4-3-4 3 4 3M46 36h12m-4-3 4 3-4 3"/>' +
      '<path class="a" d="M23 11c-3-5 21-5 18 0m0 0 1-4m-1 4-4-1M11 27c-6 3-6 15 0 18m0 0-4 0m4 0-1-4M53 27c6 3 6 15 0 18m0 0 4 0m-4 0 1-4"/>',
    "tesollo-3-axis-sensor": TIP + '<path class="a" d="M32 14V3m-3 4 3-4 3 4M18 36H5m4-3-4 3 4 3M46 36h13m-4-3 4 3-4 3"/>',
    "tesollo-tactile-sensor": '<rect class="b" x="17" y="6" width="30" height="52" rx="11"/>' +
      [0, 1, 2, 3, 4].map(function (r) {
        return [0, 1, 2].map(function (c) {
          return '<rect class="' + ((r === 1 || r === 2) && c < 2 ? "f" : "g") + '" x="' + (22 + c * 7) +
            '" y="' + (15 + r * 7) + '" width="5.5" height="5.5" rx="1"/>';
        }).join("");
      }).join(""),
    "tesollo-suction-fingertip": '<circle class="b" cx="32" cy="16" r="12"/><path d="M20 34c2-6 22-6 24 0l-6 6H26z"/>' +
      '<path d="M27 40v18M37 40v18"/><path class="a" d="M32 36v18m-3-4 3 4 3-4"/>',
    "tesollo-mounting-stand": '<path class="b" d="M24 24h16v14H24z"/><path d="M26 24c-9-6-8-14-4-19M38 24c9-6 8-14 4-19M32 24V9"/>' +
      '<path class="a" d="M32 38v16M16 58c0-5 32-5 32 0z"/>'
  };
  function isTip(o) { return /fingertip/.test(o.name); }
  function handChoices(p) {
    if (p.kind !== "hand") return "";
    var model = modelOf(p);
    var fits = fittingOptions(p);
    var tips = fits.filter(isTip), rest = fits.filter(function (o) { return !isTip(o); });
    function card(o) {
      return '<label class="pick"><input type="' + (isTip(o) ? 'radio" name="tip' : "checkbox") +
        '" value="' + esc(o.id) + '" data-opt>' +
        '<svg viewBox="0 0 64 64" aria-hidden="true">' + (OPT_ICON[o.id] || "") + "</svg><span><b>" +
        esc(shortOption(o).replace("fingertip sensor", "sensor")) + "</b><em>" +
        esc((/^DG-5F-S/.test(model) && o.pickS) || o.pick || "") + "</em></span></label>";
    }
    return (/^DG-5F/.test(model)
        ? '<fieldset class="choice"><legend>Which hand</legend>' +
            ["right", "left", "both"].map(function (s, i) {
              return '<label><input type="radio" name="side" value="' + s + '"' +
                (i ? "" : " checked") + "> " +
                { right: "Right", left: "Left", both: "One of each" }[s] + "</label>";
            }).join("") + "</fieldset>"
        : "") +
      (tips.length
        ? '<fieldset class="choice picks"><legend>Fingertips (one type per hand)</legend><div class="pick-grid">' +
            '<label class="pick"><input type="radio" name="tip" value="" data-tip-std checked>' +
            '<svg viewBox="0 0 64 64" aria-hidden="true">' + TIP + "</svg><span><b>Standard</b><em>Included, no sensor</em></span></label>" +
            tips.map(card).join("") + "</div>" +
            '<p class="muted">Want them on only some fingers? Tell us in your request. ' +
            '<a href="#options">See what each one measures and does</a>.</p></fieldset>'
        : "") +
      (rest.length
        ? '<fieldset class="choice picks"><legend>Add to the quote (optional)</legend><div class="pick-grid">' +
            rest.map(card).join("") + "</div></fieldset>"
        : "");
  }

  function sensorOptions(p) {
    if (p.kind !== "hand") return "";
    var small = /^DG-5F-S/.test(modelOf(p));
    var fits = fittingOptions(p);
    if (!fits.length) return "";
    return '<section class="section" id="options"><h2 class="pdp2-h2">Sensors and options</h2>' +
      (fits.some(isTip) ? '<p class="muted">Each hand takes one type of special fingertip.</p>' : "") +
      '<div class="opt-grid">' + fits.map(function (o) {
        var facts = (small && o.factsS) || o.facts || [];
        return '<div class="opt-card">' + (o.clip && !small ? clip(o) :
            '<img src="' + esc(o.img) + '" alt="' + esc(o.name) + '" loading="lazy">') +
          "<h3>" + esc(shortOption(o)) + "</h3><p>" + esc(o.highlights[0]) + "</p>" +
          "<ul>" + facts.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
          '<div class="opt-act"><label><input type="checkbox" value="' + esc(o.id) +
            '" data-opt-twin> Add to the quote</label>' +
          '<a href="product-' + esc(o.id) + '.html">Details</a></div></div>';
      }).join("") + "</div></section>";
  }
  function clip(o) {
    return '<button class="vid" type="button" data-clip="' + esc(o.clip) + '" aria-label="Play clip: ' +
      esc(o.name) + ' in use"><img src="' + esc(o.clip) + '.jpg" alt="" loading="lazy"><i></i></button>';
  }

  function videos(p) {
    if (!p.videos) return "";
    return '<section class="section"><h2 class="pdp2-h2">See it work</h2><div class="vid-grid' +
      (p.videos.length === 1 ? " is-one" : "") + '">' +
      p.videos.map(function (v) {
        return '<figure><button class="vid" type="button" data-video="' + esc(v[0]) +
          '" aria-label="Play video: ' + esc(v[1]) + '"><img src="assets/img/tesollo/video-' +
          esc(v[0].toLowerCase()) + '.jpg" alt="" loading="lazy"><i></i></button>' +
          "<figcaption>" + esc(v[1]) + "</figcaption></figure>";
      }).join("") + '</div><p class="muted vid-note">Videos: ' + esc(who(p)) + ", on YouTube.</p></section>";
  }

  function faq(p) {
    if (!p.faq || !p.faq.length) return "";
    return '<section class="section"><h2 class="pdp2-h2">Common questions</h2>' +
      p.faq.map(function (x) {
        return '<details class="faq"><summary>' + esc(x[0]) + "</summary><p>" + esc(x[1]) +
          (x[2] ? ' <a href="' + x[2] + '">' + esc(x[3]) + "</a>." : "") + "</p></details>";
      }).join("") + "</section>";
  }

  function pageProduct() {
    var own = document.body.getAttribute("data-id");
    var p = find(own || new URLSearchParams(location.search).get("id"));
    if (p && !own) { location.replace("product-" + p.id + ".html" + location.hash); return; }
    var host = $("[data-pdp]");
    if (!p) {
      noindex();
      host.innerHTML = '<div class="empty-state"><h2>No such part</h2>' +
        "<p>It may have been renamed. The full table is the surest way to find it.</p>" +
        '<a class="btn btn-accent" href="robots.html">Browse robots</a></div>';
      return;
    }
    var shots = (p.gallery && p.gallery.length) ? p.gallery : (p.img ? [p.img] : []);
    var t = type(p.type);

    var robot = !!p.kind;
    var browse = robot ? "robots.html#" + p.kind : "select.html?t=" + p.type;
    var rt = robot ? null : nmParts(p.spec.torque);
    var keySpecs = robot ? p.key : [
      ["Rated torque", rt ? rt[0] : null, rt ? rt[1] : "N·m"],
      ["Outer diameter", p.spec.od, "mm"],
      ["Weight", p.spec.weight, "g"],
      ["Gear ratio", p.spec.ratio ? p.spec.ratio + ":1" : null, ""]
    ];

    var rows = robot ? [["Maker", who(p)], ["Type", what(p)]].concat(p.rows) : [
      ["Supplier", SUPPLIERS[p.supplier].name],
      ["Type", t ? t.name : p.type],
      ["Gear ratio", p.spec.ratio ? p.spec.ratio + ":1" : null],
      ["Rated torque", p.spec.torque ? nm(p.spec.torque) : null],
      ["Peak torque", p.spec.peak ? nm(p.spec.peak) : null],
      ["Outer diameter", p.spec.od ? "\u0424" + p.spec.od + " mm" : null],
      ["Weight", p.spec.weight ? p.spec.weight + " g" : null],
      ["Hollow output shaft", p.hollow ? "Yes" : null],
      ["Rotor", p.rotor ? (p.rotor === "outer" ? "Outer" : "Inner") : null],
      ["Rated at", p.spec.ratedAt]
    ];
    if (!robot && p.spec.more) { rows = rows.concat(p.spec.more); }

    host.innerHTML =
      '<div class="crumbs"><a href="index.html">Store</a><span>/</span>' +
        '<a href="' + esc(browse) + '">' + esc(what(p)) +
        "</a><span>/</span>" + esc(p.name) + "</div>" +
      '<div class="pdp2">' +
        '<div class="pdp2-media">' +
          '<div class="pdp2-main' + (robot ? " is-robot" : "") + '" data-main>' +
            (shots.length ? '<img src="' + esc(shots[0]) + '" alt="' + esc(p.name) + '">'
                          : art(p.art, p.name)) +
            (shots.length > 1
              ? '<button class="pdp2-arrow prev" type="button" data-step="-1" ' +
                  'aria-label="Previous photograph">\u2039</button>' +
                '<button class="pdp2-arrow next" type="button" data-step="1" ' +
                  'aria-label="Next photograph">\u203a</button>' +
                '<div class="pdp2-dots" data-dots>' + shots.map(function (_, i) {
                  return '<i' + (i ? "" : ' class="on"') + "></i>";
                }).join("") + "</div>"
              : "") + "</div>" +
          (shots.length > 1
            ? '<div class="pdp2-thumbs">' + shots.map(function (src, i) {
                return '<button class="pdp2-thumb' + (i ? "" : " on") + '" type="button" ' +
                  'data-shot="' + esc(src) + '" aria-label="View ' + (i + 1) + '">' +
                  '<img src="' + esc(src) + '" alt=""></button>';
              }).join("") + "</div>"
            : "") +
          (p.captions ? '<p class="shot-cap" data-cap>' + esc(p.captions[0]) + "</p>" : "") +
          (p.note ? '<p class="shot-note">' + esc(p.note) + "</p>" : "") +
        "</div>" +
        '<div class="pdp2-body">' +
          '<div class="pdp2-sup">' + esc(who(p)) + "</div>" +
          "<h1>" + esc(p.name) + "</h1>" +
          (p.intro ? '<p class="pdp2-intro">' + esc(p.intro) + "</p>" : "") +
          badges(p) +
          (function () {
            var vs = variants(p);
            if (vs.length < 2) return "";
            return '<div class="variant-pick"><span>' + esc(p.axis || "Version") + "</span>" +
              vs.map(function (v) {
                return '<a class="vpick' + (v.id === p.id ? " on" : "") +
                  '" href="product-' + esc(v.id) + '.html">' + esc(v.label) +
                  "<b>" + esc(money(v.price)) + "</b></a>";
              }).join("") + "</div>";
          })() +
          (keySpecs.every(function (x) { return x[1] === null || x[1] === undefined; })
            ? '<p class="no-figures">' + esc(who(p)) +
              " have not published figures for this " + (robot ? "robot" : "part") +
              ", and we are not " +
              "going to estimate them. Ask and we will get them from the " +
              'factory. <a href="contact.html?p=' + esc(p.id) + '">Ask an ' +
              "engineer</a>.</p>"
            : '<div class="key-specs">' + keySpecs.map(function (x) {
            return '<div class="key-spec"><b>' +
              ((x[1] === null || x[1] === undefined)
                 ? "—"
                 : esc(x[1]) + (x[2] ? "<span>" + x[2] + "</span>" : "")) +
              "</b><em>" + esc(x[0]) + "</em></div>";
          }).join("") + "</div>") +
          '<div class="pdp2-price">' + esc(priceOf(p)) + "</div>" +
          (p.priceFrom
            ? '<p class="muted">Your price depends on quantity, setup and support. Add it to the ' +
              "cart for a quote, and tell us if you are a university or research lab.</p>"
            : "") +
          (p.price === null && robot
            ? '<p class="muted">We quote this one individually. Add it to the cart, or tell us ' +
              "the quantity, and we will come back with a price and lead time.</p>"
            : p.price === null
            ? '<p class="muted">We carry this line but have no published price for this ' +
              "variant yet. Tell us the quantity and we will come back with one.</p>"
            : "") +
          (p.price !== null && p.price !== undefined
            ? '<p class="muted">Shipping and any import tariffs are not included; we confirm both on your quote. ' +
              '<a href="shipping.html">How shipping works</a>.</p>'
            : "") +
          handChoices(p) +
          '<p class="pdp2-buy">' +
            '<label class="qty-field"><span>Qty</span>' +
              '<input type="number" min="1" max="999" value="1" data-qty ' +
                'aria-label="Quantity"></label>' +
            '<button class="btn btn-accent" type="button" data-add>Add to cart</button>' +
          "</p>" +
          '<p style="margin-top:18px">' +
            '<a class="btn" href="contact.html?p=' + esc(p.id) + '">Ask an engineer</a>' +
            '<a class="btn" href="' + esc(robot ? browse : browse + "&s=all") +
              '" style="margin-left:10px">' +
              "Compare with similar</a></p>" +
          '<p class="muted" data-added hidden style="font-size:13px;margin-top:10px"></p>' +
        "</div>" +
      "</div>" +
      (robot && p.highlights
        ? '<section class="section"><h2 class="pdp2-h2">Highlights</h2>' +
          '<ul class="highlights">' + p.highlights.map(function (h) {
            return "<li>" + esc(h) + "</li>";
          }).join("") + "</ul></section>"
        : "") +
      (p.kind === "option" && p.clip
        ? '<section class="section"><h2 class="pdp2-h2">See it work</h2><div class="opt-clip">' +
          clip(p) + "</div></section>"
        : "") +
      videos(p) + sensorOptions(p) +
      (p.drawing
        ? '<section class="section"><h2 class="pdp2-h2">Size</h2><a class="size-draw" href="' +
          esc(p.drawing) + '" target="_blank" rel="noopener"><img src="' + esc(p.drawing) +
          '" alt="Dimension drawing of the ' + esc(modelOf(p)) + ', in millimetres" loading="lazy"></a>' +
          '<p class="muted vid-note">Approximate, in millimetres. Select the drawing to enlarge it.</p></section>'
        : "") +
      '<section class="section"><h2 class="pdp2-h2">Full specification</h2>' +
        '<table class="spec-table2"><tbody>' + rows.map(function (r) {
          if (r[1] === null || r[1] === undefined) return "";
          var soft = r[0] === "Rated at" && /unverified|unstated|not published/.test(r[1]);
          return "<tr><th>" + esc(r[0]) + '</th><td class="' + (soft ? "soft" : "") + '">' +
            esc(r[1]) + "</td></tr>";
        }).join("") + "</tbody></table>" +
        '<p class="muted" style="font-size:13px;max-width:640px;margin-top:16px">' +
          (robot
            ? "Figures are as " + esc(who(p)) + " publish them. Lead time, " +
              "freight and US support come back with the quote."
            : "Rated torque depends on the bus voltage and the thermal limit it was measured at. " +
              "The last row is that condition. Where it says the figure is unverified or not " +
              "published, treat it as a starting point and ask before you commit.") + "</p>" +
      "</section>" +
      (!robot && p.spec.decode
        ? '<section class="section"><h2 class="pdp2-h2">How to read the part number</h2>' +
          '<div class="decode">' + p.spec.decode.map(function (d) {
            return '<div class="decode-seg"><b>' + esc(d[0]) + "</b>" +
              "<span>" + esc(d[1]) + "</span></div>";
          }).join('<i class="decode-dash">–</i>') + "</div></section>"
        : "") +
      faq(p);

    var at = 0;
    function show(i) {
      if (!shots.length) return;
      at = (i + shots.length) % shots.length;
      var img = $("[data-main] img");
      if (img) { img.src = shots[at]; img.alt = (p.captions || [])[at] || p.name; }
      if (p.captions) { $("[data-cap]").textContent = p.captions[at] || ""; }
      Array.prototype.forEach.call(document.querySelectorAll(".pdp2-thumb"), function (o, k) {
        o.classList.toggle("on", k === at);
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-dots] i"), function (o, k) {
        o.classList.toggle("on", k === at);
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-shot]"), function (b, i) {
      b.addEventListener("click", function () { show(i); });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-step]"), function (b) {
      b.addEventListener("click", function () {
        show(at + Number(b.getAttribute("data-step")));
      });
    });
    if (shots.length > 1) {
      document.addEventListener("keydown", function (e) {
        if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) return;
        if (e.key === "ArrowLeft") { show(at - 1); }
        if (e.key === "ArrowRight") { show(at + 1); }
      });
      var main = $("[data-main]"), x0 = null;
      main.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; },
                            { passive: true });
      main.addEventListener("touchend", function (e) {
        if (x0 === null) return;
        var dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40) { show(at + (dx < 0 ? 1 : -1)); }
        x0 = null;
      }, { passive: true });
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-video]"), function (b) {
      b.addEventListener("click", function () {
        var f = document.createElement("iframe");
        f.className = "vid";
        f.src = "https://www.youtube-nocookie.com/embed/" + b.getAttribute("data-video") +
          "?autoplay=1&rel=0";
        f.title = b.getAttribute("aria-label").replace("Play video: ", "");
        f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        f.referrerPolicy = "strict-origin-when-cross-origin";
        b.replaceWith(f);
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-clip]"), function (b) {
      b.addEventListener("click", function () {
        var v = document.createElement("video");
        v.className = "vid";
        v.src = b.getAttribute("data-clip") + ".mp4";
        v.muted = v.loop = v.controls = v.playsInline = v.autoplay = true;
        b.replaceWith(v);
      });
    });

    function syncTwins() {
      Array.prototype.forEach.call(document.querySelectorAll("[data-opt]"), function (o) {
        document.querySelector('[data-opt-twin][value="' + o.value + '"]').checked = o.checked;
      });
    }
    function standardTip() {
      var std = $("[data-tip-std]");
      if (std) { std.checked = true; }
    }
    var panel = document.createElement("div");
    panel.className = "pick-panel";
    function preview(input) {
      var o = find(input.value), small = /^DG-5F-S/.test(modelOf(p));
      if (!input.checked) {
        if (panel.dataset.of === o.id) { panel.remove(); }
        return;
      }
      var card = input.closest(".pick"), last = card;
      panel.remove();
      Array.prototype.forEach.call(document.querySelectorAll(".pick"), function (c) {
        if (c.offsetTop === card.offsetTop) { last = c; }
      });
      panel.dataset.of = o.id;
      panel.innerHTML = (o.clip && !small
          ? '<video src="' + esc(o.clip) + '.mp4" poster="' + esc(o.clip) +
            '.jpg" autoplay muted loop playsinline aria-label="' + esc(o.name) + ' in use"></video>'
          : '<img src="' + esc(o.img) + '" alt="' + esc(o.name) + '">') +
        "<div><b>" + esc(shortOption(o)) + "</b><p>" + esc(o.highlights[0]) + "</p><ul>" +
        ((small && o.factsS) || o.facts || []).map(function (f) {
          return "<li>" + esc(f) + "</li>";
        }).join("") + "</ul></div>";
      last.after(panel);
      var v = $("video", panel);
      if (v) { v.muted = true; }
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-opt]"), function (o) {
      o.addEventListener("change", function () { preview(o); });
    });
    if ($("[data-tip-std]")) {
      $("[data-tip-std]").addEventListener("change", function () { panel.remove(); });
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-opt], [data-tip-std]"), function (o) {
      o.addEventListener("change", syncTwins);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-opt-twin]"), function (o) {
      o.addEventListener("change", function () {
        var opt = document.querySelector('[data-opt][value="' + o.value + '"]');
        opt.checked = o.checked;
        if (!o.checked && opt.name === "tip") { standardTip(); }
        panel.remove();
        syncTwins();
      });
    });

    $("[data-add]").addEventListener("click", function () {
      var n = Math.max(1, Math.min(999, parseInt($("[data-qty]").value, 10) || 1));
      var side = (document.querySelector("[name=side]:checked") || {}).value;
      var opts = Array.prototype.slice.call(document.querySelectorAll("[data-opt]:checked"));
      (side === "both" ? ["right", "left"] : [side]).forEach(function (s) {
        Cart.add(p.id + (s ? "~" + s : ""), n);
      });
      opts.forEach(function (o) { Cart.add(o.value, 1); o.checked = false; });
      standardTip();
      syncTwins();
      panel.remove();
      var said = $("[data-added]");
      said.hidden = false;
      said.innerHTML = esc(n + " × " + p.name +
        (side === "both" ? ", right and left," : side ? ", " + side + " hand," : "") +
        (opts.length ? " and " + opts.length + (opts.length > 1 ? " options" : " option") : "") +
        " added. ") +
        '<a href="cart.html">Go to your cart</a>.';
    });
  }


  function pageCart() {
    var host = $("[data-cart]");

    var rows = cartRows;

    function listText(list, links) {
      return "Robots and parts from " + S.brand + ", " +
        new Date().toLocaleDateString("en-US",
          { year: "numeric", month: "long", day: "numeric" }) + "\n\n" +
        list.map(function (r) {
          return r.qty + " x " + r.name + " (" + who(r.p) + "): " + priceOf(r.p) +
            (r.qty > 1 && r.p.price ? " each" : "") +
            (links ? "\n" + new URL("product-" + r.p.id + ".html",
              location.href).href : "");
        }).join("\n\n") +
        "\n\nList prices on that date, not a quote. Shipping, import tariffs and tax may be extra.";
    }
    function shareBlock(list) {
      var head = "mailto:?subject=" + encodeURIComponent("Robot list from " + S.brand) + "&body=";
      var href = head + encodeURIComponent(listText(list, true).replace(/\n/g, "\r\n"));
      if (href.length > 1900) {
        href = head + encodeURIComponent(listText(list, false).replace(/\n/g, "\r\n"));
      }
      return '<h3 class="quote-h">Send the list to yourself or a colleague</h3>' +
        '<p class="cart-share"><a class="btn btn-line" href="' + esc(href) + '">Email this list</a>' +
        '<button class="btn btn-line" type="button" data-copy>Copy list</button></p>' +
        '<p class="note muted" data-copy-note role="status" style="font-size:13px">' +
          "Email opens your own mail program. If you use webmail, copy the list and paste it.</p>";
    }
    function wireShare(list) {
      $("[data-copy]").addEventListener("click", function () {
        var note = $("[data-copy-note]");
        var text = listText(list, true);
        new Promise(function (ok) { ok(navigator.clipboard.writeText(text)); }).then(function () {
          note.textContent = "Copied. Paste it into an email.";
        }).catch(function () {
          note.innerHTML = 'Select and copy the list:<textarea class="field" rows="8" readonly>' +
            esc(text) + "</textarea>";
          $("textarea", note).select();
        });
      });
    }

    function draw() {
      var list = rows();
      if (!list.length) {
        host.innerHTML = '<div class="empty-state"><h2>Nothing in it yet</h2>' +
          "<p>Add the robots and parts you are considering and send them together " +
          "for one quote.</p>" +
          '<a class="btn btn-accent" href="robots.html">Browse robots</a></div>';
        return;
      }
      var priced = list.filter(function (r) {
        return r.p.price !== null && r.p.price !== undefined && !r.p.priceFrom;
      });
      var sub = priced.reduce(function (t, r) { return t + r.p.price * r.qty; }, 0);
      var quoteOnly = list.length - priced.length;
      var zone = (S.shippingZones || [])[0];
      var overMax = sub > (S.selfServeMax || 0);
      var extra = list.some(function (r) { return r.p.quoteShipping; });
      var ship = (zone && !quoteOnly && !overMax && !extra) ? freight(zone, sub) : null;
      var canPay = !!S.checkoutEndpoint && !quoteOnly && !overMax && !extra && !!zone;

      host.innerHTML =
        '<div class="cart-grid"><div class="cart-lines">' +
          list.map(function (r) {
            var many = r.p.price !== null && r.p.price !== undefined && !r.p.priceFrom && r.qty > 1;
            return '<div class="cart-line" data-line="' + esc(r.key) + '">' +
              '<div class="cart-art">' + shot(r.p) + "</div>" +
              '<div class="cart-id">' +
                '<a href="product-' + esc(r.p.id) + '.html">' + esc(r.name) + "</a>" +
                "<em>" + esc(who(r.p)) + " · " + esc(what(r.p)) + "</em>" +
                '<button class="link-btn" type="button" data-drop>Remove</button>' +
              "</div>" +
              '<label class="qty-field"><span>Qty</span>' +
                '<input type="number" min="0" max="999" value="' + r.qty +
                  '" data-line-qty aria-label="Quantity of ' + esc(r.name) + '"></label>' +
              '<div class="cart-money">' + esc(priceOf(r.p)) +
                (many ? "<em>" + esc(money(r.p.price * r.qty)) + " for " + r.qty + "</em>" : "") +
              "</div>" +
            "</div>";
          }).join("") +
          '<p style="margin-top:18px">' +
            '<button class="link-btn" type="button" data-empty>Empty the cart</button></p>' +
        "</div>" +

        '<aside class="cart-side">' +
          "<h3>What you are asking for</h3>" +
          '<div class="cart-sum">' +
            "<div><span>Items</span><b>" + list.length + "</b></div>" +
            (priced.length
              ? "<div><span>Published prices</span><b>" + esc(money(sub)) + "</b></div>"
              : "") +
            (quoteOnly ? "<div><span>Quote only</span><b>" + quoteOnly + "</b></div>" : "") +
            (ship !== null
              ? "<div><span>Shipping, " + esc(zone.name) + "</span><b>" +
                  (ship ? esc(money(ship)) : "Free") + "</b></div>" +
                '<div class="cart-total"><span>Total before tax and tariffs</span><b>' +
                  esc(money(sub + ship)) + "</b></div>"
              : "") +
          "</div>" +
          (canPay
            ? '<button class="btn btn-accent btn-block" type="button" data-pay-now>Checkout</button>' +
              '<p class="muted pay-small">Pay by card, Apple Pay or Google Pay on Stripe&rsquo;s ' +
                "secure checkout. Sales tax, where it applies, is added there.</p>" +
              (S.paypalClientId ? '<div class="pay-or"><span>or</span></div><div data-paypal></div>' : "") +
              '<p class="note" data-pay-note></p>' +
              '<h3 class="quote-h">Or request a quote</h3>'
            : '<p class="muted">' +
                (quoteOnly
                  ? "Some lines have no fixed price, so this cart goes out as a quote request. "
                  : extra
                    ? "Some prices here do not include shipping or import tariffs, so this cart goes " +
                      "out as a quote request. "
                  : overMax && S.checkoutEndpoint
                    ? "Orders over " + esc(money(S.selfServeMax)) + " are quoted rather than paid online, " +
                      "with volume pricing and freight for the size of the shipment. "
                    : "") +
                "Lead time, freight and any setup help you ask for come back on the quote.</p>") +

          '<form data-quote novalidate>' +
            '<label class="lbl" for="c-name">Name</label>' +
            '<input class="field" id="c-name" name="name" autocomplete="name" required>' +
            '<label class="lbl" for="c-email">Work email</label>' +
            '<input class="field" id="c-email" name="email" type="email" ' +
              'autocomplete="email" required>' +
            '<label class="lbl" for="c-org">Company or lab</label>' +
            '<input class="field" id="c-org" name="organisation" autocomplete="organization">' +
            '<label class="lbl" for="c-ship">Ship to (city and state, or country)</label>' +
            '<input class="field" id="c-ship" name="ship_to">' +
            '<label class="lbl" for="c-when">When you need it</label>' +
            '<select class="field" id="c-when" name="timeline"><option value="">Not sure yet</option>' +
              "<option>As soon as possible</option><option>Within 3 months</option>" +
              "<option>Within 12 months</option><option>Planning a budget</option></select>" +
            '<label class="lbl" for="c-help">Help you want from us</label>' +
            '<select class="field" id="c-help" name="help"><option value="">Just the hardware</option>' +
              "<option>Setup and first run</option><option>Connecting it to our software</option>" +
              "<option>Teleoperation and data collection</option></select>" +
            '<label class="tick"><input type="checkbox" name="tax_exempt" value="Yes"> ' +
              "We are tax-exempt</label>" +
            '<label class="tick"><input type="checkbox" name="purchase_order" value="Yes"> ' +
              "We will pay by purchase order</label>" +
            '<label class="lbl" for="c-msg">Anything we should know</label>' +
            '<textarea class="field" id="c-msg" name="message" rows="4" ' +
              'placeholder="What the project is, and the robot or software you ' +
              'already have."></textarea>' +
            '<input type="text" name="_gotcha" tabindex="-1" autocomplete="off" ' +
              'style="position:absolute;left:-9999px" aria-hidden="true">' +
            '<p style="margin-top:18px">' +
              '<button class="btn btn-accent" type="submit">Request a quote</button></p>' +
            '<p class="note muted" data-quote-note style="font-size:13px"></p>' +
          "</form>" +
          shareBlock(list) +
        "</aside></div>";
      wireShare(list);

      Array.prototype.forEach.call(document.querySelectorAll("[data-line]"), function (el) {
        var id = el.getAttribute("data-line");
        $("[data-line-qty]", el).addEventListener("change", function (e) {
          Cart.set(id, parseInt(e.target.value, 10) || 0);
          draw();
        });
        $("[data-drop]", el).addEventListener("click", function () {
          Cart.set(id, 0);
          draw();
        });
      });
      $("[data-empty]").addEventListener("click", function () { Cart.clear(); draw(); });
      $("[data-quote]").addEventListener("submit", send);
      if (canPay) { wirePayNow(); wirePayPal(); }
    }

    function send(e) {
      e.preventDefault();
      var form = e.target;
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var list = rows();
      var body = new FormData(form);
      body.append("parts", list.map(function (r) {
        return r.qty + " × " + r.name + " (" + who(r.p) +
          ", " + r.p.id + ", " + priceOf(r.p) + ")";
      }).join("\n"));
      body.append("site", S.domain);
      body.append("_subject", "Quote request — " + list.length +
        (list.length === 1 ? " part" : " parts"));

      var btn = $("button[type=submit]", form);
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Sending…";
      postForm(body).then(function () {
        Cart.clear();
        host.innerHTML = '<div class="empty-state"><h2>Sent</h2>' +
          "<p>An engineer has the list. You will have a priced quote, with lead " +
          "time and freight on it, within one business day at " +
          esc(body.get("email")) + ".</p>" +
          shareBlock(list) +
          '<p style="margin-top:22px"><a class="btn btn-accent" href="robots.html">Back to the robots</a></p></div>';
        wireShare(list);
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = label;
        $("[data-quote-note]").innerHTML = "<strong>" + esc(err.message) + "</strong> " +
          (S.email
            ? 'Email the list to <a href="mailto:' + esc(S.email) + '">' +
              esc(S.email) + "</a> and we will pick it up from there."
            : "Your list is still here. Please try again in a few minutes.");
      });
    }

    draw();
  }


  function freight(zone, subtotal) {
    for (var i = 0; i < zone.rates.length; i++) {
      var band = zone.rates[i];
      if (band.upTo === null || subtotal < band.upTo) return band.cost;
    }
    return zone.rates[zone.rates.length - 1].cost;
  }
  function cartLines() {
    var o = Cart.all();
    return Object.keys(o).map(function (id) { return { id: id.split("~")[0], qty: o[id] }; });
  }
  function payFailed(err) {
    var note = $("[data-pay-note]");
    if (note) {
      note.innerHTML = "<strong>" + esc(err.message) + "</strong> " +
        "You can still send the cart below as a quote request; we reply with an " +
        "invoice you can pay online.";
    }
  }
  function endpoint(path) { return S.checkoutEndpoint.replace(/\/+$/, "") + (path || ""); }
  function ask(path, body) {
    return fetch(endpoint(path), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || "The payment service could not be reached.");
        return d;
      });
    });
  }

  function wirePayNow() {
    var btn = $("[data-pay-now]");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Opening checkout\u2026";
      ask("", { lines: cartLines(), zone: S.shippingZones[0].code }).then(function (d) {
        if (!d.url) throw new Error("Checkout could not be started.");
        window.location.href = d.url;
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = label;
        payFailed(err);
      });
    });
  }

  var paypalSdk = null;
  function loadPayPal() {
    if (paypalSdk) return paypalSdk;
    paypalSdk = new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(S.paypalClientId) +
        "&currency=USD&intent=capture&components=buttons&enable-funding=venmo";
      el.onload = function () { resolve(window.paypal); };
      el.onerror = function () { reject(new Error("PayPal could not be loaded.")); };
      document.head.appendChild(el);
    });
    return paypalSdk;
  }
  function wirePayPal() {
    var mount = $("[data-paypal]");
    if (!mount || !S.paypalClientId) return;
    var reference = "";
    function body() { return { lines: cartLines(), zone: S.shippingZones[0].code }; }
    loadPayPal().then(function (paypal) {
      return paypal.Buttons({
        style: { layout: "vertical", height: 46 },
        createOrder: function () {
          return ask("/paypal/order", body()).then(function (d) {
            reference = d.reference || "";
            return d.id;
          });
        },
        onShippingAddressChange: function (data, actions) {
          var b = body();
          b.orderId = data.orderID;
          b.address = data.shippingAddress;
          return ask("/paypal/tax", b).catch(function () { return actions.reject(); });
        },
        onApprove: function (data) {
          return ask("/paypal/capture", { orderId: data.orderID }).then(function (d) {
            Cart.clear();
            var ref = d.reference || reference;
            window.location.href = "thank-you.html?via=paypal" + (ref ? "&o=" + encodeURIComponent(ref) : "");
          });
        },
        onError: payFailed
      }).render(mount);
    }).catch(payFailed);
  }


  function pageThankYou() {
    var q = new URLSearchParams(location.search);
    var ref = (q.get("o") || "").toUpperCase();
    Cart.clear();
    var box = $("[data-order-ref]");
    if (ref && /^OM-[A-Z2-9]{6}$/.test(ref)) {
      box.hidden = false;
      box.innerHTML = "Your order reference is <b>" + esc(ref) + "</b>. Keep it: it is how you " +
        '<a href="track.html?o=' + encodeURIComponent(ref) + '">look the order up</a> later.';
    }
    if (q.get("via") === "paypal") {
      var by = $("[data-paid-by]");
      if (by) by.textContent = "PayPal";
    }
  }


  function pageTrack() {
    var form = $("[data-track-form]"), out = $("[data-track-result]");
    var pre = new URLSearchParams(location.search).get("o");
    if (pre) $("#t-ref").value = pre;
    if (!S.checkoutEndpoint) {
      out.innerHTML = '<p class="note">Online order lookup is not switched on yet. ' +
        'Send us the reference through <a href="contact.html">the contact form</a> and ' +
        "we will reply with the status.</p>";
    }
    function row(label, value) {
      return '<div class="track-row"><span>' + esc(label) + "</span><b>" + value + "</b></div>";
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (!S.checkoutEndpoint) return;
      var btn = $("button", form), label = btn.textContent;
      btn.disabled = true; btn.textContent = "Looking\u2026";
      out.innerHTML = "";
      ask("/order", { reference: $("#t-ref").value, email: $("#t-email").value }).then(function (d) {
        var when = new Date(d.placed * 1000).toLocaleDateString("en-US",
          { year: "numeric", month: "long", day: "numeric" });
        var status = d.refunded ? "Refunded"
          : d.tracking ? "Shipped"
          : d.paid ? "Paid \u2014 preparing your shipment"
          : d.clearing ? "Bank payment clearing, usually three to four business days"
          : "Payment not completed";
        var track = d.tracking
          ? (d.trackingUrl ? '<a href="' + esc(d.trackingUrl) + '" rel="noopener">' + esc(d.tracking) + "</a>"
                           : esc(d.tracking))
          : '<span class="muted">Not shipped yet</span>';
        out.innerHTML = '<div class="track-card">' +
          row("Order", esc(d.reference)) + row("Placed", esc(when)) +
          row("Total", esc(money(Number(d.amount)))) + row("Status", esc(status)) +
          row("Carrier", d.carrier ? esc(d.carrier) : '<span class="muted">\u2014</span>') +
          row("Tracking", track) + "</div>";
      }).catch(function (err) {
        out.innerHTML = '<p class="note"><strong>' + esc(err.message) + "</strong> " +
          'If you cannot find the reference, <a href="contact.html">write to us</a> and we ' +
          "will look it up for you.</p>";
      }).then(function () { btn.disabled = false; btn.textContent = label; });
    });
  }


  function pageAsk() {
    var id = new URLSearchParams(location.search).get("p");
    var p = id ? find(id) : null;

    if (p) {
      var box = $("[data-asked]");
      box.hidden = false;
      box.innerHTML = '<div class="asked-shot">' + shot(p) + "</div>" +
        "<div><span>Asking about</span><b>" + esc(p.name) + "</b>" +
        '<em>' + esc(who(p)) + " \u00b7 " + esc(what(p)) + "</em></div>" +
        '<a class="link-btn" href="contact.html">Not this one</a>';
    }

    $("[data-ask]").addEventListener("submit", function (e) {
      e.preventDefault();
      var form = e.target;
      var note = $("[data-ask-note]");
      if (!form.checkValidity()) { form.reportValidity(); return; }

      var body = new FormData(form);
      if (p) {
        body.append("part", p.name + " (" + who(p) + ", " + p.id + ")");
      }
      body.append("_subject", "Engineering enquiry" + (p ? " \u2014 " + p.name : ""));

      var btn = $("button[type=submit]", form);
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Sending\u2026";

      postForm(body).then(function () {
        form.innerHTML = '<div class="empty-state"><h2>Sent</h2>' +
          "<p>An engineer has it. You will hear back within one business day, at " +
          esc(body.get("email")) + ".</p>" +
          '<a class="btn" href="select.html">Back to the table</a></div>';
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = label;
        note.innerHTML = "<strong>" + esc(err.message) + "</strong> " +
          (S.email
            ? "Email us directly at <a href=\"mailto:" + esc(S.email) + "\">" +
              esc(S.email) + "</a> and we will pick it up from there."
            : "Your message is still in the form. Please try again in a few minutes.");
      });
    });
  }


  renderChrome();
  var page = document.body.getAttribute("data-page");
  badge();
  if (page === "select") {
    pageSelect();
  } else if (page === "product") {
    pageProduct();
  } else if (page === "parts" || page === "doc" || page === "not-found") {
  } else if (page === "cart") {
    pageCart();
  } else if (page === "contact") {
    pageAsk();
  } else if (page === "robots") {
    pageRobots();
  } else if (page === "thank-you") {
    pageThankYou();
  } else if (page === "track") {
    pageTrack();
  } else {
    initSlides();
    renderRobotKinds();
    renderActuators();
    renderWhy();
  }
})();
