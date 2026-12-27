// Рисует контейнер с едой сверху: площадь каждого продукта зависит от его веса в порции.
import { PRODUCTS, RECIPES } from "./data.js?v=7";
const cache = new Map();
// Блюда, где продукты смешаны в тесто: рисуем готовый вид, а не ингредиенты
const LOOK = {
  oatPancakes: { oats: ["balls", "#EDBE72", "#B97B34"], egg: null, cottage: null },
  chickenSchnitzel: { chicken: ["balls", "#D9A05A", "#A4692F"], egg: null, oats: null },
  muffins: { egg: ["balls", "#F6CF5A", "#D39A2C"], kashkaval: null },
};
const W = 200, H = 140;
export function boxArt(rid, items = RECIPES[rid].items) {
  if (cache.has(rid)) return cache.get(rid);
  let seed = [...rid].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const n = v => v.toFixed(1), R = (a, b) => a + rnd() * (b - a);
  let list = Object.entries(items).map(([k, g]) => [k, g, LOOK[rid] && k in LOOK[rid] ? LOOK[rid][k] : PRODUCTS[k][8]]).filter(x => x[2]).map(([k, g, t]) => ({ t, a: Math.max(g * PRODUCTS[k][7], 22) }))
    .sort((a, b) => b.a - a.a).slice(0, 5);
  const regions = [];
  const split = (arr, x, y, w, h) => {
    if (arr.length === 1) return regions.push({ ...arr[0], x, y, w, h });
    const tot = arr.reduce((s, r) => s + r.a, 0); let acc = arr[0].a, i = 1;
    while (i < arr.length - 1 && acc + arr[i].a < tot * .58) acc += arr[i++].a;
    const q = Math.min(.7, Math.max(.3, acc / tot));
    if (w > h * .95) { split(arr.slice(0, i), x, y, w * q, h); split(arr.slice(i), x + w * q, y, w * (1 - q), h); }
    else { split(arr.slice(0, i), x, y, w, h * q); split(arr.slice(i), x, y + h * q, w, h * (1 - q)); }
  };
  split(list, 12, 12, W - 24, H - 24);
  // Соусы и крупы лежат ниже кусочков
  const low = ["sauce", "grain", "pasta"]; regions.sort((a, b) => low.includes(b.t[0]) - low.includes(a.t[0]));
  let base = "", top = "";
  for (const r of regions) {
    const [type, c1, c2] = r.t, area = r.w * r.h, b = 5;
    base += `<path d="M${n(r.x - b)} ${n(r.y - b)}q${n(r.w / 2)} ${n(R(-7, 7))} ${n(r.w + 2 * b)} 0q${n(R(-7, 7))} ${n(r.h / 2)} 0 ${n(r.h + 2 * b)}q${n(-r.w / 2)} ${n(R(-7, 7))} ${n(-r.w - 2 * b)} 0z" fill="${["slices", "eggs"].includes(type) ? c2 : c1}"/>`;
    const put = (per, f) => {
      const cols = Math.max(1, Math.round(Math.sqrt(area / per) * Math.sqrt(r.w / r.h))), rows = Math.max(1, Math.round(area / per / cols));
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) top += f(r.x + (j + .5 + R(-.22, .22)) * r.w / cols, r.y + (i + .5 + R(-.22, .22)) * r.h / rows, i + j);
    };
    const rot = (x, y, a) => `transform="rotate(${n(a)} ${n(x)} ${n(y)})"`;
    if (type === "grain") put(58, (x, y) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="3.6" ry="1.7" fill="${rnd() < .5 ? c2 : "#fff"}" opacity="${rnd() < .5 ? .85 : .35}" ${rot(x, y, R(0, 180))}/>`);
    if (type === "slices") put(620, (x, y) => `<g ${rot(x, y, -24 + R(-6, 6))}><rect x="${n(x - 21)}" y="${n(y - 11)}" width="42" height="21" rx="9" fill="${c1}" stroke="${c2}" stroke-width="1.6"/><path d="M${n(x - 9)} ${n(y - 8)}l-3 15M${n(x + 2)} ${n(y - 8)}l-3 15M${n(x + 13)} ${n(y - 8)}l-3 15" stroke="${c2}" stroke-width="2.2" stroke-linecap="round" opacity=".65"/></g>`);
    if (type === "florets") put(480, (x, y) => `<path d="M${n(x)} ${n(y)}l${n(R(-3, 3))} 12" stroke="#A9CF7C" stroke-width="6" stroke-linecap="round"/>` + [[-7, 0], [6, -1], [0, -7], [0, 2]].map(([a, d], i) => `<circle cx="${n(x + a)}" cy="${n(y + d)}" r="${n(R(6, 8))}" fill="${i % 2 ? c1 : c2}"/>`).join("") + `<circle cx="${n(x - 2)}" cy="${n(y - 5)}" r="2.4" fill="#8CCB6B"/>`);
    if (type === "cubes") put(230, (x, y) => `<rect x="${n(x - 7)}" y="${n(y - 7)}" width="14" height="14" rx="3.5" fill="${c1}" stroke="${c2}" stroke-width="1.8" ${rot(x, y, R(0, 90))}/>`);
    if (type === "balls") put(560, (x, y) => `<circle cx="${n(x)}" cy="${n(y)}" r="12" fill="${c1}" stroke="${c2}" stroke-width="2"/><circle cx="${n(x - 4)}" cy="${n(y - 4)}" r="3" fill="#fff" opacity=".28"/>`);
    if (type === "crumbs") put(120, (x, y) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(R(3.5, 6))}" fill="${rnd() < .5 ? c1 : c2}"/>`);
    if (type === "rounds") put(330, (x, y) => `<circle cx="${n(x)}" cy="${n(y)}" r="10.5" fill="${c1}" stroke="${c2}" stroke-width="2.4"/><circle cx="${n(x)}" cy="${n(y)}" r="4" fill="none" stroke="${c2}" stroke-width="1.4" opacity=".6"/>`);
    if (type === "strips") put(170, (x, y) => `<rect x="${n(x - 13)}" y="${n(y - 3.2)}" width="26" height="6.4" rx="3.2" fill="${rnd() < .6 ? c1 : c2}" ${rot(x, y, R(-40, 40))}/>`);
    if (type === "pasta") put(150, (x, y) => `<path d="M${n(x - 11)} ${n(y)}q6 ${n(R(-10, 10))} 11 0t11 0" fill="none" stroke="${rnd() < .5 ? c2 : "#FFE9AE"}" stroke-width="4" stroke-linecap="round" ${rot(x, y, R(0, 180))}/>`);
    if (type === "beans") put(150, (x, y) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="7" ry="4.4" fill="${c2}" ${rot(x, y, R(0, 180))}/><ellipse cx="${n(x - 1)}" cy="${n(y - 1)}" rx="3" ry="1.2" fill="#fff" opacity=".3"/>`);
    if (type === "dots") put(140, (x, y) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(R(5, 6.6))}" fill="${rnd() < .5 ? c1 : c2}"/><circle cx="${n(x - 2)}" cy="${n(y - 2)}" r="1.5" fill="#fff" opacity=".5"/>`);
    if (type === "leaves") put(230, (x, y) => `<path d="M${n(x - 11)} ${n(y)}q11 -13 22 0q-11 13 -22 0z" fill="${rnd() < .5 ? c1 : c2}" ${rot(x, y, R(0, 180))}/>`);
    if (type === "eggs") put(900, (x, y) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="16" ry="13" fill="${c1}" ${rot(x, y, R(0, 90))}/><circle cx="${n(x)}" cy="${n(y)}" r="6.8" fill="${c2}"/><circle cx="${n(x - 2)}" cy="${n(y - 2)}" r="1.8" fill="#fff" opacity=".6"/>`);
    if (type === "wrap") put(1700, (x, y) => `<g ${rot(x, y, -14)}><rect x="${n(x - 34)}" y="${n(y - 14)}" width="68" height="28" rx="13" fill="${c1}" stroke="${c2}" stroke-width="2"/><path d="M${n(x - 18)} ${n(y - 7)}h9M${n(x + 2)} ${n(y + 5)}h12M${n(x + 12)} ${n(y - 6)}h7" stroke="${c2}" stroke-width="4" stroke-linecap="round" opacity=".7"/></g>`);
    if (type === "sauce") put(700, (x, y) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(R(9, 16))}" ry="${n(R(4, 8))}" fill="${c2}" opacity=".55" ${rot(x, y, R(-30, 30))}/>`);
  }
  const svg = `<svg class="box" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><clipPath id="c-${rid}"><rect x="11" y="11" width="178" height="118" rx="24"/></clipPath></defs>
<rect x="2" y="2" width="196" height="136" rx="32" class="glass"/><g clip-path="url(#c-${rid})">${base}${top}</g>
<rect x="11" y="11" width="178" height="118" rx="24" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3"/><path d="M26 22q4 -5 14 -5h52" stroke="#fff" stroke-opacity=".75" stroke-width="4" stroke-linecap="round" fill="none"/></svg>`;
  cache.set(rid, svg); return svg;
}
