// Чистые расчёты без интерфейса.
import { PRODUCTS, DEPTS, EXCLUDES, RECIPES } from "./data.js?v=6";

export const KINDS = { b: "Завтрак", m: "Обед или ужин", s: "Перекус" };
export const ACTIVITY = [[1.2, "Почти не двигаюсь", "Сидячая работа, мало шагов"], [1.375, "Немного", "1–2 тренировки в неделю"], [1.55, "Нормально", "3–4 тренировки в неделю"], [1.725, "Много", "5 и больше тренировок"]];
export const PACE = [[.1, "Спокойно"], [.15, "Нормально"], [.2, "Быстро"]];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Сколько порций каждого вида человек ест в день и какая доля нормы в одной порции
export const perDay = p => (p.snack ? { b: 1, m: 2, s: 1 } : { b: 1, m: 2 });
const shareOf = snack => (snack ? { b: .25, m: .315, s: .12 } : { b: .3, m: .35 });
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
export function portion(rid, t, snack) {
  const key = [rid, t.k, t.p, t.f, t.c, snack ? 1 : 0].join();
  if (memo.has(key)) return memo.get(key);
  const sh = shareOf(snack)[RECIPES[rid].kind] ?? .12, T = { p: t.p * sh, f: t.f * sh, c: t.c * sh, k: t.k * sh };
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

export function allowed(p, kind) {
  const bad = new Set((p.no || []).flatMap(x => EXCLUDES[x]?.[1] || []));
  return Object.keys(RECIPES).filter(r => RECIPES[r].kind === kind && !Object.keys(RECIPES[r].items).some(k => bad.has(k)));
}
export const canPlan = p => Object.keys(perDay(p)).every(k => allowed(p, k).length >= (k === "m" ? 3 : 1));
export const eggsIn = (rid, t, snack) => Math.round((portion(rid, t, snack).items.egg || 0) / PRODUCTS.egg[9].piece);
export const deviation = (m, t) => 3 * Math.abs(m.k / t.k - 1) + 1.2 * Math.abs(m.p / t.p - 1) + .7 * Math.abs(m.f / t.f - 1) + .5 * Math.abs(m.c / t.c - 1);
export function total(rids, t, snack) {
  const sum = { p: 0, f: 0, c: 0, k: 0 };
  for (const r of rids) { const { m } = portion(r, t, snack); for (const n in sum) sum[n] += m[n]; }
  return sum;
}
const mainProtein = rid => Object.keys(RECIPES[rid].items).find(k => PRODUCTS[k][6] === "p");
const EGGS = 3; // минимум яиц в день, если их можно

// Подбор рецептов: перебираем наборы и берём тот, где дни ближе всего к норме и хватает яиц
export function autoDays(p, t, rnd = Math.random) {
  const n = p.variety ? 3 : 2, need = perDay(p), pool = Object.fromEntries(Object.keys(need).map(k => [k, allowed(p, k)]));
  const eggs = !(p.no || []).includes("egg");
  let best = null;
  for (let i = 0; i < 1200; i++) {
    const sets = Object.fromEntries(Object.keys(need).map(k => [k, shuffle([...pool[k]], rnd).slice(0, n * need[k])]));
    const days = Array.from({ length: p.days }, (_, d) => Object.keys(need).flatMap(k => Array.from({ length: need[k] }, (_, j) => sets[k][(d * need[k] + j) % sets[k].length])));
    let score = rnd() * .06;
    for (const day of days) {
      score += deviation(total(day, t, p.snack), t) / p.days;
      if (eggs) score += .12 * Math.max(0, EGGS - day.reduce((s, r) => s + eggsIn(r, t, p.snack), 0)) / p.days;
    }
    if (new Set(sets.m.map(mainProtein)).size === 1) score += .05;
    if (p.days > 4) score += .03 * sets.m.filter(r => !RECIPES[r].fz).length; // меньше второй готовки
    if (!best || score < best.score) best = { score, days };
  }
  return best.days;
}
export function autoPlan(p, t, start, rnd) {
  const picks = {};
  for (const r of autoDays(p, t, rnd).flat()) picks[r] = (picks[r] || 0) + p.people;
  return { v: 3, start, days: p.days, t, snack: p.snack, people: p.people, picks, ate: {} };
}
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Сколько порций выбрано и сколько нужно на весь срок
export function coverage(plan) {
  const need = perDay(plan), out = {};
  for (const k in need) out[k] = { have: Object.entries(plan.picks).reduce((s, [r, n]) => s + (RECIPES[r].kind === k ? n : 0), 0), need: need[k] * plan.days * plan.people };
  return out;
}

// Холодильник вмещает еду на 3 дня (на 4, если весь срок 4 дня). Сначала туда идёт то, что нельзя заморозить
export const fridgeDays = plan => (plan.days <= 4 ? 4 : 3);
export function batches(plan) {
  const need = perDay(plan), out = [];
  for (const k of ["m", "b", "s"]) {
    const list = Object.entries(plan.picks).filter(([r, n]) => n > 0 && RECIPES[r].kind === k)
      .map(([rid, n]) => ({ rid, n, fridge: 0, freezer: 0, second: 0, ...portion(rid, plan.t, plan.snack) })).sort((a, b) => RECIPES[a.rid].fz - RECIPES[b.rid].fz);
    let room = fridgeDays(plan) * (need[k] || 1) * plan.people;
    for (const fz of [0, 1]) for (let moved = true; room > 0 && moved;) {
      moved = false;
      for (const b of list) if (RECIPES[b.rid].fz === fz && room > 0 && b.fridge < b.n) { b.fridge++; room--; moved = true; }
    }
    for (const b of list) b[RECIPES[b.rid].fz ? "freezer" : "second"] = b.n - b.fridge;
    out.push(...list);
  }
  return out;
}

export function shopping(plan) {
  const need = {}, later = {};
  for (const b of batches(plan)) for (const [k, g] of Object.entries(b.items)) {
    need[k] = (need[k] || 0) + g * b.n;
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
