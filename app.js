import { PRODUCTS, EXCLUDES, RECIPES } from "./data.js?v=2";
import * as C from "./core.js?v=2";
import { boxArt } from "./art.js?v=2";

const tg = window.Telegram?.WebApp, inTg = !!tg?.initData;
const has = v => inTg && tg.isVersionAtLeast(v);
const $ = s => document.querySelector(s);
const nf = n => Math.round(n).toLocaleString("ru-RU");
const kg = n => String(Math.round(n * 10) / 10).replace(".", ",");
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const today = () => C.isoDate(new Date());
const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
const dateText = (iso, o) => new Date(iso + "T12:00:00").toLocaleDateString("ru-RU", o);
const buzz = k => has("6.1") && (k === "ok" ? tg.HapticFeedback.notificationOccurred("success") : tg.HapticFeedback.impactOccurred("light"));
const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  today: ic('<rect x="3" y="8" width="18" height="12" rx="4"/><path d="M2 5h20M8 13h8"/>'), menu: ic('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  shop: ic('<path d="M4 8h16l-1.6 11a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7zM8.5 8a3.5 3.5 0 0 1 7 0"/>'), cook: ic('<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 6V3M15 6V3"/>'),
  me: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.5 3.700-6.500 8-6.500s7.400 2 8 6.500"/>'), check: ic('<path d="M5 12.500l4.500 4.500L19 7"/>'),
  swap: ic('<path d="M4 9h14l-4-4M20 15H6l4 4"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
};
const COLORS = { b: "#E9A21C", l: "#D8452C", d: "#2F8F5B", s: "#1787AE" };

// Хранение: облако Telegram, если доступно, плюс копия на устройстве
const KEYS = ["profile", "plan", "bought", "eaten", "weights"];
const S = { profile: null, plan: null, bought: [], eaten: {}, weights: [], tab: "today", day: 0, step: 0, draft: null, one: false };
const cloud = has("6.9") ? tg.CloudStorage : null;
async function load() {
  let data = {};
  if (cloud) data = await new Promise(res => { const t = setTimeout(() => res({}), 4000); cloud.getItems(KEYS, (e, v) => { clearTimeout(t); res(e ? {} : v || {}); }); });
  for (const k of KEYS) {
    try { const raw = data[k] || localStorage.getItem("mp_" + k); if (raw) S[k] = JSON.parse(raw); } catch { /* повреждённое значение пропускаем */ }
  }
  if (S.plan && !S.plan.menu.every(d => Object.values(d).every(r => RECIPES[r]))) S.plan = null;
}
function save(...keys) {
  for (const k of keys) {
    const v = JSON.stringify(S[k]);
    try { localStorage.setItem("mp_" + k, v); } catch { /* хранилище может быть отключено */ }
    cloud?.setItem(k, v, e => e && toast("Не удалось сохранить в облако. Данные остались на этом устройстве."));
  }
}

let toastTimer;
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove("on"), 2600); }
const seg = (key, opts, cur) => `<div class="seg">${opts.map(([v, t]) => `<button data-a="set" data-k="${key}" data-v="${v}" class="${String(v) === String(cur) ? "on" : ""}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join("")}</div>`;
const num = (key, label, unit, v) => `<label class="num"><span class="b">${label}</span><input data-k="${key}" inputmode="decimal" autocomplete="off" maxlength="5" value="${v ? String(v).replace(".", ",") : ""}" placeholder="0"><span class="u">${unit}</span></label>`;
const macLine = m => `<span class="sm dim">Б ${nf(m.p)} · Ж ${nf(m.f)} · У ${nf(m.c)}</span>`;
const port = (day, s) => C.portion(day[s], s, S.plan.t, S.plan.snack);

