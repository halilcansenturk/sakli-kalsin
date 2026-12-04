-- Faz 6c: saklama süresi (açılış + 90 gün) ve silinmeden önce uyarı e-postası.
-- Kutuların silinmesi kodda (lib/server/retention.ts) yapılır; burada yalnız e-posta türü eklenir.
alter table email_outbox drop constraint email_outbox_kind_check;
alter table email_outbox add constraint email_outbox_kind_check
  check (kind in ('verify', 'recover', 'unlock_reminder', 'deletion_warning'));
