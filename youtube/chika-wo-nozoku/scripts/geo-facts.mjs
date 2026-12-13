/**
 * 「日本の真裏はどこか」を、地図データ（Natural Earth）から自分で計算して確かめる。
 * 使い方: node scripts/geo-facts.mjs
 */
import { createRequire } from "node:module";
import { feature } from "topojson-client";
const require = createRequire(import.meta.url);
const land10 = require("world-atlas/land-10m.json");
const countries10 = require("world-atlas/countries-10m.json");
const land110 = require("world-atlas/land-110m.json");

const polysOf = (geo) => {
  const out = [];
  const add = (coords) => {
    const ring = coords[0];
    let x0 = 999, x1 = -999, y0 = 999, y1 = -999;
    for (const [x, y] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    out.push({ rings: coords, x0, x1, y0, y1 });
  };
  const g = geo.type === "FeatureCollection" ? geo.features.map((f) => f.geometry) : [geo.geometry ?? geo];
  for (const geom of g) {
    if (!geom) continue;
    if (geom.type === "Polygon") add(geom.coordinates);
    else if (geom.type === "MultiPolygon") geom.coordinates.forEach(add);
  }
  return out;
};
const inRing = (ring, x, y) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const contains = (polys, x, y) => {
  for (const p of polys) {
    if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) continue;
    if (inRing(p.rings[0], x, y) && !p.rings.slice(1).some((h) => inRing(h, x, y))) return true;
  }
  return false;
};
const anti = ([lon, lat]) => [lon > 0 ? lon - 180 : lon + 180, -lat];
const R = 6371;
const rad = Math.PI / 180;
const dist = (a, b) => {
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const LAND10 = polysOf(feature(land10, land10.objects.land));
const countries = feature(countries10, countries10.objects.countries).features;
const byName = (n) => countries.find((c) => c.properties.name === n);
const CP = countries.map((c) => ({ name: c.properties.name, polys: polysOf(c) }));
const countryAt = (x, y) => CP.filter((c) => contains(c.polys, x, y)).map((c) => c.name).join(",") || "陸";

// 1) 東京の真裏
const tokyo = [139.767, 35.681];
const a = anti(tokyo);
console.log("東京", tokyo, "→ 真裏", a.map((v) => v.toFixed(3)), "陸か:", contains(LAND10, a[0], a[1]));
let best = { d: 1e9 };
for (const c of CP) {
  for (const p of c.polys) {
    if (p.x1 < -80 || p.x0 > 0 || p.y0 > 10) continue;
    for (const ring of p.rings) for (const pt of ring) {
      const d = dist(a, pt);
      if (d < best.d) best = { d, name: c.name, pt };
    }
  }
}
console.log("いちばん近い陸:", best.name, best.pt.map((v) => v.toFixed(2)), Math.round(best.d), "km");
for (const n of ["Brazil", "Uruguay", "Argentina"]) {
  let m = 1e9, at = null;
  for (const p of polysOf(byName(n))) for (const ring of p.rings) for (const pt of ring) { const d = dist(a, pt); if (d < m) { m = d; at = pt; } }
  console.log(`  ${n} まで ${Math.round(m)} km`, at.map((v) => v.toFixed(2)));
}

// 2) 日本の島ごとに、真裏が陸に当たるか
const japan = polysOf(byName("Japan"));
console.log("日本の多角形の数:", japan.length);
const hits = [];
for (const p of japan) {
  const ring = p.rings[0];
  let n = 0, hit = 0; const where = new Set();
  // 多角形の中の点を格子でためす
  const step = Math.max(0.01, Math.min(0.1, (p.x1 - p.x0) / 12));
  for (let x = p.x0; x <= p.x1; x += step) for (let y = p.y0; y <= p.y1; y += step) {
    if (!inRing(ring, x, y)) continue;
    n++;
    const [ax, ay] = anti([x, y]);
    if (contains(LAND10, ax, ay)) {
      hit++;
      where.add(countryAt(ax, ay));
    }
  }
  if (hit > 0) hits.push({ lon: ((p.x0 + p.x1) / 2).toFixed(2), lat: ((p.y0 + p.y1) / 2).toFixed(2), cells: n, hit, where: [...where].join(",") });
}
console.table(hits);
console.log("真裏が陸に当たる島:", hits.length, "/", japan.length);
// 主な地点
const places = { 札幌: [141.35, 43.06], 大阪: [135.50, 34.69], 福岡: [130.40, 33.59], 鹿児島: [130.56, 31.60], 屋久島: [130.5, 30.33], 奄美大島: [129.49, 28.38], 徳之島: [128.93, 27.77], 沖永良部島: [128.6, 27.37], 与論島: [128.42, 27.04], 那覇: [127.68, 26.21], 宮古島: [125.28, 24.80], 石垣島: [124.16, 24.34], 与那国島: [123.0, 24.46], 対馬: [129.3, 34.4], 五島: [128.84, 32.7], 小笠原父島: [142.19, 27.09] };
for (const [k, v] of Object.entries(places)) {
  const [ax, ay] = anti(v);
  let c = "海";
  if (contains(LAND10, ax, ay)) c = countryAt(ax, ay);
  console.log(k, "→", ax.toFixed(2), ay.toFixed(2), c);
}

// 3) 陸のうち、真裏も陸である割合（球面に一様な点でためす）
const LAND50 = polysOf(feature(land110, land110.objects.land));
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
let N = 300000, nLand = 0, nBoth = 0;
for (let i = 0; i < N; i++) {
  const lon = rnd() * 360 - 180, lat = Math.asin(rnd() * 2 - 1) / rad;
  if (contains(LAND50, lon, lat)) { nLand++; const [ax, ay] = anti([lon, lat]); if (contains(LAND50, ax, ay)) nBoth++; }
}
console.log(`陸の割合 ${(100 * nLand / N).toFixed(1)}%  /  陸のうち真裏も陸 ${(100 * nBoth / nLand).toFixed(1)}%  /  地球全体のうち両方陸 ${(100 * nBoth / N).toFixed(1)}%`);
