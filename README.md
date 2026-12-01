# Grand Prix Racing

3D grand prix racing game: 11 cars (one per 2026 team), four circuits, start lights, AI rivals, lap timing.

## Run
    cd ~/grand-prix-racing
    npm start
then open http://127.0.0.1:8123

## Controls
W/↑ throttle · S/↓ brake · A D/← → steer · Shift overtake boost · C camera · R reset to track · P pause · M mute

## Weekend format
Grand Prix weekend = Practice (3:00) → Qualifying (3:30, sets the grid) → Sprint (a third of race distance, points 8–1) → Race (points 25–1).
Leaving the track in practice/qualifying deletes that lap. "Quick race" skips straight to the race.

## Using downloaded car models
Put a `.glb` in `assets/cars/` and add `model: 'assets/cars/<file>.glb'` to that team in `src/car.js`.

## Files
- `src/car.js`  – the car design (built in code) and the team list/colours
- `src/main.js` – track, physics, AI, HUD, race flow
