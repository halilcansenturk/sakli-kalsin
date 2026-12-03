-- Faz 3: hatıra şikâyetleri.
-- Şikâyet içeriğin kopyasını TUTMAZ; yalnız hangi hatıra, neden ve isteğe bağlı kısa açıklama.
-- Kutu silinirse şikâyetler de silinir (kutu sahibinin silme hakkı); moderasyon akışı Faz 6'da.

create table reports (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  memory_id uuid not null references memories(id) on delete cascade,
  reporter_kind text not null check (reporter_kind in ('owner', 'public')),
  reason text not null check (reason in (
    'harassment', 'threat', 'hate', 'sexual', 'private_media', 'doxxing', 'spam', 'copyright', 'other'
  )),
  details text check (details is null or char_length(details) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((status in ('resolved', 'dismissed')) = (resolved_at is not null))
);

-- Kutu sahibi aynı hatırayı bir kez şikâyet eder (tekrar istek aynı kaydı döner).
create unique index reports_owner_memory_uq on reports (memory_id) where reporter_kind = 'owner';
create index reports_status_created_idx on reports (status, created_at);
create index reports_box_idx on reports (box_id);

alter table reports enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on reports from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on reports from authenticated;
  end if;
end $$;
