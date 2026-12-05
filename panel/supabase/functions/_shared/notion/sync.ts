// One queued patient or session → its page in her Notion (Panel → Notion). Called by notion-drain per claimed row.

import type { NotionMapping, PaymentChoice } from '../contract.ts';
import { ProviderError } from '../errors.ts';
import type { Db, Entity, Job, Link } from '../types.ts';
import { isGone, type NotionApi } from './api.ts';
import { type PatientData, patientProperties, propertyHashes, type SessionData, sessionProperties } from './records.ts';

export interface NotionContext {
  owner: string;
  db: Db;
  api: NotionApi;
  mapping: NotionMapping;
  /** Her payment methods (settings.paymentMethods). */
  methods: readonly PaymentChoice[];
  /** Makes sure a data source has the panel's id column (addPanelColumn, once per run). */
  panelColumn(dataSourceId: string): Promise<void>;
}

/**
 * The text column the panel writes its record id in on every page it creates, so a retry after a lost answer (or a
 * link that failed to save) finds that page instead of making a second one. She may hide it in her views.
 */
export const PANEL_ID_COLUMN = 'ID del panel';

export async function addPanelColumn(api: NotionApi, dataSourceId: string): Promise<void> {
  const source = await api.dataSource(dataSourceId);
  if (!source.properties.some((p) => p.name === PANEL_ID_COLUMN)) await api.addTextProperty(dataSourceId, PANEL_ID_COLUMN);
}

/** 400 validation_error when the page sits in the trash: it can only be written after it comes back. */
const isTrashedPage = (error: unknown): boolean => error instanceof ProviderError && error.status === 400 && error.code === 'validation_error';

async function writePage(ctx: NotionContext, entity: Entity, id: string, dataSourceId: string, properties: Record<string, unknown>, trashed: boolean, link: Link | null): Promise<string> {
  const hashes = await propertyHashes(properties);
  const save = (pageId: string) => ctx.db.saveLink(ctx.owner, 'notion', { entity, entity_id: id, external_id: pageId, meta: { hashes, trashed } });
  if (link) {
    const before = (link.meta.hashes ?? {}) as Record<string, string>;
    const changed = Object.fromEntries(Object.entries(properties).filter(([key]) => before[key] !== hashes[key]));
    const wasTrashed = link.meta.trashed === true;
    if (Object.keys(changed).length === 0 && wasTrashed === trashed) return link.external_id;
    try {
      try {
        await ctx.api.updatePage(link.external_id, { properties: changed, ...(wasTrashed !== trashed ? { in_trash: trashed } : {}) });
      } catch (error) {
        // She put the page in the trash herself: the panel still has the record, so it comes back with it.
        if (!isTrashedPage(error) || trashed) throw error;
        await ctx.api.updatePage(link.external_id, { properties, in_trash: false });
      }
      await save(link.external_id);
      return link.external_id;
    } catch (error) {
      if (!isGone(error)) throw error;
      // Deleted for good in Notion: the record gets a new page.
    }
  }
  await ctx.panelColumn(dataSourceId);
  const [made] = await ctx.api.findByText(dataSourceId, PANEL_ID_COLUMN, id);
  if (made) {
    await ctx.api.updatePage(made.id, { properties, ...(trashed ? { in_trash: true } : {}) });
    await save(made.id);
    return made.id;
  }
  const page = await ctx.api.createPage(dataSourceId, { ...properties, [PANEL_ID_COLUMN]: { rich_text: [{ text: { content: id } }] } });
  if (trashed) await ctx.api.updatePage(page.id, { in_trash: true });
  await save(page.id);
  return page.id;
}

async function trash(ctx: NotionContext, entity: Entity, id: string, link: Link | null): Promise<void> {
  if (!link) return;
  try {
    await ctx.api.updatePage(link.external_id, { in_trash: true });
  } catch (error) {
    // Gone for good, or already in the trash (she put it there herself; Notion then refuses any edit): either way done.
    if (!isGone(error) && !isTrashedPage(error)) throw error;
  }
  await ctx.db.deleteLink(ctx.owner, 'notion', entity, id);
}

/** A deleted patient's page goes to the trash; an archived one's too, and comes back if she restores the patient. */
async function syncPatient(ctx: NotionContext, id: string): Promise<string | null> {
  const patient = (await ctx.db.record(ctx.owner, 'patient', id)) as PatientData | null;
  const link = await ctx.db.link(ctx.owner, 'notion', 'patient', id);
  if (!patient) {
    await trash(ctx, 'patient', id, link);
    return null;
  }
  return writePage(ctx, 'patient', id, ctx.mapping.patients.dataSourceId, patientProperties(patient, ctx.mapping), patient.archived === true, link);
}

async function syncSession(ctx: NotionContext, id: string): Promise<void> {
  const session = (await ctx.db.record(ctx.owner, 'session', id)) as SessionData | null;
  const link = await ctx.db.link(ctx.owner, 'notion', 'session', id);
  if (!session) return trash(ctx, 'session', id, link);
  // The Pacientes relation needs the patient's page: a patient added in the panel gets hers first.
  const patientPage = (await ctx.db.link(ctx.owner, 'notion', 'patient', session.patientId))?.external_id ?? (await syncPatient(ctx, session.patientId));
  await writePage(ctx, 'session', id, ctx.mapping.sessions.dataSourceId, sessionProperties(session, patientPage, ctx.mapping, ctx.methods), false, link);
}

export async function syncNotionRecord(job: Job, ctx: NotionContext): Promise<void> {
  if (job.entity === 'patient') await syncPatient(ctx, job.entity_id);
  else await syncSession(ctx, job.entity_id);
}
