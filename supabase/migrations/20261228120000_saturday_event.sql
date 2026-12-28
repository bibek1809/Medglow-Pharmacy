-- MedGlow: every Saturday morning Supabase opens the website's timer page, and the website makes the schedule of the
-- next week if nobody has made it. It also deletes staff records older than three months.
-- 00:15 and 00:45 UTC are 6:00 and 6:30 am in Nepal. The second one only helps if the first one failed.
-- Run it once in Supabase -> SQL Editor. Running it again only replaces the same event. Not part of medglow-all.sql.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'medglow-saturday-schedule',
  '15,45 0 * * 6',
  $$ select net.http_get(url := 'https://medglowpharmacy.com.np/api/timer', timeout_milliseconds := 30000) $$
);
-- To see it:    select jobname, schedule, active from cron.job;
-- To remove it: select cron.unschedule('medglow-saturday-schedule');
