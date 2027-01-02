import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {newEngine,readRun} from '../web/engine.js'
const bin=readFileSync('web/engine.wasm')
const engine=()=>newEngine(bin)
test('challenge scores cap spending and remain independent of the swarm',()=>{
  const sim=engine()
  sim.reset(100,33)
  const before=sim.s.slice()
  for(let mode=0;mode<3;mode++){
    for(let i=0;i<8;i++){
      const score=sim.challenge(mode,!!(i&1),!!(i&2),!!(i&4))
      assert.ok(score.cost<=200&&score.done+score.skipped<=100)
      if(i===7)assert.ok(score.done===100&&score.duplicates===0)
    }
  }
  assert.throws(()=>sim.challenge(3,false,false,false))
  assert.deepEqual(sim.s,before)
})
test('block indexer recovers gaps, redeliveries and forks without touching the swarm',()=>{
  const sim=engine()
  sim.reset(200,33)
  sim.step()
  const snapshot=sim.s.slice()
  for(let mode=0;mode<4;mode++){
    for(let n=0;n<=6;n++){
      const start=mode===0||mode===3?8-n:2
      const expected=Array(8).fill(1).fill(mode<2?0:2,start,start+n)
      const before=sim.indexBlocks(mode,n,false)
      assert.deepEqual(before,{byHeight:expected,rows:mode<2?8-n:8+n,correct:8-n})
      assert.deepEqual(sim.indexBlocks(mode,n,true),{byHeight:Array(8).fill(1),rows:8,correct:8})
      assert.deepEqual(before.byHeight,expected)
    }
  }
  for(const args of [[-1,2,true],[4,2,true],[1,7,false],[0,2.1,true],[0,2,1]])
    assert.throws(()=>sim.indexBlocks(...args),/Invalid indexer/)
  assert.deepEqual(sim.s,snapshot)
})
test('WASM has no imports and matches the native reference fixture',()=>{
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(bin)),[])
  const sim=engine()
  const run={ticks:80,agents:1000,seed:42,commands:[{tick:0,type:'fault',args:[1,40]}]}
  const a=sim.replay(run,false), b=sim.replay(run,true)
  assert.equal(a.requests,6474)
  assert.equal(a.duplicates,1737)
  assert.equal(b.duplicates,0)
  assert.equal(b.suppressed,1737)
  assert.equal(b.tokens,1293894)
  assert.equal(a.costUSD,b.costUSD)
})
test('all faults and policies replay exactly at different swarm sizes',()=>{
  const sim=engine(),other=engine()
  for(const agents of [100,1000,2000])for(const policy of [0,1,2])for(let f=0;f<5;f++){
    const commands=[]
    sim.reset(agents,8)
    for(let i=0;i<100;i++){
      if(i===0||i===50){
        const args=[policy,i>0,0,i>0]
        sim.config(...args);commands.push({tick:i,type:'config',args})
      }
      if(i===5||i===25||i===48){
        const args=[i===25?(f+1)%5:f,i===48?0:40]
        sim.inject(...args);commands.push({tick:i,type:'fault',args})
      }
      sim.step()
      assert.equal(sim.s[25]+sim.s[26]+sim.s[27]+sim.s[28],agents)
      assert.ok(sim.s[7]<=sim.s[6])
    }
    const result=other.replay({seed:8,ticks:100,agents,commands},false)
    assert.deepEqual(sim.metrics(),result)
    assert.deepEqual(sim.s,other.s)
    if(!policy)assert.equal(result.retries,0)
  }
})
test('bounded long runs and cap',()=>{
  const sim=engine()
  sim.reset(2000,42)
  sim.inject(4,4800)
  sim.inject(2,4800)
  for(let i=0;i<4800;i++){if(!sim.step())break}
  assert.equal(sim.step(),0)
  assert.ok(sim.tokens>4000000000)
  assert.equal(sim.s[1],4800)
  let spent=0
  for(let i=0;i<2000;i++)spent+=sim.s[32+i*8+5]
  assert.equal(sim.tokens,spent)
  sim.reset(2000,42);sim.config(1,false,10000000,false);sim.inject(4,400)
  for(let i=0;i<100;i++)sim.step()
  assert.equal(sim.s[14],1)
  assert.ok(sim.s[11]<=10000000)
})
test('invalid inputs do not mutate a running simulation',()=>{
  const sim=engine()
  sim.reset(100,10)
  const data=sim.s.slice()
  assert.throws(()=>sim.inject(5,1))
  assert.throws(()=>sim.config(3,0,0,0))
  assert.throws(()=>sim.reset(2001,10))
  assert.deepEqual(data,sim.s)
})
test('large command recordings survive WASM memory growth',()=>{
  const sim=engine(),cmd={type:'fault',tick:0,args:[0,0]}
  const result=sim.replay({seed:8,agents:100,commands:Array(12000).fill(cmd),ticks:2},false)
  assert.equal(result.agents,100)
  assert.equal(result.seconds,.5)
})

test('two workers, one job, zero retries and independent swarm state',()=>{
  const sim=engine()
  sim.reset(50,42)
  sim.inject(1,12)
  sim.step()
  const before=sim.s.slice()
  for(const first of [0,1]){
    for(const mode of [0,1,2]){
      const received=sim.race(mode,first,0)
      assert.deepEqual(received.states,[1,1])
      assert.equal(received.keys[0]===received.keys[1],mode!==0)
      const pending=sim.race(mode,first,2)
      assert.equal(pending.attempts,mode===2?1:2)
      assert.equal(pending.deliveries,0)
      assert.equal(pending.completed,0)
      const final=sim.race(mode,first,3)
      assert.equal(final.completed,1)
      assert.equal(final.deliveries,mode===0?2:1)
      assert.equal(final.states[first],6)
      assert.equal(final.states[1-first],[7,5,3][mode])
      assert.deepEqual(sim.race(mode,first,0),received)
    }
  }
  for(const args of [[-1,0,0],[0,2,0],[0,0,4],[0.2,0,0],[2**32,0,0]]){
    assert.throws(()=>sim.race(...args),/Invalid race/)
  }
  assert.deepEqual(sim.s,before)
})

test('readRun preserves same-tick order and rejects backwards ticks',()=>{
  const sameTick={
    version:1,
    agents:100,
    seed:42,
    ticks:10,
    commands:[
      {tick:0,type:'config',args:[2,false,0,false]},
      {tick:0,type:'fault',args:[1,5]}
    ]
  }
  const parsed=readRun(sameTick)
  assert.deepEqual(parsed.commands,sameTick.commands)
  assert.deepEqual(parsed.commands.map(c=>c.type),['config','fault'])

  const backwards={
    version:1,
    agents:100,
    seed:42,
    ticks:10,
    commands:[
      {tick:2,type:'config',args:[2,false,0,false]},
      {tick:1,type:'fault',args:[1,5]}
    ]
  }
  assert.throws(()=>readRun(backwards),/Invalid Hatcher Chaos recording/)
})
