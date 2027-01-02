import {share,chart,challenge} from './lab.js'
import {openChain,chainIds,traceSpec} from './chain.js'
import {openRace} from './race.js'
import { newEngine,replay,readRun } from './engine.js'
import { sky } from './sky.js'
import {BookOpen,GitCompareArrows,Download,SlidersHorizontal,ChevronDown,CircleHelp,Zap,Pause,Play,RotateCcw,Maximize,Minimize,Minus,Plus,Scan,SquareTerminal,Trash2,Cpu,Droplet,X,TimerOff,Gauge,Infinity as Loop,CloudOff,Flame,Activity,Repeat2,Copy,DollarSign,ShieldCheck,GitFork,Bot,Mail,Blocks} from 'lucide'
const icons={BookOpen,GitCompareArrows,Download,SlidersHorizontal,ChevronDown,CircleHelp,Zap,Pause,Play,RotateCcw,Maximize,Minimize,Minus,Plus,Scan,SquareTerminal,Trash2,Cpu,Droplet,X,TimerOff,Gauge,Loop,CloudOff,Flame,Activity,Repeat2,Copy,DollarSign,ShieldCheck,GitFork,Bot,Mail,Blocks}
const $=id=>document.getElementById(id)
const icon=name=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name].map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))
for(const el of document.querySelectorAll('nav button'))el.setAttribute('aria-label',el.textContent.trim())
const bytes=Uint8Array.from(atob(BLOOD_MODULE),c=>c.charCodeAt(0))
const sim=newEngine(bytes),other=newEngine(bytes),s=sim.s
const num=v=>v.toLocaleString('en-US')
const money=v=>'$'+v.toFixed(2)
const stamp=t=>[Math.floor(t/14400),Math.floor(t/240)%60,Math.floor(t/4)%60].map(n=>String(n).padStart(2,'0')).join(':')
const faults=[
 ['Rate limit','Gauge','#ffb567','70% of requests receive HTTP 429 before processing.'],
 ['Tool timeout','TimerOff','#fc858b','The tool completes the action but loses half its acknowledgements. Retrying can repeat the action.'],
 ['Infinite loop','Loop','#c495ff','Every fourth agent repeatedly calls the model until the fault ends or the loop breaker trips.'],
 ['API outage','CloudOff','#78afff','All calls are rejected before any tokens are consumed.'],
 ['Token spike','Flame','#ff935e','Accepted calls use eight times the usual number of tokens.']
]
const help=[
 ['Idempotency','The tool remembers each completed action for its task. A retry can still consume tokens, but the action only happens once.'],
 ['Loop breaker','After three consecutive loop iterations the current task fails. The agent can start a new task after its normal cooldown.']
]
const metricDefs=[
 ['Requests / sec','Activity','#61edcc',15],['Total retries','Repeat2','#ffc06e',7],['Duplicates','Copy','#fd819d',10],['Est. cost','DollarSign','#b29aff',11]
]
const states=[['Healthy','#65f3cd'],['Retrying','#ffc06e'],['Looping','#f388ff'],['Failed','#ff6587']]
let selected=1,playing=true,inspected=-1,history=[],events=[],commands=[],lastTime=0,carry=0,previousDraw=-1
const stage=document.querySelector('.stage')
const view=sky($('sky'),sim,inspect)
const metrics=document.querySelector('.metrics')
metrics.innerHTML=metricDefs.map(([name,ic,color],i)=>'<section class="metric" style="--tint:'+color+'"><div class="title">'+icon(ic)+name+'</div><strong></strong><svg class="spark" viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="a'+i+'" x2="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".28"/><stop offset="1" stop-color="'+color+'" stop-opacity="0"/></linearGradient></defs><path fill="url(#a'+i+')"/><path stroke="'+color+'" stroke-width="1.6" fill="none" vector-effect="non-scaling-stroke"/></svg></section>').join('')
const metricEls=[...metrics.children]
const legend=document.querySelector('.legend')
legend.innerHTML=states.map(([name,color])=>'<span><i style="color:'+color+'"></i>'+name+'<b></b></span>').join('')
$('faults').innerHTML=faults.map(([name,ic,color,description],i)=>'<button style="--tint:'+color+'" title="'+description+'" aria-pressed="'+(i===selected)+'">'+icon(ic)+name+'<span class="radio"></span></button>').join('')
Array.from($('faults').children).forEach((el,i)=>el.onclick=()=>{
  selected=i
  Array.from($('faults').children).forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)))
  controls()
})
const types={system:['System','#8eb7ff'],fault:['Fault','#ff8898'],guard:['Guard','#be9aff'],recovery:['Recovery','#5fe3bc'],retry:['Retry','#ffc071']}
function log(type,message){
  events.unshift({tick:s[1],type,message})
  if(events.length>300)events.pop()
  if($('log').scrollTop<5)renderLog()
}
function renderLog(){
  const f=$('filter').value
  $('log').innerHTML=events.filter(e=>f==='all'||e.type===f||(f==='fault'&&['retry','recovery'].includes(e.type))).map(e=>'<div class="entry"><time>'+stamp(e.tick)+'</time><span class="logtag" style="color:'+types[e.type][1]+'">'+types[e.type][0]+'</span><span>'+e.message+'</span></div>').join('')||'<div class="entry" style="display:block">No events to display.</div>'
}
$('log').onscroll=()=>{if($('log').scrollTop===0)renderLog()}
$('filter').onchange=renderLog
$('clear').onclick=()=>{events=[];renderLog()}
function inspect(id){
  inspected=id
  $('inspect').hidden=id<0
  if(id<0){view.unselect();return}
  const a=32+id*8
  $('inspect').innerHTML='<button class="plain" aria-label="Close agent">'+icon('X')+'</button><b>Agent '+String(id+1).padStart(4,'0')+'</b><br><span style="color:'+states[s[a]][1]+'">'+states[s[a]][0]+'</span><br>Calls · '+num(s[a+4])+'<br>Tokens · '+num(s[a+5])+'<br>Duplicates · '+num(s[a+7])
  $('inspect').firstChild.onclick=()=>inspect(-1)
}
function controls(){
  const end=s[1]>=4800
  const stop=!!s[14]||end
  if(stop)playing=false
  $('notice').hidden=!stop
  $('notice').textContent=end?'20-minute run complete. Export or reset to start again.':'Budget reached. Disable the cap to continue or reset.'
  $('live').textContent=playing?'Live':stop?'Stopped':'Paused'
  $('live').classList.toggle('idle',!playing)
  $('pause').innerHTML=icon(playing?'Pause':'Play')
  $('pause').disabled=stop
  $('pause').title=(playing?'Pause':'Resume')+' (space)'
  $('pause').setAttribute('aria-label',playing?'Pause':'Resume')
  $('inject').disabled=stop
  $('inject').lastChild.textContent=s[16+selected]?'Stop fault':'Inject fault'
  $('inject').style.background=s[16+selected]?'#ff929f':''
}
function render(){
  $('clock').textContent=stamp(s[1])
  for(let i=0;i<4;i++){
    legend.children[i].lastChild.textContent=num(s[25+i])
    const el=metricEls[i],value=i===3?sim.tokens:s[metricDefs[i][3]]
    el.querySelector('strong').textContent=i===3?money(value/1e6):num(value)
    const series=i===0?history.map(row=>row[0]):history.slice(1).map((row,j)=>row[i]-history[j][i])
    el.title=i===0?'Rolling requests per second':'Cumulative count. Chart shows increments every 250 ms.'
    const lo=Math.min(...series),hi=Math.max(...series)
    const d=series.map((y,j)=>(j?'L':'M')+(200*j/(series.length-1)).toFixed(1)+' '+(29-25*(y-lo)/Math.max(1,hi-lo)).toFixed(1)).join('')
    const lines=el.querySelectorAll('.spark path')
    lines[0].setAttribute('d',d+'L200 34H0Z');lines[1].setAttribute('d',d)
  }
  const active=faults.map(([label],i)=>s[16+i]?'<button data-index="'+i+'" title="Stop fault"><i></i>'+label+' · '+Math.ceil(s[16+i]/4)+'s '+icon('X')+'</button>':'').join('')
  if(active!==$('active').dataset.last){
    $('active').dataset.last=active
    $('active').innerHTML=active
  }
  if(inspected>=0)inspect(inspected)
}
$('active').onclick=e=>{const el=e.target.closest('button');if(el)fault(+el.dataset.index)}
function record(type,args){commands.push({tick:s[1],type,args})}
function policy(){
  const args=[+$('policy').value,$('dedupe').checked,$('cap').checked?10000000:0,$('breaker').checked]
  sim.config(...args);record('config',args)
}
for(const [id,title] of [['dedupe','Idempotency'],['breaker','Loop breaker'],['cap','Budget cap'],['policy','Retry policy']]){
  $(id).onchange=()=>{
    policy()
    log('guard',title+' '+(id==='policy'?'set to '+$(id).selectedOptions[0].text:$(id).checked?'enabled':'disabled')+'.')
    controls()
  }
}
function fault(i){
  if(s[14]||s[1]>=4800)return
  const duration=s[16+i]?0:+$('duration').value
  sim.inject(i,duration*4);record('fault',[i,duration*4])
  log(duration?'fault':'recovery',faults[i][0]+(duration?' injected for '+duration+'s. '+faults[i][3]:' stopped manually.'))
  controls();render()
}
$('inject').onclick=()=>fault(selected)
function sample(){
  history.push(metricDefs.map(m=>m[3]===11?sim.tokens:s[m[3]]))
  if(history.length>48)history.shift()
}
function step(){
  const ending=faults.filter((_,i)=>s[16+i]===1)
  const prev=[s[7],s[10],s[12],s[13],s[9]]
  if(!sim.step()){controls();return}
  sample()
  for(const [name] of ending) log('recovery',name+' ended. Outstanding tasks follow the retry policy.')
  if(!prev[0]&&s[7])log('retry','First retry sent with '+$('policy').selectedOptions[0].text.toLowerCase()+'.')
  if(!prev[1]&&s[10])log('fault','Duplicate action on agent '+s[30]+'. Enable idempotency to suppress repeats.')
  if(!prev[2]&&s[12])log('guard','Idempotency suppressed a repeated action.')
  if(!prev[3]&&s[13])log('guard','Loop breaker interrupted a task after three iterations.')
  if(!prev[4]&&s[9])log('fault','First task failed. The agent will start a new task after cooldown.')
  if(s[1]%40===0)log('system',num(s[8])+' tasks completed · '+num(sim.tokens)+' tokens · '+num(s[9])+' failed tasks.')
  if(s[14])log('guard','Execution halted before the next request exceeded the budget.')
  if(ending.length||s[14]||s[1]>=4800)controls()
}
function previewCount(){
  $('count').textContent=num(+$('agents').value)
  $('agents').style.setProperty('--progress',((+$('agents').value-100)/19)+'%')
}
function reset(){
  sim.reset(+$('agents').value,42)
  commands=[];events=[];history=Array.from({length:48},()=>[0,0,0,0])
  carry=0;playing=true;inspect(-1);previewCount();policy()
  $('filter').value='all';$('log').scrollTop=0
  log('system','Blood engine initialized · seed 42 · local simulation.')
  log('system',num(s[0])+' agents ready. Policy set to '+$('policy').selectedOptions[0].text.toLowerCase()+'.')
  log('recovery','Swarm online. Select a fault to test recovery.')
  controls();render()
}
$('agents').oninput=previewCount
$('agents').onchange=reset
$('agents').title='Changing the agent count starts a new run.'
$('pause').onclick=()=>{playing=!playing;controls()}
$('reset').onclick=reset
$('full').onclick=()=>{
  const big=stage.classList.toggle('expanded')
  $('full').innerHTML=icon(big?'Minimize':'Maximize')
  $('full').title=big?'Exit expanded view':'Expand swarm'
  $('full').setAttribute('aria-label',$('full').title)
  document.body.style.overflow=big?'hidden':''
}
for(const [id,v] of [['minus',-.18],['center',0],['plus',.18]])$(id).onclick=()=>view.zoom(v)
document.onkeydown=e=>{
  if($('modal').open)return
  if(e.key==='Escape'){
    if(inspected>=0)inspect(-1)
    else if(stage.classList.contains('expanded'))$('full').click()
  }
  if(e.code==='Space'&&!e.target.matches('button,select,input')){e.preventDefault();$('pause').click()}
}
function modal(title,content){
  $('modal').classList.remove('racing','chainLab')
  $('modalTitle').textContent=title
  $('body').innerHTML=content
  $('modal').showModal()
}
$('race').onclick=()=>openRace(sim,modal,icon)
$('chain').onclick=()=>openChain(sim,modal,icon,saveJson)
$('challenge').onclick=()=>challenge(sim,modal)
function linkedDemo(){
  const id=location.hash.slice(1)
  if(!$('modal').open&&id.length<=8000){
    try{
      if(id==='challenge'||id.startsWith('challenge-'))return challenge(sim,modal,id.split('-')[1])
      if(id.startsWith('run-'))return comparison(readRun(JSON.parse(atob(id.slice(4)))))
      if(id.startsWith('trace-')){
        const [scenario,value]=id.slice(6).split('~')
        const input=scenario==='slot-33'?{type:'recording',slot:33,timing:value}:{type:'simulation',scenario,affected:Number(value)}
        return openChain(sim,modal,icon,saveJson,...traceSpec(input))
      }
    }catch{modal('Cannot open this run','<p>Check the link or replay a saved JSON file.</p>');return}
  }
  if(chainIds.includes(id)){
    if(!$('modal').open)openChain(sim,modal,icon,saveJson,id)
    else if($('modal').classList.contains('chainLab'))document.getElementById('tab-'+id).click()
  }
  if(location.hash==='#job-race'&&!$('modal').open)$('race').click()
}
window.addEventListener('hashchange',linkedDemo)
$('close').onclick=()=>$('modal').close()
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()}
document.querySelectorAll('[data-help]').forEach(el=>el.onclick=e=>{e.preventDefault();const [name,text]=help[+el.dataset.help];modal(name,'<p>'+text+'</p>')})
$('guide').onclick=()=>modal('Simulation guide',
 '<p>Each point is an agent running synthetic tasks. Drag to rotate, click a point to inspect it, or press Space to pause. Changing the swarm size resets the run.</p>'+
 '<h3>Blockchain</h3><p>Inspect four recorded Surfpool runs in Slot 33. Switch to a simulated fault to compare two indexers across eight blocks. Each experiment has its own JSON download and leaves the swarm unchanged.</p>'+
 '<h3>Two agents, one job</h3><p>Open Job race to follow one email through two workers with retries off. The swarm pauses during this separate experiment. It does not change your exported run.</p>'+
 '<h3>Try a lost confirmation</h3><p>Inject a tool timeout, wait ten seconds, then choose Compare. A second run uses the same seed and faults with all safeguards enabled. You can combine faults or stop one by clicking its countdown.</p>'+
 '<h3>Model assumptions</h3><p>One tick lasts 250 ms. Each accepted call consumes 100–300 tokens at a flat $1 per million. These figures are illustrative. No model or tool is contacted. Failed agents return after a cooldown.</p>'+
 '<p>Immediate retries wait one tick. Backoff waits 1, 2 and 4 seconds plus up to 750 ms of jitter. Both modes allow three retries per task. The optional $10 cap halts the run before overspending. Runs last up to 20 simulated minutes.</p>'+
 [...faults.map(f=>[f[0],f[3]]),...help].map(([n,d])=>'<h3>'+n+'</h3><p>'+d+'</p>').join('')+
 '<h3>Local data</h3><p>Export saves a JSON report with your commands, metrics and the most recent 300 log entries. Reset discards the current run. The simulation pauses while a dialog is open or the tab is hidden.</p>')
