// Bikes and worlds. Names are the real models, written as plain text; no maker logos are used anywhere.
// kg = ready to ride, hp = at the crank. Rounded approximations for the handling, not official figures.
export const BIKES = [
  { id: 'ktm', name: 'KTM 450 EXC-F', kind: 'אנדורו · 4 פעימות', cc: 450, kg: 114, hp: 53, two: false, grip: 1, stiff: 1, parts: ['shroud_sharp', 'frame_steel', 'exhaust_4t', 'light_enduro'], a: '#ff6a08', b: '#e9e9e6', frame: '#ff6a08', rim: '#0c0c0e', fork: '#5a5d63', num: 1 },
  { id: 'husky', name: 'Husqvarna TE 300', kind: 'אנדורו · 2 פעימות', cc: 293, kg: 112, hp: 48, two: true, grip: 1.05, stiff: .92, parts: ['shroud_sharp', 'frame_steel', 'exhaust_2t', 'light_enduro'], a: '#eef0f0', b: '#16294d', frame: '#16294d', rim: '#0c0c0e', fork: '#5a5d63', num: 3 },
  { id: 'honda', name: 'Honda CRF450R', kind: 'מוטוקרוס · 4 פעימות', cc: 450, kg: 112, hp: 54, two: false, grip: 1, stiff: 1.08, parts: ['shroud_round', 'frame_alu', 'exhaust_4t', 'plate_mx'], a: '#d3000d', b: '#eef0f0', frame: '#aeb2b5', rim: '#0c0c0e', fork: '#b88a3a', num: 21 },
  { id: 'yamaha', name: 'Yamaha YZ450F', kind: 'מוטוקרוס · 4 פעימות', cc: 450, kg: 110, hp: 56, two: false, grip: .97, stiff: 1.1, parts: ['shroud_round', 'frame_alu', 'exhaust_4t', 'plate_mx'], a: '#0a35c4', b: '#eef0f0', frame: '#23262b', rim: '#0a2fae', fork: '#b88a3a', num: 14 },
  { id: 'kawasaki', name: 'Kawasaki KX450', kind: 'מוטוקרוס · 4 פעימות', cc: 449, kg: 112, hp: 55, two: false, grip: 1, stiff: 1.05, parts: ['shroud_round', 'frame_alu', 'exhaust_4t', 'plate_mx'], a: '#2fbf12', b: '#101214', frame: '#aeb2b5', rim: '#0c0c0e', fork: '#5a5d63', num: 7 },
];
export const WORLDS = {
  forest: { name: 'יער אורנים', sub: 'שביל צר, שורשים ובוץ', seed: 11, base: 'forest', grip: .95, roll: 170, hill: 30, width: 3.1, sun: [-.55, .52, .62], sunCol: '#ffdfb0', sunI: 4.4, sky: ['#3f74b8', '#b9cbd6'], fog: '#a9b9bf', fogD: .0062, env: 1.15, dust: '#8a7258', dustA: .5, laps: 2 },
  desert: { name: 'מדבר', sub: 'דיונות, ואדיות ומצוקים', seed: 8, base: 'gravel', grip: .86, roll: 230, hill: 38, width: 4, sun: [.72, .34, .45], sunCol: '#ffcf94', sunI: 5, sky: ['#2f6fb8', '#e6d3b6'], fog: '#dcc4a2', fogD: .0026, env: .85, dust: '#d6b288', dustA: 1, laps: 2 },
};
