// reminder-drain: Emails each upcoming session's reminder within her window, once (woken by pg_cron). (supabase/functions/README.md)
import { reminderDrain } from '../_shared/reminders.ts';
import { serve } from '../_shared/serve.ts';

serve('reminder-drain', reminderDrain);
