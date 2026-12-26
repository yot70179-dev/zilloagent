// Characters (each with its own rug) and arenas. pat: 0 stripes, 1 zigzag, 2 diamonds, 3 dots, 4 checks, 5 waves, 6 plus
export const CHARS = [
  { id: 'puntchi', name: "פונצ'י", a: '#ff6f4e', b: '#ffd2a6', pat: 0, cost: 0 },
  { id: 'dokran', name: 'דוקרן', a: '#1fa08f', b: '#ffe08a', pat: 6, cost: 0 },
  { id: 'kaftor', name: 'כפתור', a: '#3f82f0', b: '#ffd84f', pat: 3, cost: 60 },
  { id: 'pitri', name: 'פטרי', a: '#f5a51a', b: '#fff3dc', pat: 3, cost: 100 },
  { id: 'zumi', name: 'זומי', a: '#ffcb2e', b: '#54394f', pat: 0, cost: 150 },
  { id: 'livi', name: 'ליבי', a: '#27b4d8', b: '#e6f7ff', pat: 5, cost: 200 },
  { id: 'tzabar', name: 'צבר', a: '#55b94e', b: '#ff8dbd', pat: 1, cost: 260 },
  { id: 'slili', name: 'סלילי', a: '#8b5cf6', b: '#f0c08c', pat: 4, cost: 320 },
  { id: 'etzba', name: 'אצבע', a: '#ff8fb0', b: '#f4f6fb', pat: 2, cost: 400 },
  { id: 'yanshi', name: 'ינשי', a: '#6a4fb3', b: '#ffb45e', pat: 2, cost: 500 },
  { id: 'shuali', name: 'שועלי', a: '#ee6a2b', b: '#fff1df', pat: 1, cost: 650 },
  { id: 'garbon', name: 'גרבון', a: '#d43d7f', b: '#ffe08a', pat: 4, cost: 800 },
];
const B = (...a) => a.map(([x, z, r]) => ({ x, z, r }));
export const LEVELS = [
  { name: 'החישוק הראשון', shape: 'hoop', cloth: '#1f6673', table: '#f3b48b', bots: 4, diff: .12, goal: 20, kills: 1 },
  { name: 'כרית הסיכות', shape: 'cushion', cloth: '#5b3a78', table: '#f2c94c', bots: 5, diff: .22, goal: 25, kills: 2 },
  { name: 'פרח מרוקם', shape: 'flower', cloth: '#a63d5c', table: '#8fd3c8', bots: 5, diff: .32, goal: 28, kills: 2, obs: B([0, 0, 2.6]) },
  { name: 'המפה הסגלגלה', shape: 'oval', cloth: '#23407a', table: '#ff9d76', bots: 6, diff: .4, goal: 30, kills: 3 },
  { name: 'כוכב התופרת', shape: 'star', cloth: '#22604a', table: '#f7a6b8', bots: 6, diff: .48, goal: 33, kills: 3, obs: B([0, 16, 2.6], [14, -9, 2.6], [-14, -9, 2.6]) },
  { name: 'קופסת הכפתורים', shape: 'hoop', cloth: '#823f2b', table: '#7cc6e8', bots: 7, diff: .55, goal: 35, kills: 4, obs: B([16, 16, 2.6], [-16, 16, 2.6], [16, -16, 2.6], [-16, -16, 2.6], [0, 0, 2.6]) },
  { name: 'תלתן המזל', shape: 'clover', cloth: '#3b3f8f', table: '#ffd166', bots: 7, diff: .63, goal: 38, kills: 4 },
  { name: 'השעועית', shape: 'bean', cloth: '#7a2f63', table: '#9ddb9b', bots: 7, diff: .72, goal: 40, kills: 5, obs: B([12, 0, 2.6], [-10, 14, 2.6]) },
  { name: 'סדנת הלילה', shape: 'cushion', cloth: '#2a2a4a', table: '#56508a', bots: 7, diff: .82, goal: 45, kills: 6, obs: B([20, 0, 2.6], [-20, 0, 2.6], [0, 20, 2.6], [0, -20, 2.6]) },
  { name: 'השטיח הגדול', shape: 'hoop', cloth: '#0f4f58', table: '#e85d5d', bots: 7, diff: .95, goal: 55, kills: 8 },
];
export const FREE = { name: 'אריגה חופשית', shape: 'hoop', cloth: '#2c5872', table: '#ffb38a', bots: 7, diff: .6, goal: 100, kills: 99, free: true };
export const BOT_NAMES = ['תותי', 'סרוגה', 'מיקי מחט', 'בומבה', 'לולאה', 'חוטי', 'צמרי', 'רוקם', 'פומפון', 'קשרי', 'טלאי', 'שנצי', 'כותנה', 'אריג', 'סיכה', 'גולי'];
