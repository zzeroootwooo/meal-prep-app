// Чистые расчёты без интерфейса.
import { PRODUCTS, DEPTS, EXCLUDES, RECIPES } from "./data.js?v=2";

export const SLOTS = { b: "Завтрак", l: "Обед", d: "Ужин", s: "Перекус" };
export const ACTIVITY = [[1.2, "Почти не двигаюсь", "Сидячая работа, мало шагов"], [1.375, "Немного", "1–2 тренировки в неделю"], [1.55, "Нормально", "3–4 тренировки в неделю"], [1.725, "Много", "5 и больше тренировок"]];
export const PACE = [[.1, "Спокойно"], [.15, "Нормально"], [.2, "Быстро"]];
const kindOf = s => (s === "l" || s === "d" ? "m" : s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const slotsOf = p => (p.snack ? ["b", "l", "d", "s"] : ["b", "l", "d"]);
const shareOf = p => (p.snack ? { b: .25, l: .34, d: .29, s: .12 } : { b: .3, l: .38, d: .32 });
export const kcalOf = m => 4 * m.p + 9 * m.f + 4 * m.c;

export function macros(items) {
  const m = { p: 0, f: 0, c: 0 };
  for (const [k, g] of Object.entries(items)) { const x = PRODUCTS[k]; m.p += x[3] * g / 100; m.f += x[4] * g / 100; m.c += x[5] * g / 100; }
  return { ...m, k: kcalOf(m) };
}

export const goalOf = p => (p.goalWeight < p.weight - .4 ? "lose" : p.goalWeight > p.weight + .4 ? "gain" : "keep");

export function profileError(p) {
  if (!(p.age >= 18 && p.age <= 90)) return "Расчёт работает для возраста от 18 до 90 лет.";
  if (!(p.height >= 130 && p.height <= 220)) return "Проверь рост: нужны сантиметры, от 130 до 220.";
  if (!(p.weight >= 35 && p.weight <= 250)) return "Проверь вес: нужны килограммы, от 35 до 250.";
  if (!(p.goalWeight >= 35 && p.goalWeight <= 250)) return "Проверь желаемый вес.";
  const min = 18.5 * (p.height / 100) ** 2;
  if (goalOf(p) === "lose" && p.goalWeight < min) return `Для твоего роста это ниже здоровой нормы. Поставь цель от ${Math.ceil(min)} кг.`;
  return "";
}

export function targets(p) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "m" ? 5 : -161);
  const burn = bmr * p.activity, goal = goalOf(p);
  let k = burn * (goal === "lose" ? 1 - p.pace : goal === "gain" ? 1 + p.pace * .6 : 1);
  k = Math.round(Math.max(k, p.sex === "m" ? 1500 : 1200) / 10) * 10;
  // Белок считаем от веса без сильного завышения при большом избытке
  const w25 = 25 * (p.height / 100) ** 2, ref = p.weight > w25 ? w25 + .25 * (p.weight - w25) : p.weight;
  const prot = Math.round(Math.min(ref * (goal === "lose" ? 2 : 1.8), k * .35 / 4));
  const fat = Math.round(clamp(ref * .9, k * .25 / 9, k * .35 / 9));
  const carb = Math.round((k - prot * 4 - fat * 9) / 4);
  const perWeek = (k - burn) * 7 / 7700, diff = p.goalWeight - p.weight;
  const weeks = goal !== "keep" && perWeek * diff > 0 ? Math.ceil(diff / perWeek) : 0;
  return { k, p: prot, f: fat, c: carb, burn: Math.round(burn / 10) * 10, perWeek, weeks, goal };
}

