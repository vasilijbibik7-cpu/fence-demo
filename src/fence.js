// Реэкспорт партии «забор» из новой библиотеки src/parts/ — для совместимости
// со старыми импортами (например, tools/build-unity-package.mjs).
// Новому коду лучше указывать напрямую на src/parts/registry.js.

export {
  FENCE_DEFAULTS,
  sectionAngles,
  buildGrateGeometry,
  createFence,
} from './parts/fence.js';
export { boxUV, partStats as fenceStats } from './parts/shared.js';
