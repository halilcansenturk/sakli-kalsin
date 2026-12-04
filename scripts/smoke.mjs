// Yayın öncesi/sonrası duman testi (Faz 7). YALNIZ OKUR: kutu oluşturmaz, form göndermez, e-posta tetiklemez.
// Kullanım:
//   npm run smoke                                  → http://localhost:3000
//   npm run smoke -- https://preview-adresi.vercel.app
// Kontroller: sağlık ucu, güvenlik başlıkları, robots/sitemap, paylaşım kartı, yetkisiz erişim reddi, önbellek başlıkları.
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base);
const results = [];

async function check(name, fn) {
  try {
    const note = await fn();
    results.push({ ok: true, name, note: note ?? "" });
  } catch (e) {
    results.push({ ok: false, name, note: e.message });
  }
}
// Site temiz adres kullanır: /tr/x → /x yönlendirilir; dil çerez ya da Accept-Language ile seçilir.
const get = (path, init = {}) => fetch(base + path, { redirect: "manual", ...init, headers: { "accept-language": "tr", ...init.headers } });
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

await check("sağlık ucu", async () => {
  const r = await get("/api/health");
  const body = await r.json();
  expect(r.status === 200, `HTTP ${r.status} (${body.status})`);
  expect(r.headers.get("cache-control")?.includes("no-store"), "önbellek başlığı no-store değil");
  return `${body.status} · ${Object.entries(body.checks).map(([k, v]) => `${k}=${v}`).join(" ")}`;
});

await check("ana sayfa ve güvenlik başlıkları", async () => {
  const r = await get("/");
  expect(r.status === 200, `HTTP ${r.status}`);
  const h = r.headers;
  for (const name of ["content-security-policy", "x-content-type-options", "referrer-policy", "x-frame-options", "permissions-policy"])
    expect(h.get(name), `${name} eksik`);
  expect(h.get("content-security-policy").includes("frame-ancestors 'none'"), "CSP frame-ancestors yok");
  if (!isLocal) expect(h.get("strict-transport-security"), "HSTS eksik");
});

await check("İngilizce sayfa", async () => {
  const r = await get("/create", { headers: { "accept-language": "en" } });
  expect(r.status === 200, `HTTP ${r.status}`);
  expect((await r.text()).includes('lang="en"'), "lang=en değil");
});

await check("yasal sayfalar", async () => {
  for (const [p, lang] of [["/privacy", "tr"], ["/terms", "tr"], ["/community-guidelines", "tr"], ["/contact", "tr"], ["/privacy", "en"]]) {
    const r = await get(p, { headers: { "accept-language": lang } });
    expect(r.status === 200, `${p} (${lang}) → HTTP ${r.status}`);
  }
});

await check("robots.txt ve sitemap", async () => {
  const robots = await (await get("/robots.txt")).text();
  for (const d of ["/api/", "/box/", "/admin"]) expect(robots.includes(`Disallow: ${d}`), `robots ${d} engellemiyor`);
  const r = await get("/sitemap.xml");
  expect(r.status === 200, `sitemap HTTP ${r.status}`);
  const xml = await r.text();
  expect(!/\/(box|access|edit|admin)\//.test(xml), "sitemap özel yol içeriyor");
});

await check("paylaşım kartı (OG görseli)", async () => {
  const r = await get("/tr/opengraph-image");
  expect(r.status === 200, `HTTP ${r.status}`);
  expect(r.headers.get("content-type")?.startsWith("image/png"), `tür ${r.headers.get("content-type")}`);
});

await check("yetkisiz sahip API'si reddedilir", async () => {
  const r = await get("/api/owner/box");
  expect([400, 401, 404].includes(r.status), `HTTP ${r.status}`);
});

await check("var olmayan kutu sızdırmaz", async () => {
  const r = await get("/box/olmayan-kutu-kontrol", { redirect: "follow" });
  expect([200, 404].includes(r.status), `HTTP ${r.status}`);
  expect((r.headers.get("cache-control") ?? "").match(/no-store|private/), "kutu sayfası paylaşılan önbelleğe açık");
});

await check("zamanlayıcı ucu sırsız kapalı", async () => {
  const r = await get("/api/cron/reminders");
  expect([401, 404].includes(r.status), `HTTP ${r.status}`);
});

await check("yönetim sayfası girişe yönlendirir", async () => {
  const r = await get("/admin", { redirect: "follow" });
  expect(r.status === 200, `HTTP ${r.status}`);
  expect(r.headers.get("x-robots-tag")?.includes("noindex") || (await r.text()).includes("noindex"), "noindex yok");
});

const failed = results.filter((r) => !r.ok);
console.log(`Duman testi — ${base}`);
for (const r of results) console.log(`  ${r.ok ? "✔" : "✘"} ${r.name}${r.note ? ` — ${r.note}` : ""}`);
console.log(`\n${results.length - failed.length}/${results.length} geçti.`);
process.exit(failed.length ? 1 : 0);
