// All-day items belong to civil calendar dates. Converting their midnight to a
// viewer's time zone can incorrectly label Monday as Sunday.
const atNoon = date => new Date(date + 'T12:00:00Z');

export function shiftDay(date, offset) {
  const value = atNoon(date);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export function allDayRange(event) {
  const start = event.start.slice(0, 10);
  if (!event.end) return { start, until: shiftDay(start, 1) };
  const end = event.end.slice(0, 10);
  // At a later midnight the event has finished. An end during a day
  // (e.g. 23:59:59) includes that day. Equal dates describe a single day.
  const atBoundary = event.end.length === 10 || /^T00:00(?::00(?:\.0+)?)?(?:Z|[+-])/.test(event.end.slice(10));
  const until = end > start && atBoundary ? end : shiftDay(end < start ? start : end, 1);
  return { start, until };
}

export function civilDayInZone(instant, zone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone,
  }).formatToParts(new Date(instant));
  const part = name => parts.find(p => p.type === name).value;
  return part('year') + '-' + part('month') + '-' + part('day');
}

export function displayEventDate(event, viewerZone, options, includeRange = false) {
  if (!event.allDay) return new Intl.DateTimeFormat('en-US', { ...options, timeZone: viewerZone }).format(new Date(event.start));
  const dateFormat = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  const { start, until } = allDayRange(event);
  const last = shiftDay(until, -1);
  if (includeRange && start !== last) return dateFormat.formatRange(atNoon(start), atNoon(last));
  return dateFormat.format(atNoon(start));
}

export function hasAvailableDay(event, weekdays) {
  const { start, until } = allDayRange(event);
  const width = Math.min(7, (atNoon(until) - atNoon(start)) / 86_400_000);
  const first = atNoon(start).getUTCDay();
  for (let day = 0; day < width; day++) {
    if (weekdays.includes((first + day) % 7)) return true;
  }
  return false;
}

const utcStamp = value => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateStamp = value => value.replace(/-/g, '');
const escapeText = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

function foldLine(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let chunk = '', bytes = 0;
  for (const ch of line) {
    const width = encoder.encode(ch).length;
    if (bytes + width > 75) { parts.push(chunk); chunk = ' '; bytes = 1; }
    chunk += ch; bytes += width;
  }
  parts.push(chunk);
  return parts.join('\r\n');
}

export function calendarFile(events, generatedAt = Date.now()) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Event Calendar Starter//EN','CALSCALE:GREGORIAN'];
  for (const event of events) {
    lines.push('BEGIN:VEVENT', 'UID:' + encodeURIComponent(event.id) + '@classroom.example', 'DTSTAMP:' + utcStamp(generatedAt));
    if (event.allDay) {
      const { start, until } = allDayRange(event);
      lines.push('DTSTART;VALUE=DATE:' + dateStamp(start), 'DTEND;VALUE=DATE:' + dateStamp(until));
    } else {
      lines.push('DTSTART:' + utcStamp(event.start));
      if (event.end) lines.push('DTEND:' + utcStamp(event.end));
    }
    lines.push('SUMMARY:' + escapeText(event.title), 'LOCATION:' + escapeText(event.location), 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
