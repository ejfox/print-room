# @ejfox/print-room

A walkable gallery in the browser. Every room is generated from one `gallery.json` next to the page. The engine is three files: `app.js`, `pile.js` and `style.css`. three.js 0.186 loads from jsDelivr, and there's no build step.

Used by the 417am Print Room and the Hudson Highlands map room.

## Use it

1. Copy `template.html` next to your `gallery.json` as `index.html`, then change the title and header.
2. It loads the engine from `https://cdn.jsdelivr.net/npm/@ejfox/print-room@0.1/`. Pin a full version for anything public.
3. Serve the folder: `python3 -m http.server`.

## Controls

WASD to walk, Shift to run, drag to look, and middle button to zoom. Click a work to walk up to it, and click again to inspect it. Click a sheet on the floor to pick it up and inspect it. Space kicks the pile. Click a folding map to pick it up: each click on it opens it a step further, showing more map (and folds it back a step at a time once it's all open), drag turns it, the wheel or a pinch zooms on the spot under the cursor, the arrow keys or the Fold and Unfold buttons step either way, and Esc, a click past it or walking off puts it down as it is. Tour walks the room piece by piece.

`?at=x,z,yaw,pitch` in the URL starts you standing there (metres, radians).

## gallery.json

```
{
  "H": 4.2,                                   wall height, m
  "ambient": 0.3,                             night mode keeps this much day light (0 = full dark)
  "site": {"name": "...", "url": "..."},      printed on the catalogue (default: 417am)
  "rooms": [{"number": "01", "name": "...", "subtitle": "...",
             "rect": [x1, z1, x2, z2], "entry": [x, z], "door": [x, z],
             "medoid": "<work id>", "works": ["<id>", ...]}],      works = tour order
  "walls":   [[x1, z1, x2, z2], ...],
  "doors":   [[x, z, axis], ...],
  "benches": [[x, z, width, alongX], ...],    at least one
  "works": [{"id", "title", "medium", "year", "room", "url", "image",
             "w", "h",                         source pixels
             "dw", "dh",                       size on the wall, m
             "x", "y", "z", "yaw",             centre and facing
             "local": true,                    images are img/<id>-lo.jpg (≤1024 px) and "image" (sharp)
             "label": false,                   no small label (a wall text covers it)
             "frame": false,                   a bare printout pinned to the wall, no frame
             "pile": true}],                   also scattered on the floor
  "texts": [{"x", "z", "yaw", "w", "top", "title", "kicker", "paras": ["..."]}],   wall texts
  "floor": [{...work fields...}]               on the floor only: never hung, not in the tour or the seen count
  "folds": [{"image", "x", "y", "z", "yaw",     a folding map lying on a surface (y = its height, m);
             "w", "h", "cols", "rows",          w x h opened, in cols x rows panels; click it to pick it up and unfold it
             "back",                            optional image for the other side of the paper, as read with the sheet turned over
             "cover": {"title", "sub", "accent"}}]   optional: a generated cover on the panel that ends up on top (a `back` can print its own)
}
```

`"mid": true` at the top level means every local work over 2048 px also has an `img/<id>-mid.jpg` (2048 px), used
when you stand in front of it; without it the room loads the full image. `"pin": true` on a work keeps it at full size.

Works without `local` are Cloudinary URLs, resized on the fly (the 417am setup).
