import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, initialState, prepare, studentCandidates, view } from '../src/track.mjs';
import { classroom, discover, liveEvents } from '../src/event-feeds.mjs';

function request(state, key) { apply(state,'recommend',{request:key}); return view(state).current; }

test('The first app session includes six usable events offline, including a single engineering search result', () => {
  const s=initialState();
  assert.equal(view(s).catalog.events.length,6);
  assert.equal(classroom('engineering')[0].title,'Robotics Open Bench');
  assert.ok(!classroom().some(e=>e.title.includes('Earlier')));
  assert.ok(studentCandidates(s).every(a=>a.label && a.features.length));
});
test('Confirmed attendance, exclusions and complete time window limit eligible events in the chosen zone', () => {
  const s=initialState();
  apply(s,'profile',{description:'I enjoy music',exclude:'film',format:'online',timezone:'America/Los_Angeles',
    weekdays:[4],earliest:'09:00',latest:'10:15'});
  // Thursday, Jan 14: Constellation ends at 10:00 local, Sound Lab at 10:30.
  assert.deepEqual(view(s).catalog.events.map(e=>e.title),['Code a Constellation']);
  assert.deepEqual(studentCandidates(s).map(e=>e.label),['Code a Constellation']);
  assert.throws(()=>apply(s,'profile',{earliest:'18:10',latest:'10:10'}));
  assert.throws(()=>apply(s,'profile',{timezone:'Impossible/City'}));
  apply(s,'profile',{exclude:'unknown',weekdays:[6]});
  assert.equal(request(s,'empty'),null);
});
test('User-stated subject influences the cold-start recommendation', () => {
  const a=initialState(),b=initialState();
  apply(a,'profile',{description:'I enjoy art and design'});apply(b,'profile',{interests:'music'});
  assert.equal(request(a,'art').event.title,'Art After Hours');
  assert.equal(request(b,'music').event.title,'Electronic Sound Lab');
  assert.equal(view(a).voteCount,0);
});
test('A corrected vote replaces the issued observation, an identical retry contributes once, and saving does not vote', () => {
  const s=initialState();const first=request(s,'abc');
  apply(s,'recommend',{request:'abc'});assert.equal(view(s).history.length,1);
  assert.throws(()=>apply(s,'rate',{id:'forged',reward:1}));
  assert.throws(()=>apply(s,'rate',{id:first.id,reward:0}));
  apply(s,'rate',{id:first.id,reward:1});apply(s,'rate',{id:first.id,reward:1});
  apply(s,'rate',{id:first.id,reward:-1});
  assert.equal(view(s).voteCount,1);assert.equal(view(s).current.rating,-1);
  assert.equal(apply(s,'save',{id:first.event.id}).activity,'Added an event to a calendar');
  assert.equal(apply(s,'save',{id:first.event.id}),undefined);
  assert.equal(view(s).agenda.length,1);assert.equal(view(s).voteCount,1);
  assert.ok(!studentCandidates(s).some(e=>e.id===first.event.id));
  apply(s,'remove',{id:first.event.id});assert.equal(view(s).agenda.length,0);
  assert.equal(view(JSON.parse(JSON.stringify(s))).history[0].rating,-1);
});
test('Two identical users get different next offers when only their rating changes', async () => {
  const next=[];
  for(const reward of [1,-1]){
    const s=initialState();apply(s,'profile',{interests:'robotics'});
    apply(s,'search',await prepare('search',{source:'sample',query:'engineering'}));
    const first=request(s,'first');assert.equal(first.event.title,'Robotics Open Bench');
    apply(s,'rate',{id:first.id,reward});
    apply(s,'search',await prepare('search',{source:'sample',query:''}));
    next.push(request(s,'second').event.title);
  }
  assert.deepEqual(next,['Build a Sensor','Code a Constellation']);
});
test('Previously shown events rotate and fresh rounds reopen earlier options', async () => {
  const s=initialState();apply(s,'search',await prepare('search',{query:'online'}));
  const first=request(s,'first');const second=request(s,'second');assert.notEqual(first.event.id,second.event.id);
  apply(s,'recommend',{request:'third',newRound:true});assert.equal(view(s).current.event.id, first.event.id);
});
test('Campus feed rejects old, canceled and unlinked entries and respects provider origin', () => {
  const example={title:'Live campus event',filters:{types:[{name:'Engineering'}]},localist_url:'https://events.stanford.edu/event/lab',
    experience:'hybrid',event_instances:[{event_instance:{id:2,start:'2030-01-02T12:00:00Z',end:'2030-01-02T13:00:00Z'}},
    {event_instance:{id:1,start:'2020-01-01T12:00:00Z'}}]};
  const events=liveEvents('stanford',{events:[example,{event:example},{event:{...example,status:'canceled'}},
    {event:{...example,localist_url:'https://elsewhere.example/'}}]},Date.parse('2026-01-01'));
  assert.equal(events.length,1);assert.equal(events[0].id,'stanford:2');assert.equal(events[0].format,'hybrid');
});
test('Outage is clearly attributed to the offline classroom source; valid empty live search stays empty', async () => {
  const outage=await discover('mit','engineering',async()=>{throw Error('Offline');});
  assert.equal(outage.fallback,true);assert.equal(outage.requested,'mit');assert.equal(outage.source,'sample');
  assert.equal(outage.events[0].title,'Robotics Open Bench');
  let seen;
  const empty=await discover('stanford','robotics',async url=>{seen=url;return Response.json({events:[]});});
  assert.equal(seen.origin,'https://events.stanford.edu');assert.equal(seen.searchParams.get('search'),'robotics');
  assert.equal(empty.source,'stanford');assert.equal(empty.fallback,false);assert.equal(empty.events.length,0);
  await assert.rejects(()=>discover('madeup',''));
});

