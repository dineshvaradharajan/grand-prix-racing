# Grand Prix Racing

3D grand prix racing game: 11 cars (one per 2026 team), four circuits, start lights, AI rivals, lap timing.

## Run
    cd ~/grand-prix-racing
    npm start
then open http://127.0.0.1:8123

## Controls
W/↑ throttle · S/↓ brake · A D/← → steer · Shift overtake boost · Q pit request (press again to change tyre / cancel) · C camera (chase, far chase, cockpit, onboard, TV) · R reset to track · P pause · M mute

## Weekend format
Grand Prix weekend = Practice (3:00) → Qualifying (3:30, sets the grid) → Sprint (a third of race distance, points 8–1) → Race (points 25–1).
Leaving the track in practice/qualifying deletes that lap. "Quick race" skips straight to the race.
"Championship" runs a full weekend at every circuit in turn and carries the points between rounds.

## Race features
- Weather: Dry, Wet, or Changeable (rain comes and goes; the track takes time to soak and to dry).
- Tyres: Soft / Medium / Hard / Wet. Softs are quicker and wear faster; slicks lose a lot of grip in the wet. Worn tyres fall off a cliff past ~85%.
- Pit stops: press Q to request a stop and pick the tyre, and the car is taken into the pits next time it passes pit entry. Pit lane limit is 80 km/h. AI cars pit for wear and weather.
- Safety car: may come out at random or after a heavy crash. No overtaking it (5 s penalty).
- Track limits in races: three warnings, then 5 s for each further offence. Running into the back of a car also costs 5 s. Penalties are added to your finishing time.
- Assists (menu): braking, steering, ABS, traction control, racing line (green = flat out, yellow = slow corner, red = brake).

## Using downloaded car models
Put a `.glb` in `assets/cars/` and add `model: 'assets/cars/<file>.glb'` to that team in `src/car.js`.

## Files
- `src/car.js`  – the car design (built in code) and the team list/colours
- `src/main.js` – track, physics, AI, HUD, race flow
- `src/scenery.js` – trackside scenery: gravel traps, barriers and tyre walls, catch fences, brake boards, pit building, grandstands, bridge, trees, horizon
- `src/fx.js` – sky with sun and clouds, post-processing (bloom, grade, speed blur), particles (spray, tyre smoke, dust, sparks)

## Car model credits
- Ferrari: "2026 Ferrari SF-26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7
- Mercedes: "2026 Mercedes W17" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-mercedes-w17-b806f1e70aa343219e7158169549b97b
- Red Bull: "2026 Red Bull Racing RB22" by VTX (https://sketchfab.com/VTX_car) — CC BY-NC-SA 4.0 (non-commercial) — https://sketchfab.com/3d-models/2026-red-bull-racing-rb22-acc6b24fdc834129b4093a67f584132f
- McLaren: "F1 2025 McLaren MCL39" by shunqi (https://sketchfab.com/shunqi) — CC BY 4.0 — https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34
- Aston Martin: "Aston Martin F1 AMR23 2023" by Redgrund (https://sketchfab.com/redgrund) — CC BY 4.0 — https://sketchfab.com/3d-models/aston-martin-f1-amr23-2023-f6ba825a43b146a9b669934a4e1fd529
- Alpine: "Alpine A523 2023" by Redgrund (https://sketchfab.com/redgrund) — CC BY 4.0 — https://sketchfab.com/3d-models/alpine-a523-2023-e97c2bb620d8461c92a03d007d63188c
- Williams: "2025 Williams f1 car" by bachlamanh406 (https://sketchfab.com/bachlamanh406) — CC BY 4.0 — https://sketchfab.com/3d-models/2025-williams-f1-car-36c9e213064741e681b414e40ac3078b
- Racing Bulls: "Visa Cash App Red Bull Racing VCARB01" by bachlamanh406 (https://sketchfab.com/bachlamanh406) — CC BY 4.0 — https://sketchfab.com/3d-models/visa-cash-app-red-bull-racing-vcarb01-b9fd0d3d26e349cebfceed712b577f97
- Cadillac: "2026 Cadillac MAC-26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e
- Haas: "2026 Haas VF-26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-haas-vf-26-1f41e03886724bc6acd16c92402989bc
- Audi: "2026 Audi R26" by Dave Love (https://sketchfab.com/Tyler_Dave) — CC BY 4.0 — https://sketchfab.com/3d-models/2026-audi-r26-32bf228264b047669b100b0f1b8769ac
