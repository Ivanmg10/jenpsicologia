// google-callback: Where Google returns her browser after consent: stores the tokens, back to Ajustes > Conexiones > Calendario. (supabase/functions/README.md)
import { googleCallback } from '../_shared/google/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('google-callback', googleCallback);