test('An all-day MIT event stays available until the publisher day ends and keeps its date in California', async () => {
  const { displayEventDate, calendarFile } = await import('../public/calendar-dates.mjs');
  const t = Date.parse;
  const listing = {title:'Open studio', localist_url:'https://calendar.mit.edu/event/studio',
    event_instances:[{event_instance:{id:'exhibit',all_day:true,start:'2030-01-04T00:00:00-05:00', end:null}}]};
  const feed = {events:[{event:listing}]};
  const [item] = liveEvents('mit',feed,t('2030-01-04T17:00:00Z')); // noon in Boston
  assert.ok(item);
  assert.equal(liveEvents('mit',feed,t('2030-01-05T04:59:59Z')).length,1);
  assert.equal(liveEvents('mit',feed,t('2030-01-05T05:00:00Z')).length,0);
  assert.equal(displayEventDate(item,'America/Los_Angeles',{weekday:'long',day:'numeric',month:'long'}),'Friday, January 4');
  const ics = calendarFile([item],t('2030-01-01T00:00:00Z'));
  assert.match(ics,/DTSTART;VALUE=DATE:20300104\r\nDTEND;VALUE=DATE:20300105\r\n/);
  assert.doesNotMatch(ics,/DTSTART:20300104T/);
  const s = initialState(); s.catalog = {source:'mit',events:[item],query:'',fallback:false};
  apply(s,'profile',{weekdays:[5],timezone:'America/Los_Angeles'});
  assert.deepEqual(view(s).catalog.events.map(e=>e.id),['mit:exhibit']);
  apply(s,'profile',{weekdays:[4],timezone:'America/Los_Angeles'});assert.equal(view(s).catalog.events.length,0);
});
test('A multiday all-day listing crosses DST, shows its final included date, and exports an exclusive end', async () => {
  const { allDayRange, displayEventDate, hasAvailableDay, calendarFile } = await import('../public/calendar-dates.mjs');
  const item={source:'mit',id:'weekend',title:'Festival',location:'Boston',allDay:true,start:'2030-03-09T00:00:00-05:00',end:'2030-03-11T23:59:59-04:00'};
  const interval = {start:'2030-03-09',until:'2030-03-12'};
  assert.deepEqual(allDayRange(item),interval);
  assert.deepEqual(allDayRange({...item,end:'2030-03-12T00:00:00-04:00'}),interval);
  assert.deepEqual(allDayRange({...item,start:'2030-03-09',end:'2030-03-12'}),interval);
  const text=displayEventDate(item,'Pacific/Honolulu',{month:'short',day:'numeric'},true);
  assert.match(text,/Mar 9.*11/);
  assert.equal(hasAvailableDay(item,[1]),true);assert.equal(hasAvailableDay(item,[2]),false);
  assert.match(calendarFile([item]),/DTSTART;VALUE=DATE:20300309\r\nDTEND;VALUE=DATE:20300312\r\n/);
});
test('A timed Boston midnight remains a California evening and exports as a UTC instant', async () => {
  const { displayEventDate, calendarFile } = await import('../public/calendar-dates.mjs');
  const item={id:'timed',title:'New year',location:'Boston',allDay:false,start:'2030-01-04T00:00:00-05:00',end:'2030-01-04T02:00:00-05:00'};
  assert.equal(displayEventDate(item,'America/Los_Angeles',{weekday:'long',day:'numeric',month:'long'}),'Thursday, January 3');
  assert.match(calendarFile([item]),/DTSTART:20300104T050000Z\r\nDTEND:20300104T070000Z\r\n/);
});
