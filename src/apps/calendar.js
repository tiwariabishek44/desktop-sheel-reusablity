export function mountCalendar(host){
  const root=document.createElement('section');root.className='demo-app';
  const title=document.createElement('h2');const controls=document.createElement('div');const grid=document.createElement('div');grid.className='demo-calendar-grid';
  let month=new Date();month=new Date(month.getFullYear(),month.getMonth(),1);
  function render(){title.textContent=new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}).format(month);grid.replaceChildren();const now=new Date();
    ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(day=>{const e=document.createElement('span');e.textContent=day;grid.append(e)});
    for(let i=0;i<month.getDay();i++)grid.append(document.createElement('span'));
    const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    for(let day=1;day<=count;day++){const e=document.createElement('span');e.textContent=String(day);if(now.getFullYear()===month.getFullYear()&&now.getMonth()===month.getMonth()&&now.getDate()===day)e.className='today';grid.append(e)}
  }
  for(const [label,delta] of [['Previous month',-1],['Next month',1]]){const button=document.createElement('button');button.textContent=label;button.addEventListener('click',()=>{month=new Date(month.getFullYear(),month.getMonth()+delta,1);render()});controls.append(button)}
  root.append(title,controls,grid);host.append(root);render();return {};
}
