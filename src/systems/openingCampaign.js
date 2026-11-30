// Complete Opening Campaign (Steps 1-8) + Capsize Floating Gear Bag Recovery:
// - Top objective tracker (1/8 -> 8/8)
// - Step 6: Guard repaired Sunlight Island pier (stomp patrolling shark)
// - Step 7: Escort loaded NPC fishing boat chased by 1 shark -> dock at Boarding Ramp + Fish Vault intro
// - Step 8: Board docked NPC boat with B key (Captain/Crew Buff!) -> fixed route to half-built Teaching Island
//   -> contribute 1 fish + 1 stone -> repel 1 shark -> complete outer safety reef -> release 8 friendly fish fry!
// - Capsize Gear Bag: if capsizing with upgraded gear, drops a glowing recoverable gear bag on the water (swim back to recover, or Workshop offers backup starter gear).

import * as THREE from "three";
import { getToonGradient } from "../core/scene.js";
import { clamp } from "../utils/utils.js";

const HARBOR_DOCK_POS = new THREE.Vector3(9.2, 0.25, -4.5);
const TEACH_ISLAND_POS = new THREE.Vector3(0, 0, -148);
const TEACH_DOCK_POS = new THREE.Vector3(10.5, 0.25, -135);

function makeSharkMesh(color = 0x3b5978) {
  const g = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient() });
  const finMat = new THREE.MeshToonMaterial({ color: 0xff6b57, gradientMap: getToonGradient() });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.5, 8), mat);
  body.rotation.x = Math.PI / 2;
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 4), finMat);
  fin.position.set(0, 0.65, 0.1);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.38, 18),
    new THREE.MeshBasicMaterial({ color: 0xffdf66, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(body, fin, ring);
  return g;
}

function makeEscortBoatMesh() {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const hullMat = new THREE.MeshToonMaterial({ color: 0x7c4a26, gradientMap: grad });
  const deckMat = new THREE.MeshToonMaterial({ color: 0xe3be7a, gradientMap: grad });
  const cabinMat = new THREE.MeshToonMaterial({ color: 0xf4f0e4, gradientMap: grad });
  const goldMat = new THREE.MeshToonMaterial({ color: 0xffd54f, gradientMap: grad });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 7.6), hullMat);
  hull.position.y = 0.45;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 7.1), deckMat);
  deck.position.y = 1.2;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.4), cabinMat);
  cabin.position.set(0, 2.0, -1.2);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0x52ffa8 }));
  beacon.position.set(0, 3.8, -1.2);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.9), goldMat);
  flag.position.set(0, 3.2, 2.5);
  g.add(hull, deck, cabin, beacon, flag);
  g.userData.beacon = beacon;
  return g;
}

function makeGearBagMesh() {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.65), new THREE.MeshToonMaterial({ color: 0xffb74d, gradientMap: grad }));
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: 0x52ffa8 }));
  beacon.position.y = 1.05;
  g.add(bag, beacon);
  g.visible = false;
  return g;
}

function makeTeachingIslandMesh() {
  const g = new THREE.Group();
  const grad = getToonGradient();
  const sandMat = new THREE.MeshToonMaterial({ color: 0xedd39b, gradientMap: grad });
  const grassMat = new THREE.MeshToonMaterial({ color: 0x56b868, gradientMap: grad });
  const stoneMat = new THREE.MeshToonMaterial({ color: 0x7a8a98, gradientMap: grad });
  const fryMat = new THREE.MeshBasicMaterial({ color: 0x6ef7ff });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10.5, 1.4, 16), sandMat);
  base.position.y = 0.25;
  g.add(base);

  const completedGrp = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.2, 0.9, 16), grassMat);
  cap.position.y = 1.25;
  const hut = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 2.8), new THREE.MeshToonMaterial({ color: 0xf6ebd6, gradientMap: grad }));
  hut.position.set(0, 2.55, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.5, 4), new THREE.MeshToonMaterial({ color: 0xd96b43, gradientMap: grad }));
  roof.position.set(0, 4.3, 0);
  roof.rotation.y = Math.PI / 4;
  completedGrp.add(cap, hut, roof);
  completedGrp.visible = false;
  g.add(completedGrp);

  const reefRing = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), stoneMat);
    rock.position.set(Math.cos(a) * 14.5, 0.35, Math.sin(a) * 14.5);
    reefRing.add(rock);
  }
  reefRing.visible = false;
  g.add(reefRing);

  const fryGroup = new THREE.Group();
  const fryList = [];
  for (let i = 0; i < 8; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 6), fryMat);
    f.rotation.x = Math.PI / 2;
    fryGroup.add(f);
    fryList.push({ mesh: f, angle: (i / 8) * Math.PI * 2, radius: 10.6 + (i % 2) * 1.4 });
  }
  fryGroup.visible = false;
  g.add(fryGroup);

  g.position.copy(TEACH_ISLAND_POS);
  return { root: g, completedGrp, reefRing, fryGroup, fryList };
}

