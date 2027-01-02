# Hatcher Chaos

What happens if a tool sends an email and the acknowledgement never arrives? Simulate up to 2,000 agents, drop replies and compare retries with and without idempotency.

**[Run the live demo](https://hatcher.host/opensource/chaos)** · [Download the offline HTML](https://github.com/HatcherLabs/hatcher-chaos/releases/latest/download/Hatcher-Chaos.html) · [Contribute](CONTRIBUTING.md) · [MIT](LICENSE)

[![A tool timeout triggers duplicate actions across a swarm of 1,000 agents. Replaying with idempotency prevents those repeats.](docs/chaos.gif)](https://hatcher.host/opensource/chaos)

The browser and native CLI share a deterministic [Blood](https://github.com/anomalyco/blood) engine. The standalone HTML includes WebAssembly, scripts, fonts and artwork. Open it directly in a modern browser. No server, model account or API key is required.

## [Chaos Challenge](https://hatcher.host/opensource/chaos#challenge)

Complete 100 jobs with 200 simulated credits and no duplicates. Try three separate incidents with failover, compact prompts and longer deadlines. The Blood engine scores each policy. Save a PNG or copy a link with your choices. Compare also exports a PNG and a replay link for short swarm timelines. Links use the public demo URL and carry numeric simulation settings in the fragment. No private log text is included.

## Try it in 20 seconds

1. Keep 1,000 agents, exponential backoff and idempotency off.
2. Select **Tool timeout** for 10 seconds and click **Inject fault**. Orange points mark agents waiting to retry. Click a point for its individual counters.
3. Click **Compare** to recompute the same timeline with exponential backoff, idempotency and loop protection. The budget policy stays the same.
4. Save the JSON with **Export run**. Use **Compare → Replay saved JSON** to recompute another run without replacing the live simulation. Try the [CLI reference recording](examples/lost-replies.json).

Drag the swarm to rotate it. Space pauses playback outside form controls. Stop an active fault using its countdown. Durations use simulation time, including at 5× speed. Changing the population resets the run. Closing the page discards unsaved work.

## [Blockchain infrastructure](https://hatcher.host/opensource/chaos#slot-33)

Open **Blockchain** to pause the swarm. **Slot 33** displays [four offline captures](examples/slot-33.json) from [Surfpool 1.12.0 with SQLite](https://github.com/solana-foundation/surfpool/issues/1062#issuecomment-8282631376). Choose **Between transfers**. All three signatures finalized and the timestamps matched, but the block listed only the last transfer. Compare **After close**, where the restart preserved both signatures. These results describe the local simulator only.

The other tabs run synthetic Blood models. Each height from 101 to 108 has one canonical event. Move **Affected blocks** from zero to six and compare the rows written by each strategy. The score counts heights containing exactly the expected event.

| Experiment | Fault | Recovery assumption |
|---|---|---|
| [RPC lag](https://hatcher.host/opensource/chaos#rpc-lag) | Node lacks the latest blocks | A second node has reached the requested height |
| [Stream gap](https://hatcher.host/opensource/chaos#stream-gap) | A subscription disconnects after block 102 | History is available from the saved checkpoint |
| [Redelivery](https://hatcher.host/opensource/chaos#redelivery) | Notifications repeat from block 103 | Writes remember stable event IDs |
| [Chain reorg](https://hatcher.host/opensource/chaos#reorg) | Another branch replaces provisional blocks | Writes wait for the final branch |

These simplified models assume successful recovery and omit latency and storage costs. **Save data** downloads the selected result as JSON. Use **Compare → Replay saved JSON** to reopen a blockchain experiment. It recomputes from the scenario and affected block count or selects the bundled Slot 33 capture by timing. Imported totals and capture contents are ignored. These snapshots are separate from the swarm's replay format. No RPC endpoint, wallet or network access is required.

## [Two agents, one job](https://hatcher.host/opensource/chaos#job-race)

Open **Job race** to give both agents job #42 in the same tick. The task is to email one receipt. Retries are off. Switch strategies at any step, change who acts first or press **Replay** to watch the race.

| Strategy | Jobs completed | Send attempts | Deliveries |
|---|---:|---:|---:|
| Agent keys | 1 | 2 | 2 |
| Job key | 1 | 2 | 1 |
| Atomic claim | 1 | 1 | 1 |

With separate keys, the simulated inbox accepts both requests. With the same job key, the inbox filters the second request. An atomic claim also stops the second agent before it sends. This model assumes a working receiver and no crashes between claim and send. It does not model recovery from a lost claim.

The experiment pauses the swarm and keeps its state separate from swarm exports. Run `./dist/chaos job-race` after building to see the same three outcomes as CSV.

Thanks to [OpenDKG](https://www.reddit.com/r/SideProject/comments/1yy1kt8/comment/19uy8giwrxav9/) for suggesting the two-worker scenario.

## What Blood does

- [chain.blood](engine/chain.blood) counts indexed events by height for four synthetic blockchain scenarios.
- [race.blood](engine/race.blood) simulates both workers and the receiving inbox with a deterministic tie-breaker.
- [main.blood](engine/main.blood) advances the per-agent state machines, schedules retries, applies faults and enforces the spending limit.
- [replay.blood](engine/replay.blood) applies timestamped commands to a clean state. Both native and browser builds call the same code.
- [orbits.blood](engine/orbits.blood) computes each agent's 3D position and camera projection plus the inclined orbital tracks.
- [cli.blood](engine/cli.blood) runs paired scenarios and writes CSV.

The browser host handles playback, form controls, file I/O, Canvas rendering and event messages. Lines and orbit pulses illustrate the swarm layout. They do not represent measured traffic between agents. Healthy nodes use a cyan-to-violet gradient. Status counters and agent colors come from simulated state.

## Model

Each 250 ms tick processes due agents in ID order. Initial work is staggered over four seconds. A new task starts 2–5 seconds after completion or failure. Each accepted call costs 100–300 synthetic tokens at an illustrative $1 per million. Rejections consume no tokens. The budget guard can stop a run before a request exceeds $10. Runs end after 4,800 ticks (20 simulated minutes).

| CLI ID | Fault | Model |
|---:|---|---|
| 0 | Rate limit | Reject roughly 70% of calls before charging |
| 1 | Tool timeout | Perform the action, then lose roughly half of the replies |
| 2 | Infinite loop | Every fourth agent repeats a model call each tick during the fault |
| 3 | API outage | Reject all calls |
| 4 | Token spike | Multiply accepted call size by 8 |

Immediate retries wait one tick. Backoff waits 1, 2 and 4 seconds with 0–750 ms jitter. Both allow three retries per task. The loop breaker fails a task on its third loop iteration. Idempotency suppresses repeated side effects within the same task while the retry still consumes tokens. A failed task can have committed its side effect. A failed agent returns after cooldown.

When faults overlap, reject first, then evaluate the loop, then apply the tool action and acknowledgement. These are deterministic teaching scenarios. Actual provider pricing and failure distributions vary.

## Build and verify

The bundled `web/engine.wasm` is ready to use. To change the engine, install Blood 0.0.28 with Clang and wasm-ld on Linux or WSL. We tested on Ubuntu x86-64 in WSL and Chrome on Windows. Run from the project root.

```sh
bash scripts/engine.sh
./dist/chaos 1 1000
```

The first argument selects a fault ID (0–4) from the table. The second
selects an agent count (1–2,000, inclusive).

- `./dist/chaos` uses tool timeout (ID 1) and 1,000 agents.
- `./dist/chaos 3` selects API outage (ID 3), still with 1,000 agents.
- `./dist/chaos 3 100` selects API outage with 100 agents.

The CLI uses seed 42, 10 seconds of incident and 10 seconds of recovery.
The default fixture yields 1,737 duplicate actions in baseline mode and
1,737 suppressed repetitions in protected mode. Both consume 1,293,894
simulated tokens.

For example, run the API-outage scenario with 100 agents:

```sh
./dist/chaos 3 100
```

The CSV has baseline and protected rows. Both have zero duplicates:
an outage rejects calls rather than performing actions and losing replies.

Use Node 24 and npm to bundle the standalone file and run the integration checks. Install Google Chrome for the Playwright test.

```sh
npm ci
npm run build
npm test
npm run qa
```

Browser screenshots are written to `artifacts/`. The QA run blocks network access and checks the downloaded report against fresh WASM simulations. To open the demo on another computer, copy just the HTML file. To regenerate the preview with Chrome and FFmpeg, run `npm run preview`.

## Data and distribution

The report includes commands, computed metrics and up to 300 recent log entries. Imported files are limited to 5 MB and 50,000 commands. Replay reads only the numeric configuration and fault timeline and recomputes results. Do not edit the schema version or move events out of order.

Third-party notices are included in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) and the bundled HTML. The Hatcher robot is the supplied Hatcher Labs brand asset.
