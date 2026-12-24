# Snow Bear

A 3D snowy clearing where you build a bear out of snow: roll the snowballs, pack them together, sculpt the details, then decorate. The interface is in Arabic.

## Run it

Open `index.html` in your browser. It needs no internet connection and no server, only WebGL 2.

## Controls

- Drag on the snow to roll a ball. Drag the ball itself to lift and place it.
- Drag on the sky or the bear to orbit (or right-drag anywhere), and scroll to zoom. On touch screens, use two fingers.
- Keys 1 to 9 pick a tool, and Ctrl+Z undoes.

## Development

The code is in `src/`. After a change, rebuild `dist/app.js`:

```bash
npm install
npm run build
```

| File | Role |
|---|---|
| `main.js` | Scene, input, building logic and UI |
| `volume.js` | Sculptable snow (SDF + Surface Nets) |
| `ground.js` | Ground and tracks that slowly fill with snow |
| `snowMaterial.js` | Snow look: grain, sparkle and light scattering |
| `bear.js` | Sizes and positions of the bear's parts |
| `sky.js` | Day, dusk and night |
| `trees.js`, `snowfall.js`, `particles.js`, `props.js`, `audio.js` | Trees, snowflakes, crumbs, decorations, sounds |
| `noise.js` | Shared noise functions |

Built with [Three.js](https://threejs.org) and the Readex Pro font.
