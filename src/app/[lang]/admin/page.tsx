import { Suspense } from "react";
import { withAdmin } from "@/components/admin/AdminShell";
import { RetryEmailsCard, SettingsCard } from "@/components/admin/AdminClient";
import { aCard } from "@/components/admin/ui";
import { getDashboard } from "@/lib/server/admin/ops";
import { hasRole } from "@/lib/server/admin/auth";

const fmt = new Intl.NumberFormat("tr-TR");
const dt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-night/50 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl tabular-nums text-cream">{typeof value === "number" ? fmt.format(value) : value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={aCard}>
      <h2 className="mb-3 font-display text-lg text-cream">{title}</h2>
      {children}
    </section>
  );
}

const EVENT_LABELS: Record<string, string> = {
  box_created: "Kutu oluşturuldu",
  memory_submitted: "Hatıra bırakıldı",
  share_clicked: "Paylaşım tıklaması",
  create_from_success: "Başarı ekranından oluşturmaya geçiş",
  email_verified: "E-posta doğrulandı",
  box_opened: "Kutu ilk kez açıldı",
};

export default function AdminHome() {
  return (
    <Suspense fallback={<p role="status" className="text-muted">Yükleniyor…</p>}>
      {withAdmin("viewer", async (ctx, admin) => {
        const d = await getDashboard(ctx, admin);
        const grid = "grid grid-cols-2 gap-2 sm:grid-cols-4";
        const max = Math.max(1, ...d.daily.map((x) => x.memories + x.boxes));
        return (
          <div className="flex flex-col gap-4">
            <h1 className="font-display text-3xl text-cream">Özet</h1>
            <Section title="Kampanya">
              <div className={grid}>
                <Stat label="Kampanya" value={d.campaign.key} />
                <Stat label="Açılış" value={dt.format(new Date(d.campaign.unlockAt))} />
                <Stat label="Otomatik silme" value={dt.format(new Date(d.campaign.deleteAt))} />
                <Stat label="Kabul" value={d.campaign.accepting ? "Açık" : "Kapalı"} />
                <Stat label="Kilit" value={d.campaign.unlocked ? "Açıldı" : "Kilitli"} />
              </div>
              <p className="mt-2 text-xs text-muted">Açılış, kapanış ve silme tarihleri buradan değiştirilemez (kod yapılandırması). Silme, temizlik cron işinde parça parça yapılır.</p>
            </Section>
            <Section title="Kutular">
              <div className={grid}>
                <Stat label="Toplam" value={d.boxes.total} />
                <Stat label="Aktif" value={d.boxes.active} />
                <Stat label="Askıda" value={d.boxes.suspended} />
                <Stat label="Herkese açık" value={d.boxes.public} />
              </div>
            </Section>
            <Section title="Hatıralar">
              <div className={grid}>
                <Stat label="Aktif" value={d.memories.active} />
                <Stat label="Yazı" value={d.memories.message} />
                <Stat label="Şarkı" value={d.memories.song} />
                <Stat label="Ses" value={d.memories.audio} />
                <Stat label="Fotoğraf" value={d.memories.photo} />
                <Stat label="Ses dakikası" value={d.memories.audioMinutes} />
                <Stat label="Düzenleme" value={d.memories.edits} />
                <Stat label="Karantina / silinen" value={`${d.memories.quarantined} / ${d.memories.deleted}`} />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-cream">Son 14 gün (kutu + hatıra)</h3>
              {d.daily.length === 0 ? (
                <p className="text-sm text-muted">Veri yok.</p>
              ) : (
                <ul className="mt-2 flex flex-col gap-1">
                  {d.daily.map((x) => (
                    <li key={x.day} className="flex items-center gap-2 text-xs text-muted">
                      <span className="w-20 tabular-nums">{x.day.slice(5)}</span>
                      <span className="h-2 rounded bg-accent" style={{ width: `${((x.boxes + x.memories) / max) * 60}%` }} aria-hidden />
                      <span className="tabular-nums text-cream">
                        {x.boxes} kutu · {x.memories} hatıra
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="mt-4 text-sm font-semibold text-cream">Olaylar — son 14 gün (toplam, kimliksiz)</h3>
              {d.events.length === 0 ? (
                <p className="text-sm text-muted">Veri yok.</p>
              ) : (
                <ul className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                  {d.events.map((x) => (
                    <li key={`${x.event}-${x.channel}`} className="flex justify-between gap-2 rounded-lg bg-night/50 px-3 py-1.5">
                      <span className="text-muted">
                        {EVENT_LABELS[x.event] ?? x.event}
                        {x.channel ? ` · ${x.channel}` : ""}
                      </span>
                      <span className="tabular-nums text-cream">{x.count}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted">
                &quot;Başarı ekranından oluşturmaya geçiş&quot;, hatıra bırakan kişinin &quot;kendi kutunu oluştur&quot; düğmesine tıklama sayısıdır.
              </p>
            </Section>
            <Section title="Şikâyetler">
              <div className={grid}>
                <Stat label="Yeni" value={d.reports.open} />
                <Stat label="İncelemede" value={d.reports.reviewing} />
                <Stat label="Çözüldü / reddedildi" value={`${d.reports.resolved} / ${d.reports.dismissed}`} />
                <Stat label="Otomatik işaret (açık)" value={d.reports.system} />
              </div>
            </Section>
            <Section title="E-posta">
              <div className={grid}>
                <Stat label="E-posta ekli kutu" value={d.email.withEmail} />
                <Stat label="Doğrulanmış" value={d.email.verified} />
                <Stat label="Hatırlatma izni" value={d.email.optIn} />
                <Stat label="Bastırılan adres" value={d.email.suppressed} />
                {Object.entries(d.email.outbox).map(([k, v]) => (
                  <Stat key={k} label={`Kuyruk: ${k}`} value={v} />
                ))}
              </div>
              {Object.keys(d.email.failedReasons).length ? (
                <p className="mt-3 text-sm text-muted">
                  Başarısızlık nedenleri:{" "}
                  {Object.entries(d.email.failedReasons)
                    .map(([k, v]) => `${k} (${v})`)
                    .join(", ")}
                  . <code>http_401</code>/<code>http_403</code> genelde API anahtarı ya da gönderen adresi sorunudur.
                </p>
              ) : null}
              {hasRole(admin, "super_admin") && (d.email.outbox.failed ?? 0) > 0 ? <RetryEmailsCard failed={d.email.outbox.failed ?? 0} /> : null}
            </Section>
            <Section title="Sistem ve maliyet">
              <div className={grid}>
                <Stat label="Medya dosyası" value={d.system.mediaFiles} />
                <Stat label="Medya boyutu (MB)" value={Math.round(d.system.mediaBytes / 1024 / 102.4) / 10} />
                <Stat label="Bekleyen yükleme" value={d.system.pendingUploads} />
                <Stat label="Silme kuyruğu" value={d.system.deletionQueue} />
                <Stat label="Aktif yönetici" value={d.system.admins} />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-cream">Zamanlayıcı (cron)</h3>
              {d.system.heartbeats.length === 0 ? (
                <p className="text-sm text-muted">Henüz çalışmadı: veri yok.</p>
              ) : (
                <ul className="mt-1 text-xs text-muted">
                  {d.system.heartbeats.map((h) => (
                    <li key={h.job}>
                      <span className="text-cream">{h.job}</span> · {dt.format(new Date(h.lastRunAt))}
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="mt-4 text-sm font-semibold text-cream">Sunucu hataları (son 7 gün)</h3>
              {d.system.errors.length === 0 ? (
                <p className="text-sm text-muted">Kayıtlı beklenmeyen hata yok.</p>
              ) : (
                <ul className="mt-1 text-xs text-muted">
                  {d.system.errors.map((x) => (
                    <li key={`${x.route}-${x.kind}`}>
                      <span className="text-cream">{x.route}</span> ({x.kind}) · {x.count} kez · son {dt.format(new Date(x.lastAt))}
                      {x.lastDigest ? ` · özet ${x.lastDigest}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted">Egress ve veritabanı boyutu barındırma panelinden izlenir (burada gerçek metrik yok). Hata ayrıntısı sunucu loglarında özetle eşleşir.</p>
            </Section>
            <Section title="İşletme anahtarları">
              <SettingsCard initial={d.settings} canEdit={hasRole(admin, "super_admin")} />
            </Section>
          </div>
        );
      })}
    </Suspense>
  );
}
