// Extra fictional events for the checker and the workshop tests. The classroom
// sample only has 60- and 90-minute events, so these add shorter, longer, online
// and in-person choices. A card that narrows its list (such as 45 minutes or less,
// 2 hours or more, or in person only) still has something to save and rate.
const practice = [
  {id: 'lunch-talk', title: 'Lunchtime Coding Talk', minutes: 40, format: 'inperson', topics: ['coding', 'talk']},
  {id: 'quick-demo', title: 'Quick Space Demo', minutes: 30, format: 'online', topics: ['space', 'science']},
  {id: 'build-sprint', title: 'Robot Build Sprint', minutes: 180, format: 'inperson', topics: ['robotics', 'workshop']},
  {id: 'music-jam', title: 'Online Music Jam', minutes: 120, format: 'online', topics: ['music', 'sound']},
];

export function withPracticeEvents(state) {
  const day = Date.parse('2027-01-16T17:00:00+00:00');
  state.catalog.events.push(...practice.map(({id, title, minutes, format, topics}, index) => {
    const start = day + index * 4 * 3600000;
    return {
      id: 'sample:practice-' + id, title, topics, format, source: 'sample', url: null,
      location: format === 'online' ? 'Online' : 'Learning Lab', allDay: false,
      start: new Date(start).toISOString(), end: new Date(start + minutes * 60000).toISOString(),
    };
  }));
  return state;
}
