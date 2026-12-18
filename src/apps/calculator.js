export function calculate(a, operator, b){
  if(operator==='+') return a+b;
  if(operator==='−') return a-b;
  if(operator==='×') return a*b;
  if(operator==='÷') return b===0?NaN:a/b;
  return b;
}
export function mountCalculator(host){
  const root=document.createElement('section');root.className='demo-app calc-app';
  const display=document.createElement('output');display.className='calc-display';display.textContent='0';display.setAttribute('aria-live','polite');
  const grid=document.createElement('div');grid.className='calc-grid';let value='0',acc=null,operator=null,reset=false;
  function show(){display.textContent=value;}
  function result(){const n=calculate(acc,operator,Number(value));return Number.isFinite(n)?String(Number(n.toPrecision(12))):'Error';}
  for(const key of ['C','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','←','=']){
    const button=document.createElement('button');button.type='button';button.textContent=key;button.className='calc-key'+(['+','−','×','÷'].includes(key)?' operator':key==='='?' equals':'');
    button.addEventListener('click',()=>{
      if(key==='C'){value='0';acc=null;operator=null;reset=false;}
      else if(/^\d$/.test(key)||key==='.'){if(reset||value==='Error'){value='0';reset=false;}if(key==='.'&&!value.includes('.'))value+='.';else if(key!=='.'&&value.length<15)value=value==='0'?key:value+key;}
      else if(value==='Error'){return;}
      else if(key==='±'){value=String(-Number(value));}
      else if(key==='%'){value=String(Number(value)/100);}
      else if(key==='←'){value=value.length>1?value.slice(0,-1):'0';if(value==='-')value='0';}
      else if(['+','−','×','÷'].includes(key)){if(operator&&!reset)value=result();acc=Number(value);operator=key;reset=true;}
      else if(key==='='&&operator){value=result();acc=null;operator=null;reset=true;}
      show();
    });grid.append(button);
  }
  root.append(display,grid);host.append(root);return {};
}
