-- Service-role-only RPCs to access private.user_ai_secrets without exposing `private` schema in PostgREST.

create or replace function public.service_upsert_user_ai_secret(
  p_user_id uuid,
  p_encrypted_key text,
  p_iv text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.user_ai_secrets (user_id, encrypted_key, iv, key_version, updated_at)
  values (p_user_id, p_encrypted_key, p_iv, 1, now())
  on conflict (user_id) do update set
    encrypted_key = excluded.encrypted_key,
    iv = excluded.iv,
    updated_at = now();
end;
$$;

revoke all on function public.service_upsert_user_ai_secret(uuid, text, text) from public, anon, authenticated;
grant execute on function public.service_upsert_user_ai_secret(uuid, text, text) to service_role;

create or replace function public.service_get_user_ai_secret(
  p_user_id uuid
)
returns table (
  encrypted_key text,
  iv text,
  key_version integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select s.encrypted_key, s.iv, s.key_version
  from private.user_ai_secrets s
  where s.user_id = p_user_id;
end;
$$;

revoke all on function public.service_get_user_ai_secret(uuid) from public, anon, authenticated;
grant execute on function public.service_get_user_ai_secret(uuid) to service_role;

create or replace function public.service_delete_user_ai_secret(
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.user_ai_secrets where user_id = p_user_id;
end;
$$;

revoke all on function public.service_delete_user_ai_secret(uuid) from public, anon, authenticated;
grant execute on function public.service_delete_user_ai_secret(uuid) to service_role;
