[Türkçe](README.md) · **English**

# Sonsuz Yol — Endless Road

**▶ Play: https://burak3405.github.io/sonsuz-yol/**

![Sonsuz Yol, rainy city route](paylasim.jpg)

An atmospheric, endless driving experience that runs in the browser. Pick a car, pick a route, put on some music and drive down a winding road that never ends. No score, no timer, no worries: just the road. The in-game text is in Turkish.

## Features

- **9 procedurally modelled cars:** sports coupé, muscle car, pickup, camper van, off-roader, electric hypercar and more. Every body is built in code from a 2D side profile, which is extruded and refined.
- **6 routes:** synthwave night, golden desert, arctic aurora, coastal road, rainy city and autumn forest. Each has its own sky, weather particles, lighting, colour grade and ambience.
- **Generative music:** several radio stations synthesized in code, plus the option to play your own music files. The engine, wind and crash sounds are synthesized too; nothing is pre-recorded.
- **Traffic** with collision physics, brake lights and hazard lights, and an autopilot that changes lanes safely.
- **Camera modes** (chase, hood, side, drone, cinematic), a photo mode, and quality presets.

## Controls

| Key | Action |
|---|---|
| W / ↑, S / ↓ | Accelerate / brake |
| A / ←, D / → | Change lane |
| C | Camera mode |
| O | Autopilot |
| G / R / M | Garage / routes / music |
| P | Photo mode (Space takes a photo) |
| Space | Play / pause music |
| N | Next track |
| H | Hide UI |
| F | Fullscreen |

On phones and tablets, the on-screen buttons are used.

## Technical notes

- Plain HTML, CSS and JavaScript. No framework, no build step, no runtime dependency on any external server. Three.js (r147) and the fonts are bundled.
- **Endless road:** props are instanced and recycled, and textures scroll with the distance travelled.
- **Curves and hills** are faked in the vertex shader by bending the world quadratically with distance, so a straight road becomes a winding one at no CPU cost.
- **Car geometry:** extrusion caps are re-meshed with a constrained Delaunay lattice, then the shell is tessellated and warped (tumblehome, rounded plan view) with C2-smooth functions so reflections stay clean.
- `yayin-hazirla.sh` builds the publish copy (only the files the game loads) and checks for missing links, letter-case mismatches and stray files. A GitHub Actions workflow runs it and deploys to GitHub Pages on every push.

### Running locally

Open `index.html` directly in Chrome or Edge, or serve the folder:

```
python -m http.server 5173
```

## License

Code: [MIT](LICENSE). Bundled third-party files keep their own licenses: Three.js (MIT, `lib/three/`), Unbounded and Outfit fonts (SIL Open Font License, `fonts/OFL-*.txt`).
