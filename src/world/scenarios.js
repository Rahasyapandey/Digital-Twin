const scenarios = {
  clear: { label: 'Clear lane' },
  side: { label: 'Rock beside lane', rock: [531, 611] },
  block: { label: 'Rock in lane', rock: [531, 574] },
  dust: { label: 'Dust + rock', rock: [531, 574], dust: true },
};
const station = { load: 'Loading bay', dump: 'Unloading bay', start: 'Truck start' };
const titles = {
  drive: 'In transit',
  brake: 'Braking',
  blocked: 'Path blocked',
  replan: 'Taking bypass',
  align: 'Checking alignment',
  loading: 'Loading coal',
  tip: 'Tipping bed',
  lower: 'Lowering bed',
  complete: 'Cycle complete',
  ready: 'Ready for loading',
};

export { scenarios, station, titles };