/* ---------- Анкета ---------- */
const FRESH = { sex: "", age: 0, height: 0, weight: 0, goalWeight: 0, activity: 1.375, pace: .15, snack: true, days: 7, people: 1, variety: false, no: [] };
function onboarding() {
  const d = S.draft, prog = `<div class="prog">${[0, 1, 2, 3].map(i => `<i class="${i <= S.step ? "on" : ""}"></i>`).join("")}</div>`;
  const foot = (t, a = "next") => `<div class="foot ${S.step || S.profile ? "two" : ""}"><div class="err" id="err" role="alert"></div>${S.step || S.profile ? `<button class="btn alt" data-a="prev">Назад</button>` : ""}<button class="btn hot" data-a="${a}">${t}</button></div>`;
  if (S.step === 0) return `${prog}<h1>Соберу меню и список покупок под твой вес</h1><p class="dim" style="margin:10px 0 22px">Нужны пол и четыре числа, чтобы посчитать калории и БЖУ.</p>
    <div class="stack">${seg("sex", [["m", "Мужчина"], ["f", "Женщина"]], d.sex)}${num("age", "Возраст", "лет", d.age)}${num("height", "Рост", "см", d.height)}${num("weight", "Вес сейчас", "кг", d.weight)}${num("goalWeight", "Хочу весить", "кг", d.goalWeight)}</div>${foot("Дальше")}`;
  if (S.step === 1) {
    const g = C.goalOf(d);
    return `${prog}<h1>Сколько ты двигаешься?</h1><p class="dim" style="margin:10px 0 22px">Если сомневаешься, выбирай вариант поменьше.</p>
    <div class="stack">${C.ACTIVITY.map(([v, t, s]) => `<button class="opt ${v === d.activity ? "on" : ""}" data-a="set" data-k="activity" data-v="${v}"><span class="b">${t}</span><br><span class="sm dim">${s}</span></button>`).join("")}
    ${g === "keep" ? "" : `<h2 style="margin-top:14px">Темп ${g === "lose" ? "похудения" : "набора"}</h2>${seg("pace", C.PACE, d.pace)}`}</div>${foot("Дальше")}`;
  }
  if (S.step === 2) return `${prog}<h1>Как будем готовить?</h1><div class="stack" style="margin-top:22px">
    <h2>На сколько дней</h2>${seg("days", [3, 4, 5, 6, 7].map(x => [x, x]), d.days)}
    <h2 style="margin-top:8px">На сколько человек</h2>${seg("people", [1, 2, 3, 4].map(x => [x, x]), d.people)}
    <h2 style="margin-top:8px">Приёмы пищи</h2>${seg("snack", [["false", "3 раза"], ["true", "3 и перекус"]], d.snack)}
    <h2 style="margin-top:8px">Блюда</h2>${seg("variety", [["false", "Меньше готовки"], ["true", "Разнообразнее"]], d.variety)}
    <h2 style="margin-top:8px">Что не ешь?</h2><div class="wrap">${Object.entries(EXCLUDES).map(([k, [t]]) => `<button class="pill ${d.no.includes(k) ? "on" : ""}" data-a="no" data-v="${k}" aria-pressed="${d.no.includes(k)}">${t}</button>`).join("")}</div></div>${foot("Посчитать норму")}`;
  const t = C.targets(d), parts = [["p", "Белки", t.p, 4], ["f", "Жиры", t.f, 9], ["c", "Углеводы", t.c, 4]];
  return `${prog}<p class="b dim">Твоя норма</p><div class="big" style="margin:4px 0">${nf(t.k)}</div><p class="b">ккал в день</p>
    <div class="card" style="margin-top:20px"><div class="split" style="margin-top:0">${parts.map(([c, , g, q]) => `<i style="width:${g * q / t.k * 100}%;background:var(--${c})"></i>`).join("")}</div>
    <div class="mac">${parts.map(([c, n, g]) => `<div><span class="sm dim"><i class="dot" style="background:var(--${c})"></i>${n}</span><br><b>${g} г</b></div>`).join("")}</div></div>
    <div class="card stack" style="margin-top:12px"><p>${forecast(d, t)}</p><p class="sm dim">Ты тратишь около ${nf(t.burn)} ккал в день. Это оценка по формуле. При беременности, диабете или других болезнях сначала поговори с врачом.</p></div>${foot("Собрать меню", "finish")}`;
}
function forecast(p, t) {
  if (t.goal === "keep") return "Цель: держать текущий вес.";
  if (!t.weeks) return "При таких данных безопасно создать нужный дефицит едой не получится. Добавь движения.";
  return `С ${kg(p.weight)} до <b>${kg(p.goalWeight)} кг</b> примерно за <b>${t.weeks} ${plural(t.weeks, "неделю", "недели", "недель")}</b>, около ${kg(Math.abs(t.perWeek))} кг в неделю.`;
}

