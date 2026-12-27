import test from "node:test";
import assert from "node:assert/strict";
import { PRODUCTS, RECIPES, EXCLUDES } from "./data.js";
import * as C from "./core.js";

const P = o => ({ sex: "m", age: 30, height: 180, weight: 80, goalWeight: 75, activity: 1.375, pace: .15, snack: true, days: 7, people: 1, variety: false, no: [], ...o });
let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const people = [P(), P({ sex: "f", age: 28, height: 165, weight: 62, goalWeight: 57 }), P({ weight: 120, goalWeight: 95, activity: 1.2 }), P({ goalWeight: 88, activity: 1.725 }), P({ sex: "f", height: 158, weight: 50, goalWeight: 50, snack: false }), P({ no: ["fish"] }), P({ no: ["dairy"] }), P({ no: ["gluten"] }), P({ no: ["pork", "fish"] }), P({ no: ["chicken"] })];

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
test("меню попадает в калории и БЖУ", () => {
  for (const p of people) {
    assert.ok(C.canPlan(p)); const t = C.targets(p); let w = { k: 0, p: 0, f: 0, c: 0 };
    for (let i = 0; i < 6; i++) for (const d of C.buildPlan(p, t, "2026-12-28", rnd).menu) {
      const m = C.dayTotal(d, t, p.snack);
      for (const n in w) w[n] = Math.max(w[n], Math.abs(m[n] / t[n] - 1));
    }
    console.log(JSON.stringify([t.k, t.p, t.f, t.c]), "макс. отклонение %", Object.entries(w).map(([n, x]) => n + Math.round(x * 100)).join(" "));
    assert.ok(w.k < .05, "ккал " + w.k); assert.ok(w.p < .2, "белок " + w.p); 
  }
});
test("исключения работают", () => {
  for (const x in EXCLUDES) { const p = P({ no: [x] }); assert.ok(C.canPlan(p), x);
    for (const d of C.buildPlan(p, C.targets(p), "2026-12-28", rnd).menu) for (const r of Object.values(d)) for (const k of EXCLUDES[x][1]) assert.ok(!(k in RECIPES[r].items)); }
});
test("покупки равны сумме порций", () => {
  const p = P({ people: 2 }), plan = C.buildPlan(p, C.targets(p), "2026-12-28", rnd), sum = {};
  for (const d of plan.menu) for (const s in d) for (const [k, g] of Object.entries(C.portion(d[s], s, plan.t, true).items)) sum[k] = (sum[k] || 0) + 2 * g;
  const got = Object.fromEntries(C.shopping(plan).flatMap(d => d.items.map(i => [i.k, i.need])));
  assert.deepEqual(Object.keys(got).sort(), Object.keys(sum).sort());
  for (const k in sum) assert.ok(Math.abs(got[k] - sum[k]) < 1e-6);
  assert.equal(C.batches(plan).reduce((s, b) => s + b.fridge + b.freezer + b.second, 0), 7 * 4 * 2);
});
test("упаковки и границы", () => {
  assert.equal(C.buy("rice", 1001).qty, "пачка 1 кг"); assert.equal(C.buy("rice", 1200).qty, "2 × 1 кг");
  assert.equal(C.buy("chicken", 1210).qty, "1,3\u00a0кг"); assert.equal(C.buy("egg", 605).qty, "2 × 10 шт");
  assert.equal(C.buy("skyr", 1380).qty, "3 × 450 г"); assert.match(C.profileError(P({ goalWeight: 50 })), /ниже здоровой/); assert.ok(C.profileError(P({ age: 16 })));
  assert.equal(C.dayDiff("2026-12-28", "2027-01-02"), 5); assert.equal(C.addDays("2026-12-31", 1), "2027-01-01");
});
test("в меню есть и свинина, и курица", () => {
  for (let i = 0; i < 10; i++) {
    const p = P({ variety: i % 2 === 0 }), txt = JSON.stringify(C.shopping(C.buildPlan(p, C.targets(p), "2026-12-28", rnd)));
    assert.match(txt, /"k":"(neck|chop)"/); assert.match(txt, /"k":"(chicken|thigh|whole)"/);
  }
});
