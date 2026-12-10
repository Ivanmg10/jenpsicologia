// notion-databases: The databases she shared, with their columns. (supabase/functions/README.md)
import { notionDatabases } from '../_shared/notion/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('notion-databases', notionDatabases);