// Граммовка блюда под долю дня: белковые, углеводные и жирные продукты меняются независимо
const memo = new Map();
export function portion(rid, slot, t, snack) {
  const key = [rid, slot, t.k, t.p, t.f, t.c, snack ? 1 : 0].join();
  if (memo.has(key)) return memo.get(key);
  const sh = shareOf({ snack })[slot], T = { p: t.p * sh, f: t.f * sh, c: t.c * sh, k: t.k * sh };
  const base = RECIPES[rid].items, k0 = macros(base).k, fixed = {}, groups = { p: {}, c: {}, f: {} };
  for (const [k, g] of Object.entries(base)) {
    const role = PRODUCTS[k][6];
    if (role === "v") fixed[k] = Math.max(1, round5(g * clamp(T.k / k0, .75, 1.35))); else groups[role][k] = g;
  }
  const solve = () => {
    const x = {}, G = {}, F = macros(fixed);
    for (const r in groups) if (Object.keys(groups[r]).length) { G[r] = macros(groups[r]); x[r] = clamp(T.k / k0, .5, 2); }
    const W = { p: 1.2 / T.p ** 2, f: .6 / T.f ** 2, c: .6 / T.c ** 2, k: 12 / T.k ** 2 };
    for (let i = 0; i < 60; i++) for (const r in G) {
      let a = 0, b = 0;
      for (const n in W) {
        const rest = F[n] + Object.keys(G).reduce((s, q) => s + (q === r ? 0 : G[q][n] * x[q]), 0);
        a += W[n] * G[r][n] ** 2; b += W[n] * G[r][n] * (T[n] - rest);
      }
      x[r] = clamp(b / a, r === "f" ? .3 : .5, 3);
    }
    return x;
  };
  let x = solve(), again = false;
  for (const r in groups) for (const k in groups[r]) {
    const piece = PRODUCTS[k][9]?.piece;
    if (piece) {
      const step = k === "banana" || k === "apple" ? .5 : 1;
      fixed[k] = Math.max(step, Math.round(groups[r][k] * x[r] / piece / step) * step) * piece;
      delete groups[r][k]; again = true;
    }
  }
  if (again) x = solve();
  const out = { ...fixed };
  for (const r in groups) for (const k in groups[r]) { const g = groups[r][k] * x[r]; out[k] = g < 30 ? Math.max(1, Math.round(g)) : round5(g); }
  const items = Object.fromEntries(Object.keys(base).map(k => [k, out[k]]));
  const res = { items, m: macros(items), cooked: round10(Object.entries(items).reduce((s, [k, g]) => s + g * PRODUCTS[k][7], 0)) };
  memo.set(key, res);
  return res;
}
const round5 = g => (g < 10 ? Math.round(g) : Math.round(g / 5) * 5);
const round10 = g => Math.round(g / 10) * 10;

export function allowed(p, slot) {
  const bad = new Set((p.no || []).flatMap(x => EXCLUDES[x]?.[1] || []));
  return Object.keys(RECIPES).filter(r => RECIPES[r].kind === kindOf(slot) && !Object.keys(RECIPES[r].items).some(k => bad.has(k)));
}
export const canPlan = p => slotsOf(p).every(s => allowed(p, s).length >= (kindOf(s) === "m" ? 3 : 1));

export function dayTotal(day, t, snack) {
  const sum = { p: 0, f: 0, c: 0, k: 0 };
  for (const s in day) { const { m } = portion(day[s], s, t, snack); for (const n in sum) sum[n] += m[n]; }
  return sum;
}
export const deviation = (m, t) => 3 * Math.abs(m.k / t.k - 1) + 1.2 * Math.abs(m.p / t.p - 1) + .7 * Math.abs(m.f / t.f - 1) + .5 * Math.abs(m.c / t.c - 1);

const mainProtein = rid => Object.keys(RECIPES[rid].items).find(k => PRODUCTS[k][6] === "p");