/* ---------- Экраны ---------- */
const dayIndex = () => C.dayDiff(S.plan.start, today());
function vToday() {
  const i = dayIndex(), P = S.plan;
  if (i < 0) return `<h1>Меню начнётся ${dateText(P.start, { weekday: "long", day: "numeric", month: "long" })}</h1><p class="dim" style="margin:12px 0 20px">Сейчас самое время купить продукты и приготовить.</p><button class="btn hot" data-a="tab" data-v="shop">Открыть список покупок</button>`;
  if (i >= P.menu.length) return `<h1>Меню закончилось</h1><p class="dim" style="margin:12px 0 20px">Обнови вес, и я соберу следующее под новую норму.</p><div class="stack"><button class="btn hot" data-a="rebuild">Собрать новое меню</button><button class="btn alt" data-a="weigh">Записать вес</button></div>`;
  const day = P.menu[i], key = today(), eaten = S.eaten[key] || [], sum = { p: 0, f: 0, c: 0, k: 0 };
  for (const s of eaten) if (day[s]) for (const n in sum) sum[n] += port(day, s).m[n];
  const total = C.dayTotal(day, P.t, P.snack), left = Math.max(0, total.k - sum.k);
  return `<div class="head"><div><p class="b dim">День ${i + 1} из ${P.menu.length}</p><h1>${cap(dateText(key, { weekday: "long", day: "numeric", month: "long" }))}</h1></div></div>
  <section class="day"><div class="big">${nf(left)}</div><p class="b">${left < 1 ? "Всё съедено на сегодня" : `ккал осталось из ${nf(total.k)}`}</p>
  <div class="tub"><div class="tub-in">${Object.keys(day).filter(s => eaten.includes(s)).map(s => `<div class="lay" style="width:${port(day, s).m.k / total.k * 100}%;background:${COLORS[s]}${s === "b" ? ";color:#10232B" : ""}">${s === "s" ? "" : C.SLOTS[s]}</div>`).join("")}</div></div>
  <div class="mac">${[["p", "Белки"], ["f", "Жиры"], ["c", "Углеводы"]].map(([c, n]) => `<div><span class="sm dim">${n}</span><br><b>${nf(sum[c])}</b><span class="sm dim"> / ${nf(total[c])} г</span><div class="bar"><i style="width:${Math.min(100, sum[c] / total[c] * 100)}%;background:var(--${c})"></i></div></div>`).join("")}</div></section>
  <div class="stack" style="margin-top:12px">${order(day).map(s => meal(day, s, i, eaten.includes(s))).join("")}</div>`;
}
const cap = s => s[0].toUpperCase() + s.slice(1);
const order = day => ["b", "l", "s", "d"].filter(s => day[s]);
function meal(day, s, i, done) {
  const { m, cooked } = port(day, s), right = done === undefined
    ? `<button class="icon" data-a="swap" data-s="${s}" data-i="${i}" aria-label="Заменить: ${RECIPES[day[s]].name}">${I.swap}</button>`
    : `<button class="tick ${done ? "on" : ""}" data-a="eat" data-s="${s}" aria-pressed="${done}" aria-label="Съедено: ${C.SLOTS[s]}">${I.check}</button>`;
  return `<article class="meal ${done ? "done" : ""}"><button class="open" data-a="dish" data-s="${s}" data-r="${day[s]}"><span>${boxArt(day[s])}</span><span><span class="t">${C.SLOTS[s]} · ${nf(m.k)} ккал</span><span class="n">${RECIPES[day[s]].name}</span>${macLine(m)}</span></button>${right}</article>`;
}
function vMenu() {
  const P = S.plan, i = Math.min(S.day, P.menu.length - 1), day = P.menu[i], m = C.dayTotal(day, P.t, P.snack);
  return `<div class="head"><h1>Меню</h1><button class="pill" data-a="rebuild">Собрать другое</button></div>
  <div class="days">${P.menu.map((_, d) => { const iso = C.addDays(P.start, d); return `<button data-a="day" data-v="${d}" class="${d === i ? "on" : ""}" aria-pressed="${d === i}">${dateText(iso, { weekday: "short" })}<b>${dateText(iso, { day: "numeric" })}</b></button>`; }).join("")}</div>
  <div class="card" style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:12px"><div><h2>${nf(m.k)} ккал</h2><span class="sm dim">норма ${nf(P.t.k)}</span></div><div style="text-align:right"><span class="b">Б ${nf(m.p)} · Ж ${nf(m.f)} · У ${nf(m.c)}</span><br><span class="sm dim">норма ${P.t.p} · ${P.t.f} · ${P.t.c}</span></div></div>
  <div class="stack">${order(day).map(s => meal(day, s, i)).join("")}</div>`;
}
function vShop() {
  const list = C.shopping(S.plan), all = list.flatMap(d => d.items), done = all.filter(x => S.bought.includes(x.k)).length, P = S.plan;
  return `<div class="head"><div><h1>Купить</h1><p class="dim">На ${P.menu.length} ${plural(P.menu.length, "день", "дня", "дней")}, ${P.people} ${plural(P.people, "человек", "человека", "человек")}</p></div><button class="pill" data-a="share">Отправить</button></div>
  <div class="card" style="margin-bottom:12px"><span class="b">${done === all.length ? "Всё в корзине" : `В корзине ${done} из ${all.length}`}</span><div class="bar" style="height:10px"><i style="width:${done / all.length * 100}%;background:var(--c)"></i></div></div>
  <div class="stack">${list.map(d => `<section class="card dept"><h2>${d.title}</h2>${d.items.map(item).join("")}</section>`).join("")}</div>
  <p class="sm dim" style="margin:14px 4px">Размер упаковки в магазине может отличаться, ориентируйся на вес рядом. Проверь дома соль, специи, соевый соус и лимон.</p>`;
}
function item(x) {
  const on = S.bought.includes(x.k), [n, bg] = PRODUCTS[x.k], sub = x.needText ? `, нужно ${x.needText}` : "";
  return `<button class="it ${on ? "on" : ""}" data-a="buy" data-v="${x.k}" aria-pressed="${on}"><span class="ck">${I.check}</span><span><span class="nm b">${n}</span><span class="bg">${bg}${sub}</span>${x.home ? `<span class="note">Может быть дома</span>` : ""}${x.later && !on ? `<span class="note">${C.weight(x.later)} заморозь до второй готовки</span>` : ""}</span><span class="q">${x.qty}</span></button>`;
}
function vCook() {
  const P = S.plan, all = C.batches(P), first = all.filter(b => b.fridge + b.freezer), second = all.filter(b => b.second);
  const boxes = first.reduce((n, b) => n + b.fridge + b.freezer, 0), lim = C.fridgeDays(P);
  const card = (b, two) => { const n = two ? b.second : b.fridge + b.freezer; return `<button class="bt" data-a="batch" data-v="${b.id}" data-two="${two ? 1 : ""}"><span>${boxArt(b.rid)}</span><span><span class="sm dim b">${C.SLOTS[b.slot]} · ${RECIPES[b.rid].min} мин у плиты</span><br><span class="b">${RECIPES[b.rid].name}</span><br>${two ? `<span class="tag">${n} ${plural(n, "порция", "порции", "порций")}</span>` : `${b.fridge ? `<span class="tag">${b.fridge} в холодильник</span>` : ""}${b.freezer ? `<span class="tag" style="color:var(--lid)">${b.freezer} в морозилку</span>` : ""}`}</span></button>`; };
  return `<h1>Готовка</h1><p class="dim" style="margin:6px 0 18px">Нажми на блюдо, чтобы увидеть вес продуктов на всю партию.</p>
  <div class="head" style="margin-bottom:10px"><h2>${second.length ? "Первая готовка" : "Готовим всё сразу"}</h2><span class="b dim">${boxes} ${plural(boxes, "контейнер", "контейнера", "контейнеров")}</span></div><div class="stack">${first.map(b => card(b)).join("")}</div>
  ${second.length ? `<div style="margin:28px 0 10px"><h2>Вторая готовка</h2><p class="dim">Вечером, ${dateText(C.addDays(P.start, lim - 1), { weekday: "long", day: "numeric", month: "long" })}. Эти блюда плохо переносят заморозку.</p></div><div class="stack">${second.map(b => card(b, 1)).join("")}</div>` : ""}`;
}
function vMe() {
  const p = S.profile, t = S.plan.t, now = C.targets(p), w = S.weights, changed = Math.abs(now.k - t.k) >= 30, start = w[0]?.[1] ?? p.weight, d = p.weight - start;
  return `<div class="head"><div><p class="b dim">Вес сейчас</p><div class="big">${kg(p.weight)}<span style="font-size:24px;letter-spacing:0"> кг</span></div></div><button class="btn hot" style="width:auto" data-a="weigh">Записать</button></div>
  <div class="stack"><section class="card"><p>${forecast(p, now)}</p>${w.length > 1 ? `<p class="sm dim">С начала: ${d > 0 ? "+" : d < 0 ? "−" : ""}${kg(Math.abs(d))} кг</p>` : ""}${chart(w, p.goalWeight)}</section>
  ${changed ? `<section class="card stack"><h2>Норма изменилась: ${nf(now.k)} ккал</h2><p class="dim">Меню собрано на ${nf(t.k)} ккал. Новое меню учтёт текущий вес.</p><button class="btn" data-a="rebuild">Собрать новое меню</button></section>` : ""}
  <section class="card"><h2 style="margin-bottom:6px">Норма на день</h2>${[["Калории", nf(now.k) + " ккал"], ["Белки", now.p + " г"], ["Жиры", now.f + " г"], ["Углеводы", now.c + " г"], ["Ты тратишь", "около " + nf(now.burn) + " ккал"]].map(([a, b]) => `<div class="row"><span class="dim">${a}</span><span class="b">${b}</span></div>`).join("")}</section>
  <button class="btn alt" style="background:var(--card)" data-a="edit">Изменить данные и настройки</button></div>`;
}
function chart(w, goal) {
  if (w.length < 2) return `<p class="sm dim" style="margin-top:8px">Записывай вес раз в неделю утром. Здесь появится график.</p>`;
  const v = w.map(x => x[1]).concat(goal), lo = Math.min(...v) - .5, hi = Math.max(...v) + .5, span = Math.max(1, C.dayDiff(w[0][0], w.at(-1)[0]));
  const X = d => 8 + C.dayDiff(w[0][0], d) / span * 284, Y = k => 12 + (hi - k) / (hi - lo) * 96;
  return `<svg class="chart" viewBox="0 0 340 122" role="img" aria-label="График веса"><path d="M8 ${Y(goal)}H292" stroke="var(--c)" stroke-width="2" stroke-dasharray="5 5"/><text x="298" y="${Y(goal) + 4}" font-size="12" font-weight="700" fill="var(--c)">${kg(goal)}</text>
  <polyline points="${w.map(([d, k]) => X(d) + "," + Y(k)).join(" ")}" fill="none" stroke="var(--hot)" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(w.at(-1)[0])}" cy="${Y(w.at(-1)[1])}" r="6" fill="var(--hot)"/></svg>`;
}

