// google-calendars: The calendars she owns, for the picker. (supabase/functions/README.md)
import { googleCalendars } from '../_shared/google/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('google-calendars', googleCalendars);