export class OpeningCampaign {
  constructor(scene) {
    this.scene = scene;
    this.t = 0;

    this.pierShark = makeSharkMesh(0x3a526e);
    this.pierShark.visible = false;
    scene.add(this.pierShark);

    this.escortBoat = makeEscortBoatMesh();
    this.escortBoat.position.set(24, 0.25, 22);
    this.escortBoat.visible = false;
    scene.add(this.escortBoat);

    this.escortShark = makeSharkMesh(0x523b6e);
    this.escortShark.visible = false;
    scene.add(this.escortShark);

    this.island = makeTeachingIslandMesh();
    this.island.root.visible = false;
    scene.add(this.island.root);

    this.islandShark = makeSharkMesh(0x6e3b4b);
    this.islandShark.visible = false;
    scene.add(this.islandShark);

    this.gearBagMesh = makeGearBagMesh();
    scene.add(this.gearBagMesh);
    this.droppedGear = null; // { x, z, rodIdx, lineIdx }

    // Diegetic 3D Golden Guiding Beacon (floating arrow + pulsing ground ring) pointing straight to the current objective!
    this.guideGroup = new THREE.Group();
    const gGold = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    const gCyan = new THREE.MeshBasicMaterial({ color: 0x52ffa8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 6), gGold);
    arrowCone.rotation.x = Math.PI;
    arrowCone.position.y = 3.4;
    const arrowStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.65, 6), gGold);
    arrowStem.position.y = 4.15;
    const gRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 24), gCyan);
    gRing.rotation.x = -Math.PI / 2;
    gRing.position.y = 0.08;
    this.guideGroup.add(arrowCone, arrowStem, gRing);
    this.guideGroup.userData = { arrowCone, arrowStem, gRing };
    this.guideGroup.visible = false;
    scene.add(this.guideGroup);

    this.boatState = "approaching";
    this.boatProgress = 0;
    this.ridingBoat = false;
    this.barEl = typeof document !== "undefined" ? document.getElementById("opening-quest-bar") : null;
    this.barTitleEl = typeof document !== "undefined" ? document.getElementById("oq-title") : null;
    this.barDescEl = typeof document !== "undefined" ? document.getElementById("oq-desc") : null;
  }

  getCrewBuffActive() {
    return this.ridingBoat;
  }

  /** World position on top of the escort boat's open front deck (never inside the hull or cabin). */
  getPassengerDeckPos(out = new THREE.Vector3()) {
    const yaw = this.escortBoat.rotation.y || 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    return out.set(
      this.escortBoat.position.x + fx * 2.15,
      this.escortBoat.position.y + 1.38,
      this.escortBoat.position.z + fz * 2.15
    );
  }

  /** Safe open-water offset beside the escort boat so surfboard/player NEVER clips inside the hull. */
  getSideDropPos(out = new THREE.Vector3(), sideDist = 4.6) {
    const yaw = this.escortBoat.rotation.y || 0;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return out.set(
      this.escortBoat.position.x + rx * sideDist,
      this.escortBoat.position.y,
      this.escortBoat.position.z + rz * sideDist
    );
  }

  onCapsizeDropGear(S, x, z, hud) {
    const eq = S.gear?.equipped;
    if (!eq || ((eq.rods || 0) <= 0 && (eq.lines || 0) <= 0)) return;
    this.droppedGear = { x, z, rodIdx: eq.rods || 0, lineIdx: eq.lines || 0 };
    eq.rods = 0;
    eq.lines = 0;
    this.gearBagMesh.position.set(x, 0.2, z);
    this.gearBagMesh.visible = true;
    hud.toast("🎒 翻船导致升级竿线落水！发光装备包漂在落水点，游/划回去即可捞回（工坊也备有基础备用竿线）！", "warn");
  }

  _updateTracker(S) {
    if (!this.barEl) return;
    const oq = S.openingQuest;
    if (!oq || oq.step === "complete") {
      this.barEl.classList.add("hidden");
      return;
    }
    this.barEl.classList.remove("hidden");
    const steps = {
      talk_owner: ["开场引导 1/8 · 拜访阳光岛主", "跟着金色引导箭头，走近【! 阳光岛主】按 B 接取开场任务"],
      get_rod: ["开场引导 2/8 · 去钓鱼工坊领鱼竿", "跟着金色箭头去东侧【钓鱼工坊】，在门口或室内按 B 免费领新手鱼竿！"],
      workshop: ["开场引导 2/8 · 去钓鱼工坊领鱼竿", "跟着金色箭头去东侧【钓鱼工坊】，在门口或室内按 B 免费领新手鱼竿！"],
      f_fish: [
        "开场引导 3/8 · 钓第一条 F 鱼换冲浪板",
        !oq.fCaught
          ? "已领到鱼竿！走到前码头发光钓位，按 E 抛竿钓 1 条 F 鱼！"
          : "已钓到 F 鱼！回到【! 阳光岛主】按 B 交鱼领取冲浪板！",
      ],
      tavern_pk: [
        "开场引导 4/8 · 海边小馆 5 条鱼 PK",
        oq.tavernWon ? "已赢下战利品鱼！回西侧【海边小馆】按 B 称重上榜" : "走进西侧【海边小馆】按 B 接 5 条鱼教学 PK 并赢 1 场",
      ],
      stone: [`开场主线 4/8 · 给码头打石脚 (${oq.stoneCount || 0}/3)`, "走到东南沙滩教学礁，按 B 采 3 块石料修石墩"],
      wood: [`开场主线 5/8 · 下水捞漂木 (${oq.woodCount || 0}/2)`, "从沙坡下水游泳，捞回内港 2 截发光漂木装护栏"],
      guard_pier: ["开场主线 6/8 · 守住新码头", "站上修好的前码头，看准巡回恶鱼按空格跳踩击退！"],
      escort_boat: [
        "开场主线 7/8 · 护航满载渔船",
        oq.escortSaved ? "渔船已靠岸！到前码头鱼仓箱按 B 存 1 条鱼防丢" : "踩冲浪板滑出港，撞击/跳踩追击满载渔船的恶鱼！",
      ],
      build_island: [
        `开场主线 8/8 · 搭船建首座安全岛 (${(oq.islandSubStep || 0) + 1}/4)`,
        oq.islandSubStep === 0
          ? "站到固定登船踏板按 B 登船（享船长 Buff），出海到教学岛按 B 补料建岛"
          : oq.islandSubStep === 1
            ? "恶鱼来袭新岛！靠近或按 B 赶走来袭恶鱼"
            : oq.islandSubStep === 2
              ? "在教学岛旁按 B 补建最后一段外围安全礁石"
              : "在教学岛旁按 B 放养船长带来的善鱼苗护岛！",
      ],
    };
    const [title, desc] = steps[oq.step] || ["开场主线", "按提示探索阳光岛"];
    if (this.barTitleEl) this.barTitleEl.textContent = title;
    if (this.barDescEl) this.barDescEl.textContent = desc;
  }

  update(dt, ctx) {
    const { S, playerPos, vesselPos, waterHeightAt, onIsland, swimming, audio, effects, hud, saveGame, events } = ctx;
    this.t += dt;
    const oq = S.openingQuest;
    if (!oq) return;

    this._updateTracker(S);

    // Position 3D Golden Guiding Beacon directly at the active step's world target
    const targetPos = this._resolveGuideTarget(S, ctx);
    if (targetPos) {
      this.guideGroup.visible = true;
      const bob = Math.sin(this.t * 4.5) * 0.25;
      this.guideGroup.position.set(targetPos.x, targetPos.y, targetPos.z);
      this.guideGroup.userData.arrowCone.position.y = 3.2 + bob;
      this.guideGroup.userData.arrowStem.position.y = 3.95 + bob;
      this.guideGroup.userData.arrowCone.rotation.y += dt * 2.4;
      const pulse = 1 + Math.sin(this.t * 5.0) * 0.14;
      this.guideGroup.userData.gRing.scale.setScalar(pulse);
    } else {
      this.guideGroup.visible = false;
    }

    // Floating dropped gear bag recovery
    if (this.droppedGear) {
      const gx = this.droppedGear.x, gz = this.droppedGear.z;
      this.gearBagMesh.position.set(gx, waterHeightAt(gx, gz) + 0.18 + Math.sin(this.t * 4) * 0.12, gz);
      this.gearBagMesh.rotation.y += dt * 1.4;
      const actor = onIsland || swimming ? playerPos : vesselPos;
      if (Math.hypot(actor.x - gx, actor.z - gz) < 3.6) {
        if (S.gear?.equipped) {
          S.gear.equipped.rods = Math.max(S.gear.equipped.rods || 0, this.droppedGear.rodIdx);
          S.gear.equipped.lines = Math.max(S.gear.equipped.lines || 0, this.droppedGear.lineIdx);
          events.emit("gear");
        }
        this.droppedGear = null;
        this.gearBagMesh.visible = false;
        audio.play("buy");
        hud.toast("🎒 已捞回漂浮装备包，升级鱼竿与鱼线已全部恢复！", "gold");
        saveGame();
      }
    }

    if (oq.step === "wood" && (oq.woodCount || 0) >= 2) {
      oq.step = "guard_pier";
      audio.play("catch");
      hud.toast("🪵 木护栏装好了！突然有恶鱼撞向码头——快站上踏板跳踩击退它！", "gold");
      saveGame();
    }

    // Step 6: Pier patrolling tutorial shark
    if (oq.step === "guard_pier") {
      this.pierShark.visible = true;
      const sx = Math.sin(this.t * 1.15) * 8.5;
      const sz = -6.5 + Math.cos(this.t * 1.15) * 3.2;
      const sy = waterHeightAt(sx, sz) - 0.15;
      this.pierShark.position.set(sx, sy, sz);
      this.pierShark.rotation.y = Math.atan2(Math.cos(this.t * 1.15) * 8.5, -Math.sin(this.t * 1.15) * 3.2);
      const actor = onIsland || swimming ? playerPos : vesselPos;
      if (Math.hypot(actor.x - sx, actor.z - sz) < 4.6) {
        this.pierShark.visible = false;
        oq.step = "escort_boat";
        this.boatState = "approaching";
        this.escortBoat.position.set(22, 0.25, 26);
        audio.play("catch");
        effects.splash(new THREE.Vector3(sx, sy + 0.3, sz), 1.6);
        hud.toast("💥 漂亮！恶鱼被踩跑，港口开放！远处满载渔船正被恶鱼追击，快踏板滑出去护航！", "gold");
        saveGame();
      }
    } else {
      this.pierShark.visible = false;
    }

    // Step 7 & 8 & Post-complete: Escort NPC Boat + Teaching Island
    const showBoat = oq.step === "escort_boat" || oq.step === "build_island" || oq.step === "complete";
    this.escortBoat.visible = showBoat;
    if (showBoat) {
      if (this.escortBoat.userData.beacon) this.escortBoat.userData.beacon.rotation.y += dt * 2.2;
      if (oq.step === "escort_boat" && !oq.escortSaved) {
        const dirX = HARBOR_DOCK_POS.x - this.escortBoat.position.x;
        const dirZ = HARBOR_DOCK_POS.z - this.escortBoat.position.z;
        const d = Math.hypot(dirX, dirZ) || 1;
        if (d > 1.2) {
          this.escortBoat.position.x += (dirX / d) * 1.6 * dt;
          this.escortBoat.position.z += (dirZ / d) * 1.6 * dt;
          this.escortBoat.rotation.y = Math.atan2(dirX, dirZ);
        }
        this.escortBoat.position.y = waterHeightAt(this.escortBoat.position.x, this.escortBoat.position.z) + 0.2;

        this.escortShark.visible = true;
        const ex = this.escortBoat.position.x - (dirX / d) * 8.5;
        const ez = this.escortBoat.position.z - (dirZ / d) * 8.5;
        const ey = waterHeightAt(ex, ez) - 0.1;
        this.escortShark.position.set(ex, ey, ez);
        this.escortShark.rotation.y = Math.atan2(dirX, dirZ);

        const actor = onIsland || swimming ? playerPos : vesselPos;
        if (Math.hypot(actor.x - ex, actor.z - ez) < 6.8) {
          this.escortShark.visible = false;
          oq.escortSaved = true;
          this.boatState = "docked_harbor";
          this.escortBoat.position.copy(HARBOR_DOCK_POS);
          S.profile.money += 80;
          S.stats.earned += 80;
          events.emit("money", { money: S.profile.money, delta: 80 });
          audio.play("catch");
          effects.splash(new THREE.Vector3(ex, ey + 0.3, ez), 1.6);
          hud.toast("🚢 护航成功 +🪙80！渔船已靠稳在登船踏板旁！先去鱼仓箱按 B 存鱼防丢，再按 B 登船出海建岛！", "gold");
          oq.step = "build_island";
          oq.islandSubStep = oq.islandSubStep || 0;
          saveGame();
        }
      } else {
        this.escortShark.visible = false;
        if (this.boatState === "approaching") {
          this.boatState = "docked_harbor";
          this.escortBoat.position.copy(HARBOR_DOCK_POS);
        } else if (this.boatState === "sailing_out") {
          this.boatProgress = clamp(this.boatProgress + dt / 6.0, 0, 1);
          this.escortBoat.position.lerpVectors(HARBOR_DOCK_POS, TEACH_DOCK_POS, this.boatProgress);
          this.escortBoat.rotation.y = Math.atan2(TEACH_DOCK_POS.x - HARBOR_DOCK_POS.x, TEACH_DOCK_POS.z - HARBOR_DOCK_POS.z);
          if (this.boatProgress >= 1) {
            this.boatState = "docked_island";
            this.ridingBoat = false;
            ctx.onArrivedIsland?.(this.getSideDropPos(new THREE.Vector3(), 4.8));
            hud.toast("🏝️ 已抵达教学安全岛并下船！按 B 补交 1 条鱼 + 1 块石建成安全岛，或靠近船按 B 随船返航！", "gold");
          }
        } else if (this.boatState === "sailing_back") {
          this.boatProgress = clamp(this.boatProgress + dt / 6.0, 0, 1);
          this.escortBoat.position.lerpVectors(TEACH_DOCK_POS, HARBOR_DOCK_POS, this.boatProgress);
          this.escortBoat.rotation.y = Math.atan2(HARBOR_DOCK_POS.x - TEACH_DOCK_POS.x, HARBOR_DOCK_POS.z - TEACH_DOCK_POS.z);
          if (this.boatProgress >= 1) {
            this.boatState = "docked_harbor";
            this.ridingBoat = false;
            ctx.onArrivedHarbor?.();
            hud.toast("⚓ 已安全随船返回阳光岛登船踏板！", "success");
          }
        }
        this.escortBoat.position.y = waterHeightAt(this.escortBoat.position.x, this.escortBoat.position.z) + 0.2;
      }
    } else {
      this.escortShark.visible = false;
    }

    const showIsland = oq.step === "build_island" || oq.step === "complete";
    this.island.root.visible = showIsland;
    if (showIsland) {
      const sub = oq.step === "complete" ? 4 : (oq.islandSubStep || 0);
      this.island.completedGrp.visible = sub >= 1;
      this.island.reefRing.visible = sub >= 3;
      this.island.fryGroup.visible = sub >= 4;
      if (this.island.fryGroup.visible) {
        for (const f of this.island.fryList) {
          f.angle += dt * 0.9;
          f.mesh.position.set(Math.cos(f.angle) * f.radius, 0.28 + Math.sin(this.t * 4 + f.angle) * 0.12, Math.sin(f.angle) * f.radius);
          f.mesh.rotation.y = -f.angle;
        }
      }
      if (oq.step === "build_island" && sub === 1) {
        this.islandShark.visible = true;
        const a = this.t * 1.1;
        const sx = TEACH_ISLAND_POS.x + Math.cos(a) * 16;
        const sz = TEACH_ISLAND_POS.z + Math.sin(a) * 16;
        const sy = waterHeightAt(sx, sz) - 0.1;
        this.islandShark.position.set(sx, sy, sz);
        this.islandShark.rotation.y = -a;
        const actor = this.ridingBoat ? this.escortBoat.position : (onIsland || swimming ? playerPos : vesselPos);
        if (Math.hypot(actor.x - sx, actor.z - sz) < 11.5) {
          this.islandShark.visible = false;
          oq.islandSubStep = 2;
          audio.play("catch");
          effects.splash(new THREE.Vector3(sx, sy + 0.3, sz), 1.6);
          hud.toast("💥 来袭恶鱼已被赶跑！按 B 补建最后一段外围安全礁石！", "gold");
          saveGame();
        }
      } else {
        this.islandShark.visible = false;
      }
    } else {
      this.islandShark.visible = false;
    }

    if (showBoat && (this.boatState === "docked_harbor" || this.boatState === "docked_island")) {
      const actor = onIsland || swimming ? playerPos : vesselPos;
      if (Math.hypot(actor.x - this.escortBoat.position.x, actor.z - this.escortBoat.position.z) <= 8.5) {
        if (this.boatState === "docked_harbor") {
          hud.setPrompt("⛵ 【固定登船踏板】按 <b>B</b> 登船随行出海（船长 Buff：拉鱼加速 +25%、收益 +20%）");
        } else if (oq.step === "build_island") {
          const sub = oq.islandSubStep || 0;
          const labels = [
            "🏝️ 船队已备齐主体石料！按 <b>B</b> 补交 1 条鱼 + 1 块石建成第一座安全岛",
            "🦈 恶鱼来袭！靠近或按 <b>B</b> 协助赶走恶鱼",
            "🪨 按 <b>B</b> 补建最后一段外围安全礁石",
            "🐟 按 <b>B</b> 放养船长带来的善鱼苗护岛！",
          ];
          hud.setPrompt(labels[sub] || "⛵ 按 <b>B</b> 随船返回阳光岛");
        } else {
          hud.setPrompt("⛵ 按 <b>B</b> 随船返回阳光岛（已享船长 Buff）");
        }
      }
    }
  }

  _resolveGuideTarget(S, ctx) {
    const oq = S.openingQuest;
    if (!oq || oq.step === "complete") return null;
    const { oceanLife } = ctx;
    const lm = oceanLife?.harborLandmarks;
    const tmp = new THREE.Vector3();
    if (oq.step === "talk_owner") {
      if (oceanLife?.islandOwner) {
        oceanLife.islandOwner.getWorldPosition(tmp);
        return tmp;
      }
      return new THREE.Vector3(-1.85, 1.85, -7.0);
    }
    if (oq.step === "get_rod" || oq.step === "workshop") {
      const ws = oceanLife?.harborInteriors?.find((r) => r.id === "workshop");
      if (ws) { ws.group.getWorldPosition(tmp); tmp.z += 4.6; return tmp; }
    }
    if (oq.step === "f_fish") {
      if (oq.fCaught) {
        if (oceanLife?.islandOwner) {
          oceanLife.islandOwner.getWorldPosition(tmp);
          return tmp;
        }
        return new THREE.Vector3(-1.85, 1.85, -7.0);
      }
      return new THREE.Vector3(0, 1.75, -8.5);
    }
    if (oq.step === "tavern_pk") {
      if (S.fishingDuel?.active && lm?.backPier) {
        lm.backPier.getWorldPosition(tmp);
        return tmp;
      }
      const tv = oceanLife?.harborInteriors?.find((r) => r.id === "tavern");
      if (tv) { tv.group.getWorldPosition(tmp); tmp.z += 2.8; return tmp; }
    }
    if (oq.step === "stone" && lm?.quarryReef) {
      lm.quarryReef.getWorldPosition(tmp);
      return tmp;
    }
    if (oq.step === "wood" && Array.isArray(lm?.driftLogs)) {
      const nextLog = lm.driftLogs.find((d) => !d.collected);
      if (nextLog) { nextLog.mesh.getWorldPosition(tmp); return tmp; }
    }
    if (oq.step === "guard_pier" && this.pierShark.visible) {
      return this.pierShark.position.clone();
    }
    if (oq.step === "escort_boat") {
      if (!oq.escortSaved && this.escortShark.visible) return this.escortShark.position.clone();
      if (lm?.fishVaultBox) { lm.fishVaultBox.getWorldPosition(tmp); return tmp; }
    }
    if (oq.step === "build_island") {
      if (this.boatState === "docked_harbor") return this.escortBoat.position.clone();
      if (oq.islandSubStep === 1 && this.islandShark.visible) return this.islandShark.position.clone();
      return TEACH_ISLAND_POS.clone().setY(1.6);
    }
    return null;
  }

  tryInteractB(ctx) {
    const { S, playerPos, vesselPos, onIsland, swimming, audio, effects, hud, saveGame, events } = ctx;
    const oq = S.openingQuest;
    if (!oq) return false;
    const showBoat = oq.step === "escort_boat" || oq.step === "build_island" || oq.step === "complete";
    if (!showBoat) return false;

    const actor = this.ridingBoat ? this.escortBoat.position : (onIsland || swimming ? playerPos : vesselPos);

    if (oq.step === "build_island" && Math.hypot(actor.x - TEACH_ISLAND_POS.x, actor.z - TEACH_ISLAND_POS.z) <= 28) {
      const sub = oq.islandSubStep || 0;
      if (sub === 0) {
        if (S.inventory.length > 0) S.inventory.pop();
        S.materials.stone = Math.max(0, (S.materials.stone || 1) - 1);
        oq.islandSubStep = 1;
        audio.play("catch");
        effects.splash(TEACH_ISLAND_POS, 1.8);
        hud.toast("🏝️ 你的第一座安全岛建成了！小心——有 1 条恶鱼来袭，快赶走它！", "gold");
        saveGame();
        return true;
      }
      if (sub === 1) {
        oq.islandSubStep = 2;
        this.islandShark.visible = false;
        audio.play("catch");
        hud.toast("💥 恶鱼已被击退！再按 B 补建最后一段外围安全礁石！", "gold");
        saveGame();
        return true;
      }
      if (sub === 2) {
        oq.islandSubStep = 3;
        audio.play("buy");
        hud.toast("🪨 外围安全礁石合龙！按 B 放入善鱼苗激活永久护岛！", "gold");
        saveGame();
        return true;
      }
      if (sub === 3) {
        oq.islandSubStep = 4;
        oq.step = "complete";
        oq.boardingUnlocked = true;
        S.profile.money += 300;
        S.stats.earned += 300;
        events.emit("money", { money: S.profile.money, delta: 300 });
        audio.play("catch");
        hud.toast("🎉 善鱼苗已放养护岛！恭喜获得【阳光岛出航证 + 日常搭船打工资格】+🪙300！按 B 可随船返航！", "gold");
        saveGame();
        return true;
      }
    }

    if (Math.hypot(actor.x - this.escortBoat.position.x, actor.z - this.escortBoat.position.z) <= 10.0) {
      if (this.boatState === "docked_harbor") {
        this.ridingBoat = true;
        this.boatState = "sailing_out";
        this.boatProgress = 0;
        ctx.onBoardEscort?.();
        audio.play("buy");
        hud.toast("⛵ 已站上教学渔船前甲板出发！触发船长 Buff（拉鱼加速 +25%、收益 +20%）！", "gold");
        return true;
      }
      if (this.boatState === "docked_island") {
        this.ridingBoat = true;
        this.boatState = "sailing_back";
        this.boatProgress = 0;
        ctx.onBoardEscort?.();
        audio.play("click");
        hud.toast("⛵ 已登船返航，正在返回阳光岛登船踏板！", "success");
        return true;
      }
    }
    return false;
  }
}
