-- Optional email address per user, used only when EMAIL_LOGIN_ENABLED=true (testing path).
-- Phone remains the primary identifier. Clients still cannot write this column (no UPDATE grant).
alter table public.users
  add column email text unique check (email is null or email = lower(email));
