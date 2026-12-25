-- Apply once on an empty Supabase project. Populate the single private row separately.
create schema if not exists manor_private;
revoke all on schema manor_private from public, anon, authenticated;
create table manor_private.board (
 id integer primary key check (id=1),
 edit_hash text not null check(length(edit_hash)=64),
 view_hash text not null check(length(view_hash)=64 and view_hash<>edit_hash),
 rev bigint not null default 0,
 payload jsonb
);
alter table manor_private.board enable row level security;
revoke all on manor_private.board from public, anon, authenticated;

alter table manor_private.board
 add column short_edit text not null default translate(encode(extensions.gen_random_bytes(16),'base64'),'+/=','-_'),
 add column short_view text not null default translate(encode(extensions.gen_random_bytes(16),'base64'),'+/=','-_'),
 add constraint distinct_links check (short_edit <> short_view and length(short_edit)=22 and length(short_view)=22);
create or replace function manor_private.sync_board(access_key text, seen bigint, proposed jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 digest text;
 b manor_private.board%rowtype;
 can_edit boolean;
 outcome text := 'ok';
begin
 if access_key is null or access_key !~ '^([0-9a-f]{64}|[A-Za-z0-9_-]{22})$' then return '{"status":"denied"}'::jsonb; end if;
 digest := encode(sha256(convert_to(access_key, 'UTF8')), 'hex');
 select * into b from manor_private.board where id=1 and (digest in (edit_hash,view_hash) or access_key in (short_edit,short_view));
 if not found then return '{"status":"denied"}'::jsonb; end if;
 can_edit := digest = b.edit_hash or access_key = b.short_edit;
 if proposed is not null then
   if not can_edit then return '{"status":"denied"}'::jsonb; end if;
   if jsonb_typeof(proposed) is distinct from 'object'
      or jsonb_typeof(proposed->'matches') is distinct from 'array'
      or jsonb_typeof(proposed->'title') is distinct from 'string'
      or (proposed->'rev') is distinct from to_jsonb(seen+1)
      or octet_length(proposed::text)>2000000 then return '{"status":"invalid"}'::jsonb; end if;
   update manor_private.board set payload=proposed, rev=rev+1
     where id=1 and rev=seen and (edit_hash=digest or short_edit=access_key) returning * into b;
   if not found then
     select * into b from manor_private.board where id=1 and (edit_hash=digest or short_edit=access_key);
     if not found then return '{"status":"denied"}'::jsonb; end if;
     outcome := 'conflict';
   end if;
 end if;
 return jsonb_build_object('status',outcome,'editor',can_edit,
   'links',case when can_edit and seen=-1 and proposed is null then jsonb_build_array(b.short_edit,b.short_view) end,'rev',b.rev,
   'data',case when proposed is null and b.rev is distinct from seen or outcome='conflict' then b.payload else null end);
end;
$$;
create or replace function public.manor_sync(access_key text, seen bigint, proposed jsonb default null)
returns jsonb language sql security invoker set search_path = '' as $$
 select manor_private.sync_board(access_key,seen,proposed);
$$;
revoke all on function manor_private.sync_board(text,bigint,jsonb),public.manor_sync(text,bigint,jsonb) from public,anon,authenticated;
grant usage on schema manor_private to anon;
grant execute on function manor_private.sync_board(text,bigint,jsonb),public.manor_sync(text,bigint,jsonb) to anon;
