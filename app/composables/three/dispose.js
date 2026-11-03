// Membebaskan semua geometry, material, dan texture di bawah satu (atau beberapa) Object3D.
// Lampu ikut di-dispose (r128 punya Light.dispose untuk shadow map).
export function disposeObject(...roots) {
  const geos = new Set(), mats = new Set(), texs = new Set();
  roots.forEach((root) => {
    if (!root) return;
    root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      const m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => mats.add(x));
      if (o.isLight && o.dispose) o.dispose();
    });
    if (root.parent) root.parent.remove(root);
  });
  mats.forEach((m) => {
    Object.values(m).forEach((v) => { if (v && v.isTexture) texs.add(v); });
    m.dispose();
  });
  geos.forEach((g) => g.dispose());
  texs.forEach((t) => t.dispose());
}
