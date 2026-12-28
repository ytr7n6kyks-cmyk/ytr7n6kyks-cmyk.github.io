// Transient, entirely local selection. Neither pixels nor the original file are persisted.
export function selectPhotoRegion(panel,img){
 const root=document.createElement('div');root.className='photo-crop';
 root.innerHTML=`<p class="notice">Ziehe mit dem Finger einen Rahmen um die Nährwerttabelle – einschließlich „pro 100 g/ml“. Schiefe Schrift kannst du vorher drehen.</p><div class="crop-stage"><canvas aria-label="Ausschnitt der Nährwerttabelle markieren"></canvas><div class="crop-box"></div></div><label class="field">Drehen: <output>0°</output><input type="range" min="-20" max="20" step="1" value="0" aria-label="Bild drehen"></label><div class="actions"><button type="button" class="btn crop-read">Tabelle lesen</button><button type="button" class="btn secondary crop-reset">Ganzes Bild</button></div>`;
 panel.prepend(root);const source=root.querySelector('canvas'),box=root.querySelector('.crop-box'),slider=root.querySelector('input');
 let rect={x:0,y:0,w:1,h:1},start=null,resolve,done=false;const promise=new Promise(r=>resolve=r);
 const display=()=>{Object.assign(box.style,{left:rect.x*100+'%',top:rect.y*100+'%',width:rect.w*100+'%',height:rect.h*100+'%'});};
 const draw=()=>{const scale=Math.min(1,2600/Math.max(img.naturalWidth,img.naturalHeight)),w=img.naturalWidth*scale,h=img.naturalHeight*scale,a=Number(slider.value)*Math.PI/180;
  source.width=Math.ceil(Math.abs(w*Math.cos(a))+Math.abs(h*Math.sin(a)));source.height=Math.ceil(Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a)));
  const ctx=source.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,source.width,source.height);ctx.translate(source.width/2,source.height/2);ctx.rotate(a);ctx.drawImage(img,-w/2,-h/2,w,h);rect={x:0,y:0,w:1,h:1};display();root.querySelector('output').textContent=slider.value+'°';};
 const point=e=>{const b=source.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};};
 source.onpointerdown=e=>{e.preventDefault();start=point(e);source.setPointerCapture?.(e.pointerId);};
 source.onpointermove=e=>{if(!start)return;const p=point(e);rect={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(start.x-p.x),h:Math.abs(start.y-p.y)};display();};
 source.onpointerup=()=>{start=null;if(rect.w<.03||rect.h<.03){rect={x:0,y:0,w:1,h:1};display();}};source.onpointercancel=source.onpointerup;
 slider.oninput=draw;root.querySelector('.crop-reset').onclick=()=>{rect={x:0,y:0,w:1,h:1};display();};
 const dispose=()=>{source.width=1;source.height=1;root.remove();};
 root.querySelector('.crop-read').onclick=()=>{if(done)return;done=true;const crop=document.createElement('canvas'),w=source.width*rect.w,h=source.height*rect.h,scale=Math.min(2,2200/Math.max(w,h));crop.width=Math.max(1,Math.round(w*scale));crop.height=Math.max(1,Math.round(h*scale));crop.getContext('2d').drawImage(source,source.width*rect.x,source.height*rect.y,w,h,0,0,crop.width,crop.height);dispose();resolve(crop);};
 draw();return {promise,cancel(){if(done)return;done=true;dispose();resolve(null);}};
}
