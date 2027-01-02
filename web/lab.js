const $=id=>document.getElementById(id)
export function share(button,fragment){
  const link='https://hatcher.host/opensource/chaos#'+fragment
  if(link.length>8000){button.textContent='Use JSON for long runs';return}
  navigator.clipboard?.writeText(link).then(()=>{button.textContent='Link copied'}).catch(()=>prompt('Copy this link',link))
  if(!navigator.clipboard)prompt('Copy this link',link)
}
export function chart(title,labels,rows){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=1200;canvas.height=700
  ctx.fillStyle='#0b1021';ctx.fillRect(0,0,1200,700)
  const text=(s,x,y,size,color='#f2f6ff')=>{
    ctx.fillStyle=color;ctx.font='600 '+size+'px Space, sans-serif';ctx.fillText(s,x,y)
  }
  ctx.drawImage(document.querySelector('.brand img'),52,42,62,62)
  text('HATCHER CHAOS     /     SIMULATION',132,84,25,'#a8b7e5')
  text(title,58,161,39)
  for(const [i,t] of labels.entries())text(t,560+i*300,219,24,i?'#6af1ce':'#ffb567')
  rows.forEach(([label,a,b],i)=>{
    const y=274+i*65
    text(label,60,y,26)
    for(const [j,value] of [a,b].entries()){
      const x=560+j*300
      text(Number(value.toFixed(3)).toLocaleString('en-US'),x,y,29)
      ctx.fillStyle=j?'#6af1ce':'#ffb567'
      ctx.fillRect(x,y+12,235*value/Math.max(a,b,0.001),5)
    }
  })
  text('hatcher.host/opensource/chaos     ·     Blood + WebAssembly',60,658,21,'#a8b7e5')
  const a=document.createElement('a');a.download='hatcher-chaos.png';a.href=canvas.toDataURL();a.click()
}
export function challenge(sim,modal,code='0000'){
  if(!/^[012][01]{3}$/.test(code))return
  const scenarios=['Provider outage','Budget squeeze','Delayed replies']
  const explanations=['One in four requests hits an offline provider. Failover costs two extra credits.',
    'Each prompt now costs four credits. Once the budget runs out, pending jobs are skipped.',
    'Every third request replies too late. A retry bills and delivers twice unless you extend the deadline.']
  let [incident,...choices]=[...code].map(Number)
  const policy=['Fallback provider','Compact prompts','Longer deadline']
  modal('Chaos Challenge','<p>Complete 100 jobs with 200 credits and no duplicates. Try to use as few safeguards as possible.</p>'+
    '<div class="labActions">'+scenarios.map((s,i)=>'<button id="incident'+i+'">'+s+'</button>').join('')+'</div>'+
    '<p id="scenario"></p><div class="labActions">'+policy.map((s,i)=>'<button id="policy'+i+'">'+s+'</button>').join('')+'</div>'+
    '<p>Standard calls cost two credits. Compact prompts cost one. Failed calls still consume credits.</p>'+
    '<div id="score" role="status"></div><div class="labActions"><button id="linkScore">Copy challenge link</button><button id="pngScore">Save PNG</button></div>')
  function render(){
    const stats=sim.challenge(incident,...choices.map(Boolean)),base=sim.challenge(incident,false,false,false)
    const win=stats.done===100&&!stats.duplicates
    $('scenario').textContent=explanations[incident]
    scenarios.forEach((s,i)=>$('incident'+i).setAttribute('aria-pressed',String(incident===i)))
    choices.forEach((s,i)=>$('policy'+i).setAttribute('aria-pressed',String(!!s)))
    $('score').innerHTML='<b>'+(win?'Solved':'Try another policy')+' · '+stats.done+'/100 jobs</b><progress max="100" value="'+stats.done+'"></progress>'+
      stats.cost+' / 200 credits · '+stats.skipped+' skipped · '+stats.duplicates+' duplicates · '+choices.reduce((a,b)=>a+b,0)+' safeguards'
    $('linkScore').textContent='Copy challenge link'
    $('linkScore').onclick=e=>share(e.currentTarget,'challenge-'+incident+choices.join(''))
    $('pngScore').onclick=()=>chart('Challenge / '+scenarios[incident],['No safeguards','Your policy'],
      [['Jobs completed',base.done,stats.done],['Credits spent',base.cost,stats.cost],['Skipped',base.skipped,stats.skipped],['Duplicate deliveries',base.duplicates,stats.duplicates]])
  }
  choices.forEach((s,i)=>$('policy'+i).onclick=()=>{choices[i]=1-choices[i];render()})
  scenarios.forEach((s,i)=>$('incident'+i).onclick=()=>{incident=i;render()})
  render()
}
