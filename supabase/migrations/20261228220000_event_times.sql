-- The three weekly events of the staff portal. Each opens the website, which sends the emails (app/api/timer).
-- pg_cron counts in UTC, Nepal is 5 hours 45 minutes ahead. The second time only helps if the first one failed.
--   Friday 8:00 and 8:30 am    all employees: please send your wishes by 8 pm
--   Friday 9:00 and 9:30 pm    super admin: only if wishes clash
--   Saturday 10:00 and 10:30 am  all employees: the schedule of the next week
-- Safe to run more than once: the same name replaces the old time. It replaces the times in the two older event files.
select cron.schedule('medglow-friday-wishes', '15,45 2 * * 5', $$ select net.http_get(url := 'https://medglowpharmacy.com.np/api/timer', timeout_milliseconds := 30000) $$);
select cron.schedule('medglow-friday-clash', '15,45 15 * * 5', $$ select net.http_get(url := 'https://medglowpharmacy.com.np/api/timer', timeout_milliseconds := 30000) $$);
select cron.schedule('medglow-saturday-schedule', '15,45 4 * * 6', $$ select net.http_get(url := 'https://medglowpharmacy.com.np/api/timer', timeout_milliseconds := 30000) $$);
-- To see them:  select jobname, schedule, active from cron.job;
