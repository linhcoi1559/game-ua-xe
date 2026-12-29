import { cars } from '../car-specs.js';

// The dynamics only need these specifications. Coachwork stays in Vòng Phố.
export const lineup = cars.map(({ power,weight,top,grip })=>({power,weight,speed:top,grip}));
