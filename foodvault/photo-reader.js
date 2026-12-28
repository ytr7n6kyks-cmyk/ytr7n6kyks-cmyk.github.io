import {selectPhotoRegion} from './photo-crop.js';
import {parseNutrition,valuesForColumn} from './ocr-parser.js';
import {nutrients} from './core.js';
import {ask} from './dialog.js';
import {recognize} from './ocr.js';
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function attachPhotoReader(form){
 const root=document.createElement('section');root.className='photo-reader';root.innerHTML=`<div class="photo-intro"><button type="button" class="btn secondary" id="photo-select">Foto der Nährwerttabelle</button><button type="button" class="btn secondary" data-show-text>Text einfügen</button></div><p class="photo-privacy">Fotos werden nur auf diesem Gerät gelesen und nicht gespeichert.</p><label class="photo-privacy photo-check"><input type="checkbox" class="photo-crop-option" checked> Ausschnitt vorher wählen (genauer)</label><input type="file" accept="image/*" hidden><div class="photo-text" hidden><p class="photo-privacy">Eine Zeile pro Nährwert, mit „pro 100 g“. Tipp: Auf dem iPhone kannst du Text direkt aus einem Foto in der Fotos-App kopieren.</p><textarea class="input" aria-label="Nährwerttext" placeholder="pro 100 g&#10;Energie 208 kcal&#10;Fett 16 g"></textarea><button type="button" class="btn text-read">Felder ausfüllen</button></div><div class="photo-work" hidden></div>`;
 form.prepend(root);const input=root.querySelector('input[type=file]'),panel=root.querySelector('.photo-work'),button=root.querySelector('#photo-select');let worker=null,url=null,canvas=null,generation=0,closed=false,cropJob=null,pendingReject=null;
 const revoke=()=>{if(url){URL.revokeObjectURL(url);url=null;}if(canvas){canvas.width=1;canvas.height=1;canvas=null;}};
 async function cleanup(){cropJob?.cancel();closed=true;generation++;pendingReject?.(Error("Abgebrochen"));revoke();input.value='';if(worker){const w=worker;worker=null;w.terminate();}panel.replaceChildren();}
 const dialog=form.closest('dialog');dialog.addEventListener('close',cleanup,{once:true});
 button.addEventListener('click',()=>input.click());root.querySelector('[data-show-text]').onclick=()=>{const box=root.querySelector('.photo-text');box.hidden=!box.hidden;if(!box.hidden)box.querySelector('textarea').focus();};
 root.querySelector('.text-read').onclick=()=>{if(button.disabled)return;const text=root.querySelector('textarea').value.trim();if(!text)return;revoke();panel.hidden=false;panel.replaceChildren();renderReview(parseNutrition(text),text,100,'Nährwerttext eingefügt');};
 input.addEventListener('change',async()=>{const file=input.files?.[0];input.value='';if(!file)return;if(file.size>25*1024*1024){panel.hidden=false;panel.textContent='Das Bild ist größer als 25 MB. Bitte einen zugeschnittenen Screenshot verwenden.';return;}
  const run=++generation;button.disabled=true;panel.hidden=false;panel.innerHTML='<div class="photo-progress" role="status">Bild wird vorbereitet …</div><button type="button" class="btn ghost photo-cancel">Abbrechen</button>';const status=panel.querySelector('[role=status]');let timer;let stage='Bild öffnen';
  const cancel=async()=>{cropJob?.cancel();generation++;pendingReject?.(Error("Abgebrochen"));revoke();if(worker){const w=worker;worker=null;w.terminate();}panel.replaceChildren();panel.hidden=true;button.disabled=false;};panel.querySelector('.photo-cancel').onclick=cancel;
  try{
   revoke();url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();if(closed||run!==generation)return;
   if(img.naturalWidth*img.naturalHeight>60000000)throw Error('Bildauflösung zu groß. Bitte die Nährwerttabelle zuschneiden.');
   if(root.querySelector('.photo-crop-option').checked){cropJob=selectPhotoRegion(panel,img);canvas=await cropJob.promise;cropJob=null;if(!canvas||closed||run!==generation)return;}
   else{canvas=document.createElement('canvas');const scale=Math.min(1,2600/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);}
   img.className='photo-preview';img.alt='Ausgewählte Nährwerttabelle – nur vorübergehend auf diesem Gerät';panel.prepend(img);stage='Lokale Texterkennung';
   status.textContent='Nährwerte werden gelesen …';
   const result=await new Promise((resolve,reject)=>{
    pendingReject=reject;timer=setTimeout(()=>reject(Error('Die Erkennung dauert zu lange. Bitte die Tabelle enger zuschneiden und erneut versuchen.')),120000);
    worker=recognize(canvas,{onProgress:m=>{if(!closed&&run===generation)status.textContent=m;},onResult:resolve,onError:reject});
   });
   if(closed||run!==generation)return;
   worker.terminate();worker=null;clearTimeout(timer);panel.replaceChildren(img);renderReview(result.parsed,result.text,result.confidence,'Foto lokal gelesen');
  }catch(err){if(!closed&&run===generation){panel.innerHTML=`<p class="error">${e(stage+': '+(err.message||String(err)||'Bild konnte nicht gelesen werden.'))}</p><p class="photo-privacy">Tipp: Nährwerttabelle gerade, scharf und möglichst bildfüllend fotografieren. Falls HEIC nicht geöffnet wird, einen Screenshot auswählen.</p>`;revoke();}}
  finally{clearTimeout(timer);pendingReject=null;if(worker&&run===generation){worker.terminate();worker=null;}if(run===generation&&canvas){canvas.width=1;canvas.height=1;canvas=null;}if(run===generation)button.disabled=false;}
 });
 function renderReview(parsed,text,confidence,origin='Foto lokal gelesen'){
  const review=document.createElement('div');review.className='photo-review';panel.append(review);
  const snapshot=Object.fromEntries(Object.keys(nutrients).map(k=>[k,form.elements.namedItem(k).value]));
  const originalUnit=form.elements.namedItem('unit').value;
  const originalSource={type:form.elements.namedItem('sourceType').value,detail:form.elements.namedItem('sourceDetail').value};
  let applied={};
  const markFields=(values={})=>{for(const [k,label] of Object.entries(nutrients)){const field=form.elements.namedItem(k),candidate=parsed.rows[k]?.[Number(column.value)||0];let note=form.querySelector('[data-photo-note="'+k+'"]');if(!note){note=document.createElement('small');note.dataset.photoNote=k;field.after(note);}const unsafe=candidate?.qualified||candidate?.implausible||candidate?.repaired||confidence<75;field.classList.toggle('photo-uncertain',Object.hasOwn(values,k)&&unsafe);note.textContent=Object.hasOwn(values,k)?(unsafe?'Unsicher erkannt – '+label+' am Foto prüfen.':'Vom Foto übernommen – bitte prüfen.'):candidate?.qualified?'Grenzwert '+candidate.raw+' – keine exakte Zahl übernommen.':field.value===''?'Nicht erkannt · bleibt unbekannt.':'Nicht vom Foto übernommen · vorhandene Eingabe bleibt erhalten.';}};
  review.innerHTML=`<p class="notice photo-result" role="status"></p>${parsed.warnings.map(w=>`<p class="notice warn">${e(w)}</p>`).join('')}${confidence<75?'<p class="notice warn">Die Texterkennung ist unsicher. Bitte sorgfältig mit dem Foto vergleichen.</p>':''}<div class="form-grid photo-basis-controls"><label class="field">Wertespalte<select class="photo-column">${parsed.columns>1?'<option value="">Spalte auswählen</option>':''}${Array.from({length:parsed.columns},(_,i)=>`<option value="${i}">Spalte ${i+1}${i===0?' (links)':''}</option>`).join('')}</select></label><label class="field">Bezugseinheit<select class="photo-unit"><option value="">Einheit auswählen</option><option value="g" ${parsed.basis?.unit==='g'?'selected':''}>Gramm (g)</option><option value="ml" ${parsed.basis?.unit==='ml'?'selected':''}>Milliliter (ml)</option></select></label><label class="field full">Bezugsmenge auf dem Foto<input class="photo-basis" inputmode="decimal" placeholder="z. B. 100" value="${parsed.basis?.amount||''}"><small>Portionswerte werden automatisch auf 100 g/ml umgerechnet.</small></label></div><button type="button" class="btn secondary photo-jump">Nährwertfelder prüfen ↓</button><p class="error photo-error" role="alert"></p><details><summary>Gelesenen Text anzeigen</summary><pre>${e(text||'Kein Text erkannt.')}</pre></details>`;
  const result=review.querySelector('.photo-result'),column=review.querySelector('.photo-column'),unit=review.querySelector('.photo-unit'),basis=review.querySelector('.photo-basis'),err=review.querySelector('.photo-error');
  const apply=async()=>{
   err.textContent='';
   const valid=column.value!==''&&unit.value!==''&&Number(basis.value.replace(',','.'))>0;
   form.elements.namedItem('confirmed').checked=false;
   // Invalidate saving when a changed basis has not yet been resolved.
   basis.setCustomValidity(valid?'':'Bitte Spalte, Bezugsmenge und Einheit des Fotos auswählen.');
   if(column.value===''){result.textContent='Mehrere Wertespalten gelesen. Bitte oben eine Spalte auswählen.';return;}
   const amount=Number(basis.value.replace(',','.'))>0?Number(basis.value.replace(',','.')):100;
   const effectiveUnit=unit.value||originalUnit;
   let values=valuesForColumn(parsed,Number(column.value),amount);
   if(effectiveUnit==='g')values=Object.fromEntries(Object.entries(values).filter(([k,v])=>k==='kcal'||v<=100));
   const changed=Object.keys(nutrients).filter(k=>{const current=form.elements.namedItem(k).value;return current!==''&&current!==(applied[k]??'')&&Object.hasOwn(values,k)&&Number(current.replace(',','.'))!==values[k];});
   if(changed.length&&!await ask('Vorhandene Werte durch die Foto-Werte ersetzen? Betrifft: '+changed.map(k=>nutrients[k]).join(', ')+'.','Ersetzen')){basis.setCustomValidity('Bitte Foto-Bezug erneut wählen oder die Foto-Vorschläge verwerfen.');return;}
   if(originalUnit!==effectiveUnit&&Object.keys(nutrients).some(k=>snapshot[k]!==''&&!Object.hasOwn(values,k))){err.textContent='Andere Bezugseinheit: Bitte einen neuen Eintrag verwenden, damit bestehende Werte nicht umgedeutet werden.';basis.setCustomValidity(err.textContent);return;}
   for(const [k,v] of Object.entries(applied)){const field=form.elements.namedItem(k);if(field.value===v)field.value=snapshot[k];field.classList.remove('photo-filled');}
   applied={};
   for(const [k,v] of Object.entries(values)){const field=form.elements.namedItem(k);field.value=String(Number(v.toFixed(6))).replace('.',',');field.classList.add('photo-filled');applied[k]=field.value;}
   form.elements.namedItem('unit').value=effectiveUnit;
   form.querySelector('[data-nutrition-heading]').textContent=valid?'Nährwerte je 100 '+effectiveUnit:'Foto-Vorschläge · Bezug noch bestätigen';
   if(valid&&Object.keys(values).length){form.elements.namedItem('sourceType').value='package';const source=form.elements.namedItem('sourceDetail');source.value=source.value.replace(/(?: · )?(?:Foto lokal gelesen|Nährwerttext eingefügt)[^·]*/g,'').trim();source.value=[source.value,origin+' am '+new Date().toLocaleDateString('de-DE')+'; Bezug '+amount+' '+unit.value+Object.entries(parsed.rows).flatMap(([k,row])=>row.filter(c=>c.qualified).map(c=>'; '+nutrients[k]+': '+c.raw+' (Grenzwert, nicht als exakte Zahl übernommen)')).join('')+Object.values(parsed.rows).flatMap(row=>row.filter(c=>c.repaired).map(c=>'; unsicher gelesen: '+c.raw)).join('')].filter(Boolean).join(' · ');}
   markFields(values);form.dispatchEvent(new form.ownerDocument.defaultView.Event('vault-form-change',{bubbles:true}));
   result.textContent=!valid?'Erkannte Zahlen stehen bereits in den markierten Feldern. Bezugsmenge oder Einheit wurden nicht erkannt: oben bestätigen, bevor du speicherst. Bis dahin sind es unverrechnete Vorschläge.':Object.keys(values).length?Object.keys(values).length+' Nährwerte stehen jetzt direkt in den markierten Feldern. Dort prüfen und bei Bedarf korrigieren; anschließend unten bestätigen und speichern. Nicht erkannte Felder bleiben unverändert.':'Text gelesen, aber keine eindeutigen Nährwerte erkannt. Bitte einen engeren, scharfen Ausschnitt wählen oder die Werte manuell eintragen.';
  };
  column.onchange=apply;unit.onchange=apply;basis.oninput=apply;
  review.querySelector('.photo-jump').onclick=()=>form.querySelector('[data-nutrition-heading]').scrollIntoView({behavior:'smooth',block:'start'});
  if(Object.keys(parsed.rows).length)apply();else{markFields();review.querySelector('.photo-basis-controls').hidden=true;review.querySelector('details').open=true;result.textContent=text.trim()?'Text wurde gelesen, aber keine Nährwertzeile sicher zugeordnet. Der gelesene Text ist unten geöffnet.':'Die Erkennung hat keinen Text geliefert. Es wurden keine Felder geändert.';}
  const discard=document.createElement('button');discard.type='button';discard.className='btn ghost';discard.textContent='Foto-Vorschläge zurücksetzen';review.append(discard);
  discard.onclick=()=>{for(const [k,v] of Object.entries(applied)){const field=form.elements.namedItem(k);if(field.value===v)field.value=snapshot[k];field.classList.remove('photo-filled');}form.elements.namedItem('unit').value=originalUnit;form.querySelector('[data-nutrition-heading]').textContent='Nährwerte je 100 '+originalUnit;form.elements.namedItem('confirmed').checked=false;form.elements.namedItem('sourceType').value=originalSource.type;form.elements.namedItem('sourceDetail').value=originalSource.detail;revoke();panel.replaceChildren();form.querySelectorAll('[data-photo-note]').forEach(n=>n.remove());form.querySelectorAll('.photo-uncertain').forEach(n=>n.classList.remove('photo-uncertain'));form.dispatchEvent(new form.ownerDocument.defaultView.Event('vault-form-change',{bubbles:true}));};
 }
 return cleanup;
}
