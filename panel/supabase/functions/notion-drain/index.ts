// notion-drain: Writes each queued patient or session to its Notion page (woken by pg_net and pg_cron). (supabase/functions/README.md)
import { notionDrain } from '../_shared/notion/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('notion-drain', notionDrain);
