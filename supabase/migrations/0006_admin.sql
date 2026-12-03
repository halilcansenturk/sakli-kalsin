-- Faz 6b: yönetici paneli (Bölüm 11.1).
-- Davetli hesap + güçlü şifre (scrypt) + zorunlu TOTP. Public admin kaydı yok.
-- Audit kayıtları içerik, token veya ham e-posta İÇERMEZ.

create table admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  role text not null check (role in ('super_admin', 'moderator', 'viewer')),
  password_hash text not null,
  totp_secret_enc text not null,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);
create unique index admin_users_email_uq on admin_users (email);

create table admin_invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  role text not null check (role in ('super_admin', 'moderator', 'viewer')),
  created_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

create table admin_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references admin_users(id) on delete cascade,
  session_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index admin_sessions_admin_idx on admin_sessions (admin_id);

-- Şifre doğru girildikten sonra TOTP adımı için kısa ömürlü bekleme kaydı.
create table admin_login_challenges (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references admin_users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz
);

-- Aynı TOTP kodu iki kez kullanılamaz (tekrar oynatma koruması).
create table admin_totp_used (
  admin_id uuid not null references admin_users(id) on delete cascade,
  step bigint not null,
  primary key (admin_id, step)
);

create table admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid references admin_users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 60),
  target_kind text check (target_kind is null or char_length(target_kind) <= 30),
  target_id text check (target_id is null or char_length(target_id) <= 80),
  reason text check (reason is null or char_length(reason) between 1 and 500),
  meta jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_created_idx on admin_audit (created_at desc);

-- Global işletme anahtarları (yeni gönderim/yükleme durdurma vb.).
create table site_settings (
  key text primary key check (key in ('submissions_paused', 'uploads_paused', 'creation_paused')),
  value boolean not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references admin_users(id) on delete set null
);

-- Moderasyon alanları ve sistemin otomatik işaretlemesi.
alter table reports drop constraint reports_reporter_kind_check;
alter table reports add constraint reports_reporter_kind_check check (reporter_kind in ('owner', 'public', 'system'));
alter table reports add column priority smallint not null default 2 check (priority between 1 and 3);
alter table reports add column assigned_to uuid references admin_users(id) on delete set null;
alter table reports add column decision text check (decision is null or decision in ('dismissed', 'quarantined', 'removed', 'restored'));
alter table reports add column decision_reason text check (decision_reason is null or char_length(decision_reason) between 1 and 500);
alter table reports add column decided_by uuid references admin_users(id) on delete set null;
create unique index reports_system_memory_uq on reports (memory_id) where reporter_kind = 'system' and status in ('open', 'reviewing');

do $$
declare t text;
begin
  foreach t in array array['admin_users','admin_invites','admin_sessions','admin_login_challenges','admin_totp_used','admin_audit','site_settings'] loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
end $$;
