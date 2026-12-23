# Grand Prix Racing

3D grand prix racing game: 22 cars (two per 2026 team), twenty circuits (Silverlake, Monte Verde, Harbour, Desert Ridge, Lakeside Park, Alpine Ring, Neon Bay, Red Canyon, Coastal Run, Kingswood, Emerald Park, Iron Valley, Dune City, Sakura Hills, Maple Creek, Highland Loop, Marina Nights, Palm Coast, Thunder Plains, Silver Pines), start lights, AI rivals, lap timing.

## Run
    cd ~/grand-prix-racing
    npm start
then open http://127.0.0.1:8123

## Menus
Main menu → pick a mode (Quick race, Grand Prix weekend, Championship, Career) → one screen per step: Team → Circuit → Race settings → Assists.
Enter / Next moves on, Esc / Back goes back; ← → change team. Options (graphics, sound, default camera, speed units, touch controls) are a separate screen from the main menu.
Choices are remembered between visits.

## My car
Main menu → My car: three colours, four patterns, your own picture (on the sides or all over), your name and number. You can also put a picture on your helmet (both sides and the back) and on your race suit (chest and back). The pictures are kept in this browser only and are not sent to the other player in a duel. The car uses the Audi model with its livery replaced, whichever team you drive for.

## Tuning
Main menu → Tuning (also from the race settings). Car setup: rear wing, brake balance and aero balance, −50 to 50. Your car: tyre grip, downforce, brakes. Race: damage, tyre wear, rival aggression, safety car and flags, rival breakdowns. An online duel uses standard values apart from the car setup.
Options → Picture: brightness, contrast, colour, sun height and direction.

## Time trial, ghost and records
Time trial: alone on track with fresh tyres and no damage, for as long as you like. The best lap at each circuit is saved in the browser with its path, and a see-through ghost drives it in practice, qualifying and time trials (Options → Ghost car).
A lap counts for the record in a timed session, on a dry track, inside track limits, with grip, downforce and brakes at 100% or less.

## Controls
Options → Steer with: the on-screen wheel, left/right buttons, or tilting the phone (iPhones ask for permission).
Controller: left stick or d-pad steers, right trigger gas, left trigger brake, A boost, X pit, Y camera, B look back, RB pit limiter, Start pause.
On phones and tablets on-screen steering, pedals, boost, pit, camera and pause buttons appear (Options → Touch controls: Auto / On / Off).
Touch steering: put a thumb anywhere in the lower left and slide sideways, or hold a grip and turn it like a real wheel. Options → Touch wheel: Smooth / Normal / Quick. Options → Cornering help (on by default, touch only): the car turns in harder and slows itself when it is too fast for the corner.
W/↑ throttle · S/↓ brake · A D/← → steer · Shift overtake boost · Q pit request (press again to change tyre / cancel; in the box: take the suggested tyre) · 1–5 pick tyre in the box · C camera (chase, far chase, cockpit, onboard, TV) · R reset to track · P pause · M mute

## Weekend format
Grand Prix weekend = Practice 1, 2 and 3 (3:00 each) → Qualifying (3:30, sets the grid) → Sprint (a third of race distance, points 8–1) → Race (points 25–1).
Leaving the track in practice/qualifying deletes that lap. "Quick race" skips straight to the race.
"Championship" runs a full weekend at 5, 10 or 20 circuits in turn, from the one you pick, and carries the points between rounds.
"Watch a race" lets the game drive every car: ‹ › or ← → change the car you follow, CAM changes the camera.
Weekends and championships are saved at the start and end of every session (up to five saves). CONTINUE in the main menu picks one up again.

