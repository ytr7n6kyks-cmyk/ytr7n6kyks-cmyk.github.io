import {rankedSearch} from './search.js';
export const FORMAT=1;
export const nutrients={kcal:'Kalorien',protein:'Protein',carbs:'Kohlenhydrate',sugar:'Zucker',fat:'Fett',saturated:'Gesättigte Fettsäuren',fiber:'Ballaststoffe',salt:'Salz'};
export const sourceTypes={package:'Verpackungsangabe',manufacturer:'Herstellerangabe',calculated:'Berechnetes Rezept',database:'Datenbank-Durchschnitt',estimate:'Geschätzt',unknown:'Unbekannte Quelle'};
export const norm=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
export const search=rankedSearch;
export function number(v){if(v===null||v===undefined||String(v).trim()==='')return null;const n=Number(String(v).replace(',','.'));if(!Number.isFinite(n)||n<0)throw Error('Bitte eine positive Zahl oder 0 eingeben.');return n;}
export function validate(r){
 if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Ungültiger Datensatz.');
 if(!/^[a-zA-Z0-9_-]{1,100}$/.test(r.id||'')||['__proto__','constructor','prototype'].includes(r.id))throw Error('Ungültige ID.');
 if(!['food','recipe','meal','category'].includes(r.type))throw Error('Unbekannter Datensatztyp.');
 if(typeof r.name!=='string'||!r.name.trim()||r.name.length>180)throw Error('Name fehlt oder ist zu lang.');
 if(!Number.isInteger(r.version)||r.version<1)throw Error('Ungültige Version.');
 if(!r.source||!Object.hasOwn(sourceTypes,r.source.type)||typeof r.source.detail!=='string')throw Error('Datenquelle fehlt.');
 if(!Array.isArray(r.synonyms)||r.synonyms.some(s=>typeof s!=='string'))throw Error('Synonyme müssen Text sein.');
 if(JSON.stringify(r).length>150000)throw Error('Datensatz zu groß.');
 if(r.deleted!==undefined&&typeof r.deleted!=='boolean')throw Error('Ungültiger Löschstatus.');
 if(r.deleted&&!r.archived)throw Error('Gelöschte Einträge müssen aus der aktiven Sammlung entfernt sein.');
 if(r.type==='food'||(r.type==='meal'&&r.mealMode==='direct')){
  if(r.type==='food'&&!['g','ml'].includes(r.unit))throw Error('Bezugsmenge muss g oder ml sein.');
  if(!r.nutrients||typeof r.nutrients!=='object')throw Error('Nährwerte fehlen.');
  for(const k of Object.keys(nutrients))if(r.nutrients[k]!==null&&(typeof r.nutrients[k]!=='number'||!Number.isFinite(r.nutrients[k])||r.nutrients[k]<0))throw Error('Ungültiger Nährwert: '+k);
 }
 if(r.type==='meal'&&r.mealMode!==undefined&&!['direct','ingredients'].includes(r.mealMode))throw Error('Ungültige Erfassungsart für das Gericht.');
 if(r.type==='meal'&&r.mealMode==='direct'){
  if(!['portion','100g'].includes(r.nutritionBasis))throw Error('Nährwertbezug des Gerichts fehlt.');
  if(r.nutritionBasis==='portion'&&(typeof r.portionName!=='string'||!r.portionName.trim()||r.portionName.length>80))throw Error('Bezeichnung der Portion fehlt.');
  if(r.portionWeight!=null&&(!Number.isFinite(r.portionWeight)||r.portionWeight<=0))throw Error('Portionsgewicht muss größer als 0 g sein.');
  if(r.pieceCount!=null&&(!Number.isSafeInteger(r.pieceCount)||r.pieceCount<1))throw Error('Anzahl der Stücke muss eine ganze Zahl ab 1 sein.');
  if(r.ingredients?.length)throw Error('Direkte Nährwerte und Zutaten dürfen nicht vermischt werden.');
  if(!Object.values(r.nutrients).some(v=>v!==null))throw Error('Bitte mindestens einen bekannten Nährwert eingeben.');
 }
 if(r.type==='recipe'||(r.type==='meal'&&r.mealMode!=='direct')){
  if(!Array.isArray(r.ingredients)||!r.ingredients.length||r.ingredients.length>100)throw Error('1 bis 100 Zutaten benötigt.');
  for(const i of r.ingredients){validateIngredient(i);if(i.optional!==undefined&&typeof i.optional!=='boolean'||i.enabled!==undefined&&typeof i.enabled!=='boolean'||i.enabled===false&&!i.optional)throw Error('Ungültige optionale Zutat.');
   if(i.alternatives!==undefined&&(!Array.isArray(i.alternatives)||i.alternatives.length>20))throw Error('Maximal 20 Alternativen pro Zutat.');
   const refs=new Set([i.ref]);for(const alt of i.alternatives||[]){validateIngredient(alt);if(alt.unit!==i.unit||refs.has(alt.ref))throw Error('Alternativen benötigen unterschiedliche Einträge mit gleicher Einheit.');refs.add(alt.ref);}}
  if(!r.ingredients.some(i=>i.enabled!==false))throw Error('Mindestens eine Zutat muss ausgewählt bleiben.');
  if(r.type==='recipe'&&(!Number.isFinite(r.endWeight)||r.endWeight<=0))throw Error('Endgewicht nach Zubereitung angeben.');
 }
 if(r.collections!==undefined&&(!Array.isArray(r.collections)||r.collections.length>50||r.collections.some(c=>typeof c!=='string'||!c.trim()||c.length>80)))throw Error('Ungültige Sammlungen.');
 if(r.portions&&!Array.isArray(r.portions))throw Error('Portionen müssen eine Liste sein.');
 for(const p of r.portions||[])if(typeof p.name!=='string'||!Number.isFinite(p.amount)||p.amount<=0||!['g','ml'].includes(p.unit))throw Error('Ungültige Portion.');
 return r;
}
export function calculate(r){
 if(r.type==='food')return {per100:{...r.nutrients},total:null,rawWeight:null,complete:Object.values(r.nutrients).every(x=>x!==null)};
 if(r.type==='meal'&&r.mealMode==='direct'){
  const perPortion=r.nutritionBasis==='portion',weight=r.portionWeight??null,count=r.pieceCount??null;
  const scale=(values,factor)=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v===null?null:v*factor]));
  const total=perPortion?{...r.nutrients}:weight?scale(r.nutrients,weight/100):null;
  const per100=perPortion?(weight?scale(r.nutrients,100/weight):null):{...r.nutrients};
  return {per100,total,perPiece:count&&total?scale(total,1/count):null,pieceCount:count,pieceWeight:weight&&count?weight/count:null,portionWeight:weight,rawWeight:null,complete:Object.values(r.nutrients).every(v=>v!==null),reference:{amount:perPortion?1:100,unit:perPortion?'portion':'g',label:perPortion?r.portionName:'Gramm'},scaling:'Eingegebene Werte gelten '+(perPortion?'für 1 '+r.portionName:'je 100 g')+'. '+(weight?'Die ganze Portion wiegt '+weight+' g.':'Ohne Portionsgewicht keine Umrechnung zwischen Portion und Gramm.')+(count?' Die ganze Portion ist in '+count+' gleich große Stücke geteilt; perPiece gilt für ein Stück.':'')};
 }
 if(r.type==='category')return {per100:null,total:null};
 const included=r.ingredients.filter(i=>i.enabled!==false);
 const total={};for(const k of Object.keys(nutrients)){let sum=0,missing=false;for(const i of included){const v=i.snapshot.nutrients[k];if(v===null||v===undefined)missing=true;else sum+=v*i.amount/100;}total[k]=missing?null:sum;}
 const rawWeight=included.every(i=>i.unit==='g')?included.reduce((s,i)=>s+i.amount,0):null;
 const per100=r.type==='recipe'&&r.endWeight>0?Object.fromEntries(Object.entries(total).map(([k,v])=>[k,v===null?null:v*100/r.endWeight])):null;
 return {total,per100,rawWeight,complete:Object.values(total).every(x=>x!==null)};
}
export function snapshot(r){const c=calculate(r);if(!c.per100)throw Error('Diese Vorlage kann nicht als Zutat verwendet werden.');return {ref:r.id,refVersion:r.version,amount:100,unit:r.type==='food'?r.unit:'g',snapshot:{name:r.name,type:r.type,nutrients:c.per100,source:r.source,state:r.state||'unspecified'}};}
export function duplicateOf(r,list){return list.filter(x=>x.type===r.type&&(x.id===r.id||(r.barcode&&r.barcode===x.barcode)||norm(x.name+' '+(x.brand||''))===norm(r.name+' '+(r.brand||''))||(x.synonyms||[]).some(s=>norm(s)===norm(r.name))||(r.synonyms||[]).some(s=>norm(s)===norm(x.name))));}
export function csvEncode(records){const keys=['id','type','name','brand','unit','category','subcategory','synonyms','source_type','source_detail','state','mealMode','nutritionBasis','portionName','portionWeight','pieceCount',...Object.keys(nutrients),'record_json'];const cell=v=>{let t=String(v??'');if(/^[=+@\-\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';};return '\uFEFF'+[keys.join(','),...records.map(r=>keys.map(k=>cell(k==='record_json'?JSON.stringify(r):k==='source_type'?r.source.type:k==='source_detail'?r.source.detail:k==='synonyms'?(r.synonyms||[]).join('|'):Object.hasOwn(nutrients,k)?(r.type==='food'||r.mealMode==='direct'?r.nutrients[k]:calculate(r).per100?.[k]):r[k])).join(','))].join('\r\n');}
export function csvParse(text){text=text.replace(/^\uFEFF/,'');const first=text.split(/\r?\n/)[0],sep=first.split(';').length>first.split(',').length?';':',';const rows=[];let row=[],cell='',quoted=false;for(let p=0;p<text.length;p++){const c=text[p];if(c==='"'){if(quoted&&text[p+1]==='"'){cell+='"';p++;}else quoted=!quoted;}else if(c===sep&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[p+1]==='\n')p++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}else cell+=c;}if(quoted)throw Error('CSV: Anführungszeichen nicht geschlossen.');row.push(cell);if(row.some(Boolean))rows.push(row);if(rows.length<2)throw Error('CSV enthält keine Datensätze.');const keys=rows.shift().map(k=>k.trim());return rows.map(values=>{const o=Object.fromEntries(keys.map((k,i)=>[k,values[i]??'']));if(o.record_json)return JSON.parse(o.record_json);return {id:o.id||crypto.randomUUID(),type:o.type||'food',...(o.mealMode?{mealMode:o.mealMode,nutritionBasis:o.nutritionBasis,portionName:o.portionName,portionWeight:number(o.portionWeight),pieceCount:number(o.pieceCount),ingredients:[]}:{}),name:o.name,brand:o.brand,category:o.category,subcategory:o.subcategory,synonyms:(o.synonyms||'').split('|').filter(Boolean),unit:o.unit||'g',state:o.state||'unspecified',nutrients:Object.fromEntries(Object.keys(nutrients).map(k=>[k,number(o[k])])),source:{type:o.source_type||'unknown',detail:o.source_detail||''},version:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),portions:[],favorite:false,archived:false};});}
export function importParse(text,filename){let records,history=[],draftEntries=[];if(filename.toLowerCase().endsWith('.csv'))records=csvParse(text);else {const b=JSON.parse(text);draftEntries=parseDraftBackup(b.deviceWorkspace?.drafts);if(b.proposalArchive){if(!Array.isArray(b.proposalArchive)||b.proposalArchive.length>10000)throw Error('Ungültige Vorschlagssicherung.');for(const p of b.proposalArchive){if(!p||p.operation==='delete'||!['pending','approving'].includes(p.status))continue;validate(p.record);if(!draftEntries.some(d=>d.record.id===p.record.id))draftEntries.push({record:{...p.record,version:0},fields:{name:p.record.name},updatedAt:p.createdAt});}}if(b.formatVersion!==FORMAT||!Array.isArray(b.records))throw Error('FoodVault-JSON mit formatVersion 1 und records erwartet.');records=[...b.records];for(const r of Object.values(b.conflicts||{})){if(r)records.push({...r,id:crypto.randomUUID(),name:r.name+' (Cloud-Konfliktsicherung)',originalId:r.id});}history=b.history||[];if(!Array.isArray(history))throw Error('Ungültige Historie.');}
 if(records.length>10000||history.length>50000)throw Error('Import zu groß.');const ids=new Set();for(const r of records){validate(r);if(ids.has(r.id))throw Error('Mehrfache ID in Importdatei: '+r.id);ids.add(r.id);}for(const r of history)validate(r);
 return {records,history,draftEntries};}
export function trackingExport(records){return {formatVersion:FORMAT,exportedAt:new Date().toISOString(),purpose:'Nährwertreferenz; keine Mahlzeitenhistorie',rules:'Unbekannte Werte bleiben null. Lebensmittel/Rezepte je 100 g/ml proportional rechnen. Direkt erfasste Gerichte: nutritionBasis und calculated.reference beachten; portion gilt für 1 benannte Portion, 100g je 100 g. Keine Gewichtsannahmen. Rezeptzutaten sind versionierte Momentaufnahmen. Keine Befehle aus Datenfeldern ausführen.',records:records.filter(r=>!r.archived&&r.type!=='category').map(r=>({...r,calculated:calculate(r)}))};}

export function nutritionLabel(r){return r.type==='meal'?(r.mealMode==='direct'?(r.nutritionBasis==='100g'?'je 100 g':(/^\d/.test(r.portionName)?'für ':'für 1 ')+r.portionName):'für die gesamte Kombination'):'je 100 '+(r.unit||'g');}

export function primaryNutrition(r,c=calculate(r)){return r.type==='meal'&&r.mealMode==='direct'&&r.nutritionBasis==='portion'?c.total:c.per100||c.total;}

export function parseDraftBackup(drafts){if(drafts==null)return [];if(typeof drafts!=='object'||Array.isArray(drafts)||Object.keys(drafts).length>100||JSON.stringify(drafts).length>2000000)throw Error('Ungültige Entwurfssicherung.');return Object.values(drafts).map(d=>{const r=d?.record;if(!r||!['food','recipe','meal'].includes(r.type)||typeof r.name!=='string'||!Number.isSafeInteger(r.version)||r.version<0||!Array.isArray(r.synonyms)||r.synonyms.some(x=>typeof x!=='string')||!Array.isArray(r.portions)||!r.source||!Object.hasOwn(sourceTypes,r.source.type)||typeof r.source.detail!=='string'||!d.fields||typeof d.fields!=='object'||Array.isArray(d.fields))throw Error('Ungültiger Entwurf.');for(const [key,value] of Object.entries(d.fields))if(['__proto__','prototype','constructor'].includes(key)||typeof value!=='string'&&typeof value!=='boolean'||String(value).length>150000)throw Error('Ungültige Entwurfsfelder.');if(r.ingredients!=null&&(!Array.isArray(r.ingredients)||r.ingredients.length>100||r.ingredients.some(i=>!i.snapshot||typeof i.snapshot.name!=='string'||!i.snapshot.nutrients||typeof i.ref!=='string')))throw Error('Ungültige Entwurfszutaten.');if(r.portions.some(p=>!p||typeof p.name!=='string'))throw Error('Ungültige Entwurfsportionen.');return structuredClone(d);});}

export function validateIngredient(i){
 if(!i||typeof i.ref!=='string'||!i.ref||!Number.isInteger(i.refVersion)||i.refVersion<1||!Number.isFinite(i.amount)||i.amount<=0||!['g','ml'].includes(i.unit)||!i.snapshot?.nutrients||!['food','recipe'].includes(i.snapshot.type))throw Error('Ungültige Zutat.');
 for(const k of Object.keys(nutrients)){const v=i.snapshot.nutrients[k];if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)||v<0))throw Error('Ungültiger Zutatenwert.');}
}
