// Eigene Rückfragen statt confirm()/prompt(): gut lesbar, im Design der App, auch im Vollbild zuverlässig.
function open({message,confirmLabel='Ja',danger=false,input=null}){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='ask';
  const form=document.createElement('form');form.method='dialog';
  const text=document.createElement('p');text.textContent=message;form.append(text);
  let field=null;
  if(input!==null){field=document.createElement('input');field.className='input';field.value=input;field.maxLength=100;field.setAttribute('aria-label',message);form.append(field);}
  const actions=document.createElement('div');actions.className='actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='btn secondary';cancel.textContent='Abbrechen';
  const ok=document.createElement('button');ok.type='submit';ok.className='btn'+(danger?' danger':'');ok.textContent=confirmLabel;
  actions.append(cancel,ok);form.append(actions);d.append(form);document.body.append(d);
  let result=input===null?false:null;
  cancel.onclick=()=>d.close();
  form.onsubmit=e=>{e.preventDefault();e.stopPropagation();result=field?field.value.trim():true;d.close();};
  d.addEventListener('close',()=>{d.remove();resolve(result);},{once:true});
  d.showModal();(field||ok).focus();field?.select();
 });
}
export const ask=(message,confirmLabel,danger)=>open({message,confirmLabel,danger});
export const askText=(message,value='',confirmLabel='Speichern')=>open({message,confirmLabel,input:value});
