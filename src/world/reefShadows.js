import * as THREE from "three";
import { sampleWaveHeight } from "./water.js";
import { CENTRAL_CONTINENT_DEV_FOCUS } from "./sunlightTerrainV2.js";

export class ReefShadows {
  constructor(scene) {
    const fish = new THREE.Shape();
    fish.moveTo(1.1, 0);
    fish.quadraticCurveTo(0.18, 0.67, -0.86, 0.16);
    fish.lineTo(-1.4, 0.5);
    fish.lineTo(-1.25, 0);
    fish.lineTo(-1.4, -0.5);
    fish.lineTo(-0.86, -0.16);
    fish.quadraticCurveTo(0.18, -0.67, 1.1, 0);
    const geometry = new THREE.ShapeGeometry(fish);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: 0.46, transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, 32);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    this.transform = new THREE.Object3D();
    const dark = new THREE.Color(0x063944);
    for (let i = 0; i < this.mesh.count; i++) this.mesh.setColorAt(i, dark);
    scene.add(this.mesh);
  }

  update(island, time, waveScale) {
    if (CENTRAL_CONTINENT_DEV_FOCUS) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = Boolean(island);
    if (!island) return;
    const islandRadius = island.islandR ?? 15;
    const centerZ = island.z + (island.islandOffsetZ ?? -25);
    const t = this.transform;
    for (let i = 0; i < this.mesh.count; i++) {
      const band = Math.floor(i / 6);
      const angle = i * 2.399 + time * (0.19 + band * 0.017);
      const radius = islandRadius + 3.5 + band * 2.15 + (i % 3);
      const fx = island.x + Math.cos(angle) * radius;
      const fz = centerZ + Math.sin(angle) * radius;
      t.position.set(fx, sampleWaveHeight(fx, fz, time, waveScale) + 0.045, fz);
      t.rotation.y = -angle - Math.PI / 2;
      t.scale.setScalar(0.6 + (i % 5) * 0.26);
      t.updateMatrix();
      this.mesh.setMatrixAt(i, t.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
