-- Trigger functions never need to be callable through the API.
revoke execute on function public.articles_history() from public, anon, authenticated;
revoke execute on function public.profiles_audit() from public, anon, authenticated;
revoke execute on function public.articles_guard() from public, anon, authenticated;
revoke execute on function public.profiles_guard() from public, anon, authenticated;
