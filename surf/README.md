# חבית (Havit)

A photorealistic 3D surfing, kitesurfing and sailing game for phones and desktop. Three.js, no build step.

Run: `python3 -m http.server -d surf 8000`, then open http://localhost:8000

Controls in the water: drag or arrow keys to paddle and turn, big button or Space to paddle hard, dive button or Z to duck dive (hold to go deeper), X or the board button to let go of the board or climb back on. Nothing is automatic: to catch a wave, point at the beach and paddle hard as it lifts you. Without the board you can swim and bodysurf. Shallow reef cuts; three cuts end the heat.

Controls on the wave: from the side camera, up climbs and down drops, back stalls you into the barrel, forward speeds up. Space or the big button: air (sideways spins, up or down flips, both make a rodeo, hold to grab). X: snap (tap twice for a tail slide), cutback, floater, 360, hand drag, or hang ten on small waves. Z: dive off the wave. C camera, P pause, M mute.

Kite storm (`סערת קייט`): sideways flies the kite and sets direction, down digs the edge in, up lets the board run. Hold Space or the jump button to load, release to jump. In the air: sideways rolls, X grabs (with down: board-off), Z loops the kite. In the water with the kite down, hold sideways to relaunch. The slider sets the wind, 18 to 45 knots.

Open world (`מפרשית`, `עולם פתוח`): the east rim of North Male Atoll in the Maldives at one eighth of its size, cut from Sentinel-2 images: reefs, lagoons, channels and islands where they really are. Nine places on the chart (X at the wheel): Cokes, Chickens, Lohis, Pasta Point, Sultans, Honkys, Jailbreaks, Ninjas and a kite lagoon. Pick one and the autopilot finds a deep way there, motoring when it lies upwind; sleep below and you wake on arrival. F gets up from the wheel: walk the deck, X takes the board from the rack, Space jumps in. Swim, dive (hold Z), land on the beaches, or paddle to the yellow float and press X to surf that wave; lefts break left. F brings you back to the boat. `מרוץ מצופים` is the timed race.

Yacht (`מפרשית`): sideways steers, X takes a reef, Space opens the systems panel (autopilot, engine, main, jib, auto trim, bilge pump, lights, hatch), Z goes below; there Space gets into the bed, which restores energy at triple time while the autopilot steers. Round three lit marks: a reach, a beat, a run home. Six states of the sea: calm, breeze, long swell, gale, hurricane, and changing weather where a front arrives under way; wave height is a slider, and each has its own current. The panel's first tab holds what turns the boat (rudder, main against jib, bow thruster, propeller, lifting keel, sea anchor, autopilot to the mark / on a heading / at a wind angle) with a live bar for each. Comma and period work the bow thruster. Steering cables wear and are mended from the cabin. Too much sail tears, heeling with the hatch open lets water in, a flat battery stops the pump and autopilot.

| File | What it does |
|---|---|
| `js/wave.js` | Wave cross-section keyframes, seabed shape shared with the shaders, per-sun light table |
| `js/water.js` | Ocean mesh and shader: light through the wave, mirror of the wave and rider, seabed, foam, underwater view |
| `js/world.js` | Underwater floor and beach |
| `js/sea.js` | Everything off the wave: beach run, paddling, duck dive, swimming, bodysurfing, wave forces, reef cuts, catching a wave |
| `js/ride.js` | Physics, tricks, scoring. Pure logic, runs in Node |
| `js/surfer.js` | Skinned rider, procedural stance, carbon board |
| `js/kite.js` | Kite and rider physics, tricks, scoring. Pure logic, runs in Node |
| `js/gear.js`, `js/kitescene.js` | Kite, lines, bar, twin-tip; rain, lightning, spray, cameras |
| `js/atoll.js`, `js/atolldata.js` | The atoll: ground heights from the satellite, and what the reef does to the swell |
| `js/isles.js` | The nine places, anchorages, route finding. Pure logic, runs in Node |
| `js/islescene.js` | Sand, palms, scrub, village houses, mosque, villas over the lagoon, dhonis, chart |
| `js/village.js`, `js/flora.js`, `js/build.js` | Houses, villas, jetties, mosque; palms, scrub and trees; the shared surface material and part builder |
| `js/crew.js` | The person aboard: walking, jumping, swimming, diving, climbing back. Pure logic |
| `js/sail.js` | Yacht physics, sails, systems, autopilot. Pure logic, runs in Node |
| `js/hull.js` | Hull shape, shared by the model and the water shader |
| `js/yacht.js`, `js/sailscene.js` | The yacht, deck to cabin; placement, marks, spray, cameras |
| `js/storm.js` | Wind sea and swell, the same sums in JS and GLSL |
| `js/spray.js`, `js/post.js`, `js/sky.js`, `js/audio.js` | Particles, tone mapping, skies and spots, sound |
| `tools/` | Offline generators for `img/` and `js/human.js` |

The atoll contains modified Copernicus Sentinel data 2023-2024 (`tools/atoll_fetch.py` makes a cloud-free median of seven passes, `tools/atoll_bake.py` turns it into heights, plants and the chart). Water depth is estimated from colour, not surveyed.

Other credits, all CC0: body mesh and skin from MakeHuman; skies, sand, coral, rock, leaf litter, the leaves, bark, thatch, plaster, iron, cane and coral stone of the islands (`tools/flora_bake.py`, `tools/wall_bake.py`), teak, sapele, linen and wool from Poly Haven. Water, foam, seabed and islands are generated by `tools/`. The HAVIT board graphics are original.
