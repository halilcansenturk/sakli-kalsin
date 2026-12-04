-- Faz 7: hata izleme (dış servis olmadan). Beklenmeyen sunucu hataları gün + rota kalıbı + tür başına sayılır.
-- İstek yolu, sorgu, başlık, çerez, gövde, IP veya kullanıcı verisi YOK. `route` dosya kalıbıdır
-- (ör. /[lang]/box/[slug]); gerçek slug/token içermez. `last_digest` Next.js'in hata özetidir (sunucu loguyla eşleşir).
create table error_counts (
  day date not null,
  route text not null check (char_length(route) between 1 and 120),
  kind text not null check (kind in ('render', 'route', 'action', 'proxy', 'other')),
  count integer not null default 0 check (count >= 0),
  last_at timestamptz not null,
  last_digest text check (last_digest is null or char_length(last_digest) <= 64),
  primary key (day, route, kind)
);

alter table error_counts enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on error_counts from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on error_counts from authenticated;
  end if;
end $$;
