// Notion API, the calls the connector makes (version 2026-03-11: data sources, in_trash).
// https://developers.notion.com/reference/versioning ; https://developers.notion.com/docs/upgrade-guide-2025-09-03

import type { NotionDataSource } from '../contract.ts';
import { ProviderError, providerError } from '../errors.ts';
import type { Access } from '../types.ts';

export const NOTION_VERSION = '2026-03-11';

/** 180 requests a minute per connection outside Business plans (https://developers.notion.com/reference/request-limits):
 *  one every 340 ms stays under it whatever her plan. */
export const NOTION_SPACING_MS = 340;

export interface NotionPropertyValue {
  id: string;
  type: string;
  [value: string]: unknown;
}

export interface NotionPage {
  id: string;
  url?: string;
  in_trash?: boolean;
  properties: Record<string, NotionPropertyValue>;
}

interface List<T> {
  results: T[];
  has_more: boolean;
  next_cursor: string | null;
}

interface RawDataSource {
  id: string;
  title?: { plain_text?: string }[];
  url?: string | null;
  in_trash?: boolean;
  properties: Record<string, { id: string; name: string; type: string; select?: { options?: { name: string }[] }; status?: { options?: { name: string }[] }; relation?: { data_source_id?: string } }>;
}

/** A missing or unshared page (404 object_not_found). */
export const isGone = (error: unknown): boolean => error instanceof ProviderError && error.status === 404;

export function dataSourceInfo(raw: RawDataSource): NotionDataSource & { relations: Record<string, string> } {
  const relations: Record<string, string> = {};
  const properties = Object.values(raw.properties).map((p) => {
    if (p.type === 'relation' && p.relation?.data_source_id) relations[p.id] = p.relation.data_source_id;
    const options = (p.select ?? p.status)?.options?.map((o) => o.name);
    return { id: p.id, name: p.name, type: p.type, ...(options ? { options } : {}) };
  });
  return { id: raw.id, title: (raw.title ?? []).map((t) => t.plain_text ?? '').join('').trim(), url: raw.url ?? null, properties, relations };
}

// Fields are declared, not parameter properties: an admin script (scripts/backfill.ts) runs this under Node's type stripping.
export class NotionApi {
  private last = 0;
  private readonly fetcher: typeof fetch;
  private readonly api: string;
  private readonly access: Access;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => Date;

  constructor(fetcher: typeof fetch, api: string, access: Access, sleep: (ms: number) => Promise<void>, now: () => Date) {
    this.fetcher = fetcher;
    this.api = api;
    this.access = access;
    this.sleep = sleep;
    this.now = now;
  }

  private async call<T>(method: string, path: string, body?: unknown, renewed = false): Promise<T> {
    const wait = this.last + NOTION_SPACING_MS - this.now().getTime();
    if (wait > 0) await this.sleep(wait);
    this.last = this.now().getTime();
    const response = await this.fetcher(this.api + path, {
      method,
      headers: {
        Authorization: `Bearer ${await this.access.token()}`,
        'Notion-Version': NOTION_VERSION,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    // 401 unauthorized: the access token is no longer valid; the refresh token gets a new pair.
    if (response.status === 401 && !renewed) {
      await this.access.renew();
      return this.call(method, path, body, true);
    }
    if (!response.ok) throw await providerError('notion', response);
    return (await response.json()) as T;
  }

  private async all<T>(method: string, path: string, body: Record<string, unknown>): Promise<T[]> {
    const out: T[] = [];
    let cursor: string | null = null;
    do {
      const page: List<T> = await this.call<List<T>>(method, path, { ...body, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
      out.push(...page.results);
      cursor = page.has_more ? page.next_cursor : null;
    } while (cursor);
    return out;
  }

  /** The data sources she shared (search, filter object = data_source): https://developers.notion.com/reference/post-search */
  async dataSources(): Promise<NotionDataSource[]> {
    const raw = await this.all<RawDataSource>('POST', '/search', { filter: { property: 'object', value: 'data_source' } });
    return raw.filter((d) => !d.in_trash).map((d) => {
      const { relations: _, ...info } = dataSourceInfo(d);
      return info;
    });
  }

  /** https://developers.notion.com/reference/retrieve-a-data-source */
  async dataSource(id: string): Promise<ReturnType<typeof dataSourceInfo>> {
    return dataSourceInfo(await this.call<RawDataSource>('GET', `/data_sources/${id}`));
  }

  /** Every page of a data source: https://developers.notion.com/reference/query-a-data-source */
  query(id: string): Promise<NotionPage[]> {
    return this.all<NotionPage>('POST', `/data_sources/${id}/query`, {});
  }

  /** Pages whose text property `name` equals `value` (by name; pages in the trash are not returned). */
  findByText(dataSourceId: string, name: string, value: string): Promise<NotionPage[]> {
    return this.all<NotionPage>('POST', `/data_sources/${dataSourceId}/query`, { filter: { property: name, rich_text: { equals: value } } });
  }

  /** Adds a text column: https://developers.notion.com/reference/update-a-data-source */
  async addTextProperty(dataSourceId: string, name: string): Promise<void> {
    await this.call('PATCH', `/data_sources/${dataSourceId}`, { properties: { [name]: { name, type: 'rich_text', rich_text: {} } } });
  }

  /** One property of a page and nothing else; `propertyId` URL-encoded as the API returns it.
   *  https://developers.notion.com/reference/retrieve-a-page-property */
  pageProperty(pageId: string, propertyId: string): Promise<NotionPropertyValue> {
    return this.call('GET', `/pages/${pageId}/properties/${propertyId}`);
  }

  /** https://developers.notion.com/reference/post-page */
  createPage(dataSourceId: string, properties: Record<string, unknown>): Promise<{ id: string }> {
    return this.call('POST', '/pages', { parent: { type: 'data_source_id', data_source_id: dataSourceId }, properties });
  }

  /** Properties left out keep their value; in_trash moves the page to the trash or back.
   *  https://developers.notion.com/reference/patch-page */
  async updatePage(id: string, body: { properties?: Record<string, unknown>; in_trash?: boolean }): Promise<void> {
    await this.call('PATCH', `/pages/${id}`, body);
  }
}
