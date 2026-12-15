-- Removes test messages only: those whose name starts with TEST-. Messages from real guests are never touched.
delete from public.guestbook_entries where name like 'TEST-%';
