// notion-callback: Where Notion returns her browser after consent: stores the tokens, back to Ajustes > Conexiones > Notion. (supabase/functions/README.md)
import { notionCallback } from '../_shared/notion/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('notion-callback', notionCallback);