/* ---------- Шторки ---------- */
function sheet(html) {
  $("#sheet").innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"><button class="icon" data-a="close" aria-label="Закрыть">${I.x}</button></div>${html}</div>`;
  $("#sheet").hidden = false; document.body.style.overflow = "hidden"; if (has("6.1")) tg.BackButton.show();
}
function closeSheet() { $("#sheet").hidden = true; document.body.style.overflow = ""; if (has("6.1")) tg.BackButton.hide(); }
const rowsOf = (items, n = 1) => Object.entries(items).map(([k, g]) => `<div class="row"><span>${PRODUCTS[k][0]}</span><span class="b">${C.amount(k, g * n)}</span></div>`).join("");
const steps = rid => `<h2 style="margin:22px 0 12px">Как готовить</h2><ol class="steps">${RECIPES[rid].steps.map(s => `<li><span>${s}</span></li>`).join("")}</ol>`;
function dishSheet(s, rid) {
  const { items, m, cooked } = C.portion(rid, s, S.plan.t, S.plan.snack);
  sheet(`<div style="max-width:300px;margin:0 auto 16px">${boxArt(rid)}</div><p class="b dim">${C.SLOTS[s]}</p><h1>${RECIPES[rid].name}</h1>
  <p class="b" style="margin:10px 0 16px">${nf(m.k)} ккал · Б ${nf(m.p)} · Ж ${nf(m.f)} · У ${nf(m.c)}</p>
  <div class="card"><h2>На одну порцию</h2><p class="sm dim" style="margin-bottom:6px">Вес сырых продуктов. Готового выйдет примерно ${cooked} г.</p>${rowsOf(items)}</div>${steps(rid)}`);
}
function batchSheet(id, two) {
  const b = C.batches(S.plan).find(x => x.id === id), n = two ? b.second : b.fridge + b.freezer;
  sheet(`<p class="b dim">${C.SLOTS[b.slot]}, ${n} ${plural(n, "порция", "порции", "порций")}</p><h1 style="margin-bottom:16px">${RECIPES[b.rid].name}</h1>
  <div class="card"><h2 style="margin-bottom:6px">Взвесь на всю партию</h2>${rowsOf(b.items, n)}</div>
  <div class="card" style="margin-top:12px"><h2>Разложи поровну</h2><p style="margin-top:4px">${n} ${plural(n, "контейнер", "контейнера", "контейнеров")}, примерно по <b>${b.cooked} г</b>. ${two ? "Все в холодильник." : [b.fridge && `${b.fridge} в холодильник`, b.freezer && `${b.freezer} в морозилку`].filter(Boolean).join(", ") + "."}</p></div>${steps(b.rid)}`);
}
function swapSheet(s, i) {
  const P = S.plan, cur = P.menu[i][s], rest = C.dayTotal(P.menu[i], P.t, P.snack), cm = C.portion(cur, s, P.t, P.snack).m;
  const opts = C.allowed(S.profile, s).filter(r => r !== cur).map(r => { const m = C.portion(r, s, P.t, P.snack).m, tot = {}; for (const n in rest) tot[n] = rest[n] - cm[n] + m[n]; return { r, m, d: C.deviation(tot, P.t) }; }).sort((a, b) => a.d - b.d);
  const same = P.menu.filter(d => d[s] === cur).length;
  sheet(`<h1>Заменить блюдо</h1><p class="dim" style="margin:6px 0 14px">Сверху те, что лучше подходят под твои БЖУ на этот день.</p>
  ${same > 1 ? `<div class="seg" style="background:var(--card);margin-bottom:12px"><button data-a="one" data-v="" data-s="${s}" data-i="${i}" class="${S.one ? "" : "on"}">Во все ${same} ${plural(same, "день", "дня", "дней")}</button><button data-a="one" data-v="1" data-s="${s}" data-i="${i}" class="${S.one ? "on" : ""}">Только в этот</button></div>` : ""}
  <div class="stack">${opts.map(({ r, m }) => `<button class="bt" data-a="pick" data-r="${r}" data-s="${s}" data-i="${i}"><span>${boxArt(r)}</span><span><span class="b">${RECIPES[r].name}</span><br><span class="sm b dim">${nf(m.k)} ккал</span><br>${macLine(m)}</span></button>`).join("")}</div>`);
}

