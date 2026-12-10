// google-disconnect: Revokes the Google grant and forgets the connection. (supabase/functions/README.md)
import { googleDisconnect } from '../_shared/google/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('google-disconnect', googleDisconnect);
