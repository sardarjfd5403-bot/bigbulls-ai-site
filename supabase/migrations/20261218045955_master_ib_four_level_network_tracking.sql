-- BIGBULLS Master IB hierarchy and four-level Sub-IB network analytics.
-- Additive to existing referral, deposit commission, wallet and B-Book settlement ledgers.
alter table public.partner_applications add column if not exists ib_role text not null default 'normal';
alter table public.partner_applications drop constraint if exists partner_applications_ib_role_check;
alter table public.partner_applications add constraint partner_applications_ib_role_check check (ib_role in ('normal','master','sub'));
create index if not exists partner_applications_ib_role_status_idx on public.partner_applications(ib_role,status);
create table if not exists public.partner_network_events (
  id uuid primary key default gen_random_uuid(),
  partner_user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  source_id uuid not null,
  created_at timestamptz not null default now(),
  constraint partner_network_events_once unique(partner_user_id,event_type,source_id)
);
create index if not exists partner_network_events_user_created_idx on public.partner_network_events(partner_user_id,created_at desc);
alter table public.partner_network_events enable row level security;
drop policy if exists partner_network_events_owner_read on public.partner_network_events;
create policy partner_network_events_owner_read on public.partner_network_events for select to authenticated
  using (partner_user_id=(select auth.uid()) or (select public.is_bigbulls_admin()));
grant select on public.partner_network_events to authenticated;
revoke insert,update,delete on public.partner_network_events from anon,authenticated;

