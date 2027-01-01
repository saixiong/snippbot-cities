/**
 * What `zion-depth.mjs` asks of the page: on a net of lines through the picture, how far off the picture says something is
 * and how far off the first triangle really in the scene is. Every triangle that a line comes near is tried, of every mesh
 * that writes its depth; nothing is left out without being told. `linesOf` runs in the page, so it stands by itself.
 */
export const linesOf = (scene = window.zion.scene) => {
  const { camera } = scene;
  camera.updateMatrixWorld(true);
  const rays = [];
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 7; j++) {
      const q = [40 + i * 95, 90 + j * 100];
      const r = scene.ray(...q);
      rays.push({ q, o: r.origin.toArray(), d: r.direction.toArray(), drawn: scene.drawnAt(...q), t: Infinity });
    }
  const ahead = camera.position.clone();
  camera.getWorldDirection(ahead);
  /** of a line, how much of its way goes straight ahead: the picture begins and ends at such a depth */
  for (const r of rays) r.k = r.d[0] * ahead.x + r.d[1] * ahead.y + r.d[2] * ahead.z;
  let [tris, meshes] = [0, 0];
  const left = {};
  const v = camera.position.clone();
  const world = scene.world.scene;
  world.updateMatrixWorld(true);
  world.traverseVisible((m) => {
    if (!m.isMesh && !m.isPoints && !m.isLine && !m.isSprite) return;
    const mats = [m.material].flat();
    const why = !m.geometry?.attributes.position ? "no corners" : !m.isMesh ? "points or lines" : mats.every((x) => x.colorWrite === false || x.depthWrite === false) ? "writes no depth" : null;
    if (why) return void (left[why] = (left[why] ?? 0) + 1);
    const { attributes, index: idx, drawRange } = m.geometry;
    const pos = attributes.position;
    const from = drawRange.start;
    const n = Math.min(idx ? idx.count : pos.count, from + drawRange.count);
    meshes++;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const ball = m.geometry.boundingSphere;
    let w = null;
    const at = m.matrixWorld.clone();
    for (let k = 0; k < (m.isInstancedMesh ? m.count : 1); k++) {
      if (m.isInstancedMesh) {
        m.getMatrixAt(k, at);
        at.premultiply(m.matrixWorld);
      }
      const c = ball.center.clone().applyMatrix4(at);
      const reach = ball.radius * at.getMaxScaleOnAxis();
      const mine = rays.filter((r) => {
        const [x, y, z] = [c.x - r.o[0], c.y - r.o[1], c.z - r.o[2]];
        const t = x * r.d[0] + y * r.d[1] + z * r.d[2];
        return x * x + y * y + z * z - t * t <= reach * reach * 1.01 + 1e-6;
      });
      if (!mine.length) continue;
      w ??= new Float64Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(at);
        [w[i * 3], w[i * 3 + 1], w[i * 3 + 2]] = [v.x, v.y, v.z];
      }
      const flip = at.determinant() < 0 ? -1 : 1;
      for (let i = from; i + 2 < n; i += 3) {
        const group = mats.length > 1 ? m.geometry.groups.find((g) => i >= g.start && i < g.start + g.count) : null;
        const side = (mats[group?.materialIndex ?? 0] ?? mats[0]).side;
        const [a, b, e] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
        tris++;
        const [ax, ay, az] = [w[a * 3], w[a * 3 + 1], w[a * 3 + 2]];
        const [ux, uy, uz] = [w[b * 3] - ax, w[b * 3 + 1] - ay, w[b * 3 + 2] - az];
        const [vx, vy, vz] = [w[e * 3] - ax, w[e * 3 + 1] - ay, w[e * 3 + 2] - az];
        for (const r of mine) {
          const [px, py, pz] = [r.d[1] * vz - r.d[2] * vy, r.d[2] * vx - r.d[0] * vz, r.d[0] * vy - r.d[1] * vx];
          const det = ux * px + uy * py + uz * pz;
          // (0 and 1 are three's front and back side: the other one isn't drawn)
          if (Math.abs(det) < 1e-12 || (side === 0 && det * flip < 0) || (side === 1 && det * flip > 0)) continue;
          const [tx, ty, tz] = [r.o[0] - ax, r.o[1] - ay, r.o[2] - az];
          const p = (tx * px + ty * py + tz * pz) / det;
          if (p < 0 || p > 1) continue;
          const [qx, qy, qz] = [ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux];
          const s = (r.d[0] * qx + r.d[1] * qy + r.d[2] * qz) / det;
          if (s < 0 || p + s > 1) continue;
          const t = (vx * qx + vy * qy + vz * qz) / det;
          if (t * r.k > camera.near && t * r.k < camera.far && t < r.t) [r.t, r.by] = [t, m.name || m.parent?.name || m.material.type];
        }
      }
    }
  });
  return { rays: rays.map((r) => ({ q: r.q, drawn: r.drawn, t: Number.isFinite(r.t) ? r.t : null, by: r.by })), tris, meshes, left };
};
/**
 * How many of the lines are right: the picture and the triangles say the same to within 1 %. Where only one of them says
 * that something is there the line is wrong, not left out; where both see the sky there is nothing to tell.
 */
export const verdict = (rays) => {
  const told = rays.filter((r) => r.drawn !== null || r.t !== null);
  const off = (r) => (r.drawn === null || r.t === null ? Infinity : Math.abs(r.drawn - r.t) / r.t);
  const right = told.filter((r) => off(r) < 0.01).length;
  return {
    lines: told.length,
    right,
    sky: rays.length - told.length,
    skyButHit: told.filter((r) => r.drawn === null).length,
    drawnButNothing: told.filter((r) => r.t === null).length,
    wrong: told.filter((r) => off(r) >= 0.01).slice(0, 12).map((r) => [r.q.join(), r.drawn && +r.drawn.toFixed(1), r.t && +r.t.toFixed(1), r.by]),
    ok: told.length > rays.length * 0.4 && right / told.length > 0.95,
  };
};
