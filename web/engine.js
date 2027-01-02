// The only mutable simulation data lives in Blood's linear memory.
export const newEngine = bytes => {
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports
  wasm.__wasm_call_ctors?.()
  const size = wasm.chaos_words()
  const ptr = wasm.blood_alloc(size * 4,16)
  const points = wasm.blood_alloc(6000 * 4,16)
  const rings = wasm.blood_alloc(256 * 9 * 4,16)
  const racePtr = wasm.blood_alloc(7 * 4,16)
  const indexPtr = wasm.blood_alloc(10 * 4,16)
  let commandPtr=0,capacity=0
  if (!ptr || !points || !rings || !racePtr || !indexPtr) throw Error('Could not allocate swarm buffers')
  let s,xyz,tracks
  function refresh(){
    s=new Uint32Array(wasm.memory.buffer,ptr,size)
    xyz=new Float32Array(wasm.memory.buffer,points,6000)
    tracks=new Float32Array(wasm.memory.buffer,rings,256*9)
  }
  refresh()
  const checked = n => {if(!n)throw Error('Invalid simulation input')}
  return {
    get s(){return s},get xyz(){return xyz},get tracks(){return tracks},
    reset:(n,seed)=>checked(wasm.chaos_reset(ptr,size,n,seed)),
    config:(policy,dedupe,budget,guard)=>checked(wasm.chaos_policy(ptr,size,policy,+dedupe,budget,+guard)),
    inject:(id,ticks)=>checked(wasm.chaos_fault(ptr,size,id,ticks)),
      indexBlocks(mode,affected,guarded){
        if(![0,1,2,3].includes(mode)||!Number.isInteger(affected)||affected<0||affected>6||typeof guarded!=='boolean')
          throw Error('Invalid indexer input')
        checked(wasm.chaos_index(indexPtr,10,mode,affected,Number(guarded)))
        const words=new Uint32Array(wasm.memory.buffer,indexPtr,10)
        return {byHeight:Array.from(words.subarray(0,8)),rows:words[8],correct:words[9]}
      },
      race(mode,first,phase){
      if(![0,1,2].includes(mode)||![0,1].includes(first)||![0,1,2,3].includes(phase))throw Error('Invalid race input')
      checked(wasm.chaos_race(racePtr,7,mode,first,phase))
      const [completed,attempts,deliveries,a,b,keyA,keyB]=new Uint32Array(wasm.memory.buffer,racePtr,7)
      return {completed,attempts,deliveries,states:[a,b],keys:[keyA,keyB]}
    },
    challenge(id,fallback,compact,deadline){
      if(![0,1,2].includes(id)||![fallback,compact,deadline].every(x=>typeof x==='boolean'))throw Error('Invalid challenge')
      checked(wasm.chaos_challenge(indexPtr,10,id,+fallback,+compact,+deadline))
      const [done,cost,skipped,duplicates]=new Uint32Array(wasm.memory.buffer,indexPtr,4)
      return {done,cost,skipped,duplicates}
    },
    step:()=>wasm.chaos_step(ptr,size),
    replay(run,protectedMode){
      const length=run.commands.length*6
      if(!commandPtr || capacity<length){
        if(commandPtr)wasm.blood_free(commandPtr,capacity*4)
        capacity=Math.max(4096,length*2)
        commandPtr=wasm.blood_alloc(capacity*4,16)
        if(!commandPtr)throw Error('Replay buffer allocation failed')
        // A wasm allocation can replace the memory backing our typed views.
        if(!s.byteLength)refresh()
      }
      const data=new Uint32Array(wasm.memory.buffer,commandPtr,length)
      run.commands.forEach(({type,args,tick},i)=>{
        data.set([tick,Number(type==='fault'),args[0],args[1],args[2]??0,args[3]??0],6*i)
      })
      checked(wasm.chaos_replay(ptr,size,commandPtr,length,run.agents,run.seed,run.ticks,+protectedMode))
      return this.metrics()
    },
    position(t,yaw,pitch){
      wasm.chaos_orbit(points,6000,s[0],t,yaw,pitch)
      wasm.chaos_lanes(rings,2304,256,pitch)
    },
    get tokens(){return s[31]*1e9+s[11]},
    metrics(){return {
      agents:s[0],seconds:s[1]/4,seed:s[2],requests:s[6],retries:s[7],completed:s[8],failed:s[9],
      duplicates:s[10],tokens:this.tokens,costUSD:this.tokens/1e6,suppressed:s[12],loopsStopped:s[13],
      budgetHalt:!!s[14],perSecond:s[15],healthy:s[25],retrying:s[26],looping:s[27],failedAgents:s[28]
    }}
  }
}

export const replay=(sim,run,protectedMode)=>sim.replay(run,protectedMode)

// Rebuild the timeline from numeric commands only. Saved totals and user
// interface text never participate in a replay.
export function readRun(data){
  const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  const reject=()=>{throw Error('Invalid Hatcher Chaos recording')}
  if(data?.version!==1||!integer(data.agents,1,2000)||!integer(data.seed,0,4294967295)||
     !integer(data.ticks,0,4800)||!Array.isArray(data.commands)||data.commands.length>50000) reject()
  let last=0
  for(const event of data.commands){
    if(!event||!integer(event.tick,last,data.ticks)||!Array.isArray(event.args))reject()
    const [a,b,c,d]=event.args
    last=event.tick
    if(event.type==='config'){
      if(event.args.length!==4||!integer(a,0,2)||typeof b!=='boolean'||![0,10000000].includes(c)||typeof d!=='boolean')reject()
    }else if(event.type==='fault'){
      if(event.args.length!==2||!integer(a,0,4)||!integer(b,0,4800))reject()
    }else reject()
  }
  return {seed:data.seed,ticks:data.ticks,agents:data.agents,commands:data.commands}
}
