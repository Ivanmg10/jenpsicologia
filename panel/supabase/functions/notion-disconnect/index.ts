// notion-disconnect: Revokes the Notion token and forgets the connection. (supabase/functions/README.md)
import { notionDisconnect } from '../_shared/notion/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('notion-disconnect', notionDisconnect);
