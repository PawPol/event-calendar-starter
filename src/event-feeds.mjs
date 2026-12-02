import { allDayRange, civilDayInZone } from '../public/calendar-dates.mjs';
import sample from '../data/classroom-events.json' with { type: 'json' };

export const sampleClock = sample.as_of;
export const providers = {
  mit: { name: 'MIT', host: 'calendar.mit.edu', zone: 'America/New_York' },
  stanford: { name: 'Stanford', host: 'events.stanford.edu', zone: 'America/Los_Angeles' },
};

export function words(value) {
  return String(value).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const instant = value => typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/i.test(value) && Number.isFinite(Date.parse(value));
export function upcoming(event, now = Date.now()) {
  const clock = event.source === 'sample' ? Date.parse(sampleClock) : now;
  if (event.allDay) {
    const zone = providers[event.source]?.zone ?? 'UTC';
    return civilDayInZone(clock, zone) < allDayRange(event).until;
  }
  return Date.parse(event.start) >= clock;
}
export function classroom(query = '') {
  const terms = words(query);
  return sample.events.map(event => ({ ...event, id: 'sample:' + event.id, source: 'sample', url: null }))
    .filter(event => upcoming(event) && terms.every(term => words([event.title, ...event.topics, event.location].join(' ')).includes(term)));
}

export function liveEvents(source, payload, now = Date.now()) {
  if (!Array.isArray(payload?.events)) throw Error('Calendar returned an unreadable list.');
  const found = new Map();
  for (const { event } of payload.events.slice(0, 35).filter(x => x && typeof x === 'object')) {
    if (!clean(event?.title, 180) || ['canceled','cancelled','postponed'].includes(String(event.status).toLowerCase())) continue;
    let link;
    try { link = new URL(event.localist_url); } catch { continue; }
    if (link.protocol !== 'https:' || link.host !== providers[source].host || link.username || link.password) continue;
    const topics = Object.values(event.filters ?? {}).filter(Array.isArray).flat().map(x => clean(x?.name, 55)).filter(Boolean).slice(0, 14);
    for (const wrapper of (Array.isArray(event.event_instances) ? event.event_instances : []).slice(0, 60)) {
      const occurrence = wrapper?.event_instance;
      if (!occurrence) continue;
      const allDay = occurrence.all_day === true;
      const valid = value => instant(value) || (allDay && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value);
      if (!valid(occurrence.start) || (occurrence.end && !valid(occurrence.end))) continue;
      if (occurrence.end && (allDay ? occurrence.end.slice(0,10) < occurrence.start.slice(0,10) :
        Date.parse(occurrence.end) < Date.parse(occurrence.start))) continue;
      const rawId = occurrence.id ?? (String(event.id ?? link.pathname) + '@' + occurrence.start);
      if (!['string','number'].includes(typeof rawId) || String(rawId).length > 380) continue;
      const id = source + ':' + rawId;
      const attendance = { virtual: 'online', inperson: 'inperson', hybrid: 'hybrid' }[event.experience] ?? 'unspecified';
      const item = { id, source, title: clean(event.title, 180), start: occurrence.start,
        end: occurrence.end || null, allDay, topics,
        location: clean(event.location_name || event.location, 140), format: attendance, url: link.href };
      if (upcoming(item, now)) found.set(id, item);
    }
  }
  return [...found.values()].sort((a,b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, 70);
}

async function readFeed(source, query, fetcher) {
  const provider = providers[source];
  const url = new URL('https://' + provider.host + '/api/2/events' + (query ? '/search' : ''));
  url.search = new URLSearchParams({ days: '90', pp: '35', sort: 'date', ...(query ? {search: query} : {}) });
  const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(5500),
    headers: { Accept: 'application/json', 'User-Agent': 'Event-Calendar-Classroom/1.0' } });
  if (!response.ok || !response.body) throw Error('Calendar is unavailable.');
  const limit = 2_000_000;
  if (Number(response.headers.get('content-length')) > limit) throw Error('Calendar response is too large.');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw Error('Calendar response is too large.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return liveEvents(source, JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

export async function discover(source, query, fetcher = fetch) {
  if (source === 'sample') return { source, query, events: classroom(query), fallback: false };
  if (!Object.hasOwn(providers, source)) throw Error('Choose a listed event source.');
  try {
    return { source, query, events: await readFeed(source, query, fetcher), fallback: false };
  } catch {
    return { source: 'sample', requested: source, query, events: classroom(query), fallback: true };
  }
}
