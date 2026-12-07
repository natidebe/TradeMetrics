# TradeMetrics

## Set up the hosted backend

1. Create a dedicated Supabase project.
2. In its SQL Editor, run [the full initial migration](supabase/migrations/0001_init.sql).
3. Under Authentication, create your email/password user with Auto Confirm enabled. Disable public sign-ups and leave session inactivity and maximum lifetime limits unset.
4. Put the project URL and publishable or anon key into .env.local. On another checkout, copy .env.example to .env.local first.
5. Run the query below in SQL Editor with your user UUID. Expect one row with ping 1, one profile and four sessions.

```sql
select public.ping() as ping,
       (select count(*) from public.profiles p where p.user_id = u.id) as profiles,
       (select count(*) from public.sessions s where s.user_id = u.id) as sessions
from auth.users u where u.id = '<your-user-uuid>'::uuid;
```

This checks provisioning. The authenticated two-user isolation check and application checks are pending. Frontend implementation follows hosted backend setup.
