create table if not exists public.bb_topup_cards (
 id uuid primary key default gen_random_uuid(),
 assigned_user_id uuid not null references auth.users(id) on delete restrict,
 amount_usd numeric(18,2) not null check(amount_usd>0),
 card_number_hash text not null unique,
 cvv_hash text not null,
 last_four text not null check(last_four ~ '^[0-9]{4}$'),
 expiry_month smallint not null check(expiry_month between 1 and 12),
 expiry_year smallint not null check(expiry_year between 2026 and 2099),
 expires_at timestamptz not null,
 status text not null default 'active' check(status in ('active','redeemed','expired','revoked')),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 redeemed_by uuid references auth.users(id),
 redeemed_account_id uuid references public.trading_accounts(id),
 redeemed_at timestamptz,
 admin_note text,
 constraint bb_topup_cards_redeemed_state check((status='redeemed' and redeemed_by is not null and redeemed_account_id is not null and redeemed_at is not null) or status<>'redeemed')
);
create index if not exists bb_topup_cards_assigned_status_idx on public.bb_topup_cards(assigned_user_id,status,created_at desc);
alter table public.bb_topup_cards enable row level security;
revoke all on public.bb_topup_cards from anon,authenticated;

create or replace function public.admin_create_topup_card(p_user_id uuid,p_amount_usd numeric,p_valid_months integer default 6,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_number text;v_cvv text;v_month integer;v_year integer;v_expiry timestamptz;v_id uuid;v_try integer:=0;
begin
 if auth.uid() is null or not public.is_bigbulls_admin() then raise exception 'Admin permission required' using errcode='42501';end if;
 if p_user_id is null or not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Select a valid BIGBULLS client';end if;
 if p_amount_usd is null or p_amount_usd<=0 or p_amount_usd>1000000 then raise exception 'Card amount must be between $0.01 and $1,000,000';end if;
 if p_valid_months is null or p_valid_months<1 or p_valid_months>36 then raise exception 'Card validity must be between 1 and 36 months';end if;
 v_month:=extract(month from(now()+make_interval(months=>p_valid_months)))::integer;
 v_year:=extract(year from(now()+make_interval(months=>p_valid_months)))::integer;
 v_expiry:=(make_date(v_year,v_month,1)::timestamp+interval '1 month') at time zone 'UTC';
 loop
  v_try:=v_try+1;
  select string_agg((get_byte(decode(substr(h,i*2-1,2),'hex'),0)%10)::text,'') into v_number
  from(select encode(extensions.gen_random_bytes(16),'hex') h) q,generate_series(1,16) g(i);
  exit when not exists(select 1 from public.bb_topup_cards c where c.card_number_hash=extensions.crypt(v_number,c.card_number_hash));
  if v_try>10 then raise exception 'Could not generate a unique card number';end if;
 end loop;
 select string_agg((get_byte(decode(substr(h,i*2-1,2),'hex'),0)%10)::text,'') into v_cvv
 from(select encode(extensions.gen_random_bytes(3),'hex') h) q,generate_series(1,3) g(i);
 insert into public.bb_topup_cards(assigned_user_id,amount_usd,card_number_hash,cvv_hash,last_four,expiry_month,expiry_year,expires_at,created_by,admin_note)
 values(p_user_id,round(p_amount_usd,2),extensions.crypt(v_number,extensions.gen_salt('bf',10)),extensions.crypt(v_cvv,extensions.gen_salt('bf',10)),right(v_number,4),v_month,v_year,v_expiry,auth.uid(),nullif(trim(coalesce(p_admin_note,'')),''))
 returning id into v_id;
 insert into public.admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
 values(auth.uid(),'topup_card_created','bb_topup_card',v_id::text,jsonb_build_object('assigned_user_id',p_user_id,'amount_usd',round(p_amount_usd,2),'last_four',right(v_number,4),'expiry_month',v_month,'expiry_year',v_year));
 return jsonb_build_object('id',v_id,'card_name','BIGBULLS CREDIT CARD','card_number',v_number,'cvv',v_cvv,'expiry',lpad(v_month::text,2,'0')||'/'||right(v_year::text,2),'amount_usd',round(p_amount_usd,2),'assigned_user_id',p_user_id,'expires_at',v_expiry,'status','active');
end;$$;

create or replace function public.admin_list_topup_cards()
returns table(id uuid,assigned_user_id uuid,amount_usd numeric,last_four text,expiry_month smallint,expiry_year smallint,expires_at timestamptz,status text,created_at timestamptz,redeemed_at timestamptz,redeemed_account_id uuid,admin_note text)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_bigbulls_admin() then raise exception 'Admin permission required' using errcode='42501';end if;
 return query select c.id,c.assigned_user_id,c.amount_usd,c.last_four,c.expiry_month,c.expiry_year,c.expires_at,c.status,c.created_at,c.redeemed_at,c.redeemed_account_id,c.admin_note from public.bb_topup_cards c order by c.created_at desc limit 500;
end;$$;

create or replace function public.redeem_topup_card(p_card_number text,p_cvv text,p_expiry text,p_account_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_number text;v_card public.bb_topup_cards%rowtype;v_account public.trading_accounts%rowtype;v_pool public.bb_bbook_liquidity_pool%rowtype;v_before numeric(18,2);v_after numeric(18,2);
begin
 if v_user is null then raise exception 'Sign in required' using errcode='42501';end if;
 v_number:=regexp_replace(coalesce(p_card_number,''),'[^0-9]','','g');
 if length(v_number)<>16 or length(coalesce(p_cvv,''))<>3 or coalesce(p_expiry,'') !~ '^[0-9]{2}/[0-9]{2}$' then raise exception 'Enter the complete card number, CVV and expiry';end if;
 select * into v_card from public.bb_topup_cards c where c.card_number_hash=extensions.crypt(v_number,c.card_number_hash) for update;
 if not found then raise exception 'Card details are invalid';end if;
 if v_card.assigned_user_id<>v_user then raise exception 'This BIGBULLS card is assigned to another client';end if;
 if v_card.status<>'active' then raise exception 'This card has already been used or is no longer active';end if;
 if v_card.expires_at<=now() then raise exception 'This BIGBULLS card has expired';end if;
 if extensions.crypt(p_cvv,v_card.cvv_hash)<>v_card.cvv_hash then raise exception 'Card security code is incorrect';end if;
 if upper(trim(p_expiry))<>lpad(v_card.expiry_month::text,2,'0')||'/'||right(v_card.expiry_year::text,2) then raise exception 'Card expiry does not match';end if;
 select * into v_account from public.trading_accounts where id=p_account_id and user_id=v_user and account_mode='real' and status='approved' and archived_at is null and deleted_at is null and currency='USD' for update;
 if not found then raise exception 'Select your active approved Real USD account';end if;
 select * into v_pool from public.bb_bbook_liquidity_pool where singleton=true for update;
 if not found or v_pool.capital_balance-v_pool.reserved_payout<v_card.amount_usd then raise exception 'Master liquidity pool has insufficient unreserved funds; contact BIGBULLS support';end if;
 v_before:=v_account.balance;v_after:=round(v_before+v_card.amount_usd,2);
 update public.trading_accounts set balance=v_after,zero_balance_since=null,updated_at=now() where id=v_account.id;
 insert into public.account_balance_ledger(account_id,user_id,transaction_id,actor_user_id,entry_type,amount,balance_before,balance_after,note)
 values(v_account.id,v_user,null,v_user,'topup_card_credit',v_card.amount_usd,v_before,v_after,'One-time BIGBULLS CREDIT CARD redemption · ****'||v_card.last_four);
 update public.bb_bbook_liquidity_pool set capital_balance=capital_balance-v_card.amount_usd,updated_at=now() where singleton=true;
 insert into public.bb_bbook_liquidity_ledger(entry_type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,actor_user_id,note,user_id,account_id)
 values('TOPUP_CARD','DEBIT',v_card.amount_usd,v_pool.capital_balance,v_pool.capital_balance-v_card.amount_usd,v_pool.reserved_payout,v_pool.reserved_payout,v_user,'BIGBULLS CREDIT CARD redemption · ****'||v_card.last_four,v_user,v_account.id);
 update public.bb_topup_cards set status='redeemed',redeemed_by=v_user,redeemed_account_id=v_account.id,redeemed_at=now() where id=v_card.id and status='active';
 if not found then raise exception 'Card was already redeemed';end if;
 insert into public.admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
 values(v_user,'topup_card_redeemed','bb_topup_card',v_card.id::text,jsonb_build_object('amount_usd',v_card.amount_usd,'account_id',v_account.id,'last_four',v_card.last_four));
 return jsonb_build_object('success',true,'amount_usd',v_card.amount_usd,'account_id',v_account.id,'balance_before',v_before,'balance_after',v_after,'card_last_four',v_card.last_four);
end;$$;
revoke all on function public.admin_create_topup_card(uuid,numeric,integer,text) from public,anon;
revoke all on function public.admin_list_topup_cards() from public,anon;
revoke all on function public.redeem_topup_card(text,text,text,uuid) from public,anon;
grant execute on function public.admin_create_topup_card(uuid,numeric,integer,text) to authenticated;
grant execute on function public.admin_list_topup_cards() to authenticated;
grant execute on function public.redeem_topup_card(text,text,text,uuid) to authenticated;
