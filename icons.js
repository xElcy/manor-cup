"use strict";
function icon(name, size = 18) {
 const paths = {
  share:'<circle cx="18" cy="5" r="2.7"/><circle cx="6" cy="12" r="2.7"/><circle cx="18" cy="19" r="2.7"/><path d="M8.5 10.7l7-4.3m-7 7 7 4.2"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="m10 2-.8 2.6-2 .9-2.4-1-2 3.5 1.7 2.1v3.6l-1.7 2.2 2 3.5 2.4-1 2 .9.8 2.7h4l.8-2.7 2-.9 2.4 1 2-3.5-1.7-2.2v-3.6L21.2 8l-2-3.5-2.4 1-2-.9L14 2z"/>',
  swords:'<path d="M14 16 3 5V2l3 .5L17 14m-4 4 5-5m-2 3 5 5m-2 0 2-2M14 9l6-6 2-.5-.4 3-6 6M10 15l-2 2m-2-4 5 5m-3-2-5 5m2 0-2-2"/>',
  pencil:'<path d="M4 16 17 3q1-1 3 1t1 3L8 20l-5 1zM15 5l4 4M4 16l4 4"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
  date:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14"/>',
  cup:'<path d="M6 3h12v5q0 7-6 8-6-1-6-8ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 4v5m-5 0h10"/>',
  people:'<circle cx="9" cy="8" r="4"/><path d="M2 20q0-6 7-6t7 6m0-16q6 4 0 8m2 2q4 1 4 6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  eye:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>'
 };
 return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
