import { edges, spurs, sample } from './route-map.js';

// One named test position per section, shared by ray casting and both maps.
const sections = [
  ['start', 'Workshop exit', 0, 870],
  ['main', 'South haul road', 1, 162, 'South'],
  ['bypass', 'Rim bypass', 2, 238],
  ['descent', 'East descent', 3, 880],
  ['ridge', 'High bench', 3, 2310],
  ['lower', 'West descent', 3, 3450],
  ['floor', 'Lower bend', 3, 4500],
  ['load', 'Face approach', 3, 5560],
  ['east', 'East climb', 4, 1339, 'East'],
  ['west', 'West climb', 4, 3589, 'West'],
  ['north', 'North rim', 4, 4892, 'North'],
  ['bend', 'Dumping bay approach', 4, 6210],
  ['return', 'Bay exit', 8, 470],
  ['plantIn', 'Wash plant approach', 7, 474],
  ['plantOut', 'Wash plant exit', 9, 250],
  ['short', 'Excavation return', 11, 190],
  ['yard', 'Yard approach', 5, 745],
];
export const sites = Object.fromEntries([
  ...sections.map(([id, label, index, s, alternate]) => {
    const edge = edges[index],
      { x, y } = sample(edge, s);
    return [id, { id, label, edge, s, x, y, alternate }];
  }),
  ...spurs.map((edge) => {
    const id = edge.bay.toLowerCase() + 'Bay';
    return [
      id,
      { id, label: edge.bay + ' bay', edge, s: edge.stop, x: edge.stand.x, y: edge.stand.y },
    ];
  }),
]);
export const bayBlocked = (fleet, edge) => fleet.rocks.includes(edge.bay.toLowerCase() + 'Bay');