function run(){return {version:1,agents:s[0],seed:s[2],ticks:s[1],commands}}
function comparison(saved){
  const source=saved||run()
  const m=saved?replay(other,source,false):sim.metrics(),b=replay(other,source,true)
  const rows=[['Seconds','seconds'],['Requests','requests'],['Retries','retries'],['Duplicates','duplicates'],['Suppressed','suppressed'],['Completed tasks','completed'],['Failed tasks','failed'],['Loops stopped','loopsStopped'],['Est. cost','costUSD']]
  const fmt=(v,k)=>k==='costUSD'?money(v):num(v)
  modal(saved?'Replayed report':'Compare runs','<p>'+num(source.agents)+' agents · seed '+source.seed+'. Same fault schedule. Protected mode uses exponential backoff, idempotency and a loop breaker. Budget settings are preserved.</p><table><tr><th>Metric</th><th>'+(saved?'Saved run':'This run')+'</th><th>Protected</th></tr>'+
    rows.map(([n,k])=>'<tr><td>'+n+'</td><td>'+fmt(m[k],k)+'</td><td>'+fmt(b[k],k)+'</td></tr>').join('')+'</table>'+
    '<p>'+(m.duplicates>b.duplicates?num(m.duplicates-b.duplicates)+' fewer duplicate actions with safeguards.':'Try a tool timeout with idempotency off to see the effect of a lost acknowledgement.')+'</p>'+
    (b.budgetHalt?'<p>Protected mode reached the budget cap.</p>':'')+
    '<div style="margin-top:16px"><div class="labActions"><button id="chart">Save PNG</button><button id="shareRun">Copy replay link</button></div><input type="file" id="file" hidden accept=".json"><button id="load">Replay saved JSON</button> <button id="current" '+(saved?'':'hidden')+'>Current run</button><p id="fileError" role="alert"></p></div>')
  $('chart').onclick=()=>chart('Swarm / '+num(source.agents)+' agents · seed '+source.seed,['Original','Protected'],
    rows.filter(([,k])=>['requests','retries','duplicates','completed','costUSD'].includes(k)).map(([label,k])=>[label,m[k],b[k]]))
  $('shareRun').onclick=e=>{
    const commands=source.commands.map(({type,tick,args})=>({type,tick,args}))
    share(e.currentTarget,'run-'+btoa(JSON.stringify({...source,version:1,commands})))
  }
  $('current').onclick=()=>comparison()
  $('load').onclick=()=>$('file').click()
  $('file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try {
      if(file.size>5000000)throw Error('Too large')
      const data=JSON.parse(await file.text())
      if(!e.target.isConnected||!$('modal').open)return
      if(data?.type==='recording'||data?.type==='simulation')openChain(sim,modal,icon,saveJson,...traceSpec(data))
      else comparison(readRun(data))
    }catch{
      if(e.target.isConnected)$('fileError').textContent='Choose a Hatcher Chaos v1 JSON export or blockchain trace under 5 MB.'
    }
  }
}
$('compare').onclick=()=>comparison()
$('export').onclick=()=>{
  const report={...run(),metrics:sim.metrics(),protected:replay(other,run(),true),events}
  saveJson('hatcher-chaos-'+Date.now(),report)
}
function saveJson(name,report){
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=name+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function frame(now){
  const elapsed=Math.min(250,now-(lastTime||now));lastTime=now
  if(!document.hidden&&!$('modal').open){
    if(playing){
      carry+=elapsed*Number($('speed').value)
      let changed=false
      while(carry>=250&&playing){step();carry-=250;changed=true}
      if(changed)render()
    }
    if(now-previousDraw>30){
      view.draw((s[1]+Math.min(1,carry/250))/4)
      previousDraw=now
    }
  }
  requestAnimationFrame(frame)
}
reset()
linkedDemo()
view.draw(0)
requestAnimationFrame(frame)
