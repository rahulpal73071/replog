-- Update default Gemini model_id to gemini-3.5-flash-lite because older defaults
-- such as gemini-2.5-flash return 404 for newly issued Google AI Studio API keys.

alter table public.user_ai_settings
  alter column model_id set default 'gemini-3.5-flash-lite';

update public.user_ai_settings
set model_id = 'gemini-3.5-flash-lite'
where model_id = 'gemini-2.5-flash'
  and connection_status = 'unconfigured';
