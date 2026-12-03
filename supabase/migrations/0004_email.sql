-- Faz 4: isteğe bağlı e-posta doğrulama, erişim kurtarma, açılış hatırlatması.
-- Açık metin token SAKLANMAZ: bağlantı tokenları gönderim anında üretilir, yalnız hash'i yazılır.

-- E-posta değişince sürüm artar; eski sürüme ait token ve işler geçersizleşir.
alter table box_emails
  add column email_version integer not null default 1 check (email_version >= 1),
  -- HMAC(normalize(email)): kurtarmada adrese göre arama için; ham adres indekslenmez.
  add column lookup_hash text;

update box_emails set lookup_hash = 'legacy:' || box_id::text where lookup_hash is null;
alter table box_emails alter column lookup_hash set not null;
create index box_emails_lookup_idx on box_emails (lookup_hash) where verified_at is not null;

create table email_tokens (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  purpose text not null check (purpose in ('verify', 'recover')),
  token_hash text not null unique,
  email_version integer not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index email_tokens_box_idx on email_tokens (box_id, purpose);

create table email_outbox (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  kind text not null check (kind in ('verify', 'recover', 'unlock_reminder')),
  -- Tekrar kuyruğa almayı engeller (ör. unlock:<kampanya>:<kutu>); tekrarlanabilir işlerde null.
  dedupe_key text unique,
  email_version integer not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  scheduled_at timestamptz not null,
  next_attempt_at timestamptz not null,
  lease_until timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  provider_message_id text,
  last_error_code text check (last_error_code is null or char_length(last_error_code) <= 60),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_outbox_due_idx on email_outbox (status, next_attempt_at);
create index email_outbox_box_kind_idx on email_outbox (box_id, kind, created_at);

-- Kalıcı geri dönen (hard bounce) veya şikâyet eden adresler: bir daha gönderilmez.
create table email_suppressions (
  lookup_hash text primary key,
  reason text not null check (reason in ('bounce', 'complaint')),
  created_at timestamptz not null default now()
);

-- Zamanlayıcı nabzı (kişisel veri yok): son çalışma ve sonucu.
create table cron_heartbeats (
  job text primary key check (char_length(job) between 1 and 40),
  last_run_at timestamptz not null,
  last_result text check (last_result is null or char_length(last_result) <= 200)
);

alter table email_tokens enable row level security;
alter table email_outbox enable row level security;
alter table email_suppressions enable row level security;
alter table cron_heartbeats enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on email_tokens, email_outbox, email_suppressions, cron_heartbeats from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on email_tokens, email_outbox, email_suppressions, cron_heartbeats from authenticated;
  end if;
end $$;
