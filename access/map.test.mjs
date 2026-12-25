// Every row of the console to app address table, merge-console-into-app design D4,
// plus the old addresses the console already redirected. Run with: node --test access/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const box = {};
vm.runInNewContext(readFileSync(new URL("./map.js", import.meta.url), "utf8"), {
  window: box,
  URLSearchParams,
});
const to = box.appAddressFor;
const APP = "https://app.superhyre.com";
const INT = "https://interview.superhyre.com";

const rows = [
  ["", `${APP}/`],
  ["#/", `${APP}/`],
  ["#/home", `${APP}/`],
  ["#/teams", `${APP}/team`],
  ["#/campaigns", `${APP}/campaigns`],
  ["#/campaign?campaign=c1", `${APP}/campaigns/c1/overview`],
  ["#/campaign/pipeline?campaign=c1", `${APP}/campaigns/c1/pipeline`],
  ["#/campaign/forms?campaign=c1", `${APP}/campaigns/c1/forms`],
  ["#/campaign/forms/f1/responses?campaign=c1", `${APP}/campaigns/c1/forms/f1`],
  ["#/campaign/forms/f1/build?campaign=c1", `${APP}/campaigns/c1/forms/f1/edit`],
  ["#/campaign/outreach?campaign=c1", `${APP}/campaigns/c1/outreach`],
  ["#/campaign/calls?campaign=c1", `${APP}/campaigns/c1/outreach`],
  ["#/campaign/shortlisted?campaign=c1", `${APP}/campaigns/c1/shortlisted`],
  ["#/campaign/sourcing?campaign=c1", `${APP}/campaigns/c1/people`],
  ["#/campaign/sourced?campaign=c1", `${APP}/campaigns/c1/people`],
  ["#/campaign/pipeline?campaign=../x", `${APP}/campaigns`],
  ["#/outreach", `${APP}/outreach`],
  ["#/calls", `${APP}/outreach`],
  ["#/dialer/today", `${APP}/outreach`],
  ["#/clients", `${APP}/clients`],
  ["#/clients/k1/roles", `${APP}/clients/k1`],
  ["#/analytics", `${APP}/analytics`],
  ["#/analytics/campaigns", `${APP}/analytics/campaigns`],
  ["#/analytics/campaigns/view?campaignId=c1", `${APP}/analytics/campaigns/c1`],
  ["#/analytics/sourcing", `${APP}/analytics/sourcing`],
  ["#/analytics/outreach", `${APP}/analytics/outreach`],
  ["#/analytics/recruiters", `${APP}/analytics/recruiters`],
  ["#/analytics/recruiters/person?userId=u1", `${APP}/analytics/recruiters/u1`],
  ["#/analytics/me", `${APP}/analytics/recruiters`],
  ["#/settings", `${APP}/settings`],
  ["#/settings/profile", `${APP}/settings`],
  ["#/settings/organisation", `${APP}/settings`],
  ["#/settings/support", `${APP}/settings/support`],
  ["#/support", `${APP}/settings/support`],
  ["#/settings/members", `${APP}/team`],
  ["#/settings/connections", `${APP}/settings/connections`],
  [
    "#/settings/connections?google=complete&code=4/abc&state=s1&evil=1",
    `${APP}/settings/connections?google=complete&code=4%2Fabc&state=s1`,
  ],
  ["#/settings/connections?slack=error&reason=access_denied", `${APP}/settings/connections?slack=error&reason=access_denied`],
  ["#/agent", `${APP}/agent`],
  ["#/contacts", `${APP}/people`],
  ["#/candidates", `${APP}/people`],
  ["#/notifications", `${APP}/notifications`],
  ["#/apply/key-1", `${INT}/apply/key-1`],
  ["#/apply/key-1?src=linkedin&utm_campaign=w&email=x@y.z", `${INT}/apply/key-1?src=linkedin&utm_campaign=w`],
  ["#/review/tok_12345678", `${INT}/review/tok_12345678`],
  ["#/invite/abcdefghijklmnop1234", `${APP}/join/abcdefghijklmnop1234`],
  ["#/something-new", `${APP}/`],
  ["#/apply/bad key", `${APP}/`],
];

for (const [hash, want] of rows) {
  test(`${hash || "no hash"} goes to ${want}`, () => assert.equal(to(hash), want));
}
