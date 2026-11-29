import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADMIN_TOP, TOP_MAX, topCurrent, withBrand } from "./admin-top.ts";

const layout = readFileSync(new URL("../app/admin/(portal)/admin-shell.tsx", import.meta.url), "utf8");

test("the top bar has 2 to 4 direct buttons, each with a label and an admin address", () => {
  assert.ok(ADMIN_TOP.length >= 2 && ADMIN_TOP.length <= TOP_MAX);
  for (const l of ADMIN_TOP) assert.ok(l.label && l.href.startsWith("/admin"), l.href);
});

test("every direct button is also in the admin menu", () => {
  for (const l of ADMIN_TOP) assert.ok(layout.includes(`href: "${l.href}"`), l.href);
});

test("the current button: the most specific address, the home only exactly", () => {
  assert.equal(topCurrent(ADMIN_TOP, "/admin")?.label, "Overview");
  assert.equal(topCurrent(ADMIN_TOP, "/admin/leads/12")?.label, "Leads");
  assert.equal(topCurrent(ADMIN_TOP, "/admin/goals"), null);
});

test("the brand filter stays on the button addresses", () => {
  assert.equal(withBrand("/admin/leads", ""), "/admin/leads");
  assert.equal(withBrand("/admin/leads", "zillions"), "/admin/leads?brand=zillions");
});

test("Sign out is visible on the phone top bar, not only in the menu", () => {
  const bar = layout.slice(layout.indexOf("function TopBar"), layout.indexOf("export default"));
  assert.match(bar, /handleLogout|Sign out/);
});
