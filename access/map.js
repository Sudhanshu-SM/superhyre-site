/*
 * Where an old console address lives now. The console at superhyre.com/access
 * was retired into the Superhyre app (app.superhyre.com), with candidate and
 * client pages on interview.superhyre.com. This page keeps every old link
 * working: it reads the address after the #, finds its new home and goes there.
 *
 * Only ids that look like ids are carried over, so the answer is always an
 * address on our own sites. Anything it does not know goes to the app's Home.
 */
(function (root) {
  var APP = "https://app.superhyre.com";
  var INTERVIEW = "https://interview.superhyre.com";
  var SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
  var KEY = /^[A-Za-z0-9_-]{1,100}$/;
  var TOKEN = /^[A-Za-z0-9_-]{8,200}$/;
  var SIGN_IN = /^[A-Za-z0-9._~\/+=-]{1,2048}$/;
  var CAMPAIGN_TABS = { overview: 1, pipeline: 1, forms: 1, outreach: 1, shortlisted: 1 };

  function enc(s) {
    return encodeURIComponent(s);
  }

  /** The tracking an applicant's link carries, kept so sources still count. */
  function tracking(params) {
    var keep = new URLSearchParams();
    params.forEach(function (v, k) {
      if ((k === "src" || k === "ref" || k.indexOf("utm_") === 0) && v) keep.set(k.slice(0, 40), v.slice(0, 200));
    });
    var q = keep.toString();
    return q ? "?" + q : "";
  }

  function appAddressFor(hash) {
    var raw = String(hash || "").replace(/^#/, "");
    var at = raw.indexOf("?");
    var pathPart = at < 0 ? raw : raw.slice(0, at);
    var query = at < 0 ? "" : raw.slice(at + 1);
    var parts = pathPart.split("/").filter(Boolean);
    var params = new URLSearchParams(query);
    var a = parts[0] || "";
    var b = parts[1] || "";

    // Pages for candidates and clients, with no sign in.
    if (a === "apply" && parts.length === 2 && KEY.test(b)) return INTERVIEW + "/apply/" + b + tracking(params);
    if (a === "review" && parts.length === 2 && TOKEN.test(b)) return INTERVIEW + "/review/" + b;
    if (a === "invite" && parts.length === 2 && TOKEN.test(b)) return APP + "/join/" + b;

    if (a === "" || a === "home" || a === "schedules" || a === "scheduled" || a === "extension") return APP + "/";
    if (a === "teams") return APP + "/team";
    if (a === "agent") return APP + "/agent";
    if (a === "notifications") return APP + "/notifications";
    if (a === "campaigns") return APP + "/campaigns";
    if (a === "contacts" || a === "candidates") return APP + "/people";
    if (a === "outreach" || a === "calls" || a === "dialer") return APP + "/outreach";
    if (a === "integrations") return APP + "/settings/connections";

    if (a === "campaign") {
      var id = params.get("campaign") || "";
      if (b === "schedules") return APP + "/";
      if (!SAFE_ID.test(id)) return APP + "/campaigns";
      var base = APP + "/campaigns/" + enc(id);
      var tab = b || "overview";
      if (tab === "sourcing" || tab === "sourced") return base + "/people";
      if (tab === "calls") return base + "/outreach";
      if (tab === "forms" && parts[2] && SAFE_ID.test(parts[2])) {
        return base + "/forms/" + enc(parts[2]) + (parts[3] === "build" ? "/edit" : "");
      }
      return CAMPAIGN_TABS[tab] ? base + "/" + tab : base + "/overview";
    }

    if (a === "clients") {
      return b && SAFE_ID.test(b) ? APP + "/clients/" + enc(b) : APP + "/clients";
    }

    if (a === "analytics") {
      if (!b || b === "usage" || b === "agent" || b === "overview") return APP + "/analytics";
      if (b === "me") return APP + "/analytics/recruiters";
      if (b === "campaigns" || b === "pipeline" || b === "projects") {
        var cid = params.get("campaignId") || params.get("campaign") || "";
        return parts[2] === "view" && SAFE_ID.test(cid)
          ? APP + "/analytics/campaigns/" + enc(cid)
          : APP + "/analytics/campaigns";
      }
      if (b === "recruiters") {
        var uid = params.get("userId") || "";
        return parts[2] === "person" && SAFE_ID.test(uid)
          ? APP + "/analytics/recruiters/" + enc(uid)
          : APP + "/analytics/recruiters";
      }
      if (b === "sourcing" || b === "outreach") return APP + "/analytics/" + b;
      return APP + "/analytics";
    }

    if (a === "support") return APP + "/settings/support";
    if (a === "settings") {
      if (b === "support") return APP + "/settings/support";
      if (b === "members") return APP + "/team";
      if (b === "schedules") return APP + "/";
      if (b === "integrations") return APP + "/settings/connections";
      if (b === "connections") {
        // Google, Slack and Notion still send people back here after they agree.
        // Only what the sign in handed back goes on.
        var keep = new URLSearchParams();
        ["google", "slack", "notion"].forEach(function (p) {
          var v = params.get(p);
          if (v === "complete" || v === "error") keep.set(p, v);
        });
        ["code", "state"].forEach(function (p) {
          var v = params.get(p);
          if (v && SIGN_IN.test(v)) keep.set(p, v);
        });
        var reason = params.get("reason");
        if (reason && /^[a-z_]{1,40}$/.test(reason)) keep.set("reason", reason);
        var q = keep.toString();
        return APP + "/settings/connections" + (q ? "?" + q : "");
      }
      return APP + "/settings";
    }
    return APP + "/";
  }

  root.appAddressFor = appAddressFor;
  if (typeof module === "object" && module.exports) module.exports = { appAddressFor: appAddressFor };
})(typeof window === "undefined" ? globalThis : window);
