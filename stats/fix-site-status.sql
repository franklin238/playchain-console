-- Fix: a website with no request yet showed as "rejected". Run once in the SQL Editor.
create or replace function public.site_status(site text)
returns text language sql stable security definer set search_path = '' as $$
  select case when count(*) = 0 then 'none'
              when bool_or(status = 'approved') then 'approved'
              when bool_or(status = 'pending') then 'pending'
              else 'rejected' end
  from public.site_requests where origin = lower(site);
$$;
