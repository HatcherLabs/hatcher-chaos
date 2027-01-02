import {share} from './lab.js'
import capture from '../examples/slot-33.json'

const $=id=>document.getElementById(id)
const experiments=[
  {id:'rpc-lag',name:'RPC lag',fault:'A node trails the chain tip. Its response omits the newest blocks.',
    action:'Check height',detail:'Require the target height and retry on a second node that has caught up.',problem:'missing'},
  {id:'stream-gap',name:'Stream gap',fault:'The subscription disconnects after block 102. Notifications stop until it reconnects.',
    action:'Backfill',detail:'Resume from the last saved height and read the missed blocks from history.',problem:'missing'},
  {id:'redelivery',name:'Redelivery',fault:'A stream resends a batch starting at block 103. Each repeated notification carries the same event ID.',
    action:'Deduplicate',detail:'Store each event ID with its first write. Ignore subsequent deliveries of the same event.',problem:'duplicate'},
  {id:'reorg',name:'Chain reorg',fault:'The tip changes branches. Each replaced block had already produced a provisional event.',
    action:'Wait for finality',detail:'Delay writes until the branch is final. In this model, every replacement block then emits one canonical event.',problem:'orphaned'}
]
export const chainIds=['slot-33',...experiments.map(x=>x.id)]
const timings={
  'continuous':['No restart','Two transfers, no restart','Both signatures appear in the block. Each timestamp matches the block time.'],
  'restart-open':['Before close','Restart after A and B, before slot close','Both balances survived, but neither signature appears in the block. Both transaction timestamps are null.'],
  'restart-mixed':['Between transfers','A and B → restart → C','The block lists only C. All three timestamps match, so checking timestamps alone would miss the two absent signatures.'],
  'restart-sealed':['After close','Restart after slot close','Both signatures survived. Closing the slot before restarting preserved the block history in this run.']
}

function choices(group,items,active){
  return '<div class="choices" role="group" aria-label="'+group+'">'+items.map(([id,text])=>
    '<button id="tab-'+id+'" aria-pressed="'+(id===active)+'">'+text+'</button>').join('')+'</div>'
}

