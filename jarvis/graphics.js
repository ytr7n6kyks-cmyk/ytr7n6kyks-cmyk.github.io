// Zeichnungen für die Energieseiten. In den SVG-Text kommen nur selbst formatierte Zahlen, nie Text aus Tabellen.
const box=html=>{const d=document.createElement('div');d.className='art';d.innerHTML=html;return d};
const ICON={
 sun:'<circle r="6"/><path d="M0-12v3M0 9v3M-12 0h3M9 0h3M-8.500-8.500l2 2M6.500 6.500l2 2M8.500-8.500l-2 2M-6.500 6.500l-2 2"/>',
 house:'<path d="M-11-1 0-10 11-1M-8-3v13H8V-3M-3 10V3h6v7"/>',
 grid:'<path d="M-7 11 0-11 7 11M-5 5h10M-3-2h6M-9-6h18M-5 5l8-7M5 5l-8-7"/>',
 battery:'<rect x="-7" y="-9" width="14" height="20" rx="3"/><path d="M-3-12h6M-3 5h6M-3 0h6"/>',
 wallbox:'<rect x="-8" y="-11" width="13" height="20" rx="3"/><path d="M-4-6h5M5 0h3v7a3 3 0 0 0 4 0v-9M-1 1l-3 4h4l-3 4"/>'
};
/** Energiefluss mit dem Haus in der Mitte. Werte in Watt; Netz > 0 = Bezug, Speicher > 0 = Entladen. */
export function flow(p,watt){
 const C=[170,166],P=[170,58],G=[52,166],W=[288,166],B=[170,274];
 const line=(from,to,color,power)=>{const speed=Math.max(.5,2.2-Math.log10(Math.abs(power||1))*.45);
  return `<path d="M${from}L${to}" class="rail"/>`+(Math.abs(power||0)>5?`<path d="M${from}L${to}" class="run" stroke="${color}" style="animation-duration:${speed.toFixed(2)}s"/>`:'')};
 const node=([x,y],icon,color,name,value,side)=>{const t=side==='top'?[0,-46,-34]:side==='bottom'?[0,44,57]:[0,43,56];
  return `<g transform="translate(${x} ${y})"><circle r="26" fill="#0D1724" stroke="${color}" stroke-width="1.6"/><g class="ico" stroke="${color}">${ICON[icon]}</g><text y="${t[1]}" class="v">${value}</text><text y="${t[2]}" class="n">${name}</text></g>`};
 const imp=p.grid>=0,dis=p.battery>=0;
 return box(`<svg viewBox="0 0 340 340" role="img" aria-label="Energiefluss: Hausverbrauch in der Mitte">
 ${line(P,C,'#F2B857',p.pv)}${line(imp?G:C,imp?C:G,'#6FD3EF',p.grid)}${line(dis?B:C,dis?C:B,'#63D6A8',p.battery)}${line(C,W,'#C9D8E6',p.wallbox)}
 <circle cx="${C[0]}" cy="${C[1]}" r="54" fill="#0D1724" stroke="#EAF2F8" stroke-width="2"/>
 <g transform="translate(170 140)" class="ico" stroke="#EAF2F8">${ICON.house}</g><text x="170" y="177" class="v" style="font-size:19px">${watt(p.house)}</text><text x="170" y="192" class="n">HAUSVERBRAUCH</text>
 ${node(P,'sun','#F2B857','PV-ERZEUGUNG',watt(p.pv),'top')}${node(G,'grid','#6FD3EF',imp?'NETZBEZUG':'EINSPEISUNG',watt(Math.abs(p.grid||0)))}${node(B,'battery','#63D6A8',(Math.abs(p.battery||0)<=5?'SPEICHER':dis?'AUS SPEICHER':'IN SPEICHER')+' · '+(p.soc??'–')+' %',watt(Math.abs(p.battery||0)),'bottom')}${node(W,'wallbox','#C9D8E6','WALLBOX',watt(p.wallbox))}</svg>`);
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
/** Bild aus der Fahrzeug-App, unverändert; nur der Hintergrund ist an die App angeglichen. */
export function scene({photos,plugged,charging}){
 const src=plugged?photos.angesteckt:photos.frei;
 if(!src)return null;
 const d=document.createElement('div'),img=document.createElement('img');
 d.className='art scene'+(charging?' charging':'');
 img.src=src;img.alt=charging?'Fahrzeug lädt an der Wallbox':plugged?'Fahrzeug an der Wallbox angeschlossen':'Fahrzeug, nicht angesteckt';
 d.append(img);return d;
}
