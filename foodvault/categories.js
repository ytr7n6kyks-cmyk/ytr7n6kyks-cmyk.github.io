import {norm} from './core.js';
// Local name rules, not a remote AI service. Specific dishes precede ingredients.
const groups=[
 ['pizza','Pizza',['Pizza & Flammkuchen'],/\b(pizza|pizzen|flammkuchen)\b/,true],
 ['wrap','Döner & Wraps',['Döner','Wraps','Fast Food'],/\b((hahnchen|kalb|veggie)?d[oö]ner|doener|durum|dueruem|wraps?|burritos?|kebabtasche)\b/,true],
 ['salad','Salate',['Salat'],/\b(salat|salate|salad|caesar)\b/,true],
 ['soup','Suppen & Eintöpfe',['Suppen','Eintöpfe'],/\b(suppe|eintopf|chili con carne|ghorme sabzi|gulasch|curry)\b/,true],
 ['topping','Toppings',['Topping','Kakao-Nibs & Toppings'],/\b(kakao ?nibs|cacao ?nibs|cocoa ?nibs|schoko ?nibs|kakaonibs|nibs|kokosraspel|kokoschips|streusel)\b/,true],
 ['grain','Flocken & Kleie',['Flocken','Haferflocken & Reisflocken'],/\b(haferflocken|reisflocken|dinkelflocken|haferkleie|weizenkleie)\b/,true],
 ['grain','Müsli & Cerealien',['Cerealien','Müsli'],/\b(cornflakes|musli|muesli|cerealien|granola)\b/,true],
 ['bowl','Porridge & Frühstücksbrei',['Porridge','Frühstücksbrei'],/\b(porridge|fruhstucksbrei)\b/,true],
 ['dairy','Quark & Skyr',['Quark','Skyr'],/\b(quark|magerquark|skyr)\b/,true],
 ['dairy','Joghurt & Kefir',['Joghurt','Kefir'],/\b(joghurt|jogurt|yoghurt|kefir)\b/,true],
 ['dairy','Käse',['Käse & Frischkäse'],/\b(kase|kaese|mozzarella|feta|parmesan|huttenkase|frischkase)\b/,true],
 ['nuts','Nussmus & Nusscremes',['Nussmus'],/\b(mandelmus|erdnussmus|erdnussbutter|cashewmus|haselnussmus|tahin)\b/,true],
 ['protein','Proteinpulver',['Eiweißpulver'],/\b(whey|proteinpulver|eiweisspulver|casein|kasein)\b/,true],
 ['protein','Supplemente',['Nahrungsergänzung'],/\b(creatin|kreatin|creapure|vitamin|vitamine|magnesium|zink|omega 3)\b/,true],
 ['pasta','Reis',['Reisprodukte'],/\b(reis|basmatireis|basmati reis|jasminreis)\b/,true],
 ['pasta','Nudeln & Pasta',['Nudeln','Pasta'],/\b(nudeln|pasta|spaghetti|penne|fusilli|lasagne|lasagna|gnocchi)\b/,true],
 ['spice','Gewürze',['Gewürz'],/\b(zimt|gewurz|gewurze|salz|pfeffer)\b/,true],
 ['spice','Saucen & Dressings',['Saucen','Soßen','Dressings'],/\b(ketchup|senf|mayonnaise|sauce|sosse|dressing)\b/,true],
 ['bowl','Bowls & Frühstück',['Bowls','Frühstück'],/\b(bowl|overnight oats|porridge)\b/,true],
 ['drink','Pflanzendrinks',['Milchalternativen','Pflanzliche Drinks'],/\b(haferdrink|mandeldrink|sojadrink|reisdrink|hafermilch|mandelmilch|sojamilch|kokosdrink)\b/,true],
 ['protein','Proteinpulver & Supplemente',['Proteinpulver','Supplemente','Nahrungsergänzung'],/\b(whey|proteinpulver|casein|kasein|creatin|kreatin|creapure|eiweisspulver)\b/],
 ['grain','Getreide & Flocken',['Getreide','Flocken','Getreideprodukte','Müsli & Cerealien'],/\b(haferflocken|reisflocken|dinkelflocken|cornflakes|musli|muesli|cerealien|getreide|haferkleie|weizenkleie|quinoa|bulgur|couscous|griess|mehl)\b/],
 ['bread','Brot & Backwaren',['Brot','Backwaren'],/\b(brot|vollkornbrot|toast|toastbrot|brotchen|broetchen|bagel|baguette|brezel|croissant|knackebrot|pita)\b/],
 ['pasta','Reis & Nudeln',['Reis','Nudeln','Pasta'],/\b(reis|basmatireis|basmati reis|jasminreis|nudeln|pasta|spaghetti|penne|fusilli|lasagne|lasagna|gnocchi)\b/],
 ['dairy','Milchprodukte & Käse',['Milchprodukte','Molkereiprodukte','Käse'],/\b(milch|skyr|quark|magerquark|joghurt|jogurt|yoghurt|kase|kaese|mozzarella|feta|parmesan|hutt[ae]nkase|huttenkase|sahne|kefir|buttermilch)\b/],
 ['egg','Eier',['Ei'],/\b(ei|eier|eiklar|ruhreier|ru[h]?rei|omelett)\b/],
 ['fish','Fisch & Meeresfrüchte',['Fisch','Meeresfrüchte'],/\b(lachs|thunfisch|fisch|kabeljau|seelachs|forelle|garnelen|shrimps|makrele|sardinen)\b/],
 ['meat','Fleisch & Geflügel',['Fleisch','Geflügel','Fleischgerichte'],/\b(hahnchen|hahnchenbrust|hahnchenbrustfilet|putenbrust|pute|putenbrustfilet|rind|rinderhack|rinderhuftsteak|hackfleisch|steak|huhn|schwein|lamm|wurst|schinken|salami|kabab|koobideh|kubideh|bratwurst)\b/],
 ['legume','Hülsenfrüchte & Tofu',['Hülsenfrüchte','Tofu'],/\b(linsen|bohnen|kichererbsen|erbsen|tofu|tempeh|edamame|hummus)\b/],
 ['veg','Gemüse',['Gemüse & Salat'],/\b(gemuse|tomaten?|gurke|salatgurke|brokkoli|blumenkohl|karotten?|mohren?|paprika|spinat|zucchini|kartoffeln?|susskartoffeln?|zwiebeln?|pilze|champignons)\b/],
 ['fruit','Obst',['Früchte','Obst & Beeren'],/\b(obst|fruchte|apfel|apfelmus|banane|bananen|beeren|beerenmix|beerenmischung|beerenmischung|erdbeeren|himbeeren|heidelbeeren|blaubeeren|orange|orangen|kiwi|mango|ananas|trauben|birne|datteln)\b/],
 ['nuts','Nüsse & Samen',['Nüsse','Nüsse und Samen','Kerne & Samen'],/\b(nusse|nussmix|mandeln|mandelmus|erdnusse|erdnussbutter|erdnussmus|walnusse|cashews|haselnusse|pistazien|leinsamen|chiasamen|sonnenblumenkerne|kurbiskerne|sesam)\b/],
 ['oil','Öle & Fette',['Öle','Fette'],/\b(olivenol|rapsol|sonnenblumenol|kokosol|butter|margarine|ghee)\b/],
 ['drink','Getränke',['Getränk'],/\b(wasser|kaffee|tee|saft|cola|limonade|bier|wein|energy drink)\b/],
 ['sweet','Süßigkeiten & Snacks',['Süßigkeiten','Snacks'],/\b(schokolade|schoko|schokoriegel|kekse|kuchen|chips|eis|gummibarchen|honig|marmelade|nibs|schoko balls)\b/],
 ['spice','Gewürze & Saucen',['Gewürze','Saucen','Soßen'],/\b(zimt|gewurz|gewurze|salz|pfeffer|ketchup|senf|mayonnaise|sauce|sosse|dressing)\b/]
];
function chooseGroup(name){const text=norm(name),matches=groups.filter(g=>g[3].test(text));const specific=matches.filter(g=>g[4]);if(specific.length){if(/\b(mit|und)\b/.test(text)&&specific.length>1&&!['pizza','wrap','salad','soup','bowl'].includes(specific[0][0]))return null;return specific[0];}return matches.length===1?matches[0]:null;}
export function suggestCategory(record,existing=[],learned=[]){
 const remembered=learned.filter(r=>r.id!==record.id&&!r.archived&&r.categoryManual&&r.category&&(!record.brand||!r.brand||norm(record.brand)===norm(r.brand))&&[r.name,...(r.synonyms||[])].some(n=>norm(n)===norm(record.name)));const choices=[...new Set(remembered.map(r=>r.category))];if(choices.length===1)return {category:choices[0],isNew:!existing.includes(choices[0]),confident:true,learned:true};
 if(norm(record.name).length<2)return null;
 const group=chooseGroup(record.name);if(!group)return {category:'',isNew:false,confident:false,candidates:categoryOptions(existing)};const label=group[1];
 const aliases=group?[group[1],...group[2]]:[label];
 // Prefer the canonical name, then compatible existing names in explicit order.
 const found=aliases.map(a=>existing.find(c=>norm(c)===norm(a))).find(Boolean);
 return {category:found||label,isNew:!found,confident:!!group,icon:group?.[0]||(record.type==='food'?'food':'bowl')};
}
const paths={
 topping:'M4 16h16a8 8 0 0 1-16 0Zm3-9 2-3 3 2-2 3-3-2Zm7 3 2-3 3 2-2 3-3-2ZM4 11l2 1m9-8 1-1',
 grain:'M12 22V3m0 6C6 9 5 5 5 3c4 0 7 2 7 6Zm0 6c-6 0-7-4-7-6 4 0 7 2 7 6Zm0-3c6 0 7-4 7-6-4 0-7 2-7 6Zm0 6c6 0 7-4 7-6-4 0-7 2-7 6Z',
 bread:'M5 10c-5-3-2-7 2-7h10c4 0 7 4 2 7v10H5Zm3 3v3m4-3v3m4-3v3',
 dairy:'M5 3h13l3 17H3L5 3Zm0 0 5 6h10M8 13h1m5 3h1m1-5h1',
 egg:'M12 3C8 3 4 11 4 15a8 8 0 0 0 16 0c0-4-4-12-8-12Z',
 meat:'M13 4c5-2 9 3 7 7-1 3-5 5-8 3l-4 4c1 4-4 4-4 1-3 0-3-5 1-4l4-4c-1-3 0-6 4-7Z',
 fish:'M5 12c4-8 11-8 15 0-4 8-11 8-15 0Zm0 0-3-4v8l3-4Zm10-1h.1',
 veg:'m7 6 11 4-12 11L7 6Zm7 2 1-6m0 6 6-4M8 11l3 1m-4 3 2 1',
 fruit:'M12 7c-9-5-11 6-6 12 2 3 4 1 6 1s4 2 6-1c5-6 3-17-6-12Zm0 0c0-4 3-5 6-5-1 4-3 5-6 5Z',
 nuts:'M12 3c-8 6-10 11-6 15s9 2 12-2S18 6 12 3Zm0 0c-3 7-3 12 0 18',
 legume:'M19 4c5 5-1 16-9 16C1 20 0 10 7 8c2 0 2 4 5 3 3-1 3-10 7-7Z',
 oil:'M9 2h6v5l3 4v10H6V11l3-4V2Zm0 4h6m-7 9h8',
 drink:'M5 7h14l-2 14H7L5 7Zm7 0 2-5h5M6 12h12',
 sweet:'M8 6h8v12H8V6Zm0 3L2 6v12l6-3m8-6 6-3v12l-6-3',
 pizza:'M3 3c7-2 16 7 18 12L3 22V3Zm0 4c5-2 13 6 14 10M8 11h.1m1 6h.1m4-3h.1',
 wrap:'m5 3 14 3-4 15H9L5 3Zm1 4 11 6M7 11l8 6m-4-12 1-3m3 4 2-3',
 salad:'M3 13h18a9 9 0 0 1-18 0Zm9 0c-7-1-8-7-5-8 4 0 5 3 5 8Zm0 0c0-8 6-10 8-6-1 3-3 5-8 6Z',
 soup:'M3 12h18a9 9 0 0 1-18 0Zm4-4c-2-3 2-3 0-6m5 6c-2-3 2-3 0-6m5 6c-2-3 2-3 0-6',
 bowl:'M3 12h18a9 9 0 0 1-18 0Zm4-4h10m0 4 4-9',
 pasta:'M3 15h18a9 9 0 0 1-18 0Zm4 0V8a2 2 0 0 1 4 0v7m0-4V5a2 2 0 0 1 4 0v10m0-5a2 2 0 0 1 4 0v5',
 protein:'M8 3h8v4l3 3-2 11H7L5 10l3-3V3Zm0 4h8m-7 6h6m-3-3v6',
 spice:'M8 8h8l3 13H5L8 8Zm1 0V3h6v5m-5 6h.1m3 3h.1',
 food:'M6 7h12v13H6V7Zm1-4h10v4H7V3Z'
};
export function categoryIcon(category,type='food'){
 const name=norm(category);const g=groups.find(g=>[g[1],...g[2]].some(a=>norm(a)===name));const key=g?.[0]||(type==='food'?'food':'bowl');
 return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const broad=new Set(['lebensmittel','gerichte','basis','sonstiges','allgemein']);
export function categoryOptions(existing=[]){return [...new Set([...groups.map(g=>g[1]).filter(c=>!['Proteinpulver & Supplemente','Reis & Nudeln','Gewürze & Saucen'].includes(c)),...existing])].filter(c=>!broad.has(norm(c))).sort((a,b)=>a.localeCompare(b,'de'));}
export function categoryTone(category){const g=groups.find(g=>[g[1],...g[2]].some(a=>norm(a)===norm(category)));return ({grain:'amber',bread:'amber',pasta:'amber',dairy:'blue',egg:'amber',meat:'rose',fish:'blue',veg:'green',fruit:'rose',nuts:'amber',legume:'green',oil:'amber',drink:'blue',sweet:'mauve',pizza:'rose',wrap:'amber',salad:'green',soup:'amber',bowl:'green',protein:'mauve',spice:'amber',topping:'mauve'})[g?.[0]]||'neutral';}
export function groupByCategory(records){const map=new Map();for(const r of records){const c=r.category?.trim()||'Noch zuordnen';if(!map.has(c))map.set(c,[]);map.get(c).push(r);}return [...map].sort(([a],[b])=>a==='Noch zuordnen'?1:b==='Noch zuordnen'?-1:a.localeCompare(b,'de')).map(([category,items])=>({category,items:items.sort((a,b)=>a.name.localeCompare(b.name,'de'))}));}
export function categoryCorrections(records){const existing=[...new Set(records.map(r=>r.category).filter(Boolean))];return records.filter(r=>!r.archived&&r.type!=='category').flatMap(r=>{const suggestion=suggestCategory(r,existing);return suggestion?.confident&&norm(suggestion.category)!==norm(r.category)?[{record:r,category:suggestion.category}]:[];});}
export function attachCategorySuggestion(form,record,existing=[],learned=[]){
 const field=form.elements.namedItem('category'),name=form.elements.namedItem('name'),area=form.querySelector('[data-category-assist]');let automatic=!record.category&&!record.categoryManual,proposal=null;
 area.innerHTML='<small data-category-status aria-live="polite"></small><div class="actions"><button type="button" class="linkbtn" data-category-accept hidden></button><button type="button" class="linkbtn" data-category-auto hidden>Vorschlag verwenden</button></div><label class="field category-select-label">Kategorie aus Liste wählen<select class="input" data-category-select aria-label="Kategorie aus Liste wählen"></select></label><button type="button" class="linkbtn" data-category-manual>Eigene Kategorie eingeben</button><details data-category-picker><summary>Kategorien durchsuchen</summary><input type="search" class="input" data-category-search placeholder="Kategorie suchen" aria-label="Kategorie suchen"><div class="category-options" data-category-options></div></details>';
 const status=area.querySelector('[data-category-status]'),accept=area.querySelector('[data-category-accept]'),auto=area.querySelector('[data-category-auto]'),picker=area.querySelector('[data-category-picker]'),choices=area.querySelector('[data-category-options]'),search=area.querySelector('[data-category-search]');field.readOnly=false;field.placeholder='Eigene Kategorie eingeben';
 const selection=area.querySelector('[data-category-select]');
 function drawChoices(){const all=[...new Set([...categoryOptions(existing),...existing,field.value].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de'));selection.innerHTML='<option value="">Bitte auswählen …</option>'+all.map(c=>'<option value="'+escape(c)+'">'+escape(c)+'</option>').join('');selection.value=field.value;const options=all.filter(c=>norm(c).includes(norm(search.value)));choices.innerHTML=options.map(c=>'<button type="button" class="category-choice tone-'+categoryTone(c)+'" data-category-value="'+escape(c)+'" aria-pressed="'+(norm(field.value)===norm(c))+'">'+categoryIcon(c)+'<span>'+escape(c)+'</span></button>').join('')||'<small>Keine passende Kategorie? Im Kategoriefeld einen eigenen Namen eingeben.</small>';}
 function update(){
  proposal=suggestCategory({...record,name:name.value,brand:form.elements.namedItem('brand')?.value},existing,learned);accept.hidden=true;auto.hidden=automatic||!proposal?.confident;
  if(automatic){field.value=proposal?.category||'';field.readOnly=false;}
  if(!proposal){status.textContent='Name eingeben – passende Kategorien werden vorgeschlagen.';}
  else if(!proposal.confident){status.textContent=field.value?'Deine Kategorie bleibt erhalten. Keine eindeutige Zuordnung anhand des Namens.':'Keine eindeutige Zuordnung. Kategorie oben eintippen oder unten aus der Liste wählen.';}
  else {const same=norm(field.value)===norm(proposal.category);status.textContent=automatic?(proposal.learned?'Aus deiner bisherigen Zuordnung':'Passend zum Namen')+(proposal.isNew?' · neue Kategorie beim Speichern.':'.'):same?'Kategorie ausgewählt.':'Deine Zuordnung bleibt erhalten. Passender Vorschlag: '+proposal.category+'.';if(!automatic&&!same){accept.hidden=false;accept.textContent='Als „'+proposal.category+'“ zuordnen';}}
  drawChoices();
 }
 choices.onclick=e=>{const b=e.target.closest('[data-category-value]');if(!b)return;automatic=false;record.categoryManual=true;field.value=b.dataset.categoryValue;field.readOnly=false;form.elements.namedItem('confirmed').checked=false;update();picker.open=false;form.dispatchEvent(new form.ownerDocument.defaultView.Event('vault-form-change'));};
 selection.onchange=()=>{if(!selection.value)return;automatic=false;record.categoryManual=true;field.value=selection.value;form.elements.namedItem('confirmed').checked=false;update();picker.open=false;form.dispatchEvent(new form.ownerDocument.defaultView.Event('vault-form-change'));};
 search.oninput=drawChoices;
 area.querySelector('[data-category-manual]').onclick=()=>{automatic=false;record.categoryManual=true;field.readOnly=false;picker.open=false;field.focus();field.select();};
 auto.onclick=accept.onclick=()=>{automatic=true;record.categoryManual=false;form.elements.namedItem('confirmed').checked=false;update();picker.open=false;form.dispatchEvent(new form.ownerDocument.defaultView.Event('vault-form-change'));};
 name.addEventListener('input',update);name.addEventListener('change',update);const manual=()=>{automatic=false;record.categoryManual=true;form.elements.namedItem('confirmed').checked=false;update();};field.addEventListener('input',manual);field.addEventListener('change',manual);update();
}
