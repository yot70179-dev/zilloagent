// Fruits. a: flesh, b: seeds or detail, c: rind, p: pith just inside the rind.
// pat: 0 big seeds, 1 citrus wheels, 2 kiwi wheels, 3 tiny seeds, 4 stones, 5 packed berries, 6 pineapple diamonds, 7 banana slices, 8 fibres
export const CHARS = [
  { id: 'avatiach', name: 'אבטיח', a: '#ff4355', b: '#2a1420', c: '#23984a', p: '#eafbd0', pat: 0 },
  { id: 'melon', name: 'מלון', a: '#ff9f4d', b: '#ffe6b0', c: '#c9a35c', p: '#d9ea96', pat: 0 },
  { id: 'tapuz', name: 'תפוז', a: '#ffa02a', b: '#ff8412', c: '#f37a0c', p: '#fff0cf', pat: 1 },
  { id: 'tut', name: 'תות', a: '#f5364a', b: '#ffe27a', c: '#b81d38', p: '#ff8f98', pat: 3 },
  { id: 'banana', name: 'בננה', a: '#ffe9a0', b: '#8a6a3a', c: '#f2bd14', p: '#fff8dc', pat: 7 },
  { id: 'anavim', name: 'ענבים', a: '#8f4be0', b: '#d9b8ff', c: '#5a259c', p: '#a56cf0', pat: 5 },
  { id: 'kiwi', name: 'קיווי', a: '#86d035', b: '#20201a', c: '#80552a', p: '#f4f8cc', pat: 2 },
  { id: 'limon', name: 'לימון', a: '#ffe94a', b: '#ffdc1e', c: '#e6b800', p: '#fffde0', pat: 1 },
  { id: 'afarsek', name: 'אפרסק', a: '#ffb07a', b: '#8a3a22', c: '#f0604f', p: '#ffd9a0', pat: 4 },
  { id: 'ananas', name: 'אננס', a: '#ffcb38', b: '#d98a12', c: '#2f9a4a', p: '#fff0a8', pat: 6 },
  { id: 'duvdevan', name: 'דובדבן', a: '#dc1f3e', b: '#ffb0b8', c: '#8a0f28', p: '#f0485c', pat: 5 },
  { id: 'rimon', name: 'רימון', a: '#ff3f62', b: '#ffc0cc', c: '#a81a34', p: '#ffe6c0', pat: 5 },
  { id: 'mango', name: 'מנגו', a: '#ffb322', b: '#ff9410', c: '#f0552c', p: '#ffdc80', pat: 8 },
  { id: 'pitaya', name: 'פיטאיה', a: '#fff5fb', b: '#1d1626', c: '#e6237f', p: '#ff9fcf', pat: 3 },
  { id: 'kokus', name: 'קוקוס', a: '#fdfbf2', b: '#dfe9e6', c: '#6b4022', p: '#ffffff', pat: 8 },
  { id: 'uchmanit', name: 'אוכמנית', a: '#5570e2', b: '#c4d0ff', c: '#2e3f9c', p: '#7d95f2', pat: 5 },
  { id: 'agas', name: 'אגס', a: '#e4ef98', b: '#5a3a1a', c: '#8fb81f', p: '#f8f8d4', pat: 0 },
  { id: 'avokado', name: 'אבוקדו', a: '#cbe070', b: '#84501f', c: '#386526', p: '#93b844', pat: 4 },
];
const B = (...a) => a.map(([x, z, r]) => ({ x, z, r }));
const R = (...a) => a.map(([x0, z0, x1, z1, v]) => ({ x0, z0, x1, z1, v, r: 1.7 }));
// Each world has its own props, ground, weather and rule. floor: 0 planks, 1 grass, 2 ice, 3 tablecloth, 4 stars, 5 sand. ob: the model used for obstacles.
export const WORLDS = [
  { name: 'דוכן הפירות', hint: 'יוצאים, מקיפים שטח וחוזרים הביתה', floor: 0, ob: 'half', props: ['crate', 'juice', 'half', 'apple', 'citrus', 'crate', 'apple'], air: null },
  { name: 'פרדס ההדרים', hint: 'חצאי התפוזים מסתירים אתכם מהיריבים', floor: 1, ob: 'citrus', props: ['tree', 'citrus', 'crate', 'tree', 'citrus', 'tree', 'tree'], air: '#ffffff' },
  { name: 'גן התפוחים', hint: 'זבוב הפירות אוכל שטחים. רוצו אליו כדי לגרש אותו', floor: 1, ob: 'apple', props: ['tree', 'apple', 'tree', 'bananas', 'crate', 'apple', 'tree'], air: '#ffb3d1' },
  { name: 'ארץ הארטיקים', hint: 'על הקרח קשה לפנות', floor: 2, ob: 'icecube', props: ['popsicle', 'icecube', 'popsicle', 'icecube', 'popsicle', 'popsicle', 'icecube'], air: '#ffffff' },
  { name: "ג'וס בר", hint: 'תפוזים מתגלגלים מועכים כל שביל בדרכם', floor: 3, ob: 'half', props: ['juice', 'citrus', 'juice', 'half', 'starfruit', 'juice', 'crate'], air: null },
  { name: "לילה בג'ונגל", hint: 'בחושך כולם רואים פחות', floor: 4, ob: 'starfruit', props: ['jleaf', 'bananas', 'pine', 'jleaf', 'starfruit', 'bananas', 'jleaf'], air: '#ffe9a0', night: true },
  { name: 'חוף הקוקוס', hint: 'הזרם סוחף, והבועה מסתירה אתכם', floor: 5, ob: 'coco', props: ['palm', 'coco', 'palm', 'pine', 'coco', 'palm', 'palm'], air: '#d8fbff', sea: true },
];
// goal: area = cover n%, hunt = knock out n rivals, loop = one loop of n%, beads = collect n drops, survive = n seconds, moth = chase it off n times; time = seconds on the clock
const L = (name, shape, cloth, table, bots, diff, goal, kills, more) => ({ name, shape, cloth, table, bots, diff, goal, kills, ...more });
const area = (n, time) => ({ type: 'area', n, time }), hunt = (n, time) => ({ type: 'hunt', n, time }), loop = (n, time) => ({ type: 'loop', n, time }), beads = (n, time) => ({ type: 'beads', n, time }), survive = n => ({ type: 'survive', n }), moth = n => ({ type: 'moth', n }), octo = n => ({ type: 'octo', n });
const C = (...a) => a.map(([x, z, l, w, deg, v]) => ({ x, z, l, w, a: deg * Math.PI / 180, v }));   // currents: centre, half length, half width, direction, strength
export const LEVELS = [
  L('החתיכה הראשונה', 'hoop', '#1f6673', '#f3b48b', 3, .05, area(15), 1),
  L('קופסת האפרסקים', 'cushion', '#5b3a78', '#f2c94c', 4, .1, area(17), 1),
  L('פרח הקיץ', 'flower', '#a63d5c', '#8fd3c8', 4, .14, beads(12), 1, { obs: B([0, 0, 2.6]) }),
  L('המגש הסגלגל', 'oval', '#23407a', '#ff9d76', 4, .18, loop(3), 2),
  L('כוכב השוק', 'star', '#22604a', '#f7a6b8', 5, .22, area(18), 2, { obs: B([0, 16, 2.6], [14, -9, 2.6], [-14, -9, 2.6]) }),
  L('מחבואים בפרדס', 'hoop', '#823f2b', '#7cc6e8', 5, .22, area(18), 2, { obs: B([16, 16, 3], [-16, 16, 3], [16, -16, 3], [-16, -16, 3], [0, 0, 3]) }),
  L('תלתן המזל', 'clover', '#3b3f8f', '#ffd166', 6, .25, hunt(3), 5, { obs: B([14, 14, 2.4], [-14, -14, 2.4]) }),
  L('הקשיו', 'bean', '#7a2f63', '#9ddb9b', 5, .28, area(14, 120), 2, { obs: B([12, 0, 2.6], [-10, 14, 2.6]) }),
  L('מסחטת ההדרים', 'gear', '#2a4a6a', '#f29a7a', 5, .3, survive(45), 1, { obs: B([20, 0, 2.6], [-20, 0, 2.6], [0, 20, 2.6], [0, -20, 2.6]) }),
  L('התפוז הגדול', 'hoop', '#0f4f58', '#e85d5d', 5, .3, area(17), 3, { obs: B([7, 7, 3.4], [-7, 7, 3.4], [7, -7, 3.4], [-7, -7, 3.4]) }),
  L('עלה ראשון', 'leaf', '#2f6b45', '#a9d977', 5, .28, area(18), 2, { moth: 99 }),
  L('ערוגת הפרחים', 'flower', '#7a3f8a', '#b4e07f', 5, .3, moth(2), 2, { obs: B([0, 0, 2.6]) }),
  L('איסוף מיץ', 'clover', '#a8552f', '#9fd486', 5, .33, beads(12, 150), 2),
  L('שביל התפוחים', 'oval', '#1f5f6b', '#c4e58a', 6, .36, loop(4), 3, { moth: 99, obs: B([0, 12, 3], [0, -12, 3], [14, 0, 3], [-14, 0, 3]) }),
  L('מלך הזבובים', 'hoop', '#4a2f63', '#93c46f', 6, .4, moth(4), 3, { obs: B([18, 0, 2.6], [-18, 0, 2.6]) }),
  L('קרח ראשון', 'hoop', '#3a78a8', '#dcebf7', 5, .32, area(18), 2, { ice: B([0, 0, 9]) }),
  L('לב תות', 'heart', '#b23a4f', '#e3eef8', 5, .36, area(19), 3, { ice: B([12, 6, 7], [-12, 6, 7]) }),
  L('ציד בשלג', 'cushion', '#2c5a8c', '#d5e6f5', 6, .4, hunt(4), 6, { ice: B([15, 15, 8], [-15, -15, 8]), obs: B([15, -15, 2.8], [-15, 15, 2.8]) }),
  L('סופת ברד', 'star', '#34806f', '#e8f1fa', 5, .43, area(14, 120), 3, { ice: B([0, 0, 10]) }),
  L('האגם הקפוא', 'hoop', '#4a5fb0', '#cfe2f4', 6, .47, area(18), 4, { ice: B([0, 0, 17]), obs: B([26, 0, 2.6], [-26, 0, 2.6]) }),
  L('תפוז מתגלגל', 'hoop', '#b0483f', '#ffe3bf', 5, .38, area(17), 3, { rollers: R([-28, 0, 28, 0, 8]), obs: B([0, 18, 2.8], [0, -18, 2.8]) }),
  L('צלחת מסתובבת', 'gear', '#1f7a78', '#ffd5b5', 6, .42, loop(4), 3, { rollers: R([-25, -14, 25, -14, 9], [25, 14, -25, 14, 9]) }),
  L('טיפות אחרונות', 'bean', '#8a5a2b', '#ffdfa8', 5, .46, beads(14, 170), 3, { rollers: R([0, -28, 0, 28, 10]) }),
  L('שעת השייק', 'oval', '#6a3f7a', '#ffc9b0', 6, .44, survive(45), 2, { rollers: R([-22, -18, 22, -18, 10], [22, 18, -22, 18, 10], [0, -30, 0, 30, 8]) }),
  L('מסיבת המיץ', 'cushion', '#21606b', '#ffb89c', 5, .46, area(15), 4, { rollers: R([-32, -20, 32, -20, 11], [32, 20, -32, 20, 11]), obs: B([0, 0, 3.4]) }),
  L('כוכב ראשון', 'star', '#3a3f7a', '#54508f', 5, .45, area(16), 3),
  L('ירח מלא', 'hoop', '#2f2f66', '#4d4a86', 7, .5, hunt(5), 7, { obs: B([13, 13, 2.8], [-13, 13, 2.8], [13, -13, 2.8], [-13, -13, 2.8]) }),
  L('זבוב הלילה', 'heart', '#54306e', '#5a4a8f', 6, .55, moth(4), 4),
  L('חלום על קרח', 'clover', '#27507a', '#484a85', 6, .6, area(15, 130), 4, { ice: B([0, 0, 10]), rollers: R([-28, 0, 28, 0, 9]) }),
  L('סלט הפירות הגדול', 'hoop', '#1f3a5f', '#3f3d78', 6, .58, area(17), 5, { moth: 99, ice: B([0, 22, 7], [0, -22, 7]), rollers: R([-28, 0, 28, 0, 10]), obs: B([18, 12, 2.8], [-18, 12, 2.8], [18, -12, 2.8], [-18, -12, 2.8]) }),
  L('גלישה ראשונה', 'hoop', '#1c6f8f', '#f3dca6', 5, .36, area(15), 2, { currents: C([0, 0, 34, 6, 0, .38]) }),
  L('לגונת האננס', 'clover', '#23588f', '#f7cfa8', 5, .4, beads(10, 150), 3, { currents: C([0, 14, 16, 5, 180, .4], [0, -14, 16, 5, 0, .4]), obs: B([0, 0, 3]) }),
  L('הזרם הגדול', 'gear', '#17707a', '#efd9a0', 6, .48, loop(3), 3, { currents: C([-17, 0, 24, 6, 90, .45], [17, 0, 24, 6, -90, .45]) }),
  L('יער הדקלים', 'flower', '#2a4a86', '#e8d7a0', 6, .5, hunt(4), 6, { currents: C([0, 0, 28, 5, 45, .42]), obs: B([15, -15, 2.8], [-15, 15, 2.8], [16, 14, 2.8], [-16, -14, 2.8]) }),
  L('מלך הקוקוס', 'hoop', '#2b2f6e', '#dcc79a', 4, .42, octo(2), 3, { octo: 2, hint: 'כשהוא מקפל את הענפים, זה הזמן להקיף', currents: C([0, 30, 20, 5, 0, .4], [0, -30, 20, 5, 180, .4]) }),
].map((l, i) => ({ ...l, world: Math.floor(i / 5), num: i }));
export const FREE = { ...L('משחק חופשי', 'hoop', '#2c5872', '#ffb38a', 7, .45, area(99), 99), world: 0, free: true };
// The daily challenge: the same for everyone on that date.
export function daily(d = new Date()) {
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); let s = key * 7919 % 2147483647; const r = n => (s = s * 16807 % 2147483647) % n; r(9); r(9);
  const base = LEVELS[5 + r(LEVELS.length - 6)], g = [area(14, 120), hunt(3, 150), loop(4, 120), beads(14, 120), survive(45), moth(3)][r(6)];
  return { ...base, name: 'האתגר היומי', goal: g, diff: .35, bots: 5, kills: 2, daily: key, octo: 0, moth: g.type === 'moth' ? 0 : base.moth };
}
