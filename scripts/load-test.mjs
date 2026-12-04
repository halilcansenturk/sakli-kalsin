// HTTP yük testi (Faz 7) — yalnız OKUMA uçları: sayfa, istatistik, sağlık, herkese açık kutu sayfası.
// Veri yazmaz, e-posta tetiklemez. Uzak adres için açık onay bayrağı ister (barındırma kotası/ücret tüketir).
// Kullanım:
//   npm run load-test -- --url http://localhost:3000 --seconds 20 --concurrency 20
//   npm run load-test -- --url https://preview.example --slug <public-slug> --confirm-remote
const args = process.argv.slice(2);
const arg = (f, d) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : d;
};
const base = arg("--url", "http://localhost:3000").replace(/\/$/, "");
const seconds = Number(arg("--seconds", 20));
const concurrency = Number(arg("--concurrency", 20));
const slug = arg("--slug", null);
const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base);
if (!isLocal && !args.includes("--confirm-remote")) {
  console.error("Uzak adrese yük testi için --confirm-remote gerekir (ürün sahibinin onayıyla; production'a değil, preview'a).");
  process.exit(2);
}
if (!(seconds > 0 && seconds <= 300 && concurrency > 0 && concurrency <= 200)) {
  console.error("--seconds 1–300, --concurrency 1–200 olmalı.");
  process.exit(2);
}

// Site temiz adres kullanır (/tr/x → /x yönlendirilir). Açılış gecesi karışımı: çoğunluk kutu/ana sayfa, istatistik yoklaması, sağlık.
const paths = [
  ["/", 3],
  ["/api/stats", 3],
  ["/api/health", 1],
  ["/create", 1],
  ...(slug ? [[`/h/${slug}`, 4]] : []),
];
const bag = paths.flatMap(([p, w]) => Array(w).fill(p));

const lat = [];
const codes = {};
let errors = 0;
const end = Date.now() + seconds * 1000;
async function worker() {
  while (Date.now() < end) {
    const p = bag[Math.floor(Math.random() * bag.length)];
    const t = performance.now();
    try {
      const r = await fetch(base + p, { redirect: "manual", headers: { "accept-language": "tr" } });
      await r.arrayBuffer();
      codes[r.status] = (codes[r.status] ?? 0) + 1;
      lat.push(performance.now() - t);
    } catch {
      errors++;
    }
  }
}
console.log(`Yük testi — ${base}, ${concurrency} eşzamanlı, ${seconds} sn`);
await Promise.all(Array.from({ length: concurrency }, worker));
lat.sort((a, b) => a - b);
const q = (p) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(p * lat.length))].toFixed(0) : "-");
const bad = Object.entries(codes).filter(([c]) => Number(c) >= 500).reduce((s, [, n]) => s + n, 0);
console.log(`  istek: ${lat.length} (${(lat.length / seconds).toFixed(1)}/sn), ağ hatası: ${errors}`);
console.log(`  durum kodları: ${JSON.stringify(codes)}`);
console.log(`  gecikme ms — p50 ${q(0.5)} · p95 ${q(0.95)} · p99 ${q(0.99)} · en çok ${lat.length ? lat.at(-1).toFixed(0) : "-"}`);
process.exit(bad + errors > 0 ? 1 : 0);