/* ---------- Действия ---------- */
function render(keep) {
  const y = scrollY, on = S.draft ? "" : S.tab, app = $("#app");
  app.innerHTML = S.draft ? onboarding() : { today: vToday, menu: vMenu, shop: vShop, cook: vCook, me: vMe }[S.tab]();
  $("#tabs").hidden = !!S.draft;
  $("#tabs").innerHTML = [["today", "Сегодня"], ["menu", "Меню"], ["shop", "Купить"], ["cook", "Готовка"], ["me", "Я"]].map(([k, t]) => `<button data-a="tab" data-v="${k}" class="${on === k ? "on" : ""}" ${on === k ? 'aria-current="page"' : ""}>${I[k]}${t}</button>`).join("");
  if (!keep) { app.style.animation = "none"; app.offsetWidth; app.style.animation = ""; }
  scrollTo(0, keep ? y : 0);
}
function build(start) {
  S.plan = C.buildPlan(S.profile, C.targets(S.profile), start); S.bought = []; S.eaten = {}; S.day = 0; save("plan", "bought", "eaten");
}
function rebuildSheet() {
  sheet(`<h1>Новое меню</h1><p class="dim" style="margin:8px 0 18px">Отметки в покупках и съеденном обнулятся.${S.bought.length ? " Уже купленные продукты могут не подойти." : ""}</p><div class="stack"><button class="btn hot" data-a="start" data-v="0">Начать сегодня</button><button class="btn alt" style="background:var(--card)" data-a="start" data-v="1">Начать завтра</button></div>`);
}
function stepError() {
  const d = S.draft;
  if (S.step === 0) return !d.sex ? "Выбери пол: он нужен для формулы." : C.profileError(d);
  if (S.step === 2 && !C.canPlan(d)) return "С такими ограничениями блюд не хватает. Убери одно из них.";
  return "";
}
const read = v => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const act = {
  tab: e => { S.tab = e.v; if (e.v === "menu") S.day = Math.min(Math.max(0, dayIndex()), S.plan.menu.length - 1); render(); },
  day: e => { S.day = +e.v; render(true); },
  set: e => { S.draft[e.k] = e.v === "true" ? true : e.v === "false" ? false : isNaN(e.v) ? e.v : +e.v; render(true); },
  no: e => { const a = S.draft.no; a.includes(e.v) ? a.splice(a.indexOf(e.v), 1) : a.push(e.v); render(true); },
  next: () => { const er = stepError(); if (er) { $("#err").textContent = er; return; } S.step++; render(); },
  prev: () => { if (S.step) S.step--; else S.draft = null; render(); },
  finish: () => {
    const old = S.profile?.weight; S.profile = S.draft; S.draft = null;
    if (old !== S.profile.weight) logWeight(S.profile.weight);
    save("profile"); build(today()); S.tab = "menu"; buzz("ok"); render();
  },
  edit: () => { S.draft = structuredClone(S.profile); S.step = 0; render(); },
  eat: e => { const k = today(), a = S.eaten[k] ||= []; a.includes(e.s) ? a.splice(a.indexOf(e.s), 1) : a.push(e.s); save("eaten"); render(true); },
  buy: e => { const a = S.bought; a.includes(e.v) ? a.splice(a.indexOf(e.v), 1) : a.push(e.v); save("bought"); render(true); },
  dish: e => dishSheet(e.s, e.r), batch: e => batchSheet(e.v, e.two), swap: e => { S.one = false; swapSheet(e.s, +e.i); },
  one: e => { S.one = !!e.v; swapSheet(e.s, +e.i); },
  pick: e => {
    const cur = S.plan.menu[e.i][e.s];
    S.plan.menu.forEach((d, i) => { if (S.one ? i === +e.i : d[e.s] === cur) d[e.s] = e.r; });
    S.bought = []; save("plan", "bought"); closeSheet(); render(true); buzz("ok"); toast("Готово, список покупок пересчитан");
  },
  rebuild: rebuildSheet, start: e => { build(C.addDays(today(), +e.v)); closeSheet(); S.tab = "menu"; render(); buzz("ok"); },
  close: closeSheet,
  weigh: () => { sheet(`<h1 style="margin-bottom:18px">Вес сегодня</h1>${num("w", "Вес", "кг", S.profile.weight)}<div class="err" id="err" role="alert" style="margin:8px 0"></div><button class="btn hot" data-a="saveWeight">Записать</button>`); const i = $(".sheet input"); i.focus(); i.select(); },
  saveWeight: () => {
    const v = read($(".sheet input").value); if (!(v >= 35 && v <= 250)) { $("#err").textContent = "Введи вес от 35 до 250 кг."; return; }
    S.profile.weight = Math.round(v * 10) / 10; logWeight(S.profile.weight); save("profile"); closeSheet(); render(true); buzz("ok"); toast("Вес записан");
  },
  share: async () => {
    const text = "Купить:\n" + C.shopping(S.plan).map(d => `\n${d.title}\n` + d.items.filter(x => !S.bought.includes(x.k)).map(x => `• ${PRODUCTS[x.k][0]} (${PRODUCTS[x.k][1]}): ${x.qty}`).join("\n")).filter(x => x.includes("•")).join("\n");
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); toast("Список скопирован"); }
    catch { sheet(`<h1 style="margin-bottom:12px">Скопируй список</h1><pre class="card" style="white-space:pre-wrap;font:inherit;user-select:all">${esc(text)}</pre>`); }
  },
};
function logWeight(v) { const d = today(); S.weights = S.weights.filter(x => x[0] !== d).concat([[d, v]]).slice(-120); save("weights"); }