CREATE OR REPLACE FUNCTION private.emit_partner_network_event(p_subject_user_id uuid, p_event_type text, p_source_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'private', 'pg_temp'
AS $function$
begin
  if p_subject_user_id is null or p_source_id is null then return; end if;
  with recursive uplines(partner_user_id,level_no,visited) as (
    select r.partner_user_id,1,array[p_subject_user_id,r.partner_user_id]::uuid[]
      from public.partner_referrals r
     where r.referred_user_id=p_subject_user_id
    union all
    select r.partner_user_id,u.level_no+1,u.visited||r.partner_user_id
      from uplines u
      join public.partner_referrals r on r.referred_user_id=u.partner_user_id
     where u.level_no<4 and not (r.partner_user_id=any(u.visited))
  )
  insert into public.partner_network_events(partner_user_id,event_type,source_id)
  select partner_user_id,p_event_type,p_source_id from uplines
  on conflict(partner_user_id,event_type,source_id) do nothing;
end;
$function$;


revoke all on function private.emit_partner_network_event(uuid,text,uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capture_partner_network_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_subject uuid;
  v_source uuid;
  v_type text;
begin
  if tg_table_name='partner_referrals' then
    v_subject:=new.referred_user_id; v_source:=new.id; v_type:='referral_created';
  elsif tg_table_name='partner_applications' then
    if tg_op='UPDATE' and old.status is not distinct from new.status
       and old.ib_role is not distinct from new.ib_role then
      return new;
    end if;
    v_subject:=new.user_id; v_source:=new.id; v_type:='ib_profile_updated';
  elsif tg_table_name='partner_deposit_commissions' then
    v_subject:=new.referred_user_id; v_source:=new.wallet_transaction_id;
    v_type:='deposit_commission_'||coalesce(new.status,'updated');
  elsif tg_table_name='partner_commission_ledger' then
    if new.trade_id is null or coalesce(new.entry_source,'') not like 'bbook_trade_close%' then
      return new;
    end if;
    v_subject:=new.referred_user_id; v_source:=new.trade_id; v_type:='trade_commission_updated';
  else
    return new;
  end if;
  perform private.emit_partner_network_event(v_subject,v_type,v_source);
  return new;
end;
$function$;


revoke all on function private.capture_partner_network_event() from public,anon,authenticated;
drop trigger if exists trg_partner_network_referral_event on public.partner_referrals;
create trigger trg_partner_network_referral_event after insert on public.partner_referrals for each row execute function private.capture_partner_network_event();
drop trigger if exists trg_partner_network_application_event on public.partner_applications;
create trigger trg_partner_network_application_event after insert or update of status,ib_role on public.partner_applications for each row execute function private.capture_partner_network_event();
drop trigger if exists trg_partner_network_deposit_event on public.partner_deposit_commissions;
create trigger trg_partner_network_deposit_event after insert or update of status on public.partner_deposit_commissions for each row execute function private.capture_partner_network_event();
drop trigger if exists trg_partner_network_trade_event on public.partner_commission_ledger;
create trigger trg_partner_network_trade_event after insert on public.partner_commission_ledger for each row execute function private.capture_partner_network_event();
do $publication$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='partner_network_events') then
    alter publication supabase_realtime add table public.partner_network_events;
  end if;
end $publication$;

CREATE OR REPLACE FUNCTION private.partner_network_snapshot(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_role text;
  v_master_depth integer;
  v_can_recruit boolean := false;
  v_network jsonb := '[]'::jsonb;
  v_clients jsonb := '[]'::jsonb;
  v_summary jsonb;
begin
  if p_user is null or (auth.uid() is distinct from p_user and not public.is_bigbulls_admin()) then
    raise exception 'Not authorized to view this IB network';
  end if;

  select pa.ib_role into v_role
    from public.partner_applications pa
   where pa.user_id=p_user and pa.status='approved'
   order by pa.created_at desc limit 1;

  if v_role not in ('master','sub') then
    return jsonb_build_object(
      'can_recruit_sub_ibs',false,
      'summary',jsonb_build_object('sub_ib_count',0,'client_count',0,'deposits_usd',0,'trading_lots',0,'commission_usd',0,'pending_commission_usd',0),
      'network','[]'::jsonb,'clients','[]'::jsonb
    );
  end if;

  with recursive ancestors(user_id,depth,visited) as (
    select p_user,0,array[p_user]::uuid[]
    union all
    select r.partner_user_id,a.depth+1,a.visited||r.partner_user_id
      from ancestors a
      join public.partner_referrals r on r.referred_user_id=a.user_id
     where a.depth<4 and not (r.partner_user_id=any(a.visited))
  )
  select min(a.depth) into v_master_depth
    from ancestors a
    join public.partner_applications pa on pa.user_id=a.user_id
   where pa.status='approved' and pa.ib_role='master';

  v_can_recruit := v_master_depth is not null and v_master_depth<4;

  with recursive ib_nodes(ib_user_id,level_no,parent_user_id,path) as (
    select r.referred_user_id,1,r.partner_user_id,array[p_user,r.referred_user_id]::uuid[]
      from public.partner_referrals r
      join public.partner_applications pa on pa.user_id=r.referred_user_id
     where r.partner_user_id=p_user and pa.status='approved' and pa.ib_role='sub'
    union all
    select r.referred_user_id,n.level_no+1,r.partner_user_id,n.path||r.referred_user_id
      from ib_nodes n
      join public.partner_referrals r on r.partner_user_id=n.ib_user_id
      join public.partner_applications pa on pa.user_id=r.referred_user_id
     where n.level_no<4 and pa.status='approved' and pa.ib_role='sub'
       and not (r.referred_user_id=any(n.path))
  ),
  client_edges(ib_user_id,level_no,client_user_id,joined_at) as (
    select n.ib_user_id,n.level_no,r.referred_user_id,r.created_at
      from ib_nodes n
      join public.partner_referrals r on r.partner_user_id=n.ib_user_id
     where not exists (
       select 1 from public.partner_applications pa
        where pa.user_id=r.referred_user_id and pa.status='approved' and pa.ib_role='sub'
     )
  ),
  node_metrics as (
    select n.ib_user_id,n.level_no,n.parent_user_id,
      case when u.email is null then 'IB ••••'||right(n.ib_user_id::text,6)
        else left(split_part(u.email,'@',1),2)||'***@'||split_part(u.email,'@',2) end as masked_email,
      pa.referral_code,
      (select count(*) from client_edges ce where ce.ib_user_id=n.ib_user_id) as client_count,
      coalesce((select sum(w.amount_usd) from client_edges ce
        join public.wallet_transactions w on w.user_id=ce.client_user_id
       where ce.ib_user_id=n.ib_user_id and w.kind='deposit' and w.status in ('approved','completed')),0) as deposits_usd,
      coalesce((select sum(c.verified_lots) from client_edges ce
        join public.partner_commission_ledger c on c.referred_user_id=ce.client_user_id
       where ce.ib_user_id=n.ib_user_id and c.partner_user_id=n.ib_user_id
         and c.entry_source like 'bbook_trade_close%'),0) as trading_lots,
      coalesce((select sum(c.commission_usd) from client_edges ce
        join public.partner_commission_ledger c on c.referred_user_id=ce.client_user_id
       where ce.ib_user_id=n.ib_user_id and c.partner_user_id=p_user
         and c.entry_source like 'bbook_trade_close%'),0)
      + coalesce((select sum(dc.commission_amount_usd) from client_edges ce
        join public.partner_deposit_commissions dc on dc.referred_user_id=ce.client_user_id
       where ce.ib_user_id=n.ib_user_id and dc.partner_user_id=p_user and dc.status='paid'),0) as my_commission_usd,
      (select count(*) from ib_nodes child where child.parent_user_id=n.ib_user_id) as child_ib_count
    from ib_nodes n
    join public.partner_applications pa on pa.user_id=n.ib_user_id
    left join auth.users u on u.id=n.ib_user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'ib_ref','IB ••••'||right(m.ib_user_id::text,6),
    'masked_email',m.masked_email,
    'level',m.level_no,
    'parent_ib_ref',case when m.parent_user_id=p_user then 'You' else 'IB ••••'||right(m.parent_user_id::text,6) end,
    'referral_code',m.referral_code,
    'clients',m.client_count,
    'deposits_usd',m.deposits_usd,
    'trading_lots',m.trading_lots,
    'my_commission_usd',m.my_commission_usd,
    'child_ib_count',m.child_ib_count
  ) order by m.level_no,m.masked_email),'[]'::jsonb)
    into v_network
    from node_metrics m;

  with recursive ib_nodes(ib_user_id,level_no,parent_user_id,path) as (
    select r.referred_user_id,1,r.partner_user_id,array[p_user,r.referred_user_id]::uuid[]
      from public.partner_referrals r
      join public.partner_applications pa on pa.user_id=r.referred_user_id
     where r.partner_user_id=p_user and pa.status='approved' and pa.ib_role='sub'
    union all
    select r.referred_user_id,n.level_no+1,r.partner_user_id,n.path||r.referred_user_id
      from ib_nodes n join public.partner_referrals r on r.partner_user_id=n.ib_user_id
      join public.partner_applications pa on pa.user_id=r.referred_user_id
     where n.level_no<4 and pa.status='approved' and pa.ib_role='sub'
       and not (r.referred_user_id=any(n.path))
  ),
  client_edges as (
    select n.ib_user_id,n.level_no,r.referred_user_id client_user_id,r.created_at
      from ib_nodes n join public.partner_referrals r on r.partner_user_id=n.ib_user_id
     where not exists(select 1 from public.partner_applications pa
       where pa.user_id=r.referred_user_id and pa.status='approved' and pa.ib_role='sub')
  ),
  client_metrics as (
    select ce.*,
      case when u.email is null then 'Client ••••'||right(ce.client_user_id::text,6)
        else left(split_part(u.email,'@',1),2)||'***@'||split_part(u.email,'@',2) end masked_email,
      case when iu.email is null then 'IB ••••'||right(ce.ib_user_id::text,6)
        else left(split_part(iu.email,'@',1),2)||'***@'||split_part(iu.email,'@',2) end ib_masked_email,
      coalesce((select sum(w.amount_usd) from public.wallet_transactions w
        where w.user_id=ce.client_user_id and w.kind='deposit' and w.status in ('approved','completed')),0) deposits_usd,
      coalesce((select sum(c.verified_lots) from public.partner_commission_ledger c
        where c.partner_user_id=ce.ib_user_id and c.referred_user_id=ce.client_user_id
          and c.entry_source like 'bbook_trade_close%'),0) trading_lots,
      coalesce((select sum(c.commission_usd) from public.partner_commission_ledger c
        where c.partner_user_id=p_user and c.referred_user_id=ce.client_user_id
          and c.entry_source like 'bbook_trade_close%'),0)
      + coalesce((select sum(dc.commission_amount_usd) from public.partner_deposit_commissions dc
        where dc.partner_user_id=p_user and dc.referred_user_id=ce.client_user_id and dc.status='paid'),0)
        my_commission_usd
    from client_edges ce
    left join auth.users u on u.id=ce.client_user_id
    left join auth.users iu on iu.id=ce.ib_user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'client_ref',m.masked_email,
    'ib_ref',m.ib_masked_email,
    'level',m.level_no,
    'deposits_usd',m.deposits_usd,
    'trading_lots',m.trading_lots,
    'my_commission_usd',m.my_commission_usd,
    'joined_at',m.created_at,
    'active_real_account',exists(select 1 from public.trading_accounts a
      where a.user_id=m.client_user_id and a.account_mode='real' and a.status='approved'
        and a.archived_at is null and a.deleted_at is null)
  ) order by m.level_no,m.created_at desc),'[]'::jsonb)
    into v_clients
    from client_metrics m;

  with recursive ib_nodes(ib_user_id,level_no,parent_user_id,path) as (
    select r.referred_user_id,1,r.partner_user_id,array[p_user,r.referred_user_id]::uuid[]
      from public.partner_referrals r
      join public.partner_applications pa on pa.user_id=r.referred_user_id
     where r.partner_user_id=p_user and pa.status='approved' and pa.ib_role='sub'
    union all
    select r.referred_user_id,n.level_no+1,r.partner_user_id,n.path||r.referred_user_id
      from ib_nodes n join public.partner_referrals r on r.partner_user_id=n.ib_user_id
      join public.partner_applications pa on pa.user_id=r.referred_user_id
     where n.level_no<4 and pa.status='approved' and pa.ib_role='sub'
       and not (r.referred_user_id=any(n.path))
  ),
  client_ids as (
    select n.ib_user_id,r.referred_user_id client_user_id
      from ib_nodes n join public.partner_referrals r on r.partner_user_id=n.ib_user_id
     where not exists(select 1 from public.partner_applications pa
       where pa.user_id=r.referred_user_id and pa.status='approved' and pa.ib_role='sub')
  )
  select jsonb_build_object(
    'sub_ib_count',(select count(*) from ib_nodes),
    'client_count',(select count(*) from client_ids),
    'deposits_usd',coalesce((select sum(w.amount_usd) from client_ids c
      join public.wallet_transactions w on w.user_id=c.client_user_id
      where w.kind='deposit' and w.status in ('approved','completed')),0),
    'trading_lots',coalesce((select sum(c.verified_lots) from public.partner_commission_ledger c
      where c.partner_user_id=p_user and c.referred_user_id in (select client_user_id from client_ids)
        and c.entry_source like 'bbook_trade_close%'),0),
    'commission_usd',
      coalesce((select sum(c.commission_usd) from public.partner_commission_ledger c
        where c.partner_user_id=p_user and c.referred_user_id in (select client_user_id from client_ids)
          and c.entry_source like 'bbook_trade_close%'),0)
      + coalesce((select sum(dc.commission_amount_usd) from public.partner_deposit_commissions dc
        where dc.partner_user_id=p_user and dc.referred_user_id in (select client_user_id from client_ids)
          and dc.status='paid'),0),
    'pending_commission_usd',coalesce((select sum(dc.commission_amount_usd) from public.partner_deposit_commissions dc
      where dc.partner_user_id=p_user and dc.referred_user_id in (select client_user_id from client_ids)
        and dc.status='pending_pool'),0)
  ) into v_summary;

  return jsonb_build_object(
    'can_recruit_sub_ibs',v_can_recruit,
    'summary',coalesce(v_summary,'{}'::jsonb),
    'network',coalesce(v_network,'[]'::jsonb),
    'clients',coalesce(v_clients,'[]'::jsonb)
  );
