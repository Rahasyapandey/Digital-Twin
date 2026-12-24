import { edges, spurs, sample } from './route-map.js';

// One named test position per section, shared by ray casting and both maps.
const sections = [
  ['start', 'Start approach', 0, 92],
  ['main', 'South haul road', 1, 162, 'South'],
  ['bypass', 'Inner tunnel', 2, 325],
  ['load', 'Loader approach', 3, 102],
  ['east', 'East climb', 4, 265, 'East'],
  ['bend', 'Upper bend', 4, 540],
  ['north', 'North haul road', 4, 816, 'North'],
  ['west', 'West return', 5, 338, 'West'],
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
