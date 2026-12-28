-- Allow authenticated role to evaluate RLS helper in non-exposed `private` schema
grant usage on schema private to authenticated;
grant execute on function private.is_owner() to authenticated;