// Перебираем наборы блюд и берём тот, где все дни ближе всего к норме
export function buildPlan(p, t, start, rnd = Math.random) {
  const slots = slotsOf(p), n = p.variety ? 3 : 2, pool = Object.fromEntries(slots.map(s => [s, allowed(p, s)]));
  let best = null;
  for (let i = 0; i < 700; i++) {
    const used = new Set(), sets = {};
    for (const s of slots) {
      const free = shuffle(pool[s].filter(r => !used.has(r)), rnd);
      sets[s] = (free.length ? free : pool[s]).slice(0, n); sets[s].forEach(r => used.add(r));
    }
    const menu = Array.from({ length: p.days }, (_, d) => Object.fromEntries(slots.map(s => [s, sets[s][d % sets[s].length]])));
    let score = rnd() * .06;
    for (const day of menu) {
      score += deviation(dayTotal(day, t, p.snack), t) / p.days;
      if (mainProtein(day.l) === mainProtein(day.d)) score += .1 / p.days;
    }
    if (p.days > 4) for (const s of slots) for (const r of sets[s]) if (!RECIPES[r].fz && kindOf(s) === "m") score += .03;
    // Свинина жирнее и сама проигрывает курице, поэтому следим, чтобы в меню было и то и другое
    const mains = [...sets.l, ...sets.d];
    for (const list of [["neck", "chop"], ["chicken", "thigh", "whole"]]) {
      const has = r => list.includes(mainProtein(r));
      if (pool.l.some(has) && !mains.some(has)) score += 1;
    }
    if (!best || score < best.score) best = { score, menu };
  }
  return { start, t, snack: p.snack, people: p.people, menu: best.menu };
}
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Готовка: первые дни в холодильник, дальше в морозилку, остальное вторым заходом
export const fridgeDays = plan => (plan.menu.length <= 4 ? 4 : 3);
export function batches(plan) {
  const map = new Map(), lim = fridgeDays(plan);
  plan.menu.forEach((day, i) => {
    for (const s in day) {
      const id = s + ":" + day[s];
      if (!map.has(id)) map.set(id, { id, slot: s, rid: day[s], fridge: 0, freezer: 0, second: 0, ...portion(day[s], s, plan.t, plan.snack) });
      map.get(id)[i < lim ? "fridge" : RECIPES[day[s]].fz ? "freezer" : "second"] += plan.people;
    }
  });
  return [...map.values()].sort((a, b) => "ldbs".indexOf(a.slot) - "ldbs".indexOf(b.slot));
}

export function shopping(plan) {
  const need = {}, later = {};
  for (const b of batches(plan)) for (const [k, g] of Object.entries(b.items)) {
    need[k] = (need[k] || 0) + g * (b.fridge + b.freezer + b.second);
    if (b.second) later[k] = (later[k] || 0) + g * b.second;
  }
  return DEPTS.map(([id, title]) => ({
    id, title, items: Object.keys(need).filter(k => PRODUCTS[k][2] === id).sort((a, b) => need[b] - need[a])
      .map(k => ({ k, need: need[k], later: ["meat", "fish"].includes(id) ? later[k] || 0 : 0, home: !!PRODUCTS[k][9]?.home, ...buy(k, need[k]) })),
  })).filter(d => d.items.length);
}

export function buy(k, g) {
  const o = PRODUCTS[k][9] || {};
  if (o.pack) { // До 4% нехватки не стоит лишней упаковки
    const n = Math.max(1, Math.ceil(g / o.pack[0] * .96)); return { qty: n === 1 ? o.pack[1] : `${n} × ${o.pack[1].replace(/^[а-я]+ (?=\d)/, "")}`, needText: amount(k, g) + (o.dry ? " без жидкости" : "") }; }
  if (o.piece) return { qty: `${Math.ceil(g / o.piece - 1e-6)} шт`, needText: "" };
  const step = g < 1000 ? 50 : 100;
  return { qty: weight(Math.ceil(g / step - 1e-6) * step), needText: "" };
}
export const weight = g => (g >= 1000 ? String(Math.round(g / 10) / 100).replace(".", ",") + "\u00a0кг" : Math.round(g) + "\u00a0г");
export function amount(k, g) {
  const piece = PRODUCTS[k][9]?.piece;
  return piece ? String(Math.round(g / piece * 10) / 10).replace(".", ",") + "\u00a0шт" : weight(g);
}

const utc = s => Date.parse(s + "T00:00:00Z") / 864e5;
export const dayDiff = (a, b) => Math.round(utc(b) - utc(a));
export const addDays = (s, n) => new Date((utc(s) + n) * 864e5).toISOString().slice(0, 10);
export const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
