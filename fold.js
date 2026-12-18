// A folding map lying flat: click it and it unfolds, accordion-style, rows first and then columns,
// the way you'd open a real one; click again and it folds back down to one panel.
// The front is the map, cut into cols x rows panels; the backs are plain paper, and the one back that ends
// up on top of the folded packet carries a printed cover.

const LAYER = .0006;   // paper thickness as drawn: enough to keep stacked panels from z-fighting

export function makeFoldMap(T, {texture, w, h, cols, rows, cover, paper = 0xf4f3ef}) {
  const pw = w / cols, ph = h / rows;
  const root = new T.Group();
  const inner = new T.Group();   // pose() keeps it centred on root
  root.add(inner);
  const front = new T.MeshBasicMaterial({map: texture, toneMapped: false});
  const blank = new T.MeshBasicMaterial({color: paper, toneMapped: false, side: T.BackSide});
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
    if (r) rowHinges.push({group: rowPivot, up: r % 2});
    let parentCol = row;
    for (let c = 0; c < cols; c++) {
      const [colPivot, col] = c ? hinge(parentCol, new T.Vector3(pw, 0, 0), (c % 2 ? 1 : -1) * LAYER) : [parentCol, parentCol];
      if (c) colHinges.push({group: colPivot, up: c % 2});
      const geometry = new T.PlaneGeometry(pw, ph);
      // this panel's slice of the map: image top at z = 0
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (c + uv.getX(i)) / cols, 1 - (r + 1 - uv.getY(i)) / rows);
      }
      const face = new T.Mesh(geometry, front);
      face.rotation.x = -Math.PI / 2;
      face.position.set(pw / 2, 0, ph / 2);   // front and back share the plane: each draws from its own side only
      const back = new T.Mesh(geometry, blank);
      back.rotation.x = -Math.PI / 2;
      back.position.set(pw / 2, 0, ph / 2);
      col.add(face, back);
      panels.push({face, back, r, c});
      parentCol = col;
    }
    parentRow = row;
  }

  let open = 0, target = 0;   // 0 folded, 1 open
  const ease = x => x * x * (3 - 2 * x);
  function pose(u) {
    const rowOpen = ease(Math.min(1, u * 2)), colOpen = ease(Math.max(0, u * 2 - 1));
    const tr = Math.PI * (1 - rowOpen), tc = Math.PI * (1 - colOpen);
    // -x rotation lifts a row's far edge, +z rotation lifts a column's: folds alternate, accordion style
    for (const {group, up} of rowHinges) group.rotation.x = up ? -tr : tr;
    for (const {group, up} of colHinges) group.rotation.z = up ? tc : -tc;
    // keep whatever is showing centred and resting on the surface: the packet folded, the sheet open
    if (rest) inner.position.lerpVectors(rest[0], rest[1], u);
    root.updateMatrixWorld(true);
  }
  let rest;
  const box = new T.Box3(), mid = new T.Vector3();
  rest = [0, 1].map(u => {
    inner.position.set(0, 0, 0); pose(u);
    box.setFromObject(inner).getCenter(mid);
    return new T.Vector3(-mid.x, -box.min.y + .0005, -mid.z);
  });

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
    meshes: panels.flatMap(panel => [panel.face, panel.back]),
    toggle() { target = target ? 0 : 1; },
    isOpen: () => target === 1,
    // returns true while it's still moving
    step(dt) {
      if (open === target) return false;
      open += Math.sign(target - open) * Math.min(Math.abs(target - open), dt / 2.4);
      pose(open);
      return open !== target;
    },
  };
}