export function traceSpec(data){
  if(data?.type==='simulation'&&chainIds.slice(1).includes(data.scenario)&&Number.isInteger(data.affected)&&data.affected>=0&&data.affected<=6)
    return [data.scenario,data.affected]
  if(data?.type==='recording'&&data.slot===capture.slot&&typeof data.timing==='string'&&Object.hasOwn(timings,data.timing))
    return ['slot-33',data.timing]
  throw Error('Unknown experiment')
}
export function openChain(sim,modal,icon,saveJson,id='slot-33',setting){
  let timing=typeof setting==='string'?setting:'restart-mixed',affected=typeof setting==='number'?setting:3,report
  modal('Blockchain infrastructure',
    choices('Experiment',[['slot-33','Slot 33'],...experiments.map(x=>[x.id,x.name])],id)+
    '<div id="experiment"></div><div class="chainActions"><span id="chainSource"></span>'+
    '<button id="shareTrace">Copy link</button><button id="saveTrace">'+icon('Download')+' Save data</button></div>')
  const dlg=$('modal')
  dlg.classList.add('chainLab')
  const place=$('experiment')
  function address(fragment){
    if(location.protocol==='https:'||location.protocol==='http:')
      history.replaceState(history.state,'',location.pathname+location.search+fragment)
  }
  function recorded(){
    place.innerHTML='<div class="traceKind">Recorded · Surfpool 1.12.0 · SQLite</div>'+
      '<p>Slot 33 in an offline simulator. Each recipient received 2,000,000 test lamports. Change the restart timing to compare four captures.</p>'+
      choices('Restart timing',Object.entries(timings).map(([k,v])=>[k,v[0]]),timing)+
      '<div id="trace" aria-live="polite"></div>'+
      '<details><summary>Inspect captured data</summary><p>Each list follows transfer order. Status, time and membership come from getSignatureStatuses, getTransaction and getBlock.</p><pre id="traceData"></pre></details>'
    const source=$('chainSource')
    source.innerHTML='<a target="_blank" rel="noopener noreferrer">Surfpool #1062 ↗</a>'
    source.firstChild.href=capture.source
    function render(){
      const run=capture.runs[timing]
      const [,title,detail]=timings[timing]
      const count=run.found_in_block.filter(Boolean).length
      report={type:'recording',environment:capture.environment,slot:capture.slot,source:capture.source,timing,run}
      $('traceData').textContent=JSON.stringify(run,null,2)
      const labels=['Transfer','Status','Block time','In block']
      const row=(items,cls)=>'<div class="traceRow '+cls+'">'+items.map(([text,bad],i)=>
        '<span class="'+(bad?'lost':'')+'">'+(cls==='railHead'?'':'<span class="chainSr">'+labels[i]+' </span>')+text+'</span>').join('')+'</div>'
      $('trace').innerHTML='<h3>'+title+'</h3><div class="rail">'+row(labels.map(x=>[x]),'railHead')+
        run.statuses.map(([,status],i)=>row([['ABC'[i]],[status],[run.times_match[i]?'Matches':'Null',run.times_null[i]],
          [run.found_in_block[i]?'Present':'Missing',!run.found_in_block[i]]],run.found_in_block[i]?'':'cut')).join('')+
        '</div><div class="traceResult"><strong class="'+(count===run.statuses.length?'':'warn')+'">'+count+' / '+run.statuses.length+
        ' in block</strong><p>'+detail+'</p></div>'
      for(const key of Object.keys(timings))$('tab-'+key).setAttribute('aria-pressed',String(key===timing))
    }
    for(const key of Object.keys(timings))$('tab-'+key).onclick=()=>{timing=key;render()}
    render()
  }
  function simulated(mode){
    const exp=experiments[mode]
    $('chainSource').textContent='Synthetic data · Blood / WASM'
    place.innerHTML='<div class="traceKind synthetic">Simulation · One event per canonical block</div>'+
      '<p>'+exp.fault+'</p><div class="row"><label for="depth">Affected blocks</label><output id="depthValue" for="depth"></output></div>'+
      '<input type="range" min="0" max="6" step="1" id="depth" value="'+affected+'">'+
      '<div id="trace" aria-live="polite"></div><p><b>'+exp.action+'.</b> '+exp.detail+'</p>'
    function render(){
      const baseline=sim.indexBlocks(mode,affected,false)
      const recovered=sim.indexBlocks(mode,affected,true)
      report={type:'simulation',scenario:id,affected,firstHeight:101,strategy:exp.action,baseline,recovered}
      $('depthValue').textContent=affected+' / 8'
      $('depth').style.setProperty('--progress',affected/6*100+'%')
      const lane=(name,state)=>'<div class="lane"><div class="row"><b>'+name+'</b><span>'+state.rows+' rows indexed</span></div>'+
        '<div class="blocks">'+state.byHeight.map((n,i)=>
          '<div class="'+(n===1?'':'lost')+'" aria-label="Block '+(101+i)+', '+n+' rows"><small>'+(101+i)+'</small><b>'+
          (n===1?'✓':n===0?'–':mode===3?'Fork':'×2')+'</b></div>').join('')+'</div></div>'
      $('trace').innerHTML=lane('Without safeguards',baseline)+lane(exp.action,recovered)+
        '<div class="traceResult"><strong>'+baseline.correct+' → '+recovered.correct+' / 8</strong><p>'+
        (baseline.correct===8?'All eight heights are correct in both runs.':(8-baseline.correct)+' '+exp.problem+
        (baseline.correct===7?' row':' rows')+' before recovery. Each height should contain exactly one canonical event.')+'</p></div>'
    }
    $('depth').oninput=e=>{affected=+e.target.value;render()}
    render()
  }
  function select(key){
    id=key
    for(const name of chainIds)$('tab-'+name).setAttribute('aria-pressed',String(id===name))
    if(id==='slot-33')recorded()
    else simulated(chainIds.indexOf(id)-1)
    address('#'+id)
  }
  for(const key of chainIds)$('tab-'+key).onclick=()=>select(key)
  $('shareTrace').onclick=e=>share(e.currentTarget,'trace-'+id+'~'+(report.timing??affected))
  $('saveTrace').onclick=()=>saveJson('hatcher-chaos-'+id+'-'+(report.timing??affected),report)
  dlg.addEventListener('close',()=>{
    dlg.classList.remove('chainLab')
    if(chainIds.includes(location.hash.slice(1)))address('')
  },{once:true})
  select(id)
}