document.addEventListener("click", e => {
  if (e.target.id === "sheet") return closeSheet();
  const b = e.target.closest("[data-a]"); if (!b) return;
  if (!["tab", "close"].includes(b.dataset.a)) buzz(); act[b.dataset.a](b.dataset);
});
document.addEventListener("input", e => { const k = e.target.dataset.k; if (k && k !== "w" && S.draft) { S.draft[k] = read(e.target.value); $("#err").textContent = ""; } });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

function theme() {
  const dark = inTg ? tg.colorScheme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const bg = dark ? "#0D171B" : "#E6EDEF"; if (has("6.1")) { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } if (has("7.10")) tg.setBottomBarColor(dark ? "#16242A" : "#FFFFFF");
}
theme(); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);
if (inTg) { tg.ready(); tg.expand(); tg.onEvent("themeChanged", theme); if (has("7.7")) tg.disableVerticalSwipes(); if (has("6.1")) tg.BackButton.onClick(closeSheet); }
await load();
if (!S.profile) S.draft = structuredClone(FRESH); else {
  S.profile.no = S.profile.no.filter(x => EXCLUDES[x]);
  if (!S.plan && C.canPlan(S.profile)) { build(today()); toast("Блюда обновились, меню собрано заново"); }
  else if (!S.plan) { S.draft = structuredClone(S.profile); S.step = 2; }
}
render();
