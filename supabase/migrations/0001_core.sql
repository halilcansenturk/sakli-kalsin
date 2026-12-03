-- Saklı Kalsın — Faz 2 çekirdek şema
-- Supabase Postgres ve yerel PGlite üzerinde aynen çalışır.
-- Tüm erişim sunucu tarafındadır (service bağlantısı). Anonim istemcinin hiçbir
-- tabloya doğrudan erişimi yoktur: RLS açık ve hiçbir policy tanımlı değil.

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 64),
  unlock_at timestamptz not null,
  submissions_close_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (submissions_close_at <= unlock_at)
);

create table boxes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete restrict,
  -- En az 128 bit rastgelelik, base64url. Sahiplik anahtarı DEĞİLDİR.
  public_slug text not null unique check (public_slug ~ '^[A-Za-z0-9_-]{22,64}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  status text not null default 'active' check (status in ('active', 'suspended')),
  accepting_memories boolean not null default true,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  locale text not null default 'tr' check (locale in ('tr', 'en')),
  created_at timestamptz not null default now()
);
create index boxes_campaign_status_idx on boxes (campaign_id, status);

create table box_owner_credentials (
  box_id uuid primary key references boxes(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table owner_sessions (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  session_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index owner_sessions_box_idx on owner_sessions (box_id);

-- İsteğe bağlı e-posta: ayrı ve özel tablo. Public API/view asla okumaz.
create table box_emails (
  box_id uuid primary key references boxes(id) on delete cascade,
  email text not null check (char_length(email) between 3 and 254),
  verified_at timestamptz,
  reminder_opt_in boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Hesapsız gönderici kimliği. IP, ad, user-agent veya parmak izi tutulmaz.
create table visitors (
  id uuid primary key default gen_random_uuid(),
  session_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table memories (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  visitor_id uuid not null references visitors(id) on delete restrict,
  sender_name text check (sender_name is null or char_length(sender_name) between 1 and 40),
  message text check (message is null or char_length(message) between 1 and 1500),
  song_url text check (song_url is null or char_length(song_url) between 1 and 300),
  song_title text check (song_title is null or char_length(song_title) between 1 and 120),
  artist_name text check (artist_name is null or char_length(artist_name) between 1 and 120),
  song_note text check (song_note is null or char_length(song_note) between 1 and 500),
  public_consent boolean not null default false,
  status text not null default 'active' check (status in ('active', 'quarantined', 'deleted')),
  edit_count integer not null default 0 check (edit_count between 0 and 5),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Aynı tanınan gönderici aynı kutuya tek hatıra. Silinen kayıt içeriksiz
  -- tombstone olarak kalır, böylece silme yeni gönderim hakkı doğurmaz.
  unique (box_id, visitor_id),
  -- Silinmemiş her hatırada en az bir içerik alanı dolu olmalı.
  check (status = 'deleted' or message is not null or song_url is not null),
  -- Silinmiş hatırada içerik tutulmaz.
  check (status <> 'deleted' or (message is null and song_url is null and sender_name is null
                                 and song_title is null and artist_name is null and song_note is null))
);
create index memories_box_created_idx on memories (box_id, created_at, id);
create index memories_box_status_idx on memories (box_id, status);

create table sender_credentials (
  memory_id uuid primary key references memories(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table sender_sessions (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references memories(id) on delete cascade,
  session_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index sender_sessions_memory_idx on sender_sessions (memory_id);

-- Çift işlem koruması. Sonuç gizli token içeriyorsa şifreli saklanır (AES-GCM),
-- kısa ömürlüdür ve cleanup ile silinir.
create table mutation_idempotency (
  scope text not null,
  key_hash text not null,
  request_hash text not null,
  result text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (scope, key_hash)
);
create index mutation_idempotency_expires_idx on mutation_idempotency (expires_at);

-- RLS: her özel tabloda açık, policy yok → anon/authenticated rolleri hiçbir satırı göremez.
alter table campaigns enable row level security;
alter table boxes enable row level security;
alter table box_owner_credentials enable row level security;
alter table owner_sessions enable row level security;
alter table box_emails enable row level security;
alter table visitors enable row level security;
alter table memories enable row level security;
alter table sender_credentials enable row level security;
alter table sender_sessions enable row level security;
alter table mutation_idempotency enable row level security;

-- Supabase'in public rollerinden tablo yetkilerini kaldır (yerel PGlite'ta bu roller yoktur).
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
    end if;
  end loop;
end $$;
