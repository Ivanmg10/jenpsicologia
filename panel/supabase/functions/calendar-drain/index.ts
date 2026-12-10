// calendar-drain: Writes each queued session's event in her calendar (woken by pg_net and pg_cron). (supabase/functions/README.md)
import { calendarDrain } from '../_shared/google/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('calendar-drain', calendarDrain);
