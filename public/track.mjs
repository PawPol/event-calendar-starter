import { displayEventDate, calendarFile } from './calendar-dates.mjs';
import { boot } from './classroom.mjs';

const $ = id => document.getElementById(id);
const formats = { online:'Online', inperson:'In person', hybrid:'Hybrid', unspecified:'Format unlisted' };
const sources = { sample:'Classroom sample', mit:'MIT Events Calendar', stanford:'Stanford Events' };
const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
let state, lastProfile, lastCatalog, busy = false;
function element(tag, content, cls) {
  const node = document.createElement(tag);
  if (content != null) node.textContent = content;
  if (cls) node.className = cls;
  return node;
}
function button(label, handler, attrs = {}) {
  const btn = element('button', label);
  btn.type = 'button';
  Object.assign(btn,attrs);
  btn.addEventListener('click', handler);
  return btn;
}
function format(event, options, includeRange = false) {
  return displayEventDate(event, state.profile.timezone, options, includeRange);
}
function details(event) {
  const date = format(event, {weekday:'short',month:'short',day:'numeric'}, true);
  const time = event.allDay ? 'All day' : format(event,{hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  return [date,time,formats[event.format],event.location].filter(Boolean).join(' · ');
}
function eventLink(e) {
  if (!e.url) return null;
  const a = element('a','Event website ↗'); a.href = e.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
}
function row(e) {
  const article = element('article',null,'event');
  const stamp = element('div',null,'stamp');
  stamp.setAttribute('aria-hidden','true');
  stamp.append(element('span',format(e,{month:'short'})),element('strong',format(e,{day:'numeric'})));
  const body = element('div',null,'event-body');
  body.append(element('h3',e.title), element('p',details(e),'meta'));
  if (e.topics.length) body.append(element('p',e.topics.slice(0,4).join(' · '),'small'));
  const link = eventLink(e);
  if (link) body.append(link);
  const save = button('Add',() => act('save',{id:e.id},'Event added to your calendar.'));
  save.setAttribute('aria-label','Add ' + e.title + ' to my calendar');
  article.append(stamp,body,save);
  return article;
}
function ratings(offer, current = false) {
  const bar = element('div',null,'commands');
  for (const [name,num,id] of [['Good fit',1,'good-fit'],['Poor fit',-1,'poor-fit']]) {
    const btn = button(name,() => act('rate',{id:offer.id,reward:num},'Rating saved.'));
    if (current) btn.id = id;
    btn.setAttribute('aria-pressed',String(offer.rating === num)); bar.append(btn);
  }
  return bar;
}
function renderOffer() {
  const box = $('offer'); box.replaceChildren();
  const current = state.current;
  if (!current) box.append(element('p',state.catalog.events.length ?
    'Ask for a suggestion from your eligible events. Rate it to shape future choices.' :
    'Change your search or preferences to find eligible events.','empty'));
  else {
    box.append(element('h3',current.event.title),element('p',details(current.event),'meta'));
    box.firstChild.id = 'offer-title';
    const why = element('details',null,'explain');
    const cue = current.matches.length ? 'Matches your profile: ' + current.matches.join(', ') + '.' : 'This option meets your filters.';
    why.append(element('summary','Why this event?'),element('p',cue + ' The score combines profile fit (' + current.prior +
      '), earlier feedback (' + current.learned + ') and a bonus for less-tested choices (' + current.exploration + ').'));
    box.append(why,ratings(current,true));
    if (!state.agenda.some(e => e.id === current.event.id)) box.append(button('Add to my calendar',() => act('save',{id:current.event.id},'Event added.')));
  }
  $('feedback-count').textContent = state.voteCount + (state.voteCount === 1 ? ' rated suggestion.' : ' rated suggestions.') + ' Adding an event is a separate choice.';
  $('recommend').disabled = !state.catalog.events.length;
  $('round').disabled = !state.catalog.events.length;
}
function render(view) {
  state = view;
  const p = view.profile;
  if (!p) return;
  if (lastProfile !== JSON.stringify(p)) {
    for(const [id,k] of [['profile-description','description'],['interests','interests'],['exclude','exclude'],['format','format'],['zone','timezone'],['earliest','earliest'],['latest','latest']]) $(id).value=p[k];
    for(const c of $('weekdays').querySelectorAll('input')) c.checked=p.weekdays.includes(Number(c.value));
    lastProfile = JSON.stringify(p);
  }
  const cat = view.catalog;
  const context = JSON.stringify([cat.requested ?? cat.source,cat.query]);
  if (lastCatalog !== context) {
    $('source').value = cat.requested ?? cat.source; $('query').value=cat.query; lastCatalog=context;
  }
  const frozen = 'Fictional listings for the week of January 11, 2027.';
  $('source-note').textContent = cat.fallback ? sources[cat.requested] + ' could not be reached. Showing the offline classroom sample. ' + frozen :
     (cat.source === 'sample' ? 'Classroom sample. ' + frozen : 'Live results from ' + sources[cat.source] + '.');
  $('catalog-heading').textContent = 'Eligible events (' + cat.events.length + ')';
  $('catalog').replaceChildren(...(cat.events.length ? cat.events.map(row) : [element('p','No eligible events. Try another topic or widen your preferences. Saved events appear in My calendar.','empty')]));
  renderOffer();
  $('agenda').replaceChildren(...(view.agenda.length ? view.agenda.map(e => {
    const box = element('article',null,'mini');box.append(element('strong',e.title),element('p',details(e),'meta'),
      button('Remove',() => act('remove',{id:e.id},'Event removed.'),{ariaLabel:'Remove ' + e.title}));return box;
  }) : [element('p','Events you add appear here.','empty')]));
  $('export').disabled = !view.agenda.length;
  $('history').replaceChildren(...(view.history.length ? view.history.map(o => {
    const box=element('article',null,'mini');
    box.append(element('strong',o.event.title),element('p',o.rating === null ? 'Awaiting your rating.' : o.rating === 1 ? 'Rated good fit.' : 'Rated poor fit.','meta'),ratings(o));return box;
  }) : [element('p','Request your first suggestion to start a history.','empty')]));
}
async function act(action, input, message) {
  if (busy) return;
  busy = true;
  $('track-status').textContent = action === 'search' ? 'Looking for events…' : '';
  try { await api.act(action,input); $('track-status').textContent = message ?? ''; }
  catch(err) { $('track-status').textContent = err.message || 'That change could not be saved. Try again.'; }
  finally { busy=false; }
}
for (let i=0; i<dayNames.length; i++) {
  const c=element('input');c.type='checkbox';c.value=String(i);
  const l=element('label');l.append(c,' ',dayNames[i]);$('weekdays').append(l);
}
$('profile-form').addEventListener('submit',e=>{
  e.preventDefault();
  act('profile',{description:$('profile-description').value,interests:$('interests').value,exclude:$('exclude').value,
    format:$('format').value,timezone:$('zone').value,earliest:$('earliest').value,latest:$('latest').value,
    weekdays:[...$('weekdays').querySelectorAll('input:checked')].map(c=>Number(c.value))},'Preferences saved.');
});
$('search-form').addEventListener('submit',e=>{e.preventDefault();act('search',{source:$('source').value,query:$('query').value});});
$('recommend').addEventListener('click',()=>act('recommend',{request:crypto.randomUUID()}));
$('round').addEventListener('click',()=>act('recommend',{request:crypto.randomUUID(),newRound:true}));
function exportAgenda() {
  const url = URL.createObjectURL(new Blob([calendarFile(state.agenda)], {type:'text/calendar;charset=utf-8'}));
  const a=element('a');a.download='my-events.ics';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('export').addEventListener('click',exportAgenda);
const api=boot({render});
document.addEventListener('classroom:signout', () => {
  state = undefined; lastProfile = undefined; lastCatalog = undefined;
  $('profile-form').reset(); $('search-form').reset(); $('profile-panel').open = false;
  for (const id of ['track-status','catalog','offer','agenda','history','feedback-count']) $(id).replaceChildren();
});
