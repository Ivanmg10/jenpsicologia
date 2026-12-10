// google-connect: The Google consent URL for the signed-in user, its state signed and bound to her. (supabase/functions/README.md)
import { googleConnect } from '../_shared/google/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('google-connect', googleConnect);
