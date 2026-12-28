-- 1. Somebody new can be on probation. The schedule never leaves them alone in a shift.
-- 2. Every Friday at 9:00 am in Nepal (and once more at 9:30) the website asks all employees by email for their wishes.
-- Safe to run more than once. It changes nothing for the people who are already on the staff list.
alter table public.employees add column if not exists on_probation boolean not null default false;
notify pgrst, 'reload schema';

-- pg_cron counts in UTC: 03:15 UTC is 9:00 am in Nepal. The Saturday event stays as it is.
select cron.schedule(
  'medglow-friday-wishes',
  '15,45 3 * * 5',
  $$ select net.http_get(url := 'https://medglowpharmacy.com.np/api/timer', timeout_milliseconds := 30000) $$
);
-- To see both:  select jobname, schedule, active from cron.job;
-- To remove it: select cron.unschedule('medglow-friday-wishes');
