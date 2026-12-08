/* superhyre.com/admins-superhyre-ke/ — the one admin page: the Extension dashboard and the Agent dashboard
 * (agent-view.js), one sign-in, a switch between them (?view=agent).
 *
 * The Extension half: how the Contact Finder extension is used, for Superhyre's owners and admins. Signs in with the console's Google
 * sign-in (same Supabase project, same browser session as superhyre.com/access/), then asks the database for
 * everything at once: public.extension_admin_dashboard. The database decides who is an admin and refuses everyone
 * else; this file only draws what comes back. The one write is public.extension_admin_set_credits, which logs every
 * change it makes. Both are in Superhyre-Extension/supabase/25_extension_admin_dashboard.sql.
 *
 * Filters live in the address bar (?p=30&org=…&user=…), so a filtered view can be shared or bookmarked.
 */
(function () {
  "use strict";

  var SUPABASE_URL = "https://npqajviolhoufuggfobg.supabase.co";
  // Publishable key: public by design, buys only the ability to sign in as yourself.
  var SUPABASE_KEY = "sb_publishable_GNHiZtlyWPLQQhySPd7Vhg_aTcqYWex";
  var TZ = "Asia/Kolkata";
  var FIRST_DAY = "2026-09-01";

  // Local only: ?fixture=<file> draws a saved answer instead of signing in, to check the page offline.
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var fixture = isLocal ? new URLSearchParams(location.search).get("fixture") : null;
  var agentFixture = isLocal ? new URLSearchParams(location.search).get("agentFixture") : null;

  /* The admin sign-in is its own, apart from the normal Superhyre one: its own storage key, so a console session is
     never picked up here and signing out here never signs anyone out of the console. The server holds the same line
     (27_admin_sign_in.sql): an owner or admin, a Google sign-in on @superhyre.com, at most 12 hours old. */
  var STORAGE_KEY = "sh-admins-auth";
  var sb = fixture ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: STORAGE_KEY }
  });

  var COLORS = {
    numbers: "#EA5A1E", emails: "#6f8f72", misses: "#cfc8c0",
    sheet: "#1c1a18", jobs: "#f2a27c", people: "#EA5A1E", grid: "#eeeae5", text: "#8a847d"
  };

  var state = { view: "extension", p: "today", from: "", to: "", org: "", user: "", plot: "lookups", feed: "", idle: false, q: "" };
  var sorts = { org: ["numbers_asked", -1], user: ["numbers_asked", -1], src: ["asked", -1], srcm: ["ord", 1] };
  var data = null, charts = {}, loading = false, seq = 0;

  // ---------------------------------------------------------------- helpers

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(n) { return n == null ? "—" : Number(n).toLocaleString("en-IN"); }
  function pct(a, b) { return b ? Math.round((a / b) * 100) + "%" : "—"; }
  function plural(n, one, many) { return num(n) + " " + (Number(n) === 1 ? one : (many || one + "s")); }

  function todayIST() { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); }
  function addDays(iso, n) {
    var d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function dayLabel(iso, week) {
    var d = new Date(iso + "T00:00:00Z");
    var s = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    return week ? "Week of " + s : s;
  }
  function longDay(iso) {
    return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function when(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });
  }
  function ago(iso) {
    if (!iso) return "never";
    var mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 2) return "just now";
    if (mins < 60) return mins + " min ago";
    var h = Math.floor(mins / 60);
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    var d = Math.floor(h / 24);
    return d + (d === 1 ? " day ago" : " days ago");
  }
  function slug(url) { var m = /\/in\/([^/?#]+)/.exec(url || ""); return m ? decodeURIComponent(m[1]) : ""; }

  function toast(text) {
    var t = document.createElement("div");
    t.className = "toast"; t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3600);
  }
  function banner(text, bad) {
    var m = $("msg");
    m.hidden = !text; m.textContent = text || "";
    m.className = "banner" + (bad ? " bad" : "");
  }

  // ---------------------------------------------------------------- filters and the address bar

  function readUrl() {
    var q = new URLSearchParams(location.search);
    state.view = q.get("view") === "agent" || q.get("view") === "api" ? q.get("view") : "extension";
    state.p = q.get("p") || "today";
    state.from = q.get("from") || "";
    state.to = q.get("to") || "";
    state.org = q.get("org") || "";
    state.user = q.get("user") || "";
  }
  function writeUrl() {
    var q = new URLSearchParams();
    if (fixture) q.set("fixture", fixture);
    if (agentFixture) q.set("agentFixture", agentFixture);
    if (state.view !== "extension") q.set("view", state.view);
    if (state.p !== "today") q.set("p", state.p);
    if (state.p === "custom") { if (state.from) q.set("from", state.from); if (state.to) q.set("to", state.to); }
    if (state.org) q.set("org", state.org);
    if (state.user) q.set("user", state.user);
    var s = q.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }
  function range() {
    var t = todayIST();
    switch (state.p) {
      case "today": return { from: t, to: t };
      case "7": return { from: addDays(t, -6), to: t };
      case "90": return { from: addDays(t, -89), to: t };
      case "all": return { from: FIRST_DAY, to: t };
      case "custom": return { from: state.from || addDays(t, -29), to: state.to || t };
      default: return { from: addDays(t, -29), to: t };
    }
  }
  function periodWords() {
    return { today: "today", "7": "the last 7 days", "30": "the last 30 days", "90": "the last 90 days",
             all: "all time", custom: "the chosen dates" }[state.p] || "the period";
  }

  function paintFilters() {
    Array.prototype.forEach.call($("period").children, function (b) { b.classList.toggle("on", b.dataset.p === state.p); });
    $("dates").hidden = state.p !== "custom";
    var r = range();
    $("from").value = r.from; $("to").value = r.to;
    $("from").max = $("to").max = todayIST();
    $("from").min = $("to").min = FIRST_DAY;
    $("reset").hidden = state.p === "today" && !state.org && !state.user;
  }

  function fillOptions(opts) {
    var org = $("org"), user = $("user");
    org.innerHTML = '<option value="">All organisations</option>' +
      opts.orgs.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + "</option>"; }).join("") +
      '<option value="personal">Personal accounts (no organisation)</option>';
    org.value = state.org;
    var people = opts.users.filter(function (u) {
      if (!state.org) return true;
      if (state.org === "personal") return !u.org;
      return u.org === state.org;
    });
    user.innerHTML = '<option value="">Everyone' + (state.org ? " in it" : "") + "</option>" +
      people.map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.name) + " · " + esc(u.email) + "</option>"; }).join("");
    if (state.user && !people.some(function (u) { return u.id === state.user; })) state.user = "";
    user.value = state.user;
  }

  // ---------------------------------------------------------------- sign-in

  /* The sign-in page. mode: "signin" (signed out), "forbidden" (signed in, not an admin), with an optional error. */
  var gateMode = "signin";
  function gate(mode, info) {
    gateMode = mode || "signin";
    $("checking").hidden = true;
    $("board").hidden = true;
    $("agentBoard").hidden = true;
    $("views").hidden = true;
    $("gate").hidden = false;
    document.body.classList.add("gated");
    var forbidden = gateMode === "forbidden";
    $("gateTitle").textContent = forbidden ? "Not an admin account" : "Sign in";
    $("gateText").textContent = forbidden
      ? "You're signed in as " + (info || "another account") + ". This page is only for owners and admins of the Superhyre workspace."
      : "This sign-in is separate from your Superhyre login. Use your @superhyre.com Google account.";
    $("inText").textContent = forbidden ? "Use a different Google account" : "Continue with Google";
    $("in").disabled = false;
    $("gateOut").hidden = !forbidden;
    $("gateErr").hidden = true;
  }
  function gateError(text) { $("gateErr").textContent = text; $("gateErr").hidden = false; }
  function ungate() { $("checking").hidden = true; $("gate").hidden = true; document.body.classList.remove("gated"); }

  async function signIn() {
    $("in").disabled = true;
    $("inText").textContent = "Opening Google…";
    // A different account starts from no session, so the page never mixes two people's sign-ins.
    var r = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + location.pathname + location.search, queryParams: { prompt: "select_account", hd: "superhyre.com" } }
    });
    // Success leaves the page for Google; only a failure to start lands here.
    if (r.error) {
      console.error("sign-in:", r.error);
      gate(gateMode);
      gateError("Couldn't open Google's sign-in. Check your connection and try again.");
    }
  }
  async function signOut() {
    // "local": this page's session only. The person stays signed in to the console and anywhere else.
    if (sb) await sb.auth.signOut({ scope: "local" });
    $("who").hidden = $("out").hidden = true;
    data = null;
    agent = makeAgent();
    gate("signin");
  }
  /* Google or Supabase can send the person back with an error instead of a session (they pressed Cancel, or the
     account was refused at sign-up). Read it once, say it plainly, and take it out of the address bar. */
  function returnedError() {
    var q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
    var err = q.get("error") || h.get("error");
    if (!err) return "";
    var desc = q.get("error_description") || h.get("error_description") || "";
    ["error", "error_code", "error_description"].forEach(function (k) { q.delete(k); });
    history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : ""));
    console.warn("sign-in returned:", err, desc);
    if (err === "access_denied" && !/email/i.test(desc)) return "Sign-in was cancelled. Try again when you're ready.";
    return "That sign-in didn't work. Use your superhyre.com Google account and try again.";
  }

  // ---------------------------------------------------------------- data

  async function rpc(name, p) {
    if (fixture && name === "admin_agent_dashboard") {
      var ar = await fetch(agentFixture, { cache: "no-store" });
      return ar.json();
    }
    if (fixture) {
      if (name === "extension_admin_set_credits") return { ok: true, lookup: Number(p.lookup || 0), apollo: Number(p.apollo || 0), refreshes: 1 };
      var res = await fetch(fixture + (fixture.indexOf("?") < 0 ? "?" : "&") + "rpc=" + name + "&p=" + encodeURIComponent(JSON.stringify(p || {})), { cache: "no-store" });
      return res.json();
    }
    var r = await sb.rpc(name, { p: p });
    if (r.error) throw r.error;
    return r.data;
  }

  // Charts drawn while folded away take their size when opened.
  document.addEventListener("toggle", function (e) {
    if (e.target.id === "moreCharts" && e.target.open) Object.keys(charts).forEach(function (k) { charts[k].resize(); });
  }, true);

  // The Extension and API tabs are one layout over separate numbers (45): neither includes the other.
  function channelOf() { return state.view === "api" ? "api" : "extension"; }

  async function load() {
    var mine = ++seq, r = range();
    loading = true;
    document.body.classList.add("loading");
    $("reload").disabled = true;
    $("updated").innerHTML = '<span class="spin" aria-hidden="true"></span>Loading…';
    try {
      var q = { from: r.from, to: r.to, org: state.org, user: state.user, channel: channelOf() };
      // The Sources numbers come from their own call (39); if it fails the rest of the page still draws.
      var both = await Promise.all([
        rpc("extension_admin_dashboard", q),
        rpc("extension_admin_sources", q).catch(function (e) { console.error("admin sources:", e); return null; }),
        rpc("extension_admin_asked", q).catch(function (e) { console.error("admin asked:", e); return null; })
      ]);
      var d = both[0];
      if (mine !== seq) return;
      if (!d || d.ok === false) {
        if (d && d.reason === "forbidden") { refused(); return; }
        throw new Error((d && d.reason) || "no answer");
      }
      data = d;
      var st = both[1];
      data.stats = st && st.ok !== false ? (st.flow ? st : st.source_stats || null) : null;
      var ak = both[2];
      data.asked = ak && ak.ok !== false ? (ak.total ? ak : ak.asked || null) : null;
      banner("");
      ungate();
      showView();
      if (d.me) { $("who").textContent = d.me.email; $("who").hidden = false; }
      $("out").hidden = !!fixture;
      render();
    } catch (e) {
      if (mine !== seq) return;
      console.error("admin dashboard:", e);
      if (e && /JWT|401|not authenticated/i.test(String(e.message || e.code || ""))) { gate("signin"); return; }
      ungate();
      banner("Couldn't load the numbers. Check your connection and press Refresh data.", true);
    } finally {
      if (mine === seq) {
        loading = false;
        document.body.classList.remove("loading");
        $("reload").disabled = false;
      }
    }
  }

  // ---------------------------------------------------------------- drawing

  function render() {
    var d = data;
    fillOptions(d.options);
    paintFilters();
    $("updated").textContent = "Updated " + when(d.now);

    var orgName = state.org === "personal" ? "personal accounts" :
      state.org ? (d.options.orgs.find(function (o) { return o.id === state.org; }) || {}).name : "all organisations";
    var who = state.user ? (d.options.users.find(function (u) { return u.id === state.user; }) || {}).name : "";
    $("scope").innerHTML = "Showing <b>" + esc(who || orgName) + "</b>" + (who ? " (" + esc(orgName) + ")" : "") +
      ", <b>" + esc(longDay(d.range.from)) + (d.range.from === d.range.to ? "" : " – " + esc(longDay(d.range.to))) + "</b>";

    // Each part draws on its own: one that fails (a chart library a browser blocked) leaves the rest on screen.
    [alerts, tiles, mainChart, orgChart, hourChart, orgTable, userTable, refreshTable, feed, sourceTable, exportTable, database]
      .forEach(function (part) {
        try { part(); } catch (e) { console.error("admin page, " + part.name + ":", e); }
      });
  }

  function alerts() {
    var out = [];
    data.orgs.forEach(function (o) {
      if (o.personal) return;
      if (Number(o.credits) < 10) {
        out.push({ k: "bad", t: "<b>" + esc(o.name) + "</b> has " + num(o.credits) + " credits: not enough for a phone number (10). " +
          (Number(o.credits) >= 2 ? "Emails still work (2 each)." : "Emails are refused too.") + " Top it up.", o: o });
      } else if (Number(o.credits) < 50) {
        out.push({ k: "warn", t: "<b>" + esc(o.name) + "</b> is low on credits: " + num(o.credits) + " left.", o: o });
      }
    });
    var t = data.totals;
    if (Number(t.errors) > 0) {
      out.push({ k: "warn", t: plural(t.errors, "lookup") + " in this period stopped on a source error or a setup problem (no credit was used). Worth a look if this keeps growing." });
    }
    $("alerts").innerHTML = out.map(function (a, i) {
      return '<div class="alert ' + a.k + '">' + '<span>' + a.t + '</span><span class="sp"></span>' +
        (a.o ? '<button class="btn sm" data-alert="' + i + '">Add credits</button>' : "") + "</div>";
    }).join("");
    Array.prototype.forEach.call($("alerts").querySelectorAll("[data-alert]"), function (b) {
      var o = out[Number(b.dataset.alert)].o;
      b.onclick = function () { openCredits({ kind: "org", id: o.id, name: o.name, lookup: o.credits, late: o.apollo_credits, refreshes: o.refreshes }); };
    });
  }

  function tile(k, n, d, color) {
    return '<div class="tile"><div class="k">' + (color ? '<i style="background:' + color + '"></i>' : "") + esc(k) +
      '</div><div class="n">' + n + '</div><div class="d">' + (d || "") + "</div></div>";
  }

  // Four numbers that read as one sum: Asked = Found + Failed. Everything else is one quiet line under them.
  function tiles() {
    var t = data.totals, a = data.asked && data.asked.total;
    var split = function (n, e) { return plural(n, "number") + " · " + plural(e, "email"); };
    if (a) {
      var nAsked = Number(a.numbers_asked), eAsked = Number(a.emails_asked), asked = nAsked + eAsked;
      var nFound = Number(a.numbers_found), eFound = Number(a.emails_found), found = nFound + eFound;
      var waiting = Number(a.numbers_waiting);
      $("tiles").innerHTML = [
        tile("Asked", num(asked), split(nAsked, eAsked) + (waiting ? " · " + num(waiting) + " still waiting" : "")),
        tile("Found", num(found), split(nFound, eFound)),
        tile("Failed", num(Number(a.numbers_failed) + Number(a.emails_failed)), split(a.numbers_failed, a.emails_failed)),
        tile("Hit rate", pct(found, asked), "numbers " + pct(nFound, nAsked) + " · emails " + pct(eFound, eAsked))
      ].join("");
    } else {
      $("tiles").innerHTML = [tile("Asked", "—", ""), tile("Found", num(Number(t.numbers) + Number(t.emails)), split(t.numbers, t.emails)), tile("Failed", "—", ""), tile("Hit rate", "—", "")].join("");
    }
    var people = data.options.users.length;
    $("subStats").innerHTML = "<span><b>" + num(t.active_users) + "</b>" + (state.user ? " active" : " of " + num(people) + " people active") + "</span>" +
      (state.view === "api" ? "" : "<span><b>" + num(t.sheet_adds) + "</b> added to sheets</span><span><b>" + num(t.job_adds) + "</b> added to jobs</span>");
  }

  // Charts: one shared look.
  function baseOptions(extra) {
    var o = {
      responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, color: "#57524c", font: { family: "IBM Plex Sans", size: 12 } } },
        tooltip: { backgroundColor: "#1c1a18", titleFont: { family: "IBM Plex Sans" }, bodyFont: { family: "IBM Plex Sans" }, padding: 10 }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: COLORS.text, font: { family: "IBM Plex Sans", size: 11 }, maxRotation: 0, autoSkipPadding: 12 } },
        y: { beginAtZero: true, grid: { color: COLORS.grid }, border: { display: false }, ticks: { color: COLORS.text, precision: 0, font: { family: "IBM Plex Sans", size: 11 } } }
      }
    };
    return Object.assign(o, extra || {});
  }
  function draw(key, canvas, config) {
    if (charts[key]) charts[key].destroy();
    var c = $(canvas);
    if (typeof Chart === "undefined") {
      // The chart library did not load (blocked or offline): say so where the chart would be.
      if (!(c.nextElementSibling && c.nextElementSibling.classList.contains("chart-off"))) c.insertAdjacentHTML("afterend", '<p class="note chart-off">The chart could not load in this browser. The numbers in the tables are unaffected.</p>');
      c.hidden = true;
      return;
    }
    charts[key] = new Chart(c, config);
  }
  function bar(label, values, color) { return { label: label, data: values, backgroundColor: color, borderRadius: 3, maxBarThickness: 28 }; }

  function mainChart() {
    var s = data.series, week = data.range.unit === "week";
    var labels = s.map(function (x) { return dayLabel(x.d, week); });
    var col = function (k) { return s.map(function (x) { return x[k]; }); };
    $("unit").textContent = week ? "One bar per week" : "One bar per day";
    var cfg;
    if (state.plot === "adds") {
      cfg = { type: "bar", data: { labels: labels, datasets: [bar("Added to sheet", col("sheet"), COLORS.sheet), bar("Added to jobs", col("jobs"), COLORS.jobs)] },
              options: baseOptions() };
    } else if (state.plot === "people") {
      cfg = { type: "line", data: { labels: labels, datasets: [{ label: "People who used it", data: col("users"), borderColor: COLORS.people,
              backgroundColor: "rgba(234,90,30,.08)", fill: true, tension: .3, pointRadius: s.length > 40 ? 0 : 3 }] },
              options: baseOptions() };
    } else {
      var o = baseOptions();
      o.scales.x.stacked = true; o.scales.y.stacked = true;
      cfg = { type: "bar", data: { labels: labels, datasets: [
        bar("Numbers found", col("numbers"), COLORS.numbers), bar("Emails found", col("emails"), COLORS.emails),
        bar("No number", col("misses"), COLORS.misses)] }, options: o };
    }
    draw("main", "mainChart", cfg);
  }

  function orgChart() {
    var rows = data.orgs.slice().sort(function (a, b) { return (b.numbers + b.emails + b.sheet_adds) - (a.numbers + a.emails + a.sheet_adds); });
    var o = baseOptions({ indexAxis: "y", layout: { padding: { left: 4 } } });
    o.scales = { x: o.scales.y, y: { grid: { display: false }, ticks: { color: "#57524c", font: { family: "IBM Plex Sans", size: 12 } } } };
    draw("org", "orgChart", { type: "bar", data: {
      labels: rows.map(function (r) { return r.personal ? "Personal" : r.name; }),
      datasets: [bar("Numbers found", rows.map(function (r) { return r.numbers; }), COLORS.numbers),
                 bar("Emails found", rows.map(function (r) { return r.emails; }), COLORS.emails),
                 bar("Added to sheet", rows.map(function (r) { return r.sheet_adds; }), COLORS.sheet)] }, options: o });
  }

  function hourChart() {
    var labels = data.hours.map(function (_, h) { return h === 0 ? "12am" : h < 12 ? h + "am" : h === 12 ? "12pm" : (h - 12) + "pm"; });
    var o = baseOptions(); o.plugins.legend.display = false;
    draw("hour", "hourChart", { type: "bar", data: { labels: labels, datasets: [bar("Lookups and adds", data.hours, COLORS.numbers)] }, options: o });
  }

  // Sortable tables. cols: {k, label, num?, html(row), v(row)?}
  function table(id, sortKey, cols, rows, empty) {
    var s = sorts[sortKey], col = cols.find(function (c) { return c.k === s[0]; }) || cols[0];
    var val = col.v || function (r) { return r[col.k]; };
    rows = rows.slice().sort(function (a, b) {
      var x = val(a), y = val(b);
      if (x == null) x = typeof y === "string" ? "" : -Infinity;
      if (y == null) y = typeof x === "string" ? "" : -Infinity;
      return (x > y ? 1 : x < y ? -1 : 0) * s[1];
    });
    var head = "<thead><tr>" + cols.map(function (c) {
      var sorted = c.k === s[0] ? (s[1] < 0 ? "descending" : "ascending") : null;
      return '<th scope="col" data-k="' + c.k + '"' + (c.num ? ' class="num"' : "") + (sorted ? ' aria-sort="' + sorted + '"' : "") +
        (c.nosort ? ' data-nosort="1"' : "") + ">" + esc(c.label) + "</th>";
    }).join("") + "</tr></thead>";
    var body = rows.length ? rows.map(function (r) {
      return "<tr>" + cols.map(function (c) {
        var h = c.html(r);
        var zero = c.num && (h === "0" || h === "—");
        return "<td" + (c.num ? ' class="num' + (zero ? " zero" : "") + '"' : "") + ">" + h + "</td>";
      }).join("") + "</tr>";
    }).join("") : '<tr><td class="empty" colspan="' + cols.length + '">' + esc(empty) + "</td></tr>";
    var el = $(id);
    var foot = rows.length && cols.some(function (c) { return c.tot; }) ? "<tfoot><tr>" + cols.map(function (c, i) {
      return "<td" + (c.num ? ' class="num"' : "") + ">" + (i === 0 ? "<b>Total</b>" : c.tot ? c.tot(rows) : "") + "</td>";
    }).join("") + "</tr></tfoot>" : "";
    el.innerHTML = head + "<tbody>" + body + "</tbody>" + foot;
    Array.prototype.forEach.call(el.querySelectorAll("th"), function (th) {
      if (th.dataset.nosort) return;
      th.onclick = function () {
        var k = th.dataset.k;
        sorts[sortKey] = [k, sorts[sortKey][0] === k ? -sorts[sortKey][1] : -1];
        render();
      };
    });
    return el;
  }

  function creditPill(n) {
    if (n == null) return "—";
    n = Number(n);
    var k = n < 10 ? "bad" : n < 50 ? "warn" : "ok";
    return '<span class="pill ' + k + '">' + num(n) + "</span>";
  }
  function activeCell(iso) {
    if (!iso) return '<span class="pill flat">never</span>';
    return '<span title="' + esc(when(iso)) + '">' + esc(ago(iso)) + "</span>";
  }

  // The same columns for organisations and people: per lookup a person ran (44). Failed = asked, nothing came back.
  function sumOf(k) {
    return function (rows) {
      var any = false, n = 0;
      rows.forEach(function (r) { if (r[k] != null) { any = true; n += Number(r[k]); } });
      return any ? "<b>" + num(n) + "</b>" : "—";
    };
  }
  function total(rows, k) { return rows.reduce(function (n, r) { return n + Number(r[k] || 0); }, 0); }
  function foundOf(r) { return Number(r.numbers || 0) + Number(r.emails || 0); }
  function askedOf(r) { return Number(r.numbers_asked || 0) + Number(r.emails_asked || 0); }
  function addedOf(r) { return Number(r.sheet_adds || 0) + Number(r.job_adds || 0); }
  function askCols() {
    var cell = function (k) { return function (r) { return r[k] == null ? "—" : num(r[k]); }; };
    return [
      { k: "numbers_asked", label: "Numbers asked", num: true, html: cell("numbers_asked"), tot: sumOf("numbers_asked") },
      { k: "numbers", label: "Numbers found", num: true, html: cell("numbers"), tot: sumOf("numbers") },
      { k: "emails_asked", label: "Emails asked", num: true, html: cell("emails_asked"), tot: sumOf("emails_asked") },
      { k: "emails", label: "Emails found", num: true, html: cell("emails"), tot: sumOf("emails") },
      { k: "failed", label: "Failed", num: true, html: function (r) { return r.failed == null ? "—" : "<b>" + num(r.failed) + "</b>"; }, tot: sumOf("failed") },
      { k: "hit", label: "Hit rate", num: true, v: function (r) { return askedOf(r) ? foundOf(r) / askedOf(r) : -1; },
        html: function (r) { return r.numbers_asked == null ? "—" : pct(foundOf(r), askedOf(r)); },
        tot: function (rs) { return "<b>" + pct(rs.reduce(function (n, r) { return n + foundOf(r); }, 0), rs.reduce(function (n, r) { return n + askedOf(r); }, 0)) + "</b>"; } },
      { k: "added", label: "Added", num: true, v: addedOf, html: function (r) { return num(addedOf(r)); },
        tot: function (rs) { return "<b>" + num(rs.reduce(function (n, r) { return n + addedOf(r); }, 0)) + "</b>"; } }
    ].filter(function (c) { return c.k !== "added" || state.view !== "api"; });
  }
  function withAsked(rows, kind, key) {
    var by = {}, known = !!data.asked;
    if (known) (data.asked[kind] || []).forEach(function (x) { by[x.id] = x; });
    return rows.map(function (r) {
      var c = {}, a = by[key(r)] || {};
      Object.keys(r).forEach(function (k) { c[k] = r[k]; });
      ["numbers_asked", "numbers_failed", "emails_asked", "emails_failed"].forEach(function (k) { c[k] = known ? Number(a[k] || 0) : null; });
      c.failed = known ? c.numbers_failed + c.emails_failed : null;
      return c;
    });
  }

  function orgTable() {
    var el = table("orgTable", "org", [
      { k: "name", label: "Organisation", html: function (r) {
          return "<b>" + esc(r.name) + '</b><span class="sub">' + plural(r.members, "person", "people") + (r.last_active ? " · used " + esc(ago(r.last_active)) : "") + "</span>"; } }
    ].concat(askCols(), [
      { k: "credits", label: "Credits", num: true, html: function (r) {
          return r.personal ? "" : creditPill(r.credits) + '<button class="btn sm" data-org="' + esc(r.id) + '">Edit</button>'; } }
    ]), withAsked(data.orgs, "orgs", function (r) { return r.personal ? "personal" : r.id; }).filter(function (r) { return state.view !== "api" || askedOf(r) > 0; }),
      state.view === "api" ? "No API lookups in this period." : "No organisation matches these filters.");
    Array.prototype.forEach.call(el.querySelectorAll("[data-org]"), function (b) {
      var o = data.orgs.find(function (x) { return x.id === b.dataset.org; });
      b.onclick = function () { openCredits({ kind: "org", id: o.id, name: o.name, lookup: o.credits, late: o.apollo_credits, refreshes: o.refreshes }); };
    });
  }

  // Lookups run (found or not), sheet and job adds, exports: anyone with one of these is listed.
  function activity(u) {
    var lookups = u.numbers_asked != null ? Number(u.numbers_asked) + Number(u.emails_asked) : Number(u.numbers) + Number(u.emails) + Number(u.misses);
    return lookups + Number(u.sheet_adds) + Number(u.job_adds) + Number(u.exports);
  }

  function userTable() {
    var q = state.q.trim().toLowerCase();
    var rows = withAsked(data.users, "users", function (r) { return r.id; }).filter(function (u) {
      if (!state.idle && !activity(u) && !state.user) return false;
      return !q || (u.name + " " + u.email + " " + (u.org_name || "")).toLowerCase().indexOf(q) >= 0;
    });
    var hidden = data.users.length - rows.length;
    var el = table("userTable", "user", [
      { k: "name", label: "Person", html: function (r) { return "<b>" + esc(r.name) + '</b><span class="sub">' + esc(r.org_name || "Personal account") + "</span>"; } }
    ].concat(askCols(), [
      { k: "last_active", label: "Last used", v: function (r) { return r.last_active || ""; }, html: function (r) { return activeCell(r.last_active); } },
      { k: "credits", label: "Credits", num: true, html: function (r) {
          return r.org ? "" : creditPill(r.credits) + '<button class="btn sm" data-user="' + esc(r.id) + '">Edit</button>'; } }
    ]), rows, data.users.length ? "Nobody used the extension in this period. Tick “Show people with no activity” to list everyone." : "No one matches these filters.");
    if (hidden > 0 && !q && !state.idle) {
      el.querySelector("tbody").insertAdjacentHTML("beforeend",
        '<tr><td class="empty" colspan="' + el.querySelectorAll("thead th").length + '">' + plural(hidden, "person", "people") + " with no activity in this period hidden.</td></tr>");
    }
    Array.prototype.forEach.call(el.querySelectorAll("[data-user]"), function (b) {
      var u = data.users.find(function (x) { return x.id === b.dataset.user; });
      b.onclick = function () { openCredits({ kind: "user", id: u.id, name: u.name + " (personal account)", lookup: u.credits, late: u.apollo_credits, refreshes: u.refreshes }); };
    });
  }

  function change(before, after, label) {
    if (before === after) return "";
    var diff = Number(after || 0) - Number(before || 0);
    return esc(label) + " " + num(before || 0) + " → <b>" + num(after) + "</b> " +
      '<span class="' + (diff >= 0 ? "up" : "dn") + '">(' + (diff >= 0 ? "+" : "") + num(diff) + ")</span>";
  }

  function refreshTable() {
    var rows = data.refreshes;
    $("refreshNote").textContent = rows.length ? plural(rows.length, "change") + " in total" : "";
    var el = $("refreshTable");
    if (!rows.length) {
      el.innerHTML = '<tbody><tr><td class="empty">No credit changes yet. Use “Credits” on an organisation to top one up; every change is listed here.</td></tr></tbody>';
      return;
    }
    el.innerHTML = '<thead><tr><th>When</th><th>Account</th><th>Change</th><th>By</th></tr></thead><tbody>' + rows.map(function (r) {
      var lines = [change(r.lookup_before, r.lookup_after, "Lookup"), change(r.apollo_before, r.apollo_after, "Apollo")].filter(Boolean);
      // Before 4 Nov 2026 (SQL 38) a credit was worth 10 of today's: those amounts are in the old units.
      if (lines.length && r.at < SCALED_AT) lines.push('<span class="note">old units: ×10 in today\'s credits</span>');
      return "<tr><td>" + esc(when(r.at)) + "</td><td><b>" + esc(r.target || "—") + "</b>" + (r.personal ? '<span class="sub">personal</span>' : "") +
        "</td><td>" + (lines.join("<br>") || '<span class="note">no change</span>') +
        (r.note ? '<span class="sub">“' + esc(r.note) + "”</span>" : "") + "</td><td>" + esc((r.admin_email || "").split("@")[0]) +
        '<span class="sub">' + (r.mode === "set" ? "set balance" : "added") + "</span></td></tr>";
    }).join("") + "</tbody>";
  }

  var SCALED_AT = "2026-11-04T09:58:12";

  var KINDS = {
    "lookup:found": ["found a number", COLORS.numbers, "lookup"],
    "lookup:shared": ["opened a number", COLORS.numbers, "lookup"],
    "lookup:cached": ["reopened a number (free)", COLORS.misses, "lookup"],
    "lookup:emails": ["found an email", COLORS.emails, "lookup"],
    "lookup:not_found": ["searched, no number", COLORS.misses, "lookup"],
    "lookup:requested": ["searched, waiting on a late answer", COLORS.misses, "lookup"],
    "lookup:failed": ["lookup failed", "#b3261e", "lookup"],
    "lookup:needs_setup": ["lookup failed (setup)", "#b3261e", "lookup"],
    sheet_added: ["added to their sheet", COLORS.sheet, "sheet"],
    shortlisted: ["added to a job", COLORS.jobs, "job"],
    created: ["created a job", COLORS.jobs, "job"],
    removed: ["removed from a job", COLORS.jobs, "job"]
  };

  function feed() {
    var rows = data.feed.filter(function (f) { var k = KINDS[f.kind]; return !state.feed || (k && k[2] === state.feed); });
    $("feed").innerHTML = rows.length ? rows.map(function (f) {
      var k = KINDS[f.kind] || [f.kind, COLORS.misses];
      var person = f.profile || slug(f.url);
      var sub = [f.org_name || "Personal", person].filter(Boolean).map(esc).join(" · ");
      return '<li><time title="' + esc(when(f.at)) + '">' + esc(ago(f.at).replace(" ago", "")) + '</time><div class="what">' +
        '<span class="dot" style="background:' + k[1] + '"></span><b>' + esc(f.who || "Someone") + "</b> " + esc(k[0]) +
        '<span class="sub">' + (f.url ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">' + sub + "</a>" : sub) + "</span></div></li>";
    }).join("") : '<li class="empty">Nothing in this period.</li>';
  }

  // Sources (39, 41, 44). Three sections of the same shape: the total, phone numbers, emails. Each has one table for
  // the chosen period; a period on both sides of the day Access email started asking Apollo first also shows each side. The step by step is folded away. Every table is its
  // chains added up, so they cannot disagree, and the period is checked against the server's own per-source count.
  var APOLLO_FIRST = "2026-11-12T09:42:19Z", APOLLO_FIRST_DAY = "2026-11-12", APOLLO_FIRST_WORDS = "12 Nov, 3:12 pm";
  var NAMES = { leadocean: "LeadOcean", salesql: "SalesQL", apollo: "Apollo", contactout: "ContactOut", crustdata: "Crustdata" };
  var SIDE_TITLE = { all: "Whole period", before: "Before Apollo first", after: "Since Apollo first" };

  function istDay(t) { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t)); }
  function dayRange(a, b) { return a === b ? longDay(a) : longDay(a) + " – " + longDay(b); }
  function periodSide() {
    if (state.view === "api") return "all"; // The API's order did not change when the extension's did.
    var cut = Date.parse(APOLLO_FIRST), r = data.range;
    if (Date.parse(r.to + "T00:00:00+05:30") + 86400000 <= cut) return "before";
    if (Date.parse(r.from + "T00:00:00+05:30") >= cut) return "after";
    return "both";
  }
  // Chains next to each other that ran the same order read as one.
  function mergeChains(list) {
    var out = [], keys = ["reached", "asked", "found", "not_found", "errors", "waiting", "not_asked", "asked_before", "not_asked_other", "after_answer", "passed_on"];
    var order = function (f) { return f.steps.map(function (x) { return x.provider; }).join(); };
    list.forEach(function (f) {
      var last = out[out.length - 1];
      if (last && order(last) === order(f)) {
        last.since = f.since; last.lookups = Number(last.lookups || 0) + Number(f.lookups || 0);
        last.steps.forEach(function (x, i) { keys.forEach(function (k) { x[k] = Number(x[k] || 0) + Number(f.steps[i][k] || 0); }); });
      } else out.push(JSON.parse(JSON.stringify(f)));
    });
    return out;
  }
  function chainsOn(m, side) {
    var cut = Date.parse(APOLLO_FIRST);
    return mergeChains(((data.stats.flow || {})[m] || []).filter(function (f) {
      if (side === "before") return f.until && Date.parse(f.until) <= cut;
      if (side === "after") return f.since && Date.parse(f.since) >= cut;
      return true;
    }));
  }
  function sourceRows(side, mode) {
    var by = {};
    (mode ? [mode] : ["phone", "email"]).forEach(function (m) {
      chainsOn(m, side).forEach(function (f) {
        f.steps.forEach(function (x) {
          var r = by[x.provider] || (by[x.provider] = { provider: x.provider, name: x.name || NAMES[x.provider] || x.provider,
            asked: 0, found: 0, not_found: 0, errors: 0, waiting: 0, e_asked: 0, n_asked: 0, reached: 0, not_asked: 0 });
          var asked = Number(x.asked) + Number(x.after_answer || 0);
          r.asked += asked; r.found += Number(x.found); r.not_found += Number(x.not_found); r.errors += Number(x.errors); r.waiting += Number(x.waiting);
          r.reached += Number(x.reached || 0); r.not_asked += Number(x.not_asked || 0);
          if (m === "email") r.e_asked += asked; else r.n_asked += asked;
        });
      });
    });
    // A source asked outside every order (by hand, e.g. Crustdata for the 8 Dec 2026 leads run) is in no chain: its
    // row is the server's own count, so the tables still add up to it.
    if (side === "all") ((data.stats || {}).sources || []).forEach(function (s) {
      if (by[s.provider]) return;
      var inChain = ["phone", "email"].some(function (m) { return chainsOn(m, "all").some(function (f) {
        return f.steps.some(function (x) { return x.provider === s.provider; }); }); });
      if (inChain) return;
      var n = { asked: Number(s.number_calls || 0), found: Number(s.number_found || 0), not_found: Number(s.number_not_found || 0) };
      var e = { asked: Number(s.email_calls || 0), found: Number(s.email_found || 0), not_found: Number(s.email_not_found || 0) };
      var use = mode === "phone" ? [n] : mode === "email" ? [e] : [n, e];
      var r = { provider: s.provider, name: s.name || NAMES[s.provider] || s.provider, asked: 0, found: 0, not_found: 0, errors: 0, waiting: 0,
                e_asked: mode === "phone" ? 0 : e.asked, n_asked: mode === "email" ? 0 : n.asked, reached: 0, not_asked: 0 };
      use.forEach(function (x) { r.asked += x.asked; r.found += x.found; r.not_found += x.not_found; });
      r.errors = Math.max(0, r.asked - r.found - r.not_found);
      by[s.provider] = r;
    });
    return Object.keys(by).map(function (k) { by[k].failed = by[k].not_found + by[k].errors; return by[k]; }).filter(function (r) { return r.asked > 0 || (mode && r.reached > 0); });
  }
  function drawSourceTable(id, side, compact, mode) {
    var rows = sourceRows(side, mode), c = function (k, label, bold) {
      return { k: k, label: label, num: true, html: function (r) { return bold ? "<b>" + num(r[k]) + "</b>" : num(r[k]); }, tot: sumOf(k) };
    };
    var hit = { k: "hit", label: "Hit rate", num: true, v: function (r) { return r.asked ? r.found / r.asked : -1; }, html: function (r) { return pct(r.found, r.asked); },
      tot: function (rs) { return "<b>" + pct(total(rs, "found"), total(rs, "asked")) + "</b>"; } };
    // Phone and email tables keep the order the sources are asked in, newest order first (email: Apollo on top).
    var order = mode && chainsOn(mode, side)[0] ? chainsOn(mode, side)[0].steps.map(function (x) { return x.provider; }) : [];
    rows.forEach(function (r) { var i = order.indexOf(r.provider); r.ord = i < 0 ? 99 : i; });
    var first = { k: mode ? "ord" : "name", label: "Source", v: mode ? function (r) { return r.ord; } : null, html: function (r) { return "<b>" + esc(r.name) + "</b>"; } };
    var wait = rows.some(function (r) { return r.waiting > 0; }) ? [c("waiting", "Still waiting")] : [];
    // Came in = Not called + Asked, and the next source's Came in = this one's Failed + Not called. With nobody passed
    // over the two columns say nothing, so they go.
    var flow = mode && rows.some(function (r) { return r.not_asked > 0; }) ? [c("reached", "Came in"), c("not_asked", "Not called")] : [];
    table(id, mode ? "srcm" : "src", (compact
      ? [first].concat(flow, [c("asked", "Asked", true), c("found", "Found"), c("failed", "Failed")])
      : (mode ? [first].concat(flow, [c("asked", "Asked", true)]) : [first, c("n_asked", "Numbers asked"), c("e_asked", "Emails asked"), c("asked", "Total asked", true)])
          .concat([c("found", "Found"), c("not_found", "Not found"), c("errors", "Error"), c("failed", "Failed", true)])
    ).concat(wait, [hit]), rows, "No source was asked in this period.");
  }

  function whyFor(mode, side) {
    return chainsOn(mode, side).length > 1 ? '<p class="note src-why">The order of sources changed in this period, so read one order at a time in Step by step.</p>' : "";
  }

  function stepTable(f, mode) {
    var found = 0, waiting = 0, order = f.steps.map(function (x) { return esc(x.name); }).join(" → ");
    var flow = f.steps.some(function (x) { return Number(x.not_asked) > 0; });
    var rows = f.steps.map(function (x) {
      found += Number(x.found); waiting += Number(x.waiting);
      return "<tr><td><b>" + esc(x.name) + "</b></td>" + (flow ? '<td class="num">' + num(x.reached) + '</td><td class="num">' + num(x.not_asked) + "</td>" : "") +
        '<td class="num">' + num(x.asked) + '</td><td class="num">' + num(x.found) +
        (Number(x.waiting) ? '<span class="sub">+' + num(x.waiting) + " still waiting</span>" : "") + '</td><td class="num">' + num(x.not_found) +
        '</td><td class="num">' + num(x.errors) + '</td><td class="num"><b>' + num(Number(x.not_found) + Number(x.errors)) + "</b></td></tr>";
    }).join("");
    var from = f.since && istDay(f.since) > data.range.from ? istDay(f.since) : data.range.from;
    var to = f.until && istDay(f.until) < data.range.to ? istDay(f.until) : data.range.to;
    var ended = f.steps[f.steps.length - 1].passed_on;
    return '<div class="step"><p class="step-h"><b>' + (mode === "phone" ? "Phone" : "Email") + "</b> " + order + '<span class="note">' + esc(dayRange(from, to)) + " · " +
      plural(f.lookups, "lookup") + " = " + num(found) + " found + " + num(ended) + " with none" + (waiting ? " + " + num(waiting) + " waiting" : "") + "</span></p>" +
      '<div class="scroll"><table><thead><tr><th>Source</th>' + (flow ? '<th class="num">Came in</th><th class="num">Not called</th>' : "") +
      '<th class="num">Asked</th><th class="num">Found</th><th class="num">Not found</th><th class="num">Error</th><th class="num">Failed</th></tr></thead><tbody>' +
      rows + "</tbody></table></div></div>";
  }
  function stepsFor(side) {
    return chainsOn("phone", side).map(function (f) { return stepTable(f, "phone"); }).join("") +
           chainsOn("email", side).map(function (f) { return stepTable(f, "email"); }).join("");
  }

  function sourceTable() {
    var st = data.stats;
    if (!st) {
      $("srcPeriod").textContent = ""; $("srcCheck").textContent = ""; $("srcExtra").textContent = ""; $("srcSteps").innerHTML = "";
      $("srcBlocks").innerHTML = '<p class="note">Couldn\'t load the source numbers. Press Refresh data.</p>';
      return;
    }
    var side = periodSide();
    $("srcPeriod").textContent = side === "all" ? "Phone: LeadOcean → SalesQL → Apollo. Email: Apollo → LeadOcean → SalesQL." : (side === "before" ? "All before Apollo first" : side === "after" ? "All since Apollo first" : "Before and since Apollo first") + " (" + APOLLO_FIRST_WORDS + ")";
    var half = function (k, pre, mode) {
      var r = data.range, day = k === "before" ? (r.to < APOLLO_FIRST_DAY ? r.to : APOLLO_FIRST_DAY) : (r.from > APOLLO_FIRST_DAY ? r.from : APOLLO_FIRST_DAY);
      return '<div class="src-half"><h4>' + SIDE_TITLE[k] + '</h4><p class="note">' + esc(k === "before" ? dayRange(r.from, day) : dayRange(day, r.to)) +
        '</p><div class="scroll"><table id="srcT-' + pre + k + '"></table></div>' + (mode ? whyFor(mode, k) : "") + "</div>";
    };
    var sections = [["", "Total", null], ["phone-", "Phone numbers", "phone"], ["email-", "Emails", "email"]];
    $("srcBlocks").innerHTML = sections.map(function (x) {
      return '<section class="src-sec"><h3>' + x[1] + '</h3><div class="scroll"><table id="srcT-' + x[0] + 'main"></table></div>' +
        (x[2] ? whyFor(x[2], "all") : '<p class="note" id="srcErrors"></p>') +
        (side === "both" ? '<div class="src-two">' + half("before", x[0], x[2]) + half("after", x[0], x[2]) + "</div>" : "") + "</section>";
    }).join("");
    sections.forEach(function (x) {
      drawSourceTable("srcT-" + x[0] + "main", "all", false, x[2]);
      if (side === "both") { drawSourceTable("srcT-" + x[0] + "before", "before", true, x[2]); drawSourceTable("srcT-" + x[0] + "after", "after", true, x[2]); }
    });
    $("srcErrors").textContent = st.sources.filter(function (s) { return (s.error_reasons || []).length; }).map(function (s) {
      return s.name + " errors: " + s.error_reasons.map(function (x) { return num(x.n) + " " + x.reason.toLowerCase(); }).join(", ");
    }).join(". ");

    $("srcSteps").innerHTML = side === "both"
      ? ["before", "after"].map(function (k) { return "<h3>" + SIDE_TITLE[k] + "</h3>" + (stepsFor(k) || '<p class="note">No lookup reached a source.</p>'); }).join("")
      : stepsFor("all") || '<p class="note">No lookup reached a source in this period.</p>';

    var by = {}; sourceRows("all").forEach(function (r) { by[r.provider] = r; });
    var off = st.sources.filter(function (s) {
      var r = by[s.provider] || { asked: 0, found: 0, not_found: 0, errors: 0 };
      return r.asked !== Number(s.asked) || r.found !== Number(s.email_found) + Number(s.number_found) ||
             r.not_found !== Number(s.email_not_found) + Number(s.number_not_found) || r.errors !== Number(s.errors);
    }).map(function (s) { return s.name; });
    $("srcCheck").innerHTML = off.length ? '<span class="dn">Doesn\'t match the server for ' + esc(off.join(", ")) + "</span>" : "✓ Matches the server's count";

    $("srcEstimate").textContent = Number(st.channel_estimated)
      ? plural(st.channel_estimated, "call") + " in this period could not be placed for certain and are in this tab by best estimate." : "";
    var notes = [];
    if (Number(st.estimated)) notes.push(plural(st.estimated, "call") + " before 13 Nov ran side by side with the other button's search for the same person, so whether it was the email or the number search is estimated.");
    (data.sources || []).filter(function (s) { return s.purpose === "profile_enrichment" && Number(s.calls) > 0; }).forEach(function (s) {
      notes.push("Profile details (" + s.name + "), not part of these lookups: asked " + num(s.calls) + ", filled " + num(s.profiles) + ".");
    });
    $("srcExtra").textContent = notes.join(" ");
  }

  function company(url) {
    var m = /\/company\/([^/?#]+)/.exec(url || "");
    if (!m) return esc(url || "—");
    return '<a class="plain" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(decodeURIComponent(m[1]).replace(/-/g, " ")) + "</a>";
  }

  function exportTable() {
    var rows = data.exports;
    $("exportNote").textContent = rows.length ? plural(rows.length, "run") + " · " + num(data.totals.export_profiles) + " profiles" : "";
    $("exportTable").innerHTML = rows.length ? '<thead><tr><th>When</th><th>Company</th><th class="num">Profiles</th><th>By</th><th>State</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return "<tr><td>" + esc(when(r.at)) + "</td><td>" + company(r.company) + '</td><td class="num">' + num(r.written) + "</td><td>" +
          esc(r.user || "—") + '</td><td><span class="pill ' + (r.state === "done" ? "ok" : r.state === "failed" ? "bad" : "flat") + '">' + esc(r.state || "—") + "</span></td></tr>";
      }).join("") + "</tbody>"
      : '<tbody><tr><td class="empty">No company employee exports in this period.</td></tr></tbody>';
  }

  function database() {
    var b = data.database;
    var c = function (k, n, d) { return '<div><div class="k">' + esc(k) + '</div><div class="n">' + n + '</div><div class="d">' + (d || "") + "</div></div>"; };
    $("db").innerHTML = [
      c("People", num(b.people), "+" + num(b.added) + " in this period"),
      c("With a phone number", num(b.with_phone), pct(b.with_phone, b.people) + " of everyone"),
      c("With an email", num(b.with_email), pct(b.with_email, b.people) + " of everyone"),
      c("Profile details looked up", num(b.enriched), pct(b.enriched, b.people) + " of everyone")
    ].join("");
  }

  // ---------------------------------------------------------------- credits dialog

  var cr = null, crMode = "add";

  function openCredits(target) {
    cr = target; crMode = "add";
    $("crTitle").textContent = "Credits · " + target.name;
    $("crNow").textContent = "Now: " + num(target.lookup || 0) + " lookup credits, " + num(target.late || 0) + " Apollo credits." +
      (Number(target.refreshes) ? " Changed " + plural(target.refreshes, "time") + " before." : " Never changed here before.");
    $("crLookup").value = ""; $("crLate").value = ""; $("crNote").value = "";
    $("crErr").hidden = true;
    paintMode();
    $("credits").showModal();
    $("crLookup").focus();
  }
  function paintMode() {
    Array.prototype.forEach.call($("crMode").children, function (b) { b.classList.toggle("on", b.dataset.m === crMode); });
    var quick = crMode === "add"
      ? [["+10", 10, null], ["+25", 25, null], ["+50", 50, null], ["+100", 100, null], ["+500", 500, null]]
      : [["Default (100 / 40)", 100, 40], ["Zero", 0, 0]];
    $("crQuick").innerHTML = quick.map(function (q, i) { return '<button type="button" data-i="' + i + '">' + esc(q[0]) + "</button>"; }).join("");
    Array.prototype.forEach.call($("crQuick").children, function (b) {
      var q = quick[Number(b.dataset.i)];
      b.onclick = function () { $("crLookup").value = q[1]; if (q[2] != null) $("crLate").value = q[2]; preview(); };
    });
    $("crSave").textContent = crMode === "add" ? "Add credits" : "Set balance";
    preview();
  }
  function amount(id) {
    var v = $(id).value.trim();
    if (v === "") return null;
    var n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 1000000 ? n : NaN;
  }
  function preview() {
    if (!cr) return;
    var l = amount("crLookup"), a = amount("crLate"), lines = [];
    if (isNaN(l) || isNaN(a)) { $("crPreview").textContent = "Use whole numbers from 0 to 1,000,000."; $("crSave").disabled = true; return; }
    var nl = l == null ? null : crMode === "add" ? Number(cr.lookup || 0) + l : l;
    var na = a == null ? null : crMode === "add" ? Number(cr.late || 0) + a : a;
    if (nl != null) lines.push(change(Number(cr.lookup || 0), nl, "Lookup credits"));
    if (na != null) lines.push(change(Number(cr.late || 0), na, "Apollo credits"));
    var none = !lines.filter(Boolean).length;
    $("crPreview").innerHTML = none ? "Enter an amount." : lines.filter(Boolean).join("<br>");
    $("crSave").disabled = none;
  }

  async function saveCredits(ev) {
    ev.preventDefault();
    var l = amount("crLookup"), a = amount("crLate");
    var btn = $("crSave"); btn.disabled = true;
    try {
      var r = await rpc("extension_admin_set_credits", { kind: cr.kind, id: cr.id, mode: crMode, lookup: l, apollo: a, note: $("crNote").value });
      if (!r || !r.ok) {
        var why = { forbidden: "Only Superhyre owners and admins can change credits.", in_org: "This person is in an organisation; change the organisation's credits instead.",
                    out_of_range: "Use whole numbers from 0 to 100,000.", not_found: "That account no longer exists." }[r && r.reason];
        $("crErr").textContent = why || "Couldn't save. Try again.";
        $("crErr").hidden = false; btn.disabled = false;
        return;
      }
      $("credits").close();
      toast(cr.name + ": " + num(r.lookup) + " lookup credits now. Change #" + num(r.refreshes) + " logged.");
      load();
    } catch (e) {
      console.error("set credits:", e);
      $("crErr").textContent = "Couldn't save. Check your connection and try again.";
      $("crErr").hidden = false; btn.disabled = false;
    }
  }

  // ---------------------------------------------------------------- wiring

  function wire() {
    $("in").onclick = signIn;
    $("views").onclick = function (e) {
      var b = e.target.closest("button"); if (!b || b.dataset.view === state.view) return;
      state.view = b.dataset.view;
      if (state.view === "api" && state.plot === "adds") {
        state.plot = "lookups";
        Array.prototype.forEach.call($("tabs").children, function (t) { t.classList.toggle("on", t.dataset.plot === "lookups"); });
      }
      writeUrl();
      openView();
    };
    $("out").onclick = signOut;
    $("reload").onclick = load;
    $("reset").onclick = function () { state.p = "today"; state.org = ""; state.user = ""; writeUrl(); paintFilters(); load(); };
    $("period").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.p = b.dataset.p;
      if (state.p === "custom") { var r = range(); state.from = state.from || r.from; state.to = state.to || r.to; }
      writeUrl(); paintFilters();
      load();
    };
    ["from", "to"].forEach(function (id) {
      $(id).onchange = function () {
        state[id] = $(id).value;
        if (state.from && state.to && state.from > state.to) { var t = state.from; state.from = state.to; state.to = t; }
        writeUrl(); paintFilters(); load();
      };
    });
    $("org").onchange = function () { state.org = $("org").value; state.user = ""; writeUrl(); if (data) fillOptions(data.options); load(); };
    $("user").onchange = function () { state.user = $("user").value; writeUrl(); load(); };
    $("tabs").onclick = function (e) {
      var b = e.target.closest("button"); if (!b || !data) return;
      state.plot = b.dataset.plot;
      Array.prototype.forEach.call($("tabs").children, function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); });
      mainChart();
    };
    $("feedKinds").onclick = function (e) {
      var b = e.target.closest("button"); if (!b || !data) return;
      state.feed = b.dataset.k;
      Array.prototype.forEach.call($("feedKinds").children, function (x) { x.classList.toggle("on", x === b); });
      feed();
    };
    $("idle").onchange = function () { state.idle = $("idle").checked; if (data) userTable(); };
    $("find").oninput = function () { state.q = $("find").value; if (data) userTable(); };
    $("crMode").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; crMode = b.dataset.m; paintMode(); };
    $("crLookup").oninput = $("crLate").oninput = preview;
    $("crCancel").onclick = function () { $("credits").close(); };
    $("crForm").onsubmit = saveCredits;
  }

  // ---------------------------------------------------------------- the two views

  var agent = null;
  function makeAgent() {
    return window.AgentView({
      rpc: rpc, esc: esc, banner: banner,
      onForbidden: forbidden,
      onSignedOut: function () { gate("signin"); }
    });
  }
  function forbidden() { refused(); }

  /* Whether this sign-in opens the page, asked of the server (public.admin_check) before anything is loaded. */
  var admitting = false;
  async function admit() {
    if (admitting) return;
    admitting = true;
    try {
      var r = await sb.rpc("admin_check");
      if (r.error) throw r.error;
      if (r.data && r.data.ok) { $("who").textContent = r.data.email || ""; await openView(); }
      else await refused(r.data);
    } catch (e) {
      console.error("admin check:", e);
      gate("signin");
      gateError("Couldn't check your sign-in. Check your connection and try again.");
    } finally {
      admitting = false;
    }
  }
  /* Not let in (or no longer): drop this page's session at once, so nobody is left "signed in" to a page they cannot
     see, and say why on the sign-in page. */
  async function refused(check) {
    if (!check) {
      try { var r = await sb.rpc("admin_check"); check = r.data; } catch (e) { check = null; }
    }
    var email = check && check.email;
    try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* the session is dropped from storage either way */ }
    data = null;
    agent = makeAgent();
    $("who").textContent = "";
    $("who").hidden = $("out").hidden = true;
    gate("signin");
    gateError(check && check.reason === "sign_in_again"
      ? "Your admin sign-in has ended. Admin sessions are a Google sign-in and last 12 hours. Sign in again."
      : (email || "That account") + " can't open this page. Only owners and admins of the Superhyre workspace, signed in with an @superhyre.com Google account, can.");
  }
  /** Show whichever view the address asks for, loading it the first time it is opened. */
  function showView() {
    var ext = state.view !== "agent";
    $("board").hidden = !ext;
    $("agentBoard").hidden = ext;
    $("views").hidden = false;
    $("who").hidden = !$("who").textContent;
    $("out").hidden = !!fixture;
    Array.prototype.forEach.call($("views").children, function (b) {
      var on = b.dataset.view === state.view;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on);
    });
    var api = state.view === "api";
    document.body.classList.toggle("api-view", api);
    $("boardTitle").textContent = api ? "API usage" : "Extension usage";
    $("lead").textContent = api ? "Reveal API lookups, across every organisation." : "Contact Finder, across every organisation. API lookups are in the API tab.";
    document.title = (api ? "API" : ext ? "Extension" : "Agent") + " · Admins · Superhyre";
  }
  async function openView() {
    // Once someone is known to be an admin (either view has loaded), switching shows the new view at once and fills it
    // in; before that, the view only appears once the server has said yes.
    var known = !!data || agent.isLoaded();
    if (state.view === "agent") {
      if (agent.isLoaded()) { showView(); return; }
      if (known) { showView(); agent.load(); return; }
      var r = await agent.load();
      if (r) { ungate(); showView(); }
    } else {
      if (data && data.channel === channelOf()) { showView(); return; }
      if (known) showView();
      await load();
    }
  }

  async function start() {
    readUrl();
    wire();
    paintFilters();
    $("gateOut").onclick = signOut;
    agent = makeAgent();
    if (fixture) { $("who").textContent = "local preview"; $("who").hidden = false; openView(); return; }
    var err = returnedError();
    var s = await sb.auth.getSession();
    if (s.data.session && !err) admit();
    else { gate("signin"); if (err) gateError(err); }
    sb.auth.onAuthStateChange(function (event, session) {
      if (event === "SIGNED_IN" && session && !data && !agent.isLoaded() && !loading) admit();
      if (event === "SIGNED_OUT" && (!$("board").hidden || !$("agentBoard").hidden)) { data = null; agent = makeAgent(); gate("signin"); }
    });
  }

  start();
})();
