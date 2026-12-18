export function mountNotes(host){
  const root=document.createElement('section');root.className='demo-app';
  const title=document.createElement('h2');title.textContent='Notes';
  const input=document.createElement('textarea');input.placeholder='Write a note…';input.setAttribute('aria-label','Note');
  const save=document.createElement('button');save.textContent='Keep note';save.disabled=true;
  const status=document.createElement('p');status.className='demo-status';status.setAttribute('role','status');status.textContent='Local demo — nothing is sent to a server.';
  let saved='';
  input.addEventListener('input',()=>{save.disabled=input.value===saved;status.textContent=save.disabled?'No unsaved changes.':'Unsaved changes.'});
  save.addEventListener('click',()=>{saved=input.value;save.disabled=true;status.textContent='Kept in this window until it closes.'});
  root.append(title,input,save,status);host.append(root);
  return {canClose:()=>input.value===saved};
}
