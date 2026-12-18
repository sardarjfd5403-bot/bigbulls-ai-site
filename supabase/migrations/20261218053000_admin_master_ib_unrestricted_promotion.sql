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
   where user_id=p_partner_user_id and status in ('approved','disabled')
   order by created_at desc limit 1 for update;
  if not found then raise exception 'Approved IB partner not found'; end if;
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
;\nrevoke all on function public.admin_set_partner_ib_role(uuid,text) from public,anon;\ngrant execute on function public.admin_set_partner_ib_role(uuid,text) to authenticated;\nnotify pgrst,'reload schema';