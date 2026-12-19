// A folding map lying flat. It opens a step at a time, each step showing more map, rows first and then columns,
// the way you'd open a real one, and folds back the same way.
// The front is the map, cut into cols x rows panels; the backs are plain paper, and the one back that ends
// up on top of the folded packet carries a printed cover.

const LAYER = .0006;   // paper thickness as drawn: enough to keep stacked panels from z-fighting

export function makeFoldMap(T, {texture, backTexture, w, h, cols, rows, cover, paper = 0xf4f3ef}) {
  const pw = w / cols, ph = h / rows;
  const root = new T.Group();
  const inner = new T.Group();   // pose() keeps it centred on root
  root.add(inner);
  const front = new T.MeshBasicMaterial({map: texture, toneMapped: false});
  // the other side of the paper: bare, or printed with its own image (as you'd read it with the sheet turned over)
  let blank = new T.MeshBasicMaterial({color: paper, toneMapped: false, side: T.BackSide});
  if (backTexture) blank = new T.MeshBasicMaterial({map: backTexture, toneMapped: false, side: T.BackSide});
  const rowHinges = [], colHinges = [], panels = [];

  // a hinge pivots half a layer above (or below) its crease, so a panel folded flat lands one layer up
  // (or down) instead of inside its neighbour. Rows fold whole column packets, which land upside down: they clear twice a packet.
  function hinge(parent, at, lift) {
    const pivot = new T.Group(), body = new T.Group();
    pivot.position.copy(at).setY(lift / 2); body.position.y = -lift / 2;
    pivot.add(body); parent.add(pivot);
    return [pivot, body];
  }
  let parentRow = inner;
  for (let r = 0; r < rows; r++) {
    const [rowPivot, row] = r ? hinge(parentRow, new T.Vector3(0, 0, ph), (r % 2 ? 1 : -1) * LAYER * cols * 2) : [inner, inner];
    if (r) rowHinges.push({group: rowPivot, up: r % 2, n: r - 1});
    let parentCol = row;
    for (let c = 0; c < cols; c++) {
      // columns: the far ones roll up onto each other and the roll tucks under the first column. That leaves map
      // on one side of each row's packet (a row that opens shows map) and bare paper on the other (the cover's side).
      let lift = -LAYER;
      if (c > 1) lift = LAYER * (cols - c);
      const [colPivot, col] = c ? hinge(parentCol, new T.Vector3(pw, 0, 0), lift) : [parentCol, parentCol];
      if (c) colHinges.push({group: colPivot, up: c > 1, n: rows - 1 + c - 1});
      const geometry = new T.PlaneGeometry(pw, ph);
      // this panel's slice of the map: image top at z = 0
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (c + uv.getX(i)) / cols, 1 - (r + 1 - uv.getY(i)) / rows);
      }
      const face = new T.Mesh(geometry, front);
      face.rotation.x = -Math.PI / 2;
      face.position.set(pw / 2, 0, ph / 2);   // front and back share the plane: each draws from its own side only
      // turned over, left and right swap: this panel's back is the mirror-image slice of the back's image
      const behind = new T.PlaneGeometry(pw, ph), buv = behind.attributes.uv;
      for (let i = 0; i < buv.count; i++) {
        buv.setXY(i, 1 - (c + buv.getX(i)) / cols, 1 - (r + 1 - buv.getY(i)) / rows);
      }
      const back = new T.Mesh(behind, blank);
      back.rotation.x = -Math.PI / 2;
      back.position.set(pw / 2, 0, ph / 2);
      col.add(face, back);
      panels.push({face, back, r, c});
      parentCol = col;
    }
    parentRow = row;
  }

  // one stage per crease: the rows open first, one at a time, then the columns. The stage counts open creases,
  // so 0 is the folded packet and `stages` is the whole sheet.
  const stages = rows - 1 + cols - 1;
  // A step stops only where new map has come into view. Opening an even row crease leaves the next row lying
  // over the one it uncovered, and opening the first column crease leaves the roll lying on the second column:
  // those run straight on to the next crease.
  const stops = [0];
  for (let k = 1; k < rows; k++) if (k % 2 || k === rows - 1) stops.push(k);
  for (let j = 1; j < cols; j++) if (j > 1 || cols === 2) stops.push(rows - 1 + j);
  let open = 0, target = 0;
  const ease = x => x * x * (3 - 2 * x);
  const opened = (u, n) => ease(Math.min(1, Math.max(0, u - n)));
  let rest;
  function pose(u) {
    // -x rotation lifts a row's far edge, +z rotation lifts a column's: folds alternate, accordion style.
    // A column's crease runs through every row, so all its hinges turn together.
    for (const {group, up, n} of rowHinges) {
      const turn = Math.PI * (1 - opened(u, n));
      group.rotation.x = turn;
      if (up) group.rotation.x = -turn;
    }
    for (const {group, up, n} of colHinges) {
      const turn = Math.PI * (1 - opened(u, n));
      group.rotation.z = -turn;
      if (up) group.rotation.z = turn;
    }
    // keep whatever is showing centred on the root and resting on its surface, stage by stage
    if (rest) {
      const i = Math.min(stages - 1, Math.floor(u));
      inner.position.lerpVectors(rest[i].at, rest[i + 1].at, ease(u - i));
    }
    root.updateMatrixWorld(true);
  }
  const box = new T.Box3(), mid = new T.Vector3(), extent = new T.Vector3();
  const measured = [];
  for (let stage = 0; stage <= stages; stage++) {
    inner.position.set(0, 0, 0); pose(stage);
    box.setFromObject(inner).getCenter(mid); box.getSize(extent);
    measured.push({at: new T.Vector3(-mid.x, -box.min.y + .0005, -mid.z), span: Math.max(extent.x, extent.z)});
  }
  rest = measured;

  // the cover goes on whichever back ends up on top when folded
  pose(0);
  const at = new T.Vector3(), up = new T.Vector3(), q = new T.Quaternion();
  let top, best = -Infinity;
  for (const panel of panels) {
    panel.back.getWorldPosition(at);
    panel.back.getWorldQuaternion(q);
    up.set(0, 0, -1).applyQuaternion(q);   // a back faces the plane's -z
    if (up.y > .5 && at.y > best) { best = at.y; top = panel; }
  }
  if (top && cover) {
    // landscape: the cover reads across the packet's long side, its top toward the root's +x
    const c = document.createElement('canvas');
    c.height = 512; c.width = Math.round(512 * ph / pw);
    const g = c.getContext('2d');
    g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111'; g.textBaseline = 'top';
    const face = '"IBM Plex Mono", ui-monospace, monospace';
    g.font = `700 64px ${face}`;
    (cover.title ?? '').split('\n').forEach((line, i) => g.fillText(line, 36, 60 + i * 74));
    g.font = `500 26px ${face}`; g.fillStyle = '#555';
    (cover.sub ?? '').split('\n').forEach((line, i) => g.fillText(line, 38, c.height - 70 - ((cover.sub ?? '').split('\n').length - 1 - i) * 36));
    if (cover.accent) { g.fillStyle = cover.accent; g.fillRect(36, 40, 120, 8); }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
    top.back.material = new T.MeshBasicMaterial({map, toneMapped: false, side: T.BackSide});
    // UVs from where each corner actually lands once folded (the folds flip panels every which way):
    // u runs toward the root's +z, v toward its +x
    const geometry = new T.PlaneGeometry(pw, ph), pos = geometry.attributes.position, uv = geometry.attributes.uv;
    const corners = [];
    for (let i = 0; i < pos.count; i++) corners.push(new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(top.back.matrixWorld));
    const xs = corners.map(p => p.x), zs = corners.map(p => p.z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    corners.forEach((p, i) => uv.setXY(i, (p.z - z0) / (z1 - z0), (p.x - x0) / (x1 - x0)));
    top.back.geometry = geometry;
  }
  pose(0);

  return {
    root,
    // a generated cover reads across the packet, a quarter turn off the sheet; a cover printed on the back does not
    sideways: Boolean(top && cover),
    meshes: panels.flatMap(panel => [panel.face, panel.back]),
    stages: stops.length - 1,
    stage: () => stops.indexOf(target),
    // open it one step further (by = 1) or fold one back (by = -1); false at either end
    turn(by) {
      const next = stops[stops.indexOf(target) + by];
      if (next === undefined) return false;
      target = next;
      return true;
    },
    // how many creases are open right now (fractional while it moves), and the longest side of what's showing (m)
    opened: () => open,
    span() {
      const i = Math.min(stages - 1, Math.floor(open));
      return rest[i].span + (rest[i + 1].span - rest[i].span) * ease(open - i);
    },
    // returns true while it's still moving
    step(dt) {
      if (open === target) return false;
      open += Math.sign(target - open) * Math.min(Math.abs(target - open), dt / .75);
      pose(open);
      return open !== target;
    },
  };
}
