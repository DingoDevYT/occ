# OCC

Original Character Creator. Make a character in 3D in the browser, dress them up, give them a personality and take them for a walk.

Try it: https://dingodevyt.github.io/occ/

- two body types, sliders for almost everything, left and right can differ
- hair in layers, or drawn lock by lock
- clothes you can reshape, cut open and draw on
- animal parts, horns, tails, wings
- characters are saved in your browser and shared as codes
- export as a rigged .glb

## Running it

No build step. Serve the folder with any static server and open `index.html`:

    npx serve

Three.js comes from a CDN, so you need to be online the first time.

## Folders

- `app/` the page: tabs, tools, saving, export
- `z/` the character: bodies, hair, clothes, shading, animation, physics
- `assets/` models, clips and option pictures

## Credits

Body and hair base models: VRoid Project sample avatars (CC0). Animations: Quaternius and Mesh2Motion (CC0). Icons: Phosphor (MIT). Built with three.js.
