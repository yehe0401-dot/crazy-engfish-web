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
  // NPC Captain standing visibly on the open front deck beside the passenger spot!
  const captain = new THREE.Group();
  const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.85, 8), new THREE.MeshToonMaterial({ color: 0x26547c, gradientMap: grad }));
  capBody.position.y = 0.55;
  const capHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshToonMaterial({ color: 0xffd1a4, gradientMap: grad }));
  capHead.position.y = 1.18;
  const capHat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.16, 8), new THREE.MeshToonMaterial({ color: 0x1b3a57, gradientMap: grad }));
  capHat.position.y = 1.42;
  captain.add(capBody, capHead, capHat);
  captain.position.set(-0.68, 1.29, 1.45);
  g.add(hull, deck, cabin, beacon, flag, captain);
  g.userData.beacon = beacon;
  g.userData.captain = captain;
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
  // Real Apple Island (苹果岛) Construction Site: already 2999/3000 stones built, only missing the final 1 stone + 1 A-fish!
  const g = new THREE.Group();
  const grad = getToonGradient();
  const sandMat = new THREE.MeshToonMaterial({ color: 0xedd39b, gradientMap: grad });
  const stoneMat = new THREE.MeshToonMaterial({ color: 0x7a8a98, gradientMap: grad });
  const appleMat = new THREE.MeshToonMaterial({ color: 0xe63946, gradientMap: grad });
  const leafMat = new THREE.MeshToonMaterial({ color: 0x4caf50, gradientMap: grad });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.8, 1.6, 18), sandMat);
  base.position.y = 0.25;
  g.add(base);

  // Almost-finished stone foundation ring (2999/3000 stones already laid!)
  for (let i = 0; i < 11; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), stoneMat);
    rock.position.set(Math.cos(a) * 12.2, 0.65, Math.sin(a) * 12.2);
    g.add(rock);
  }

  // Glowing final 3000th stone node beside the site so player can mine the last 1 stone right on location
  const lastStoneNode = new THREE.Group();
  const stoneMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), new THREE.MeshToonMaterial({ color: 0x9fb8cc, gradientMap: grad }));
  const stoneRing = new THREE.Mesh(
    new THREE.RingGeometry(1.6, 2.05, 20),
    new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  stoneRing.rotation.x = -Math.PI / 2;
  stoneRing.position.y = -0.35;
  lastStoneNode.add(stoneMesh, stoneRing);
  lastStoneNode.position.set(13.2, 0.75, 4.5);
  g.add(lastStoneNode);

  // Giant Apple Island Landmark (appears once completed, alongside real S.customIslands Apple Island!)
  const completedGrp = new THREE.Group();
  const appleBody = new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 12), appleMat);
  appleBody.position.set(0, 4.8, 0);
  appleBody.scale.set(1.08, 0.95, 1.08);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.2, 6), new THREE.MeshToonMaterial({ color: 0x6d4c41, gradientMap: grad }));
  stem.position.set(0, 7.2, 0);
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.4, 6), leafMat);
  leaf.position.set(0.75, 7.15, 0);
  leaf.rotation.z = -0.85;
  completedGrp.add(appleBody, stem, leaf);
  completedGrp.visible = false;
  g.add(completedGrp);

  const reefRing = new THREE.Group();
  reefRing.visible = false;
  g.add(reefRing);

  const fryGroup = new THREE.Group();
  const fryList = [];
  fryGroup.visible = false;
  g.add(fryGroup);

  g.position.copy(TEACH_ISLAND_POS);
  return { root: g, completedGrp, reefRing, fryGroup, fryList, lastStoneNode };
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
    this._lastTrackerKey = "";
    this._tmpGuidePos = new THREE.Vector3();
  }

  getCrewBuffActive() {
    return this.ridingBoat;
  }

  /** World position on top of the escort boat's open front deck beside the NPC captain. */
  getPassengerDeckPos(out = new THREE.Vector3()) {
    const yaw = this.escortBoat.rotation.y || 0;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return out.set(
      this.escortBoat.position.x + fx * 1.85 + rx * 0.62,
      this.escortBoat.position.y + 1.30,
      this.escortBoat.position.z + fz * 1.85 + rz * 0.62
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
    if (!oq || oq.step === "complete" || oq.step === "free_explore" || S.freeOpeningMode) {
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
          ? "每一种鱼都藏着英语知识！走到前码头发光钓位，按 E 试着钓起一条 F 属性鱼！"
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
        `开场主线 8/8 · 乘船建成 Apple 岛（苹果岛）`,
        this.boatState === "docked_harbor"
          ? "走到渔船旁按 B 站上甲板随船出发，直奔 Apple 岛工地（已备 2999/3000 石块，只差最后 1 块石 + 1 条 A 鱼）！"
          : `Apple 岛工地：石料 ${((S.materials?.stone || 0) >= 1 || oq.appleStoneReady) ? "3000/3000 ✅" : "2999/3000（按 B 采旁侧发光石）"} · A 属性鱼 ${oq.appleFishCaught ? "1/1 ✅" : "0/1（附近按 E 钓 1 条 A 鱼）"} —— 齐了按 B 建成 Apple 岛！`,
      ],
    };
    const [title, desc] = steps[oq.step] || ["开场主线", "按提示探索阳光岛"];
    const key = title + "|" + desc;
    if (this._lastTrackerKey === key) return;
    this._lastTrackerKey = key;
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
            hud.toast("🍎 已抵达【Apple 岛】真实建岛工地！工地已砌好 2999/3000 块石料，补上最后 1 块石 + 钓 1 条 A 属性鱼，按 B 即可建成 Apple 岛！", "gold");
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

    const appleBuilt = oq.step === "complete" || Boolean(S.customIslands?.some((ci) => ci.id === "custom_apple_island"));
    const showIsland = oq.step === "build_island" && !appleBuilt;
    this.island.root.visible = showIsland;
    this.islandShark.visible = false;
    if (showIsland) {
      const hasStone = (S.materials?.stone || 0) >= 1 || Boolean(oq.appleStoneReady);
      if (this.island.lastStoneNode) {
        this.island.lastStoneNode.visible = !hasStone;
        this.island.lastStoneNode.rotation.y += dt * 1.2;
      }
    }

    if (showBoat && !this.ridingBoat && (this.boatState === "docked_harbor" || this.boatState === "docked_island")) {
      const actor = onIsland || swimming ? playerPos : vesselPos;
      const distToSite = Math.hypot(actor.x - TEACH_ISLAND_POS.x, actor.z - TEACH_ISLAND_POS.z);
      const distToBoat = Math.hypot(actor.x - this.escortBoat.position.x, actor.z - this.escortBoat.position.z);
      if (oq.step === "build_island" && this.boatState === "docked_island" && distToSite <= 32) {
        const hasStone = (S.materials?.stone || 0) >= 1 || Boolean(oq.appleStoneReady);
        const hasAFish = Boolean(oq.appleFishCaught);
        if (hasStone && hasAFish) {
          hud.setPrompt("🍎 【Apple 岛工地】材料已齐（3000/3000 石 + A 鱼）！按 <b>B</b> 正式建成 Apple 岛！");
        } else if (!hasStone) {
          hud.setPrompt("🪨 【Apple 岛工地 2999/3000 石】按 <b>B</b> 补采最后 1 块石料（还差 1 条 A 鱼请按 E 抛竿）");
        } else {
          hud.setPrompt("🎣 【Apple 岛工地】石料已满 3000/3000！在周边海面按 <b>E</b> 钓 1 条 A 属性鱼即可建成 Apple 岛！");
        }
      } else if (distToBoat <= 10.5) {
        if (this.boatState === "docked_harbor") {
          hud.setPrompt("⛵ 【护航渔船】按 <b>B</b> 站上甲板随船直奔 Apple 岛工地（船长 Buff：拉鱼 +25%、收益 +20%）");
        } else {
          hud.setPrompt("⛵ 按 <b>B</b> 站上甲板随船返回阳光岛");
        }
      }
    }
  }

  _resolveGuideTarget(S, ctx) {
    const oq = S.openingQuest;
    if (!oq || oq.step === "complete") return null;
    const { oceanLife } = ctx;
    const lm = oceanLife?.harborLandmarks;
    const tmp = this._tmpGuidePos;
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

    if (oq.step === "build_island" && !this.ridingBoat && this.boatState === "docked_island" &&
        Math.hypot(actor.x - TEACH_ISLAND_POS.x, actor.z - TEACH_ISLAND_POS.z) <= 32) {
      const hasStone = (S.materials?.stone || 0) >= 1 || Boolean(oq.appleStoneReady);
      if (!hasStone) {
        oq.appleStoneReady = true;
        S.materials.stone = (S.materials.stone || 0) + 1;
        events.emit("materials");
        audio.play("buy");
        hud.toast(oq.appleFishCaught
          ? "🪨 已采到第 3000 块石料（3000/3000）！A 属性鱼也已就位，再按 B 正式建成 Apple 岛！"
          : "🪨 已采到第 3000 块石料（3000/3000）！现在在周边海面按 E 钓最后 1 条 A 属性鱼吧！", "gold");
        saveGame();
        return true;
      }
      if (!oq.appleFishCaught) {
        hud.toast("🎣 石料已满 3000/3000！还差最后 1 条 A 属性鱼，面向海面长按 E 抛竿即可钓到！", "warn");
        return true;
      }
      // Both 3000/3000 stone + 1 A-fish ready -> officially build REAL Apple Island!
      S.materials.stone = Math.max(0, (S.materials.stone || 1) - 1);
      const aIdx = S.inventory.findIndex((f) => String(f.letter || "").toUpperCase() === "A");
      if (aIdx >= 0) S.inventory.splice(aIdx, 1);
      events.emit("inventory");
      events.emit("materials");
      oq.islandSubStep = 4;
      oq.step = "complete";
      oq.boardingUnlocked = true;
      S.profile.money += 300;
      S.stats.earned += 300;
      events.emit("money", { money: S.profile.money, delta: 300 });
      ctx.onCompleteAppleIsland?.(TEACH_ISLAND_POS);
      audio.play("legendary");
      effects.splash(TEACH_ISLAND_POS, 2.0);
      hud.toast("🍎 恭喜正式建成真实【Apple 岛 · 苹果岛】（3000 石 + A 鱼合龙）！获得 +🪙300，已永久录入世界海图！", "gold");
      saveGame();
      return true;
    }

    if (!this.ridingBoat && Math.hypot(actor.x - this.escortBoat.position.x, actor.z - this.escortBoat.position.z) <= 10.5) {
      if (this.boatState === "docked_harbor") {
        this.ridingBoat = true;
        this.boatState = "sailing_out";
        this.boatProgress = 0;
        ctx.onBoardEscort?.();
        audio.play("buy");
        hud.toast("⛵ 已站上护航渔船前甲板出发，直奔 Apple 岛工地！触发船长 Buff（拉鱼 +25%、收益 +20%）！", "gold");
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
