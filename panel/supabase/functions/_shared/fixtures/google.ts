// Google responses recorded in the shapes the API reference shows (fictional practice, invented addresses).
// https://developers.google.com/identity/protocols/oauth2/web-server ; https://developers.google.com/workspace/calendar/api/v3/reference

export const tokenResponse = {
  access_token: 'ya29.a0-test-access',
  expires_in: 3599,
  refresh_token: '1//0g-test-refresh',
  scope: 'https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  token_type: 'Bearer',
};

export const refreshResponse = {
  access_token: 'ya29.a0-test-renewed',
  expires_in: 3599,
  scope: tokenResponse.scope,
  token_type: 'Bearer',
};

export const invalidGrant = { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' };

export const calendarList = {
  kind: 'calendar#calendarList',
  etag: '"p33g9vqbs2ue8o0o"',
  nextSyncToken: 'CPjM-test',
  items: [
    { kind: 'calendar#calendarListEntry', id: 'consulta.eden@example.test', summary: 'consulta.eden@example.test', timeZone: 'Europe/Madrid', accessRole: 'owner', primary: true },
    { kind: 'calendar#calendarListEntry', id: 'c_8a1b2c3d@group.calendar.google.com', summary: 'Sesiones', timeZone: 'Europe/Madrid', accessRole: 'owner' },
  ],
};

export const primaryEntry = calendarList.items[0];

const error = (code: number, reason: string, message: string) => ({ error: { errors: [{ domain: 'global', reason, message }], code, message } });
export const duplicate = error(409, 'duplicate', 'The requested identifier already exists.');
export const notFound = error(404, 'notFound', 'Not Found');
export const deleted = error(410, 'deleted', 'Resource has been deleted');
export const rateLimited = error(403, 'rateLimitExceeded', 'Rate Limit Exceeded');
export const authError = { error: { errors: [{ domain: 'global', reason: 'authError', message: 'Invalid Credentials', locationType: 'header', location: 'Authorization' }], code: 401, message: 'Invalid Credentials' } };
export const backendError = error(500, 'backendError', 'Backend Error');

const event = (id: string, summary: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({
  kind: 'calendar#event',
  etag: '"3181161784712000"',
  id,
  status: 'confirmed',
  htmlLink: `https://www.google.com/calendar/event?eid=${id}`,
  summary,
  creator: { email: 'consulta.eden@example.test', self: true },
  organizer: { email: 'consulta.eden@example.test', self: true },
  start: { dateTime: start, timeZone: 'Europe/Madrid' },
  end: { dateTime: end, timeZone: 'Europe/Madrid' },
  iCalUID: `${id}@google.com`,
  eventType: 'default',
  ...extra,
});

export const eventsList = {
  kind: 'calendar#events',
  summary: 'consulta.eden@example.test',
  timeZone: 'Europe/Madrid',
  accessRole: 'owner',
  items: [
    event('handmade1', 'Lucía Fernández', '2026-11-23T10:00:00+01:00', '2026-11-23T11:00:00+01:00'),
    event('handmade2', 'Pablo', '2026-11-24T17:00:00+01:00', '2026-11-24T17:50:00+01:00'),
    { ...event('allday', 'Festivo', '', ''), start: { date: '2026-11-25' }, end: { date: '2026-11-26' } },
    event('edenabc', 'Sesión · M. G. N.', '2026-11-24T12:00:00+01:00', '2026-11-24T13:00:00+01:00', { extendedProperties: { private: { edenSession: 's-1' } } }),
    event('invite', 'Reunión del colegio', '2026-11-26T09:00:00+01:00', '2026-11-26T10:00:00+01:00', { organizer: { email: 'otra@example.test' } }),
    event('linked', 'Clara', '2026-11-27T09:00:00+01:00', '2026-11-27T10:00:00+01:00'),
    event('late', 'Sergio', '2026-12-20T09:00:00+01:00', '2026-12-20T10:00:00+01:00'),
  ],
};
