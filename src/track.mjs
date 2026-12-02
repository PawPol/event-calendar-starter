import { hasAvailableDay } from '../public/calendar-dates.mjs';
import { rank, observe } from './bandit.mjs';
import { classroom, discover, sampleClock, upcoming, words } from './event-feeds.mjs';

export const trackId = 'calendar';
const initialProfile = () => ({
  description: '', interests: '', exclude: '', format: 'any', weekdays: [],
  earliest: '', latest: '', timezone: 'America/Los_Angeles',
});
export function initialState() {
  return { profile: initialProfile(), catalog: { source: 'sample', query: '', events: classroom(), fallback: false },
    sequence: 0, offers: [], current: null, seen: [], votes: {}, agenda: [] };
}
function text(value, max, field) {
  if (typeof value !== 'string' || value.length > max) throw Error('Check ' + field + '.');
  return value.trim();
}
function profile(input) {
  const p = initialProfile();
  for (const key of ['description','interests','exclude']) p[key] = text(input[key] ?? '', key === 'description' ? 300 : 150, key);
  if (!['any','online','inperson'].includes(input.format ?? 'any')) throw Error('Choose a listed attendance format.');
  p.format = input.format ?? 'any';
  const days = input.weekdays ?? [];
  if (!Array.isArray(days) || days.length > 7 || !days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) throw Error('Choose valid days.');
  p.weekdays = [...new Set(days)].sort();
  p.earliest = text(input.earliest ?? '', 5, 'earliest time');
  p.latest = text(input.latest ?? '', 5, 'latest time');
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (p.earliest || p.latest) {
    if (!time.test(p.earliest) || !time.test(p.latest) || p.earliest >= p.latest) throw Error('Set both times, with the end later on the same day.');
  }
  p.timezone = text(input.timezone ?? p.timezone, 85, 'time zone');
  try { new Intl.DateTimeFormat('en', {timeZone: p.timezone}); } catch { throw Error('Enter an IANA time zone such as America/Los_Angeles.'); }
  return p;
}
const commonWords = new Set(words('I am a an the to in into and or of for at with my me is it want events enjoy like looking prefer especially love but'));
const themes = [
  ['robot','robotics','robots','engineering','electronics','sensor'],
  ['coding','programming','code','computer','software','technology'],
  ['art','arts','design','drawing','visual'],
  ['music','musical','sound','audio'],
  ['science','research','space','astronomy','physics'],
  ['film','cinema','movie','movies'],
  ['talk','lecture','seminar','presentation'],
  ['workshop','making','build','maker'],
];
function tokensFor(event) { return words([event.title, ...event.topics].join(' ')); }
function localTime(value, formatter) {
  const obj = Object.fromEntries(formatter.formatToParts(Date.parse(value)).map(({type,value}) => [type,value]));
  return { date: [obj.year,obj.month,obj.day].join('-'), day: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(obj.weekday),
    time: obj.hour + ':' + obj.minute };
}
function availability(event, p, formatter) {
  if (!p.weekdays.length && !p.earliest) return true;
  if (event.allDay) return !p.earliest && (!p.weekdays.length || hasAvailableDay(event, p.weekdays));
  const start = localTime(event.start, formatter);
  if (p.weekdays.length && !p.weekdays.includes(start.day)) return false;
  if (!p.earliest) return true;
  if (!event.end) return false;
  const end = localTime(event.end, formatter);
  return start.date === end.date && start.time >= p.earliest && end.time <= p.latest;
}
function matchesTopic(vocabulary, term) {
  if (vocabulary.has(term)) return true;
  return themes.some(theme => theme.includes(term) && theme.some(t => vocabulary.has(t)));
}
function candidates(state) {
  const p = state.profile;
  const wanted = new Set(words(p.interests + ' ' + p.description).filter(term => !commonWords.has(term)));
  const excluded = p.exclude.split(',').map(words).filter(term => term.length);
  const formatter = new Intl.DateTimeFormat('en-US',{timeZone:p.timezone,year:'numeric',month:'2-digit',day:'2-digit',
    weekday:'short',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
  const blocked = new Set(state.agenda.map(e => e.id));
  return state.catalog.events.flatMap(event => {
    const vocabulary = new Set(tokensFor(event));
    if (blocked.has(event.id) || !upcoming(event) || !availability(event, p, formatter) ||
        (p.format !== 'any' && ![p.format, 'hybrid'].includes(event.format)) ||
        excluded.some(term => term.every(t => matchesTopic(vocabulary,t)))) return [];
    const tags = themes.map(theme => Number(theme.some(term => vocabulary.has(term))));
    const common = [...wanted].filter(term => matchesTopic(vocabulary,term));
    const softFit = Math.min(2, common.length);
    // Equal-length vectors keep a longer list of tags from winning simply through uncertainty.
    const raw = [0.25, ...tags, Number(['online','hybrid'].includes(event.format)), softFit / 2];
    const norm = Math.hypot(...raw);
    const features = raw.map(value => value / norm);
    return [{ id:event.id, event, features, prior:0.33 * softFit, matches:common.slice(0,4) }];
  });
}
function requireOffer(state, id) {
  const offer = state.offers.find(o => o.id === id);
  if (!offer) throw Error('Choose an event recommendation issued to this account.');
  return offer;
}
export async function prepare(action, input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('An action needs an object.');
  if (action !== 'search') return input;
  return { catalog: await discover(text(input.source ?? 'sample', 20, 'source'), text(input.query ?? '', 100, 'search')) };
}
const short = n => Math.round((n || 0) * 1000) / 1000;
export function apply(state, action, input = {}) {
  switch (action) {
    case 'profile': {
      state.profile = profile(input);
      state.current = null; state.seen = [];
      return { activity: 'Updated event preferences' };
    }
    case 'search': {
      if (!Array.isArray(input.catalog?.events)) throw Error('Search for a listed event source.');
      state.catalog = input.catalog; state.seen = []; state.current = null;
      return;
    }
    case 'recommend': {
      const request = text(input.request ?? '', 85, 'recommendation request');
      if (request && state.offers.some(o => o.request === request)) return;
      const options = candidates(state);
      let available = options.filter(a => !state.seen.includes(a.id));
      if (input.newRound === true || !available.length) {
        state.seen = []; available = options;
      }
      if (!available.length) { state.current = null; return; }
      const arm = rank(available, state.votes)[0];
      const original = available.find(a => a.id === arm.id);
      const offer = { id:'offer-' + (++state.sequence), request, event:original.event, features:original.features,
        prior:short(original.prior), learned:short(arm.learned), exploration:short(arm.exploration), matches:original.matches, rating:null };
      state.current = offer.id; state.seen.push(offer.event.id);
      state.offers.push(offer);
      if (state.offers.length > 200) state.offers.shift();
      return;
    }
    case 'rate': {
      const offer = requireOffer(state, input.id);
      if (![1,-1].includes(input.reward)) throw Error('Choose Good fit or Poor fit.');
      if (offer.rating === input.reward) return;
      observe(state.votes, offer.id, {id:offer.event.id, features:offer.features, prior:offer.prior}, input.reward);
      offer.rating = input.reward;
      return {activity:'Rated an event recommendation'};
    }
    case 'save': {
      if (state.agenda.some(e => e.id === input.id)) return;
      const event = state.catalog.events.find(e => e.id === input.id) ?? state.offers.find(o => o.event.id === input.id)?.event;
      if (!event || !upcoming(event)) throw Error('Find an upcoming event before saving it.');
      if (state.agenda.length >= 100) throw Error('Remove an event before adding another.');
      state.agenda.push(event);
      return {activity:'Added an event to a calendar'};
    }
    case 'remove': {
      if (!state.agenda.some(e => e.id === input.id)) return;
      state.agenda = state.agenda.filter(e => e.id !== input.id);
      return {activity:'Removed an event from a calendar'};
    }
    default: throw Error('Unknown Event Calendar action.');
  }
}
export function view(state) {
  const options = candidates(state);
  const toOffer = o => o ? { id:o.id, event:o.event, prior:o.prior, learned:o.learned, exploration:o.exploration, matches:o.matches, rating:o.rating } : null;
  return {profile:state.profile, catalog: { ...state.catalog, events:options.map(a => a.event) },
    current:toOffer(state.offers.find(o => o.id === state.current)), history:state.offers.slice(-10).reverse().map(toOffer),
    agenda:state.agenda.slice().sort((a,b) => Date.parse(a.start) - Date.parse(b.start)),
    voteCount:Object.keys(state.votes).length, sampleClock};
}

export function studentCandidates(state) {
  return candidates(state).slice(0,8).map(({id,event,features,prior}) => ({
    id, label:event.title, features, prior, online:['online','hybrid'].includes(event.format),
    durationMinutes:event.end && !event.allDay ? (Date.parse(event.end) - Date.parse(event.start)) / 60000 : null,
  }));
}
