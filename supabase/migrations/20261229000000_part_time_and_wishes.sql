-- 1. Part-time employees: they check in and out, but they are not on the weekly schedule.
-- 2. A wish remembers who wrote it, when a senior, a head or an admin did it for somebody else.
-- Run this BEFORE the new version of the website goes live. Safe to run more than once. It changes nothing for the people and wishes that are already there.
alter table public.employees add column if not exists part_time boolean not null default false;
alter table public.staff_wishes add column if not exists written_by text not null default '';
notify pgrst, 'reload schema';
