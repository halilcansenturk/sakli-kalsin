-- Faz 6d: gizlilik dostu, toplulaştırılmış olay sayaçları.
-- Kimlik, çerez, IP, kutu/hatıra kimliği, URL veya içerik YOK: yalnız (gün, olay, kanal) başına sayı.
create table event_counts (
  day date not null,
  event text not null check (event in ('box_created', 'share_clicked', 'memory_submitted', 'create_from_success', 'email_verified', 'box_opened')),
  channel text not null default '' check (channel in ('', 'x', 'whatsapp', 'native', 'copy', 'stat')),
  count integer not null default 0 check (count >= 0),
  primary key (day, event, channel)
);

-- Kutu sahibinin açılıştan sonra kutuyu İLK kez açtığı an (box_opened yalnız bir kez sayılsın).
alter table boxes add column first_opened_at timestamptz;

alter table event_counts enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on event_counts from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on event_counts from authenticated;
  end if;
end $$;
