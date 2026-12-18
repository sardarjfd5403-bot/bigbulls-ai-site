CREATE OR REPLACE FUNCTION private.credit_ib_commission_on_bbook_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_upline record;
  v_rate numeric(18,4);
  v_commission numeric(20,2);
  v_wallet public.partner_wallet_accounts%rowtype;
  v_ledger_id uuid;
  v_account_number text;
begin
  if old.status is not distinct from new.status
     or new.status <> 'CLOSED'
     or new.account_mode <> 'real'
     or new.execution_mode <> 'BBOOK'
     or coalesce(new.quantity,0) <= 0 then
    return new;
  end if;

  select account_number::text into v_account_number
    from public.trading_accounts
   where id = new.account_id and user_id = new.user_id;

  for v_upline in
    with recursive uplines(partner_user_id, level_no, visited, ib_role) as (
      select r.partner_user_id, 1, array[new.user_id, r.partner_user_id]::uuid[], pa.ib_role
        from public.partner_referrals r
        join public.partner_applications pa
          on pa.user_id = r.partner_user_id and pa.status = 'approved'
       where r.referred_user_id = new.user_id
      union all
      select r.partner_user_id, u.level_no + 1, u.visited || r.partner_user_id, pa.ib_role
        from uplines u
        join public.partner_referrals r
          on r.referred_user_id = u.partner_user_id
        join public.partner_applications pa
          on pa.user_id = r.partner_user_id and pa.status = 'approved'
       where u.level_no < 4
         and u.ib_role = 'sub'
         and not (r.partner_user_id = any(u.visited))
    )
    select * from uplines order by level_no
  loop
    v_rate := case v_upline.level_no
      when 1 then 10.0000
      when 2 then 5.0000
      when 3 then 3.0000
      when 4 then 2.0000
    end;

    v_commission := round(new.quantity * v_rate, 2);
    if v_commission <= 0 then continue; end if;

    insert into public.partner_wallet_accounts(partner_user_id)
    values (v_upline.partner_user_id)
    on conflict(partner_user_id) do nothing;

    select * into v_wallet
      from public.partner_wallet_accounts
     where partner_user_id = v_upline.partner_user_id
     for update;

    insert into public.partner_commission_ledger(
      partner_user_id,referred_user_id,source_reference,verified_lots,commission_usd,
      status,trade_id,account_id,symbol,masked_account,commission_rate,tier,entry_source
    ) values (
      v_upline.partner_user_id,new.user_id,
      'BBOOK:' || new.id::text || ':L' || v_upline.level_no::text,
      new.quantity,v_commission,'credited',new.id,new.account_id,new.symbol,
      case when v_account_number is null then 'Account ••••'
           else 'Account ••••' || right(v_account_number,4) end,
      v_rate,'level_' || v_upline.level_no::text,
      'bbook_trade_close_level_' || v_upline.level_no::text
    )
    on conflict (partner_user_id,trade_id) where trade_id is not null do nothing
    returning id into v_ledger_id;

    if v_ledger_id is null then
      continue;
    end if;

    update public.partner_wallet_accounts
       set available_balance = available_balance + v_commission,
           total_earned = total_earned + v_commission,
           updated_at = now()
     where partner_user_id = v_upline.partner_user_id
     returning * into v_wallet;

    insert into public.partner_wallet_ledger(
      partner_user_id,reference_id,actor_user_id,entry_type,direction,amount,
      balance_before,balance_after,note
    ) values (
      v_upline.partner_user_id,v_ledger_id,new.user_id,'commission_credit','credit',
      v_commission,v_wallet.available_balance - v_commission,v_wallet.available_balance,
      'B-Book Level ' || v_upline.level_no::text || ' lot rebate · $' ||
      v_rate::text || '/standard lot · ' || new.symbol || ' · ' ||
      new.quantity::text || ' lots'
    );
    v_ledger_id := null;
  end loop;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_set_partner_ib_role(p_partner_user_id uuid, p_ib_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_partner public.partner_applications%rowtype;
begin
  if not public.is_bigbulls_admin() then raise exception 'Administrator access required'; end if;
  if p_ib_role not in ('normal','master') then raise exception 'Role must be normal or master'; end if;
  select * into v_partner from public.partner_applications
   where user_id=p_partner_user_id and status='approved'
   order by created_at desc limit 1 for update;
  if not found then raise exception 'Approved IB partner not found'; end if;
  if p_ib_role='master' and exists(
    with recursive ancestors(user_id,depth,visited) as (
      select r.partner_user_id,1,array[p_partner_user_id,r.partner_user_id]::uuid[]
        from public.partner_referrals r where r.referred_user_id=p_partner_user_id
      union all
      select r.partner_user_id,a.depth+1,a.visited||r.partner_user_id
        from ancestors a join public.partner_referrals r on r.referred_user_id=a.user_id
       where a.depth<4 and not (r.partner_user_id=any(a.visited))
    )
    select 1 from ancestors a join public.partner_applications pa on pa.user_id=a.user_id
     where pa.status='approved' and pa.ib_role='master'
  ) then
    raise exception 'A partner already inside a Master IB network must be promoted as Sub-IB, not as a nested Master IB';
  end if;
  if p_ib_role='normal' and v_partner.ib_role in ('master','sub') and exists(
    with recursive descendants(user_id,depth,visited) as (
      select r.referred_user_id,1,array[p_partner_user_id,r.referred_user_id]::uuid[]
        from public.partner_referrals r where r.partner_user_id=p_partner_user_id
      union all
      select r.referred_user_id,d.depth+1,d.visited||r.referred_user_id
        from descendants d join public.partner_referrals r on r.partner_user_id=d.user_id
       where d.depth<4 and not (r.referred_user_id=any(d.visited))
    )
    select 1 from descendants d join public.partner_applications pa on pa.user_id=d.user_id
     where pa.status='approved' and pa.ib_role='sub'
  ) then
    raise exception 'Demote or reassign the existing Sub-IB network before removing Master IB status';
  end if;
  update public.partner_applications set ib_role=p_ib_role where id=v_partner.id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.capture_partner_deposit_commission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_inserted integer := 0;
begin
  if new.kind <> 'deposit' or new.status <> 'approved'
     or old.status is not distinct from 'approved' then
    return new;
  end if;

  with recursive uplines(partner_user_id, level_no, visited, ib_role) as (
    select r.partner_user_id, 1, array[new.user_id, r.partner_user_id]::uuid[], pa.ib_role
      from public.partner_referrals r
      join public.partner_applications pa
        on pa.user_id = r.partner_user_id and pa.status = 'approved'
     where r.referred_user_id = new.user_id
    union all
    select r.partner_user_id, u.level_no + 1, u.visited || r.partner_user_id, pa.ib_role
      from uplines u
      join public.partner_referrals r
        on r.referred_user_id = u.partner_user_id
      join public.partner_applications pa
        on pa.user_id = r.partner_user_id and pa.status = 'approved'
     where u.level_no < 4
       and u.ib_role = 'sub'
       and not (r.partner_user_id = any(u.visited))
  ),
  rates(level_no, rate) as (
    values (1,10.0000::numeric), (2,5.0000::numeric),
           (3,3.0000::numeric), (4,2.0000::numeric)
  )
  insert into public.partner_deposit_commissions(
    wallet_transaction_id, partner_user_id, referred_user_id,
    deposit_amount_usd, commission_rate, commission_amount_usd,
    status, referral_level
  )
  select new.id, u.partner_user_id, new.user_id, new.amount_usd,
         rates.rate, round(new.amount_usd * rates.rate / 100.0, 2),
         'pending_pool', u.level_no
    from uplines u
    join rates on rates.level_no = u.level_no
   where round(new.amount_usd * rates.rate / 100.0, 2) > 0
  on conflict (wallet_transaction_id, partner_user_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted > 0 then
    perform public.process_pending_partner_deposit_commissions();
  end if;

  return new;
end;
$function$
;

revoke all on function public.capture_partner_deposit_commission() from public,anon,authenticated;
revoke all on function private.credit_ib_commission_on_bbook_close() from public,anon,authenticated;
revoke all on function public.admin_set_partner_ib_role(uuid,text) from public,anon;
grant execute on function public.admin_set_partner_ib_role(uuid,text) to authenticated;
notify pgrst,'reload schema';