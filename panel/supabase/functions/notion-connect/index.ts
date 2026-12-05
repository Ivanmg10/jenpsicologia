// notion-connect: The Notion consent URL for the signed-in user, its state signed and bound to her. (supabase/functions/README.md)
import { notionConnect } from '../_shared/notion/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('notion-connect', notionConnect);
