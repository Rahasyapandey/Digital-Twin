const scenarios = {
  clear: { label: 'Clear lane' },
  side: { label: 'Rock beside lane', rock: [1442, 1617] },
  block: { label: 'Rock in lane', rock: [1442, 1580] },
  dust: { label: 'Dust + rock', rock: [1442, 1580], dust: true },
};
const station = {
  load: 'Excavation',
  dump: 'Dumping bay',
  plant: 'Coal wash plant',
  start: 'Workshop',
};
const titles = {
  drive: 'In transit',
  brake: 'Braking',
  blocked: 'Path blocked',
  replan: 'Taking bypass',
  align: 'Checking alignment',
  loading: 'Loading ore',
  tip: 'Tipping bed',
  lower: 'Lowering bed',
  complete: 'Workshop',
  offDuty: 'Off shift',
  ready: 'Ready for loading',
};

export { scenarios, station, titles };
