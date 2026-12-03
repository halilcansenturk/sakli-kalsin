-- Saklı Kalsın — Faz 3: özel medya (ses, fotoğraf), yükleme yetkileri, depolama silme kuyruğu.
-- Dosyalar veritabanında değil, özel storage'da (Supabase bucket `memory-media`) tutulur.

-- Doğrulanmış ve (fotoğrafta) yeniden encode edilmiş, hatıraya bağlanabilir dosyalar.
create table media_assets (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  kind text not null check (kind in ('audio', 'photo')),
  storage_path text not null unique check (char_length(storage_path) between 10 and 300),
  mime_type text not null check (mime_type in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  duration_ms integer check (duration_ms is null or duration_ms between 1 and 60500),
  width integer check (width is null or width between 1 and 1600),
  height integer check (height is null or height between 1 and 1600),
  created_at timestamptz not null default now(),
  check ((kind = 'audio' and duration_ms is not null and width is null and height is null)
      or (kind = 'photo' and duration_ms is null and width is not null and height is not null)),
  -- Hatıranın bileşik yabancı anahtarı için: tür ve kutu eşleşmesi zorunlu.
  unique (id, kind, box_id)
);
create index media_assets_box_idx on media_assets (box_id);

-- Kısa ömürlü, tek kullanımlık yükleme yetkisi. Token yalnız HMAC özeti olarak saklanır.
create table upload_intents (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references boxes(id) on delete cascade,
  kind text not null check (kind in ('audio', 'photo')),
  token_hash text not null unique,
  object_path text not null unique,
  declared_mime text not null check (char_length(declared_mime) between 3 and 100),
  max_bytes integer not null check (max_bytes between 1 and 5242880),
  status text not null default 'pending' check (status in ('pending', 'used')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index upload_intents_expires_idx on upload_intents (status, expires_at);

-- Silinecek storage nesneleri. Kutu silinse bile (FK yok) yol burada kalır; cleanup
-- işi başarılı olana kadar yeniden dener. DB ile storage arasında yarım kalan silme olmaz.
create table storage_deletions (
  object_path text primary key,
  created_at timestamptz not null default now(),
  attempts integer not null default 0,
  last_attempt_at timestamptz
);

alter table memories
  add column audio_asset_id uuid,
  add column audio_kind text not null default 'audio' check (audio_kind = 'audio'),
  add column photo_asset_id uuid,
  add column photo_kind text not null default 'photo' check (photo_kind = 'photo');

-- Ses yalnız ses, fotoğraf yalnız fotoğraf varlığına; ikisi de AYNI kutuya ait olmalı.
alter table memories
  add constraint memories_audio_fk foreign key (audio_asset_id, audio_kind, box_id)
    references media_assets (id, kind, box_id),
  add constraint memories_photo_fk foreign key (photo_asset_id, photo_kind, box_id)
    references media_assets (id, kind, box_id);
-- Bir dosya yalnız tek hatıraya bağlanır.
create unique index memories_audio_asset_uidx on memories (audio_asset_id);
create unique index memories_photo_asset_uidx on memories (photo_asset_id);

-- İçerik kurallarını dört türü kapsayacak şekilde yenile (0001'deki adsız check'ler).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'memories'::regclass and contype = 'c'
       and (pg_get_constraintdef(oid) like '%message IS NOT NULL%'
            or pg_get_constraintdef(oid) like '%message IS NULL%')
  loop
    execute format('alter table memories drop constraint %I', c.conname);
  end loop;
end $$;

alter table memories
  add constraint memories_has_content check (
    status = 'deleted' or message is not null or song_url is not null
    or audio_asset_id is not null or photo_asset_id is not null),
  add constraint memories_deleted_empty check (
    status <> 'deleted' or (message is null and song_url is null and sender_name is null
      and song_title is null and artist_name is null and song_note is null
      and audio_asset_id is null and photo_asset_id is null)),
  add constraint memories_song_details_need_url check (
    song_url is not null or (song_title is null and artist_name is null and song_note is null));

-- Dış API kotası (ör. YouTube aramaları) için günlük sayaç. Kişisel veri içermez.
create table api_quota (
  provider text not null check (char_length(provider) between 1 and 40),
  day date not null,
  used integer not null default 0 check (used >= 0),
  primary key (provider, day)
);

alter table media_assets enable row level security;
alter table upload_intents enable row level security;
alter table storage_deletions enable row level security;
alter table api_quota enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on media_assets, upload_intents, storage_deletions, api_quota from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on media_assets, upload_intents, storage_deletions, api_quota from authenticated;
  end if;
end $$;