## Race features
- Weather: Dry, Wet, or Changeable (rain comes and goes; the track takes time to soak and to dry).
- Tyres: Soft / Medium / Hard / Intermediate / Wet. The tyre walls on every car show the compound it is on. Intermediates are quickest on a damp track (about 20–75% wet), full wets above that. Softs are quicker and wear faster; slicks lose a lot of grip in the wet. Worn tyres fall off a cliff past ~85%.
- Drivers: the full 2026 grid of 22 cars, two per team. You drive one and your teammate races as an AI car; teammates share a pit box (the second car waits behind if the box is busy). Points and the championship are per driver, with a constructors' table. Pick yours on the team screen; the other teams race with their lead driver. Names show in the standings, results and on the podium.
- Team radio: your race engineer talks to you during the session: start report, position changes, gaps every other lap, tyre wear, rain, damage, penalties, track limits, safety car, pit stops, last lap and the result. Options → Team radio: Off, Text, or Voice (the browser's speech voice).
- Damage: hitting the barriers or other cars damages the front wing, rear wing or floor (bars on the tyre diagram, and smoke or sparks when it's bad). Damage costs grip. Big wing damage brings a box call; a new nose or rear wing is fitted at the stop (adds a few seconds). A stop also patches up half of any floor damage. AI cars pick up damage too and pit for repairs.
- Podium: after the race the top three drivers celebrate on the podium beside the start straight, with trophies, champagne, confetti and fireworks. Their cars are parked in front and the rest go back to the garages. Enter or RESULTS continues. Fireworks also go off over the finish line when you finish in the top three.
- Cameras: Chase, Far chase, Cockpit, T-cam, TV, Nose and Helicopter. Press C to step through them (a list shows which one is on), the pause menu picks one directly, and holding B looks behind.
- Pit stops: drive into the pit lane yourself. When your tyres are worn (or you've asked for a stop) a blue PIT ENTRY sign counts down the distance and shows which side to keep to; the entry is marked with chevrons, a dashed line and PIT IN on the tarmac. Once you're in you control the speed (gas and brake; the lane steers for you). Press L or the PIT LIMITER button to hold 80 km/h: without it you will be speeding (a 5 s penalty in a race). The car stops in your team's box (every team has its own garage with its colours, name and number, and yours has a yellow YOUR BOX marker and the crew waiting outside), and you pick the tyre (1–5, click/tap, or Q for the suggested one; it picks the suggestion after 6 s). The crew change the tyres and release you at the pit exit. Q on track still requests a stop in advance, and the car is then steered in automatically. AI cars pit for wear and weather.
- Safety car: may come out at random or after a heavy crash. No overtaking it (5 s penalty).
- Penalties are lenient: the first offence of a race is only a warning, and you never get more than two 5 s penalties in a race, with no licence points or grid penalties. Touching the wall is not penalised.
- FIA race control: every penalty, deleted lap and black-and-white flag appears in a blue stewards' box under the session banner, as on the broadcast.
- Handling: an F1-style car model shared by you and the AI. Downforce makes grip grow with speed (about 2.4 g in a hairpin, up to 5.6 g in fast corners); braking is about 2 g at low speed and over 5 g from top speed; acceleration is traction-limited off the line and power-limited higher up (about 345 km/h at most with DRS and a tow). Braking or accelerating uses grip that is then not there for turning, too much steering lock makes the front slide wide (understeer), and a slide has to be caught. Close behind another car in a corner the dirty air costs downforce.
- Your car obeys the flags by itself: it keeps to the VSC speed, slows for yellow flags, and never passes another car under yellow, VSC or the safety car. In the pit lane the limiter comes on by itself; switch it off with L or the button and the speed is yours.
- Track limits: five warnings (the fifth with the black-and-white flag) before a penalty; only the whole car past the kerb counts.
- Career: start at any team, beat your teammate (qualifying and race head-to-head) and reach the team's target; at the end of each season bigger teams may offer you a seat. In career the top teams are quicker, your car included.
- Car setup before each session: rear wing (straight-line speed against corner grip), brake balance and aero balance. Locked by parc fermé from qualifying to the race.
- In the race: a live delta to your best lap, an orange glow on the edge of the screen when a car is alongside or right behind, reaction time off the line, and a jump start (a fresh press of the gas after all five lights are on) is a 5 s penalty. Phones vibrate on kerbs, hits and lights out (Android only; iPhone browsers do not allow it).
- Replay: the last 40 s of every session from trackside TV cameras or behind your car (WATCH REPLAY on the results screen).
- Race summary: fastest lap, driver of the day, your places gained and your start reaction. Win the championship for fireworks and a radio call.
- Crashes: contact is shared between both cars by closing speed and where they touch: a push, a twist, sparks, flying bodywork, and a spin if it is hard enough. In a race, a car that touches another car and spins is out (DNF · COLLISION), you included; a spin on your own or off the wall can still be driven away from, and in practice and qualifying every spin can. A sliding car collects others, three cars out together bring the safety car, and a wreck smokes, leans on broken suspension or loses wheels. The end that meets the barrier is the end that breaks. A very hard hit rolls the car and ends the race.
- Broken wings: the wing that breaks is the car's own. Light damage bends it, past 45% half the front wing snaps off (the side that was hit) or the rear wing hangs loose, past 80% it is gone, and the pieces lie on the road. No front wing: the car will not turn in (understeer). No rear wing: the back slides out (oversteer) and it is a little faster on the straights. A pit stop fits a new one.
- Car details: flashing rear light (braking, rain, pit limiter), glowing front brake discs, exhaust flames, wheelspin smoke at the start, tyre marks from lock-ups and spins, and the body dives under braking and squats under power.
- Engine sound: modelled on a V6 turbo hybrid (firing orders, two exhaust banks, turbo whistle, electric motor whine, upshift cuts, overrun pops), plus the cars around you with the Doppler effect, and impact sounds. Sound and the radio voice stop as soon as the game is closed or switched away from.
- Between sessions your car waits in its pit box in front of the team garage.
- Flags: under a yellow flag every car slows itself to about 200 km/h before the zone and through it (no overtaking). A wing breaking off leaves debris on the track, which brings out the virtual safety car. A flag marshal on a stand at the start/finish line waves the green flag at the start, yellow, red and the chequered flag.
- Start lights: five big lights on the gantry over the line, with repeaters beside the grid; the on-screen lights stay up, dark, for a moment after they go out.
- AI cars do not hit each other; now and then one goes off on its own.
- Boost: every car, AI included, has the same energy store: about 8 s of boost when full, recharged under braking.
- Car numbers: every driver has their own number. Five of the downloaded models (Audi, Cadillac, Ferrari, McLaren, Mercedes) redraw the number and name for the second driver; the others have it painted into the livery.
- Cars: the wheels of every model spin and the fronts steer; every car has the same detailed steering wheel (drawn only up close).
- Assists (menu): braking, steering, ABS, traction control, racing line (green = flat out, yellow = slow corner, red = brake).

## Using downloaded car models
Put a `.glb` in `assets/cars/` and add `model: 'assets/cars/<file>.glb'` to that team in `src/car.js`.

## Files
- `src/car.js`  – the car design (built in code) and the team list/colours
- `src/main.js` – track, physics, AI, HUD, touch controls, race flow
- `src/logos.js` – the team logos in the menu (pictures in `assets/logos/`)
- `src/account.js` – the log in / sign up page
- `src/ghost.js` – lap records and the ghost car
- `src/menu.js` – the menu screens (main menu, setup steps, options)
- `src/scenery.js` – trackside scenery: gravel traps, barriers and tyre walls, catch fences, brake boards, pit building, grandstands, bridge, trees, horizon
- `src/fx.js` – sky with sun and clouds, post-processing (bloom, grade, speed blur), particles (spray, tyre smoke, dust, sparks)

## Car model credits
- Safety car: "2019 Mercedes-Benz AMG GTR Safety Car" by OUTPISTON (https://sketchfab.com/outpiston) — CC BY-NC-SA 4.0 (non-commercial) — https://sketchfab.com/3d-models/2019-mercedes-benz-amg-gtr-safety-car-5bfaf6b31d084dde80dae723b52998bc
- Ferrari: "2026 Ferrari SF-26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7
- Mercedes: "2026 Mercedes W17" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-mercedes-w17-b806f1e70aa343219e7158169549b97b
- Red Bull: "2026 Red Bull Racing RB22" by VTX (https://sketchfab.com/VTX_car) — CC BY-NC-SA 4.0 (non-commercial) — https://sketchfab.com/3d-models/2026-red-bull-racing-rb22-acc6b24fdc834129b4093a67f584132f
- McLaren: "2025 McLaren MCL39" by Abu Saif (https://sketchfab.com/abuhossain844) — CC BY 4.0 — https://sketchfab.com/3d-models/2025-mclaren-mcl39-710fc591067848d0b3068ae3fb160ede
- Aston Martin: "Aston Martin F1 AMR23 2023" by Redgrund (https://sketchfab.com/redgrund) — CC BY 4.0 — https://sketchfab.com/3d-models/aston-martin-f1-amr23-2023-f6ba825a43b146a9b669934a4e1fd529
- Alpine: "Alpine A523 2023" by Redgrund (https://sketchfab.com/redgrund) — CC BY 4.0 — https://sketchfab.com/3d-models/alpine-a523-2023-e97c2bb620d8461c92a03d007d63188c
- Williams: "2025 Williams f1 car" by bachlamanh406 (https://sketchfab.com/bachlamanh406) — CC BY 4.0 — https://sketchfab.com/3d-models/2025-williams-f1-car-36c9e213064741e681b414e40ac3078b
- Racing Bulls: "Visa Cash App Red Bull Racing VCARB01" by bachlamanh406 (https://sketchfab.com/bachlamanh406) — CC BY 4.0 — https://sketchfab.com/3d-models/visa-cash-app-red-bull-racing-vcarb01-b9fd0d3d26e349cebfceed712b577f97
- Cadillac: "2026 Cadillac MAC-26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e
- Haas: "2026 Haas VF-26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-haas-vf-26-1f41e03886724bc6acd16c92402989bc
- Audi: "2026 Audi R26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-audi-r26-32bf228264b047669b100b0f1b8769ac

## Team logos
The game is an unofficial fan game, not connected with any team. The logos are trademarks of their owners, cut from the files on Wikipedia: `Scuderia Ferrari HP logo 24.svg`, `McLaren logo (2026).svg`, `Red Bull Racing Logo 2026.svg`, `Mercedes-AMG Petronas F1 Team logo (2026).svg`, `Aston Martin Lagonda brand logo.svg`, `BWT Alpine F1 Team Logo.png`, `Atlassian Williams F1 Team logo.svg`, `VCARB F1 logo.svg`, `TGR Haas F1 Team Logo (2026).svg`, `Audif1.com logo17 (cropped).svg`, `Cadillac Formula 1 Team Logo (2025).svg`. To take one out, replace its file in `assets/logos/`.

## Accounts
Players sign up with a username and password before they can play (`src/account.js`, server part in `server/src/index.js`). The server keeps the username, a salted scrypt hash of the password and hashes of the log-ins (90 days, ten devices), one Durable Object per player. No email is asked for, so a forgotten password cannot be reset. Eight wrong passwords in a row lock the account for 15 minutes; one address gets ten tries a minute.
Settings, saves, records and pictures belong to the browser, not to the account. Someone already logged in can play without a connection. The page only guards the way in: the game itself is a public web page.
The account server is the same Worker as the duel relay, so deploy it first, then set `LIVE` in `src/account.js` to true. While it is false the game opens without a log-in.

## Online duel
Two players, one race, each on their own phone. One opens a room and sends the four-letter code or the link, the other joins.
Each phone drives its own car and sends its position 15 times a second through a small relay in `server/` (a Cloudflare Worker with one Durable Object per room; nothing is stored). Both run on one clock, so the lights go out together. There are no rivals, flags or safety cars in a duel, and it cannot be paused.

- Test locally: `cd server && npm install && npm run dev`, then open the game with `?duelserver=ws://localhost:8871`.
- Put it online: `cd server && npm run deploy`, then set `LIVE` in `src/net.js` to the `wss://` address it prints (now `wss://gp-duel.gp-duel-server.workers.dev`). While `LIVE` is empty the duel is hidden from the menu.
- If the game moves to another address, add it to `ORIGINS` in `server/src/index.js`.
