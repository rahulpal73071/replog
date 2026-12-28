alter table public.user_ai_settings
  alter column model_id set default 'gemini-flash-lite-latest';

update public.user_ai_settings
set model_id = 'gemini-flash-lite-latest'
where model_id in ('gemini-2.5-flash', 'gemini-3.5-flash-lite')
  and connection_status = 'unconfigured';