end;
$function$;


revoke all on function private.partner_network_snapshot(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.partner_dashboard_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_partner public.partner_applications%rowtype;
  v_wallet public.partner_wallet_accounts%rowtype;
  v_result jsonb;
  v_network jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_partner from public.partner_applications where user_id=v_user order by created_at desc limit 1;
  if not found then
    return jsonb_build_object('partner',null,'wallet',jsonb_build_object('available_balance',0,'total_earned',0),
      'metrics',jsonb_build_object('active_clients',0,'total_referred',0,'total_lots',0),
      'referrals','[]'::jsonb,'commissions','[]'::jsonb,'payouts','[]'::jsonb,'transfers','[]'::jsonb,
      'network_summary',jsonb_build_object('sub_ib_count',0,'client_count',0,'deposits_usd',0,'trading_lots',0,'commission_usd',0,'pending_commission_usd',0),
      'network','[]'::jsonb,'network_clients','[]'::jsonb,'can_recruit_sub_ibs',false);
  end if;
  select * into v_wallet from public.partner_wallet_accounts where partner_user_id=v_user;
  v_network := private.partner_network_snapshot(v_user);
  select jsonb_build_object(
    'partner',jsonb_build_object('status',v_partner.status,'tier',v_partner.tier,'ib_role',v_partner.ib_role,'referral_code',v_partner.referral_code),
    'wallet',jsonb_build_object('available_balance',coalesce(v_wallet.available_balance,0),'total_earned',coalesce(v_wallet.total_earned,0),
      'total_paid',coalesce(v_wallet.total_paid,0),'total_transferred',coalesce(v_wallet.total_transferred,0)),
    'metrics',jsonb_build_object(
      'active_clients',(select count(*) from public.partner_referrals r where r.partner_user_id=v_user and exists(
        select 1 from public.trading_accounts a where a.user_id=r.referred_user_id and a.account_mode='real' and a.status='approved'
          and a.archived_at is null and a.deleted_at is null)),
      'total_referred',(select count(*) from public.partner_referrals where partner_user_id=v_user),
      'total_lots',coalesce((select sum(c.verified_lots) from public.partner_commission_ledger c
        where c.partner_user_id=v_user and c.entry_source like 'bbook_trade_close%'),0)),
    'referrals',coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id',r.referred_user_id,
        'masked_email',case when u.email is null then 'Client' else left(split_part(u.email,'@',1),2)||'***@'||split_part(u.email,'@',2) end,
        'joined_at',r.created_at,'ib_role',coalesce(pa.ib_role,'client'),
        'can_promote_sub_ib',coalesce((v_network->>'can_recruit_sub_ibs')::boolean,false)
          and coalesce(pa.ib_role,'normal')='normal' and pa.status='approved',
        'total_lots',coalesce(x.total_lots,0),'commission_usd',coalesce(x.commission_usd,0),
        'deposit_usd',coalesce(dep.deposit_usd,0),
        'active',exists(select 1 from public.trading_accounts a where a.user_id=r.referred_user_id
          and a.account_mode='real' and a.status='approved' and a.archived_at is null and a.deleted_at is null)
      ) order by r.created_at desc)
      from public.partner_referrals r
      left join auth.users u on u.id=r.referred_user_id
      left join public.partner_applications pa on pa.user_id=r.referred_user_id
      left join lateral (select sum(c.verified_lots) total_lots,sum(c.commission_usd) commission_usd
        from public.partner_commission_ledger c where c.partner_user_id=v_user and c.referred_user_id=r.referred_user_id
          and c.entry_source like 'bbook_trade_close%') x on true
      left join lateral (select sum(w.amount_usd) deposit_usd from public.wallet_transactions w
        where w.user_id=r.referred_user_id and w.kind='deposit' and w.status in ('approved','completed')) dep on true
      where r.partner_user_id=v_user
    ),'[]'::jsonb),
    'commissions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'client_ref','Client ••••'||right(c.referred_user_id::text,6),
        'masked_email',case when u.email is null then 'Client' else left(split_part(u.email,'@',1),2)||'***@'||split_part(u.email,'@',2) end,
        'masked_account',c.masked_account,'symbol',c.symbol,'lots',c.verified_lots,
        'commission_usd',c.commission_usd,'status',c.status,'created_at',c.created_at,
        'level',nullif(regexp_replace(coalesce(c.entry_source,''),'[^0-9]','','g'),'')::integer
      ) order by c.created_at desc)
      from (select * from public.partner_commission_ledger where partner_user_id=v_user
        and entry_source like 'bbook_trade_close%' order by created_at desc limit 100) c
      left join auth.users u on u.id=c.referred_user_id
    ),'[]'::jsonb),
    'payouts',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'amount',p.amount,'method',p.payout_method,
      'status',p.status,'created_at',p.created_at,'admin_note',p.admin_note) order by p.created_at desc)
      from public.partner_payout_requests p where p.partner_user_id=v_user),'[]'::jsonb),
    'transfers',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'amount',t.amount,'created_at',t.created_at,
      'account_id',t.trading_account_id) order by t.created_at desc)
      from public.partner_wallet_transfers t where t.partner_user_id=v_user),'[]'::jsonb),
    'network_summary',coalesce(v_network->'summary','{}'::jsonb),
    'network',coalesce(v_network->'network','[]'::jsonb),
    'network_clients',coalesce(v_network->'clients','[]'::jsonb),
    'can_recruit_sub_ibs',coalesce((v_network->>'can_recruit_sub_ibs')::boolean,false)
  ) into v_result;
  return v_result;
