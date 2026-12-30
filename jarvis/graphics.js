// Zeichnungen für die Energieseiten. In den SVG-Text kommen nur selbst formatierte Zahlen, nie Text aus Tabellen.
const box=html=>{const d=document.createElement('div');d.className='art';d.innerHTML=html;return d};
const ICON={
 sun:'<circle r="6"/><path d="M0-12v3M0 9v3M-12 0h3M9 0h3M-8.500-8.500l2 2M6.500 6.500l2 2M8.500-8.500l-2 2M-6.500 6.500l-2 2"/>',
 house:'<path d="M-11-1 0-10 11-1M-8-3v13H8V-3M-3 10V3h6v7"/>',
 grid:'<path d="M-7 11 0-11 7 11M-5 5h10M-3-2h6M-9-6h18M-5 5l8-7M5 5l-8-7"/>',
 battery:'<rect x="-7" y="-9" width="14" height="20" rx="3"/><path d="M-3-12h6M-3 5h6M-3 0h6"/>',
 wallbox:'<rect x="-8" y="-11" width="13" height="20" rx="3"/><path d="M-4-6h5M5 0h3v7a3 3 0 0 0 4 0v-9M-1 1l-3 4h4l-3 4"/>'
};
/** Energiefluss. Werte in Watt; Netz > 0 = Bezug, Speicher > 0 = Entladen. */
export function flow(p,watt){
 const hub=[170,148];
 const node=([x,y],icon,color,name,value,above)=>`<g transform="translate(${x} ${y})"><circle r="27" fill="url(#ball)" stroke="${color}" stroke-width="2"/><g class="ico" stroke="${color}">${ICON[icon]}</g><text y="${above?-49:43}" class="v">${value}</text><text y="${above?-36:56}" class="n">${name}</text></g>`;
 const line=([x,y],color,power,toHub)=>{const on=Math.abs(power||0)>5,from=toHub?[x,y]:hub,to=toHub?hub:[x,y],speed=Math.max(.45,2.2-Math.log10(Math.abs(power||1))*.45);
  return `<path d="M${x} ${y}L${hub[0]} ${hub[1]}" class="rail"/>`+(on?`<path d="M${from}L${to}" class="run" stroke="${color}" style="animation-duration:${speed.toFixed(2)}s"/>`:'')};
 const P=[170,66],G=[48,148],H=[292,148],B=[96,236],W=[244,236];
 return box(`<svg viewBox="0 0 340 302" role="img" aria-label="Energiefluss"><defs><radialGradient id="ball" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#2A4560"/><stop offset="1" stop-color="#0A121E"/></radialGradient></defs>
 ${line(P,'#F2B857',p.pv,true)}${line(G,'#6FD3EF',p.grid,p.grid>0)}${line(H,'#EAF2F8',p.house,false)}${line(B,'#63D6A8',p.battery,p.battery>0)}${line(W,'#6FD3EF',p.wallbox,false)}
 <circle cx="170" cy="148" r="9" fill="#6FD3EF" class="hub"/>
 ${node(P,'sun','#F2B857','PV-ANLAGE',watt(p.pv),true)}${node(G,'grid','#6FD3EF',p.grid<0?'EINSPEISUNG':'NETZBEZUG',watt(p.grid))}${node(H,'house','#EAF2F8','HAUS',watt(p.house))}
 ${node(B,'battery','#63D6A8','SPEICHER '+(p.soc??'–')+' %',watt(p.battery))}${node(W,'wallbox','#6FD3EF','WALLBOX',watt(p.wallbox))}</svg>`);
}
/** Reifendruck von oben. tyres: [{value,warn}] in der Reihenfolge VL, VR, HL, HR */
export function tyres(list){
 const c=t=>t.warn?'#E5636A':'#63D6A8';
 const text=(x,y,i,l,anchor)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" class="v" style="fill:${c(list[i])}">${list[i].value}</text><text x="${x}" y="${y+15}" text-anchor="${anchor}" class="n">${l} · BAR</text>`;
 const wheel=(x,y,i)=>`<rect x="${x}" y="${y}" width="11" height="30" rx="5" fill="${c(list[i])}" class="${list[i].warn?'blink':''}"/>`;
 return box(`<svg viewBox="0 0 320 190" role="img" aria-label="Reifendruck"><defs><linearGradient id="body" x1="0" x2="1"><stop offset="0" stop-color="#10283A"/><stop offset=".5" stop-color="#2B5570"/><stop offset="1" stop-color="#10283A"/></linearGradient></defs>
 ${wheel(118,40,0)}${wheel(191,40,1)}${wheel(118,124,2)}${wheel(191,124,3)}
 <path d="M160 8c24 0 33 14 34 36l1 96c-1 28-12 42-35 42s-34-14-35-42l1-96c1-22 10-36 34-36z" fill="url(#body)" stroke="#6FD3EF" stroke-width="1.5"/>
 <path d="M135 60q25-16 50 0l-6 24h-38zM138 132h44l4 20q-26 12-52 0z" fill="#0A101A" stroke="#3E7290"/><rect x="138" y="90" width="44" height="36" rx="6" fill="#0A101A" opacity=".75"/>
 <path d="M84 55h32M204 55h32M84 139h32M204 139h32" stroke="#2A455C" stroke-dasharray="3 3"/>
 ${text(78,52,0,'VL','end')}${text(242,52,1,'VR','start')}${text(78,136,2,'HL','end')}${text(242,136,3,'HR','start')}</svg>`);
}
/** Wallbox mit Kabel zum Auto; Strom läuft nur, wenn wirklich geladen wird. */
export function charger(power,watt){
 const on=power>5,color=on?'#63D6A8':'#6FD3EF';
 return box(`<svg viewBox="0 0 320 170" role="img" aria-label="Wallbox"><defs><linearGradient id="wb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F5066"/><stop offset="1" stop-color="#0C1826"/></linearGradient></defs>
 <rect x="24" y="18" width="80" height="116" rx="18" fill="url(#wb)" stroke="${color}" stroke-width="2"/><circle cx="64" cy="62" r="23" fill="#08111C" stroke="${color}" stroke-width="4" class="${on?'charge':'hub'}" stroke-dasharray="${on?'110 35':'145'}"/><path d="M68 48 55 66h9l-4 13 14-19h-9z" fill="${color}"/>
 <path d="M64 134v8c0 24 40 28 66 6s22-40 46-40" fill="none" stroke="#23384B" stroke-width="7" stroke-linecap="round"/>${on?`<path d="M64 134v8c0 24 40 28 66 6s22-40 46-40" class="run" stroke="${color}"/>`:''}
 <path d="M170 126v-13c0-7 5-11 14-13l18-3c16-19 34-27 58-27 25 0 39 13 47 31 8 3 11 8 11 16v9c0 3-2 5-6 5H175c-3 0-5-2-5-5z" fill="url(#wb)" stroke="#6FD3EF" stroke-width="1.5"/>
 <path d="M212 96c12-13 26-18 44-18v19zM262 78c15 1 25 8 32 20h-32z" fill="#08111C" stroke="#3E7290"/><circle cx="200" cy="131" r="15" fill="#08111C" stroke="#8FA3B5" stroke-width="4"/><circle cx="286" cy="131" r="15" fill="#08111C" stroke="#8FA3B5" stroke-width="4"/><circle cx="178" cy="108" r="4" fill="${color}" class="hub"/>
 <text x="180" y="30" text-anchor="middle" class="v" style="fill:${color};font-size:22px">${watt(power)}</text><text x="180" y="46" text-anchor="middle" class="n">${on?'LÄDT':'KEINE LADUNG'}</text></svg>`);
}
