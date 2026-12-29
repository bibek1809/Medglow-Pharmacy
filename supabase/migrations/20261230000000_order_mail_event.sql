-- The shop gets an email about a new order only when the customer did not open it in WhatsApp within 5 minutes,
-- or when nobody accepted a WhatsApp order for one hour. This event looks every 5 minutes.
-- It opens the website only while an order waits, so a day without orders costs nothing. The website decides about the email (lib/orders.ts).
-- Safe to run more than once: the same name replaces the old event. It changes no order.
select cron.schedule('medglow-order-emails', '*/5 * * * *', $$
  select net.http_get(url := 'https://medglowpharmacy.com.np/api/timer/orders', timeout_milliseconds := 30000)
  where exists (
    select 1 from public.website_orders
    where status = 'received' and deleted_at is null and not is_test
      and created_at > now() - interval '2 days' and created_at < now() - interval '5 minutes'
      and not status_history @> '[{"status": "mailed"}]'::jsonb
  )
$$);
-- To see it:  select jobname, schedule, active from cron.job;
