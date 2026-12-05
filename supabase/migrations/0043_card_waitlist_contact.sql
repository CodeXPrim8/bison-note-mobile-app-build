-- Enrich card waitlist with contact snapshot for launch outreach.

alter table public.bu_card_waitlist
  add column if not exists contact_phone text,
  add column if not exists contact_email text,
  add column if not exists display_name text;

create index if not exists bu_card_waitlist_created_idx
  on public.bu_card_waitlist (created_at desc);
