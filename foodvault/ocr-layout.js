// Map detector quadrilaterals to table rows; never repair numeric digits or decimals.
const patterns=[['kcal',/^(brennwert|energie|energy|kalorien)$/],['saturated',/^(davon )?(gesattigte( fettsauren)?|saturates|saturated fat)$/],['fat',/^(fett|fat)$/],['carbs',/^(kohlenhydrate|carbohydrates?)$/],['sugar',/^(davon |of which )?(zucker|sugars?)$/],['fiber',/^(ballaststoffe|ballatstoffe|fibre|fiber)$/],['protein',/^(eiweiss|eweiss|proteine?)$/],['salt',/^(salz|salt)$/]];
const norm=s=>s.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/^[\s:|•–—-]+|[\s:|]+$/g,'').replace(/\s+/g,' ');
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]||1;
function box(r,i){const b=r.box,p=b?.points;if(!b||!Number.isFinite(b.x+b.y+b.width+b.height)||b.width<=0||b.height<=0)return null;return {...r,id:i,x:b.x,y:b.y,cx:b.x+b.width/2,cy:b.y+b.height/2,right:b.x+b.width,h:b.height,slope:p?.length===4?(p[1].y-p[0].y)/Math.max(1,p[1].x-p[0].x):0};}
function numeric(r){
 const s=r.text.trim();let repaired=false;
 // A clipped "kca" is accepted ONLY in an explicit kJ / kcal energy pair.
 const pair=s.match(/^\d+(?:[.,]\d+)?\s*kj\s*\/\s*([<>≤≥~≈]?\s*\d+(?:[.,]\d+)?)\s*(kcal|kca)\.?$/i);
 const single=s.match(/^([<>≤≥~≈]?\s*\d+(?:[.,]\d+)?)\s*(kcal|mg|g)\.?$/i);
 const m=pair||single;if(!m)return null;let unit=m[2].toLowerCase();if(unit==='kca'){repaired=true;unit='kcal';}
 const qualified=/[<>≤≥~≈]/.test(m[1]),value=Number(m[1].replace(/[<>≤≥~≈\s]/g,'').replace(',','.'))/(unit==='mg'?1000:1);
 if(!Number.isFinite(value)||value<0)return null;
 return {...r,kind:unit==='kcal'?'kcal':'gram',candidate:{value:qualified?null:value,raw:s,qualified,repaired,confidence:r.confidence}};
}
// Sequence alignment keeps row order, allows missing labels/values, never reuses a number.
function align(labels,values){
 const memo=new Map();
 function solve(i,j){if(i===labels.length)return {cost:values.length-j,matches:[]};if(j===values.length)return {cost:labels.length-i,matches:[]};const key=i+':'+j;if(memo.has(key))return memo.get(key);
  const a=labels[i],b=values[j],scale=Math.max(a.h,b.h),projected=a.cy+a.slope*(b.cx-a.cx),distance=Math.abs(b.cy-projected)/scale;
  let next=solve(i+1,j),best={cost:1+next.cost,matches:next.matches};next=solve(i,j+1);if(1+next.cost<best.cost)best={cost:1+next.cost,matches:next.matches};
  if(b.cx>a.cx&&distance<=1.2&&(a.key==='kcal')===(b.kind==='kcal')){next=solve(i+1,j+1);const cost=distance+next.cost;if(cost<best.cost)best={cost,matches:[[a,b],...next.matches]};}
  memo.set(key,best);return best;
 }
 return solve(0,0).matches;
}
export function parseNutritionLayout(results){
 const records=results.map(box).filter(Boolean),warnings=[],allLabels=records.flatMap(r=>{const key=patterns.find(([,re])=>re.test(norm(r.text)))?.[0];return key?[{...r,key}]:[];});
 if(!allLabels.length)return {rows:{},columns:1,basis:null,warnings:['Keine Nährwerttabelle zugeordnet. Bitte den Tabellenausschnitt auswählen.']};
 const h=median(allLabels.map(r=>r.h));
 // Restrict to one coherent label column; never mix two separate tables.
 const groups=[];for(const label of allLabels.sort((a,b)=>a.x-b.x)){let group=groups.find(g=>Math.abs(median(g.map(r=>r.x))-label.x)<h*2.5);if(!group)groups.push(group=[]);group.push(label);}
 groups.sort((a,b)=>b.length-a.length);if(groups.length>1&&groups[1].length>=3)return {rows:{},columns:1,basis:null,warnings:['Mehrere Tabellen erkannt. Bitte eine einzelne Nährwerttabelle zuschneiden.']};
 let labels=groups[0].sort((a,b)=>a.cy-b.cy);
 // Wrapped saturated-fat labels use the final line as their geometric anchor.
 labels=labels.map((r,i)=>{if(r.key!=='saturated')return r;const continuation=records.find(c=>norm(c.text)==='fettsauren'&&c.y>r.y&&c.cy<(labels[i+1]?.cy??r.cy+3*h)&&Math.abs(c.x-r.x)<h);return continuation?{...continuation,key:r.key}:r;});
 const duplicates=new Set(labels.filter((r,i)=>labels.findIndex(a=>a.key===r.key)!==i).map(r=>r.key));
 if(duplicates.size)warnings.push('Doppelte Nährwertnamen erkannt; diese Felder bleiben zur manuellen Prüfung leer.');
 const top=Math.min(...labels.map(r=>r.y))-h*2,bottom=Math.max(...labels.map(r=>r.y+r.h))+h*.7,left=median(labels.map(r=>r.x));
 const values=records.map(numeric).filter(r=>r&&r.cy>=top&&r.cy<=bottom&&r.cx>left+h&&r.confidence>=.5);
 const columns=[];for(const v of values.sort((a,b)=>a.right-b.right)){let col=columns.find(c=>Math.abs(median(c.map(r=>r.right))-v.right)<h*2);if(!col)columns.push(col=[]);col.push(v);}
 const rows={},count=Math.max(1,columns.length);
 columns.forEach((col,index)=>{for(const [label,v] of align(labels,col.sort((a,b)=>a.cy-b.cy))){if(duplicates.has(label.key))continue;rows[label.key]??=Array.from({length:count},()=>({value:null,raw:'',qualified:false}));rows[label.key][index]=v.candidate;if(v.candidate.repaired)warnings.push('Die Energie-Einheit wurde als „kca“ gelesen und als kcal zugeordnet. Bitte die Kalorien am Foto prüfen.');}});
 const bases=records.filter(r=>r.cy<Math.min(...labels.map(r=>r.cy))&&r.cy>top-h*4&&r.cx>left).map(r=>r.text.match(/\b(?:pro|je|per)\s*100\s*(g|ml)\b/i)).filter(Boolean);
 const basis=count===1&&bases.length===1?{amount:100,unit:bases[0][1].toLowerCase()}:null;
 if(count>1)warnings.push('Mehrere Wertespalten erkannt. Bitte die passende Spalte und Bezugsmenge wählen.');
 for(const [key,row] of Object.entries(rows))for(const c of row){if(c.qualified)warnings.push('Grenzwert '+c.raw+': nicht als exakte Zahl übernommen; im Quellenhinweis erhalten.');if(basis?.unit==='g'&&key!=='kcal'&&c.value>100){c.value=null;warnings.push('Unplausibler Wert '+c.raw+' – bitte manuell prüfen.');}}
 return {rows,columns:count,basis,warnings:[...new Set(warnings)]};
}
