-- Allow owners to read their own referral codes / invitees.
-- Server APIs still use the service role for inserts and payouts.

drop policy if exists bu_referral_codes_select_own on public.bu_referral_codes;
create policy bu_referral_codes_select_own
  on public.bu_referral_codes
  for select
  using (auth.uid() = user_id);

drop policy if exists bu_referrals_select_as_referrer on public.bu_referrals;
create policy bu_referrals_select_as_referrer
  on public.bu_referrals
  for select
  using (auth.uid() = referrer_id or auth.uid() = referee_id);

grant select on public.bu_referral_codes to authenticated;
grant select on public.bu_referrals to authenticated;
