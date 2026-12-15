-- Removes what `npm run test:rls` leaves behind: messages whose name starts with TEST-, and the rate limit counters.
delete from public.guestbook_entries where name like 'TEST-%';
truncate private.guestbook_rate_limits;
