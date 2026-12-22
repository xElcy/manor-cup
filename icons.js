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
function emblem(i) {
 const raven = '<path d="M13 71 31 49 18 55 34 38 23 41Q41 18 65 32L69 36Q87 38 88 50L67 46 77 51 62 51 54 59 57 68 50 63 48 80 42 69 28 82 34 66 19 77 32 57Z"/><path fill="#14243b" d="m44 35 19 3q-7 9-13 1ZM32 44l12-9-5 8zm3 14 14-13-7 11Zm9 6 9-15-3 12Z"/><circle cx="55" cy="39" r="1.8" fill="white"/>';
 const wolf = '<path d="m24 22 18 11 8-3 8 3 18-11-4 22 8 12-8-2 5 11-12-4 2 8-17 13-17-13 2-8-12 4 5-11-8 2 8-12Z"/><path fill="#391e2b" d="m28 28 11 9-7 6Zm44 0L61 37l7 6ZM29 47l16 5 3 11-9-8zm42 0-16 5-3 11 9-8ZM43 66h14l-5 6h-4Zm-7-5 8 9-8-6Zm28 0-8 9 8-6ZM50 36l-4 5 4 8 4-8Z"/>';
 return `<svg viewBox="0 0 100 108" class="emblem" aria-hidden="true" fill="currentColor">
 <g fill="none" stroke="currentColor"><path d="M50 5 89 19 83 66 50 99 17 66 11 19Z" stroke-width="1.6"/>
 <path d="M50 10 84 22 79 64 50 93 21 64 16 22Z" opacity=".62"/>
 <path d="M2 28 10 54 10 66 23 82M98 28 90 54 90 66 77 82"/></g>
 <path d="M50 0 45 9 50 16 55 9ZM50 108 45 98 50 92 55 98ZM6 16l11 4-6 9Zm88 0-11 4 6 9ZM0 40l9 13 3 18Zm100 0-9 13-3 18Z"/>
 ${i ? wolf : raven}</svg>`;
}
