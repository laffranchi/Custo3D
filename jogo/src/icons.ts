const S = 'stroke="#2b2430" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const raw: Record<string, string> = {
  wood: `<g ${S}><path d="M14 20 44 12q8 4 8 14t-8 16L16 50q-9-3-9-15t7-15z" fill="#9a5a34"/><ellipse cx="16" cy="35" rx="9" ry="15" fill="#f0b97e"/></g><ellipse cx="16" cy="35" rx="4" ry="8" fill="none" stroke="#b87542" stroke-width="2.5"/>`,
  meat: `<g ${S}><path d="M8 34C8 18 26 10 40 13s18 14 15 23-16 5-22 11-25 3-25-13z" fill="#fbe3d3"/></g><path d="M14 34c0-11 14-17 25-15s13 9 11 14-13 3-19 9-17 2-17-8z" fill="#e0475c"/><circle cx="38" cy="26" r="4" fill="#fff4e6"/>`,
  gem: `<g ${S}><path d="M18 12h28l12 15-26 28L6 27z" fill="#8a5cff"/></g><path d="M20 15h24l-6 12H26z" fill="#cbb8ff"/><path d="M26 28h12l-6 22z" fill="#6b43e6"/>`,
  cash: `<g ${S}><rect x="5" y="16" width="54" height="32" rx="5" fill="#35a64a"/></g><circle cx="32" cy="32" r="9" fill="#d8f5a8"/><circle cx="14" cy="32" r="3" fill="#d8f5a8"/><circle cx="50" cy="32" r="3" fill="#d8f5a8"/>`,
  axe: `<g ${S}><path d="M16 56 40 16l6 4-24 40z" fill="#b87542"/><path d="M34 22 40 8q14-2 18 14-3 10-14 14z" fill="#eef3fb"/></g>`,
  bow: `<g ${S}><path d="M10 14Q46 10 50 54" fill="none" stroke-width="10"/><path d="M10 14Q46 10 50 54" fill="none" stroke="#ffc23c" stroke-width="5"/><path d="M10 14 50 54" stroke="#fff"/><path d="M14 50 44 20" stroke-width="7"/><path d="M14 50 44 20" stroke="#fff" stroke-width="3"/><path d="m40 12 14-2-2 14z" fill="#eef3fb"/></g>`,
  worker: `<g ${S}><path d="M12 58q0-20 20-20t20 20z" fill="#e8474a"/><circle cx="32" cy="27" r="12" fill="#ffcf9f"/><path d="M8 22h48q-6-4-12-4-2-12-12-12T20 18q-6 0-12 4z" fill="#ffd66b"/></g>`,
  belt: `<g ${S}><rect x="4" y="30" width="56" height="20" rx="10" fill="#8f96ad"/><circle cx="15" cy="40" r="4" fill="#fff"/><circle cx="32" cy="40" r="4" fill="#fff"/><circle cx="49" cy="40" r="4" fill="#fff"/><path d="M14 18h24V9l14 13-14 0z" fill="#ffc23c"/></g>`,
  pick: `<g ${S}><path d="M14 56 40 22l5 4-26 34z" fill="#b87542"/><path d="M18 10q28-4 40 26-16-16-40-26z" fill="#dfe6f5"/></g>`,
  boot: `<g ${S}><path d="M20 8h20v26l16 8v12H18z" fill="#c9703a"/><path d="M18 48h38v7H18z" fill="#fff"/><path d="M4 20h9M2 32h11M6 44h7" stroke="#fff" stroke-width="4"/></g>`,
  flame: `<g ${S}><path d="M32 5q20 18 18 34T32 59 14 40q0-10 8-17 2 7 6 8 0-14 4-26z" fill="#ff7a1f"/></g><path d="M32 32q10 9 8 17t-8 8-8-8 8-17z" fill="#ffe05c"/>`,
  crown: `<g ${S}><path d="M8 50 5 18l14 12L32 9l13 21 14-12-3 32z" fill="#ffc52e"/></g><circle cx="32" cy="39" r="5" fill="#e0475c"/>`,
  expand: `<g ${S} fill="#fff"><path d="M32 4 42 16H36V26H28V16H22zM32 60 22 48H28V38H36V48H42zM4 32 16 22V28H26V36H16V42zM60 32 48 42V36H38V28H48V22z"/></g>`,
  hunter: `<g ${S}><path d="M10 58q0-20 20-20t20 20z" fill="#3f8a43"/><circle cx="30" cy="28" r="12" fill="#ffcf9f"/><path d="M14 26 32 6q14 6 14 20-16-7-32 0z" fill="#2f6b35"/><path d="M34 12 50 4l-6 14z" fill="#e8474a"/><path d="M48 24q14 14 2 32" fill="none" stroke="#2b2430" stroke-width="7"/><path d="M48 24q14 14 2 32" fill="none" stroke="#ffc23c" stroke-width="3"/></g>`,
  wall: `<g ${S}><path d="M6 56V20h10v-8h10v8h12v-8h10v8h10v36z" fill="#a9afc4"/><path d="M6 32h52M6 44h52M24 20v12M42 20v12M16 32v12M32 32v12M48 32v12M24 44v12M42 44v12" fill="none" stroke-width="2.5"/></g>`,
  xbow: `<g ${S}><path d="M32 60V12" stroke-width="12"/><path d="M32 60V12" stroke="#b87542" stroke-width="6"/><path d="M6 32Q14 14 32 14t26 18" fill="none" stroke-width="10"/><path d="M6 32Q14 14 32 14t26 18" fill="none" stroke="#ffc23c" stroke-width="5"/><path d="M6 32 32 44 58 32" fill="none" stroke="#fff"/><path d="m24 12 8-10 8 10z" fill="#eef3fb"/></g>`,
  gun: `<g ${S}><path d="M6 44 22 34l8 6-12 14z" fill="#b87542"/><path d="M20 34 48 14l8 10-28 18z" fill="#8f96ad"/><path d="m46 8 16 18-8 4-14-16z" fill="#c9cfe0"/></g>`,
  cannon: `<g ${S}><path d="M10 28 46 10l10 18-36 20z" fill="#565c74"/><path d="m44 7 7-3 11 21-7 4z" fill="#8f96ad"/><circle cx="24" cy="46" r="13" fill="#b87542"/><circle cx="24" cy="46" r="4" fill="#ffd66b"/></g>`,
  anvil: `<g ${S}><path d="M4 18h54v10q-14 2-18 12l6 12H18l6-12Q22 30 4 26z" fill="#8f96ad"/><path d="m30 2 3 7 7 1-5 5" fill="#ffc23c"/></g>`,
  bag: `<g ${S}><path d="M20 16q0-10 12-10t12 10" fill="none" stroke-width="5"/><rect x="12" y="14" width="40" height="44" rx="13" fill="#b8682f"/><path d="M12 30h40" /><rect x="19" y="36" width="26" height="16" rx="5" fill="#e09a55"/><path d="M32 26v9" stroke="#ffd66b" stroke-width="6"/></g>`,
  broom: `<g ${S}><path d="M52 6 30 34" stroke-width="9"/><path d="M52 6 30 34" stroke="#b87542" stroke-width="4"/><path d="M22 28 38 41q-4 14-20 18L6 48q8-6 16-20z" fill="#ffd66b"/><path d="m18 34 15 13" stroke="#e8474a" stroke-width="5"/></g>`,
  hammer: `<g ${S}><path d="M28 26 8 52l7 6 22-25z" fill="#b87542"/><path d="M24 14 40 6l16 14-6 8-8-3-9 9-13-11z" fill="#a9afc4"/></g>`,
  bucket: `<g ${S}><path d="M12 24Q32-4 52 24" fill="none" stroke-width="4"/><path d="M10 22h44l-6 36H16z" fill="#4aa8e8"/><ellipse cx="32" cy="23" rx="22" ry="7" fill="#bfe9ff"/></g>`,
  star: `<path ${S} d="m32 5 8 17 19 2-14 13 4 19-17-10-17 10 4-19L5 24l19-2z" fill="#ffc52e"/>`,
  ice: `<g ${S}><path d="M32 4 52 26 32 60 12 26z" fill="#6cd0ff"/></g><path d="M32 9 46 26 32 30 18 26z" fill="#e2f8ff"/><path d="M32 30v24L18 28z" fill="#37a5e6"/>`,
  wolf: `<g ${S}><path d="M10 6 24 18h16L54 6l2 28-14 14-10 12-10-12L8 34z" fill="#8a93ab"/><path d="M22 40 32 34l10 6-10 18z" fill="#eef0f7"/></g><circle cx="22" cy="31" r="3.5" fill="#2b2430"/><circle cx="42" cy="31" r="3.5" fill="#2b2430"/><path d="M27 43h10l-5 6z" fill="#2b2430"/>`,
  rain: `<g ${S}>${[[14, 4], [34, 16], [50, 2]].map(([x, y]) => `<path d="M${x} ${y}v26" stroke-width="8"/><path d="M${x} ${y}v26" stroke="#ffc23c" stroke-width="3.5"/><path d="m${x - 8} ${y + 26} 8 15 8-15z" fill="#eef3fb"/>`).join('')}</g>`,
  spark: `<path ${S} d="M38 3 10 36h18l-6 25 32-36H35z" fill="#ffd23e"/>`,
  thorns: `<g ${S}><path d="M4 40 14 10l10 30zM22 40 32 4l10 36zM40 40l10-30 10 30z" fill="#dfe6f5"/><rect x="4" y="38" width="56" height="20" rx="5" fill="#b87542"/></g>`,
  spin: `<g ${S} fill="none"><path d="M52 32A20 20 0 1 1 40 14" stroke-width="14"/><path d="M52 32A20 20 0 1 1 40 14" stroke="#4ab8ff" stroke-width="7"/><path d="m36 2 20 10-16 14z" fill="#4ab8ff"/></g>`,
  shield: `<g ${S}><path d="M32 4 56 13q2 32-24 47Q6 45 8 13z" fill="#4aa8e8"/></g><path d="M32 12v40q17-12 17-33z" fill="#bfe9ff"/>`,
  heart: `<path ${S} d="M32 56Q4 36 6 20 9 7 21 8q8 1 11 9 3-8 11-9 12-1 15 12 2 16-26 36z" fill="#f0414b"/><path d="M15 21q1-6 7-6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  pause: `<rect x="15" y="12" width="12" height="40" rx="5" fill="#fff"/><rect x="37" y="12" width="12" height="40" rx="5" fill="#fff"/>`,
  sound: `<path d="M8 24h12L36 10v44L20 40H8z" fill="#fff"/><path d="M44 22q8 10 0 20M51 14q14 18 0 36" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
  mute: `<path d="M8 24h12L36 10v44L20 40H8z" fill="#fff"/><path d="m44 24 14 16m0-16L44 40" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
};
export const svg = (k: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">${raw[k]}</svg>`;
export const images: Record<string, HTMLImageElement> = {};
export const loadIcons = () => Promise.all(Object.keys(raw).map(k => new Promise<void>(ok => {
  const i = new Image();
  i.onload = i.onerror = () => ok();
  i.src = 'data:image/svg+xml,' + encodeURIComponent(svg(k));
  images[k] = i;
})));
