-- Faz 6a: kalıcı hız sınırı ve herkese açık şikâyet tekilleştirmesi.
-- Hız sınırı anahtarları ham IP DEĞİL: sunucu sırrıyla HMAC'lenmiş kısa özetlerdir ve
-- pencere bitince temizlik işiyle silinir (en fazla ~1 gün saklanır).

create table rate_limits (
  bucket text not null check (char_length(bucket) between 1 and 40),
  key text not null check (char_length(key) between 1 and 64),
  window_start timestamptz not null,
  count integer not null check (count >= 1),
  primary key (bucket, key)
);
create index rate_limits_window_idx on rate_limits (window_start);

-- Herkese açık şikâyetlerde aynı kişi (HMAC'li istemci anahtarı) aynı hatırayı bir kez şikâyet eder.
alter table reports add column reporter_key text check (reporter_key is null or char_length(reporter_key) between 1 and 64);
alter table reports add constraint reports_public_key_ck check ((reporter_kind = 'public') = (reporter_key is not null));
create unique index reports_public_memory_uq on reports (memory_id, reporter_key) where reporter_kind = 'public';

alter table rate_limits enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on rate_limits from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on rate_limits from authenticated;
  end if;
end $$;
