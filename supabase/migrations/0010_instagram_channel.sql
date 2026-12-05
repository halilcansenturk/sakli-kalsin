-- Instagram hikâyesi paylaşım düğmesi için yeni ölçüm kanalı (yalnız toplam sayı, kimlik yok).
alter table event_counts drop constraint event_counts_channel_check;
alter table event_counts add constraint event_counts_channel_check
  check (channel in ('', 'x', 'whatsapp', 'instagram', 'native', 'copy', 'stat'));
