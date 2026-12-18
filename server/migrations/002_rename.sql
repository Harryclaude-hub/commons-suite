

alter table public.commons_profiles rename to commons_profiles;
alter table public.commons_device_tokens rename to commons_device_tokens;
alter table public.commons_mails rename to commons_mails;
alter table public.commons_chat_messages rename to commons_chat_messages;
alter table public.commons_calls rename to commons_calls;
alter table public.commons_push_subs rename to commons_push_subs;
alter table public.commons_secrets rename to commons_secrets;

alter index public.commons_mails_inbox_idx rename to commons_mails_inbox_idx;
alter index public.commons_mails_outbox_idx rename to commons_mails_outbox_idx;
alter index public.commons_chat_pair_idx rename to commons_chat_pair_idx;
alter index public.commons_chat_unread_idx rename to commons_chat_unread_idx;
alter index public.commons_calls_ring_idx rename to commons_calls_ring_idx;
alter index public.commons_push_user_idx rename to commons_push_user_idx;
