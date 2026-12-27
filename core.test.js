import test from "node:test";
import assert from "node:assert/strict";
import { PRODUCTS, RECIPES, EXCLUDES } from "./data.js";
import * as C from "./core.js";

const P = o => ({ sex: "m", age: 30, height: 180, weight: 80, goalWeight: 75, activity: 1.375, pace: .15, snack: true, days: 7, people: 1, variety: false, no: ["pork", "whole"], ...o });
let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const people = [P(), P({ sex: "f", age: 28, height: 165, weight: 62, goalWeight: 57 }), P({ weight: 120, goalWeight: 95, activity: 1.2 }), P({ goalWeight: 88, activity: 1.725 }), P({ sex: "f", height: 158, weight: 50, goalWeight: 50, snack: false }), P({ no: ["fish"] }), P({ no: ["dairy"] }), P({ no: ["gluten"] }), P({ no: ["pork", "whole", "fish"] }), P({ no: [] })];

test("данные целые", () => {
  const used = new Set();
  for (const r of Object.values(RECIPES)) for (const k in r.items) { assert.ok(PRODUCTS[k], k); used.add(k); }
  assert.deepEqual(Object.keys(PRODUCTS).filter(k => !used.has(k)), []);
});
test("норма по Миффлину", () => {
  const t = C.targets(P({ goalWeight: 80, activity: 1.2 }));
  assert.equal(t.k, 2140); assert.equal(t.goal, "keep");
  assert.ok(Math.abs(C.kcalOf(t) - t.k) < 5);
});
test("подбор попадает в калории, БЖУ и яйца", () => {
  for (const p of people) {
    assert.ok(C.canPlan(p)); const t = C.targets(p), w = { k: 0, p: 0, f: 0, c: 0 }; let eggs = 0, n = 0;
    for (let i = 0; i < 4; i++) for (const d of C.autoDays(p, t, rnd)) {
      const m = C.total(d, t, p.snack); for (const x in w) w[x] = Math.max(w[x], Math.abs(m[x] / t[x] - 1));
      eggs += d.reduce((s, r) => s + C.eggsIn(r, t, p.snack), 0); n++;
    }
    console.log(JSON.stringify([t.k, t.p, t.f, t.c]), p.no.join(), "откл. %", Object.entries(w).map(([x, v]) => x + Math.round(v * 100)).join(" "), "яиц в день", (eggs / n).toFixed(1));
    assert.ok(w.k < .06, "ккал " + w.k); assert.ok(w.p < .22, "белок " + w.p);
    if (t.k > 1700) assert.ok(eggs / n >= 2.5, "яйца");
  }
});
test("исключения работают", () => {
  for (const x in EXCLUDES) { const p = P({ no: [x] }); assert.ok(C.canPlan(p), x);
    for (const r in C.autoPlan(p, C.targets(p), "2026-12-28", rnd).picks) for (const k of EXCLUDES[x][1]) assert.ok(!(k in RECIPES[r].items)); }
});
test("покупки, порции и раскладка сходятся", () => {
  for (const o of [{}, { people: 3 }, { days: 4 }, { snack: false }]) {
    const p = P(o), plan = C.autoPlan(p, C.targets(p), "2026-12-28", rnd), sum = {};
    for (const [r, n] of Object.entries(plan.picks)) for (const [k, g] of Object.entries(C.portion(r, plan.t, plan.snack).items)) sum[k] = (sum[k] || 0) + n * g;
    const got = Object.fromEntries(C.shopping(plan).flatMap(d => d.items.map(i => [i.k, i.need])));
    assert.deepEqual(Object.keys(got).sort(), Object.keys(sum).sort());
    for (const k in sum) assert.ok(Math.abs(got[k] - sum[k]) < 1e-6);
    for (const c of Object.values(C.coverage(plan))) assert.equal(c.have, c.need);
    for (const b of C.batches(plan)) { assert.equal(b.fridge + b.freezer + b.second, b.n); if (plan.days <= 4) assert.equal(b.freezer + b.second, 0); }
  }
});
test("незамораживаемое первым идёт в холодильник", () => {
  const p = P({}), plan = { days: 7, people: 1, snack: true, t: C.targets(p), picks: { chickenCottage: 4, pilaf: 6 } }, b = Object.fromEntries(C.batches(plan).map(x => [x.rid, x]));
  assert.deepEqual([b.chickenCottage.fridge, b.chickenCottage.second, b.pilaf.fridge, b.pilaf.freezer], [4, 0, 2, 4]);
});
test("упаковки и границы", () => {
  assert.equal(C.buy("rice", 1001).qty, "пачка 1 кг"); assert.equal(C.buy("rice", 1200).qty, "2 × 1 кг");
  assert.equal(C.buy("chicken", 1210).qty, "1,3\u00a0кг"); assert.equal(C.buy("egg", 605).qty, "2 × 10 шт");
  assert.equal(C.buy("skyr", 1380).qty, "3 × 450 г"); assert.match(C.profileError(P({ goalWeight: 50 })), /ниже здоровой/); assert.ok(C.profileError(P({ age: 16 })));
  assert.equal(C.dayDiff("2026-12-28", "2027-01-02"), 5); assert.equal(C.addDays("2026-12-31", 1), "2027-01-01");
});
