// Only explicit, unit-bearing values. Never infer calories from kJ or missing values.
const labels=[['saturated',/(?:davon\s+)?ges[aä]ttigte(?:\s+fetts[aä]uren)?|saturates|saturated\s+fat/gi],['carbs',/kohlenhydrate|carbohydrates?/gi],['sugar',/(?:davon\s+)?zucker|(?:of\s+which\s+)?sugars?/gi],['fiber',/ballaststoffe|fibre|fiber/gi],['protein',/eiwei[ßs]+|proteine?/gi],['salt',/\bsalz\b|\bsalt\b/gi],['fat',/\bfett\b|\bfat\b/gi],['kcal',/brennwert|energie|energy|kalorien/gi]];
export function parseNutrition(text){
 text=String(text).replace(/\u00a0/g,' ');
 // Packaging prose is not part of a nutrient table. Never borrow a later net weight.
 text=text.split('\n').filter(line=>!/^\s*(?:Zutaten|Ingredients|Mindestens\s+haltbar|Batch\s+Num|Unter\s+Schutzatmosph|www\.|Packungsinhalt|Netto)/i.test(line)).join('\n');const hits=[];
 for(const [key,re] of labels)for(const match of text.matchAll(re)){const prefix=text.slice(text.lastIndexOf('\n',match.index-1)+1,match.index);if(!/^[\s|:;•–—()\-]*$/.test(prefix))continue;if(!hits.some(h=>h.start<=match.index&&h.end>match.index))hits.push({key,start:match.index,end:match.index+match[0].length});}
 hits.sort((a,b)=>a.start-b.start);const rows={},warnings=[];
 for(let i=0;i<hits.length;i++){const h=hits[i],segment=text.slice(h.end,hits[i+1]?.start??text.length).split('\n').filter(l=>l.trim()).slice(0,h.key==='kcal'?2:1).join('\n'),candidates=[];
  for(const m of segment.matchAll(/([<>≤≥~≈]?\s*\d+(?:[.,]\d+)?)\s*(kcal|kj|mg|g)\b/gi)){
   if(/[A-Za-z0-9.,]/.test(segment[m.index+m[1].length-m[1].trimStart().length-1]||''))continue;
   const unit=m[2].toLowerCase();if(h.key==='kcal'?unit!=='kcal':!['g','mg'].includes(unit))continue;
   // Values from headings following a nutrient must not be mistaken for that nutrient.
   const line=segment.slice(0,m.index).split('\n').at(-1);if(/(?:\bpro|\bje|portion|bezugs|\bper)\s*$/i.test(line))continue;
   const qualified=/[<>≤≥~≈]/.test(m[1]);const value=Number(m[1].trim().replace(',','.'))/(unit==='mg'?1000:1);
   candidates.push({value:qualified||!Number.isFinite(value)?null:value,raw:m[0].trim(),qualified});
  }
  if(candidates.length){if(rows[h.key]){warnings.push('Mehrere Zeilen für '+h.key+' erkannt; bitte prüfen.');rows[h.key].push(...candidates);}else rows[h.key]=candidates;}
 }
 // Energy labels are occasionally absent; kcal remains unambiguous as a unit.
 if(!rows.kcal){const a=[...text.matchAll(/([<>≤≥~≈]?\s*\d+(?:[.,]\d+)?)\s*kcal\b/gi)].filter(m=>!/[A-Za-z0-9.,]/.test(text[m.index+m[1].length-m[1].trimStart().length-1]||''));if(a.length)rows.kcal=a.map(m=>({value:/[<>≤≥~≈]/.test(m[1])?null:Number(m[1].trim().replace(',','.')),raw:m[0].trim(),qualified:/[<>≤≥~≈]/.test(m[1])}));}
 const columns=Math.max(1,...Object.values(rows).map(r=>r.length));
 const base=text.match(/\b(?:je|pro|per)\s*100\s*(ml|g)\b/i);
 if(Object.values(rows).some(row=>row.some(c=>c.qualified)))warnings.push('Angaben mit <, > oder ungefähr werden nicht als exakte Werte übernommen.');
 if(columns>1)warnings.push('Mehrere Wertespalten erkannt. Wähle die passende Spalte und deren Bezugsmenge.');
 const basis=columns===1&&base?{amount:100,unit:base[1].toLowerCase()}:null;
 if(basis?.unit==='g')for(const [key,row] of Object.entries(rows)){if(key!=='kcal')for(const c of row){if(c.value>100){c.value=null;c.implausible=true;warnings.push('Unplausibler Wert bei '+key+': '+c.raw+' je 100 g. Bitte vom Foto manuell korrigieren.');}}}
 return {rows,columns,basis,warnings};
}
export function valuesForColumn(parsed,column,basis){
 if(!Number.isInteger(column)||column<0||column>=parsed.columns)throw Error('Bitte eine Wertespalte auswählen.');
 if(!Number.isFinite(basis)||basis<=0)throw Error('Bezugsmenge muss größer als 0 sein.');
 const values={};for(const [key,row] of Object.entries(parsed.rows)){if(parsed.columns>1&&row.length!==parsed.columns)continue;const candidate=row[column];if(candidate?.value!==null&&candidate?.value!==undefined)values[key]=candidate.value*100/basis;}
 return values;
}
