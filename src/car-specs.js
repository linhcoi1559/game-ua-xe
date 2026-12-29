export const topSpeed = 399;

export const cars = [
  { name:'Corsa 6S', color:'#9e1508', power:518, weight:1510, grip:1.08, shape:0 },
  { name:'Falco R', color:'#e5980e', power:702, weight:1430, grip:1.16, shape:1 },
  { name:'Strale 82', color:'#164a8a', power:362, weight:1150, grip:.98, shape:2 },
].map(car=>({...car,top:topSpeed}));
