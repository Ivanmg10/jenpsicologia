// notion-import: The one-time import of Pacientes and Sesiones Mensuales through her mapping. (supabase/functions/README.md)
import { notionImport } from '../_shared/notion/handlers.ts';
import { serve } from '../_shared/serve.ts';

serve('notion-import', notionImport);
