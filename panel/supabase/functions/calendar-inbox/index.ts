// calendar-inbox: Events in her calendar around today that no session owns, for Registrar in Hoy. (supabase/functions/README.md)
import { calendarInboxHandler } from '../_shared/google/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('calendar-inbox', calendarInboxHandler);
