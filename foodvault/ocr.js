// Texterkennung komplett auf dem Gerät (Tesseract, Deutsch). Fotos verlassen das Gerät nie.
import {parseNutrition} from './ocr-parser.js';
import {parseNutritionLayout} from './ocr-layout.js';
const base=new URL('./ocr/',import.meta.url).href;
let library;
function load(){return library??=new Promise((res,rej)=>{if(window.Tesseract)return res(window.Tesseract);const s=document.createElement('script');s.src=base+'tesseract.min.js';s.onload=()=>res(window.Tesseract);s.onerror=()=>{library=null;s.remove();rej(Error('Die Texterkennung ist noch nicht geladen. Bitte einmal mit Internet öffnen.'));};document.head.append(s);});}
/** Graustufen und Kontrastspreizung: hilft bei Schatten und farbigen Verpackungen. */
export function prepare(source,{invert:flip=false,zoom=1}={}){
 const scale=Math.min(3,Math.max(1,1500/Math.max(source.width,source.height)))*zoom,c=document.createElement('canvas');c.width=Math.round(source.width*scale);c.height=Math.round(source.height*scale);
 const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(source,0,0,c.width,c.height);
 const image=x.getImageData(0,0,c.width,c.height),d=image.data,hist=new Uint32Array(256);
 for(let i=0;i<d.length;i+=4){const g=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;d[i]=g;hist[g]++;}
 const total=d.length/4;let lo=0,hi=255,sum=0;while(lo<255&&(sum+=hist[lo])<total*.02)lo++;sum=0;while(hi>0&&(sum+=hist[hi])<total*.02)hi--;
 const range=Math.max(1,hi-lo),mean=hist.reduce((s,n,v)=>s+n*v,0)/total,invert=(mean<(lo+hi)/2-range*.12)!==flip;
 for(let i=0;i<d.length;i+=4){let g=Math.max(0,Math.min(255,(d[i]-lo)*255/range));if(invert)g=255-g;d[i]=d[i+1]=d[i+2]=g;d[i+3]=255;}
 x.putImageData(image,0,0);return c;
}
/** Setzt Wörter zu Tabellenzellen zusammen: großer Abstand trennt Bezeichnung und Wert. */
export function cells(lines){return lines.flatMap(line=>{const words=line.words.filter(w=>w.text.trim()),h=line.bbox.y1-line.bbox.y0,out=[];for(const w of words){const last=out.at(-1);if(last&&w.bbox.x0-last.x1<h*.9)Object.assign(last,{text:last.text+' '+w.text,x1:w.bbox.x1,y0:Math.min(last.y0,w.bbox.y0),y1:Math.max(last.y1,w.bbox.y1),c:Math.min(last.c,w.confidence)});else out.push({text:w.text,x0:w.bbox.x0,x1:w.bbox.x1,y0:w.bbox.y0,y1:w.bbox.y1,c:w.confidence});}return out.map(o=>({text:o.text,confidence:o.c/100,box:{x:o.x0,y:o.y0,width:o.x1-o.x0,height:o.y1-o.y0}}));});}
export function interpret(text,lines){
 const byText=parseNutrition(text),byLayout=parseNutritionLayout(cells(lines)),score=p=>Object.values(p.rows).filter(r=>r.some(c=>c.value!==null||c.qualified)).length;
 return score(byLayout)>score(byText)?byLayout:byText;
}
const found=row=>row?.some(c=>c.value!==null||c.qualified);
const rowsFound=p=>Object.values(p.rows).filter(found).length;
/** Ergänzt nur Lücken. Widersprechen sich zwei Durchgänge bei einem Wert, bleibt er stehen und wird als unsicher markiert. */
export function fillGaps(first,second){
 if(first.columns!==second.columns)return first;const rows={...first.rows};
 for(const [k,row] of Object.entries(second.rows)){if(!found(row))continue;if(!found(rows[k]))rows[k]=row.map(c=>({...c,repaired:true}));else rows[k]=rows[k].map((c,i)=>c.value!==null&&row[i]?.value!=null&&row[i].value!==c.value?{...c,repaired:true}:c);}
 return {...first,rows,basis:first.basis||second.basis};
}
export function recognize(canvas,{onProgress,onResult,onError}){
 if(window.FOODVAULT_DEMO){queueMicrotask(()=>onError(Error('In dieser Vorschau ist die Texterkennung nicht enthalten.')));return {terminate(){}};}
 let worker=null,stopped=false;
 (async()=>{
  onProgress('Texterkennung wird geladen …');const {createWorker,OEM,PSM}=await load();
  worker=await createWorker('deu',OEM.LSTM_ONLY,{workerPath:base+'worker.min.js',corePath:base.replace(/\/$/,''),langPath:base.replace(/\/$/,''),workerBlobURL:false,gzip:true});
  if(stopped)return worker.terminate();
  onProgress('Nährwerte werden gelesen …');await worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_BLOCK,preserve_interword_spaces:'1'});
  const pass=async options=>{const {data}=await worker.recognize(prepare(canvas,options),{},{text:true,blocks:true}),lines=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines));return {text:data.text,confidence:data.confidence,parsed:interpret(data.text,lines)};};
  let best=await pass({});
  // Zu wenig erkannt: helle Schrift auf dunklem Grund versuchen. Einzelne Lücken: zweiter Blick in anderer Größe.
  if(rowsFound(best.parsed)<3){onProgress('Zweiter Versuch mit umgekehrtem Kontrast …');const other=await pass({invert:true});if(rowsFound(other.parsed)>rowsFound(best.parsed))best=other;}
  if(!stopped&&rowsFound(best.parsed)>=3&&rowsFound(best.parsed)<8){onProgress('Fehlende Werte werden erneut gelesen …');for(const zoom of [1.4,.75])if(rowsFound(best.parsed)<8)best={...best,parsed:fillGaps(best.parsed,(await pass({zoom})).parsed)};}
  if(!stopped)onResult(best);
 })().catch(e=>{if(!stopped)onError(e instanceof Error?e:Error(String(e||'Texterkennung nicht verfügbar.')));});
 return {terminate(){stopped=true;worker?.terminate();}};
}
