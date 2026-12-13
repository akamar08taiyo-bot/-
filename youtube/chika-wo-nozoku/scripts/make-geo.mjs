/**
 * 地図データ（Natural Earth、パブリックドメイン。npm の world-atlas）から、動画で使うぶんだけを取り出して
 * 軽い形（文字列）にまとめる。出力: src/mogu/geo.json
 *   land    … 世界の陸地（50m）
 *   borders … 南米南部の国境（50m）
 *   japan   … 日本の島々（10m。真裏に写すために細かい島まで）
 * 形式: 多角形は ";"、その中の輪（外周と穴）は "|"、点は「経度,緯度」の差分を 36 進数で "," 区切り。
 * 使い方: node scripts/make-geo.mjs
 */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { feature } from "topojson-client";
const require = createRequire(import.meta.url);

const polygons = (geom) => (geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : []);

function encode(polys, scale, minPts = 4) {
  const out = [];
  for (const poly of polys) {
    const rings = [];
    for (const ring of poly) {
      const pts = [];
      let px = null, py = null;
      for (const [lon, lat] of ring) {
        const x = Math.round(lon * scale), y = Math.round(lat * scale);
        if (x === px && y === py) continue;
        pts.push([x, y]);
        px = x; py = y;
      }
      if (pts.length < minPts) continue;
      let s = "", ax = 0, ay = 0;
      for (const [x, y] of pts) {
        s += (s ? "," : "") + (x - ax).toString(36) + "," + (y - ay).toString(36);
        ax = x; ay = y;
      }
      rings.push(s);
    }
    if (rings.length) out.push(rings.join("|"));
  }
  return out.join(";");
}

const land50 = require("world-atlas/land-50m.json");
const c50 = require("world-atlas/countries-50m.json");
const c10 = require("world-atlas/countries-10m.json");

const land = polygons(feature(land50, land50.objects.land).features?.[0]?.geometry ?? feature(land50, land50.objects.land).geometry);
const countries50 = feature(c50, c50.objects.countries).features;
const names = ["Brazil", "Uruguay", "Argentina", "Paraguay", "Chile", "Bolivia", "Peru"];
const borders = names.flatMap((n) => polygons(countries50.find((c) => c.properties.name === n).geometry));
const japan = polygons(feature(c10, c10.objects.countries).features.find((c) => c.properties.name === "Japan").geometry).map((p) => [p[0]]);

const doc = {
  note: "Natural Earth (public domain) via world-atlas. scripts/make-geo.mjs で生成",
  landScale: 50,
  land: encode(land, 50),
  bordersScale: 100,
  borders: encode(borders, 100),
  japanScale: 200,
  japan: encode(japan, 200, 3),
};
writeFileSync("src/mogu/geo.json", JSON.stringify(doc) + "\n");
console.log("land", doc.land.length, "borders", doc.borders.length, "japan", doc.japan.length, "polys:", land.length, borders.length, japan.length);