end;
$function$;


revoke all on function public.partner_dashboard_snapshot() from public,anon;
grant execute on function public.partner_dashboard_snapshot() to authenticated;

CREATE OR REPLACE FUNCTION public.partner_promote_sub_ib(p_referred_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_current public.partner_applications%rowtype;
  v_target public.partner_applications%rowtype;
  v_master_depth integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select * into v_current from public.partner_applications
   where user_id=v_user and status='approved' order by created_at desc limit 1;
  if not found or v_current.ib_role not in ('master','sub') then
    raise exception 'Only a Master IB or an approved Sub-IB can recruit another Sub-IB';
  end if;

  if not exists(select 1 from public.partner_referrals
    where partner_user_id=v_user and referred_user_id=p_referred_user_id) then
    raise exception 'You can only promote your own directly referred client';
  end if;

  with recursive ancestors(user_id,depth,visited) as (
    select v_user,0,array[v_user]::uuid[]
    union all
    select r.partner_user_id,a.depth+1,a.visited||r.partner_user_id
      from ancestors a join public.partner_referrals r on r.referred_user_id=a.user_id
     where a.depth<4 and not (r.partner_user_id=any(a.visited))
  )
  select min(a.depth) into v_master_depth
    from ancestors a join public.partner_applications pa on pa.user_id=a.user_id
   where pa.status='approved' and pa.ib_role='master';

  if v_master_depth is null or v_master_depth>=4 then
    raise exception 'The four-level Master IB recruitment limit has been reached';
  end if;

  select * into v_target from public.partner_applications
   where user_id=p_referred_user_id and status='approved'
   order by created_at desc limit 1 for update;
  if not found then raise exception 'The referred client must complete KYC and have an approved IB profile first'; end if;
  if v_target.ib_role='master' then raise exception 'A Master IB profile cannot be changed to a Sub-IB'; end if;
  if v_target.ib_role='sub' then
    return jsonb_build_object('success',true,'message','This client is already a Sub-IB');
  end if;

  update public.partner_applications set ib_role='sub'
   where id=v_target.id;
  return jsonb_build_object('success',true,'message','Sub-IB activated','level',v_master_depth+1);
end;
$function$;


revoke all on function public.partner_promote_sub_ib(uuid) from public,anon;
grant execute on function public.partner_promote_sub_ib(uuid) to authenticated;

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
  if p_ib_role='normal' and v_partner.ib_role='master' and exists(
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
$function$;


revoke all on function public.admin_set_partner_ib_role(uuid,text) from public,anon;
grant execute on function public.admin_set_partner_ib_role(uuid,text) to authenticated;
notify pgrst,'reload schema';