// Party Animals (野兽派对) inspired plushy, bouncy, cel-shaded 3D Angler character
// with WASD / Arrow movement, springy waddle/flop/jump physics, Zelda Link tunic & cap,
// and 3 switchable cute animal skins (柴犬勇者 / 软萌垂耳兔 / 橘猫水手).

import * as THREE from "three";
import { isEditableInput } from "../systems/interactionRouter.js";
import { buildingColliders } from "../systems/buildingColliderRegistry.js";
import { getToonGradient } from "../core/scene.js";
import { loadGLB } from "../world/assetLoader.js";
import { clamp, lerp } from "../utils/utils.js";
import { createContactShadowMaterial, createContactShadowDisc, getContactShadowOpacity } from "../world/contactShadows.js";
import { loadZeldaExactGLB, ZELDA_ASSETS } from "../zeldaGame/zeldaAssetHub.js";

export const ANIMAL_SKINS = [
  {
    id: "shiba",
    name: "柴犬摸鱼王",
    skillName: "铁头护体",
    skillDesc: "撞击海怪与礁石时耐久损耗 -28%",
    passives: { ramWearMult: 0.72 },
    fur: 0xe8a44c,
    belly: 0xfff3dc,
    earInner: 0xd97d54,
    earStyle: "pointy",
    tunic: 0x3da854,
    cap: 0x35964a,
    scarf: 0xd94848,
  },
  {
    id: "bunny",
    name: "软萌垂耳兔",
    skillName: "疾风兔影",
    skillDesc: "所有船只与冲浪板航速 +22%",
    passives: { speedMult: 1.22 },
    fur: 0xf7f2ea,
    belly: 0xffffff,
    earInner: 0xffa8be,
    earStyle: "floppy",
    tunic: 0x3498db,
    cap: 0x2b82bd,
    scarf: 0xf0ca6b,
  },
  {
    id: "cat",
    name: "橘猫水手",
    skillName: "招财猫爪",
    skillDesc: "岛上卖鱼与卖木桶价格 +25%",
    passives: { sellMult: 1.25 },
    fur: 0xf09246,
    belly: 0xfff5e0,
    earInner: 0xf28c8c,
    earStyle: "cat",
    tunic: 0x2f8f7b,
    cap: 0x247362,
    scarf: 0x4ee6ff,
  },
  {
    id: "hero_m",
    name: "海风小狐狸",
    skillName: "钓鱼大师",
    skillDesc: "咬钩等待缩短 22%，控鱼稳度 +18%",
    passives: { biteSpeedMult: 0.78, controlMult: 1.18 },
    fur: 0xd96b38,
    belly: 0xfff6e5,
    earInner: 0x3b2c26,
    earStyle: "pointy",
    tunic: 0x2a6fb8,
    cap: 0x1e538f,
    scarf: 0xffd54f,
  },
  {
    id: "hero_f",
    name: "云朵小海獭",
    skillName: "幸运海风",
    skillDesc: "打捞物资 45% 概率额外+1，鱼篓容量 +5条",
    passives: { salvageBonusChance: 0.45, bagBonus: 5 },
    fur: 0xc2956e,
    belly: 0xfff3e0,
    earInner: 0xff9eb5,
    earStyle: "cat",
    tunic: 0xe05a7a,
    cap: 0xc44564,
    scarf: 0x6ef0ff,
  },
];

function toon(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: getToonGradient() });
}

/**
 * Shared full-detail Party Animals character builder used by BOTH the player AND island NPC anglers
 * (full tunic, belt, gold buckle, backpack + bedroll, scarf, cute muzzle, rosy cheeks, ears, arms, legs, fluffy tail!).
 */
export function buildCuteAnimalRig(skin, { contactShadow = true } = {}) {
  const root = new THREE.Group();
  // VISUAL_P0-3: shared soft ground disc so NPCs never look like they float when realtime shadows drop out
  if (contactShadow) root.add(createContactShadowDisc(0.95, 0.02));
  const furMat = toon(skin.fur);
  const bellyMat = toon(skin.belly);
  const earInnerMat = toon(skin.earInner);
  const tunicMat = toon(skin.tunic);
  const capMat = toon(skin.cap);
  const scarfMat = toon(skin.scarf);
  const beltMat = toon(0x5c3a21);
  const buckleMat = toon(0xf5cf62);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x101820 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const noseMat = toon(0x241c1a);
  const cheekMat = toon(0xff8e9e);

  const torso = new THREE.Group();
  torso.position.y = 0.52;
  root.add(torso);

  const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), tunicMat);
  bodyMesh.scale.set(1.02, 1.08, 0.94);
  torso.add(bodyMesh);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.41, 0.24, 14), tunicMat);
  skirt.position.y = -0.22;
  torso.add(skirt);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 16), beltMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = -0.11;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.06), buckleMat);
  buckle.position.set(0, -0.11, -0.35);
  torso.add(belt, buckle);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.2), beltMat);
  pack.position.set(0, 0.04, 0.32);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), buckleMat);
  flap.position.set(0, 0.18, 0.32);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 10), scarfMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.26, 0.32);
  torso.add(pack, flap, bedroll);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.3;
  torso.add(scarf);

  const head = new THREE.Group();
  head.position.set(0, 0.54, -0.02);
  torso.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), furMat);
  headMesh.scale.set(1.08, 0.96, 1.02);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bellyMat);
  muzzle.scale.set(1.2, 0.85, 0.95);
  muzzle.position.set(0, -0.06, -0.28);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), noseMat);
  nose.scale.set(1.2, 0.85, 0.8);
  nose.position.set(0, -0.01, -0.42);
  head.add(headMesh, muzzle, nose);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), eyeMat);
    eye.position.set(s * 0.15, 0.05, -0.31);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), shineMat);
    shine.position.set(s * 0.14, 0.07, -0.355);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), cheekMat);
    cheek.scale.set(1.2, 0.7, 0.5);
    cheek.position.set(s * 0.24, -0.05, -0.24);
    head.add(eye, shine, cheek);

    const earPivot = new THREE.Group();
    if (skin.earStyle === "floppy") {
      earPivot.position.set(s * 0.28, 0.22, 0.02);
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 6, 8), furMat);
      ear.position.set(s * 0.06, -0.14, 0.04);
      ear.rotation.z = s * -0.28;
      earPivot.add(ear);
    } else {
      earPivot.position.set(s * 0.22, 0.26, 0.0);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), furMat);
      ear.position.y = 0.11;
      ear.rotation.z = s * -0.26;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 6), earInnerMat);
      inner.position.set(0, 0.1, -0.03);
      inner.rotation.z = s * -0.26;
      earPivot.add(ear, inner);
    }
    head.add(earPivot);
  }

  // Sailor / Angler Cap
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.26, 0.04);
  const capBrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 16), bellyMat);
  capBrim.rotation.x = Math.PI / 2;
  const capCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 12), capMat);
  capCone.position.set(0, 0.18, 0.06);
  capCone.rotation.x = -0.35;
  capGroup.add(capBrim, capCone);
  head.add(capGroup);

  // ZELDA_REBOOT_V2: Replace crude NPC cone cap with sculpted coastal sailor hat on Web HQ!
  loadZeldaExactGLB(ZELDA_ASSETS.npcHat).then((hat) => {
    if (!hat || !torso.parent) return;
    hat.position.set(0, -0.52, 0);
    torso.add(hat);
    capGroup.visible = false;
  });

  // Chubby arms & boots
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 6, 8), furMat);
    arm.position.set(s * 0.41, 0.08, s > 0 ? -0.1 : 0);
    arm.rotation.z = s * 0.35;
    if (s > 0) arm.rotation.x = -0.55;
    torso.add(arm);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.14, 6, 8), beltMat);
    leg.position.set(s * 0.16, 0.15, 0);
    root.add(leg);
  }

  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bellyMat);
  tail.scale.set(0.85, 0.85, 1.35);
  tail.position.set(0, -0.16, 0.42);
  torso.add(tail);

  return root;
}

export class PlayerController {
  constructor(parentNode) {
    this.parentNode = parentNode;
    this.skinIndex = 0;

    this.root = new THREE.Group();
    // Cute striped swim ring shown automatically when swimming in the ocean!
    this.swimRing = new THREE.Group();
    const ringMain = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.14, 10, 22),
      new THREE.MeshToonMaterial({ color: 0xff7043, gradientMap: getToonGradient() })
    );
    ringMain.rotation.x = Math.PI / 2;
    this.swimRing.add(ringMain);
    const stripeMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getToonGradient() });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.042, 8, 12), stripeMat);
      band.position.set(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46);
      band.rotation.y = -a;
      this.swimRing.add(band);
    }
    this.swimRing.position.set(0, 0.62, 0);
    this.swimRing.visible = false;
    this.root.add(this.swimRing);
    parentNode.add(this.root);

    // Shared procedural contact shadow (visible on island & deck, fades on jump, hidden in water).
    // Opacity follows realtime-shadow state: subtle with sun shadows, stronger on low quality / perf fallback.
    this.contactShadowMat = createContactShadowMaterial();
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), this.contactShadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, 0.03, 0);
    this.contactShadow.renderOrder = 2;
    this.contactShadow.castShadow = false;
    this.contactShadow.receiveShadow = false;
    this.root.add(this.contactShadow);

    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    // Walkable-surface position stays separate from the airborne model transform.
    this.position = new THREE.Vector3();
    this.facingYaw = 0; // 0 = facing -Z (toward water)
    this.targetFacingYaw = 0;

    // Walkable region set by active location
    this.bounds = { minX: -1.1, maxX: 1.1, minZ: -3.5, maxZ: 8.5, y: 0.66 };
    this.extraZones = []; // optional secondary rectangles (e.g. shoreline meadow)
    this.obstacles = []; // solid 2D AABB wall & counter colliders { minX, maxX, minZ, maxZ }

    // Movement & Party Animals physics state
    this.keys = { w: false, a: false, s: false, d: false, shift: false };
    this.vel = new THREE.Vector3();
    this.waddleT = 0;
    this.idleT = 0;
    this.jumpY = 0;
    this.jumpVel = 0;
    this.squash = 1;
    this.strain = 0; // 0..1 lean-back while fighting a fish
    this.celebrateT = 0;
    this.isSitting = false;
    this.sitSeat = null;
    this.sitStandPos = null;
    this.sitT = 0;
    this.isHoldingBook = false;
    this.bookT = 0;
    this.magicBookGroup = null;

    // Anchor where the fishing rod handle attaches in character's right paw
    this.handAnchor = new THREE.Object3D();
    this.mixer = null;
    this.actions = {};
    this.activeActionName = "";
    this.xrayGroup = null;

    this.buildCharacter();
    this.bindKeys();
  }

  bindKeys() {
    const mapKey = (code, down) => {
      if (code === "KeyW" || code === "ArrowUp") this.keys.w = down;
      if (code === "KeyS" || code === "ArrowDown") this.keys.s = down;
      if (code === "KeyA" || code === "ArrowLeft") this.keys.a = down;
      if (code === "KeyD" || code === "ArrowRight") this.keys.d = down;
      if (code === "ShiftLeft" || code === "ShiftRight") this.keys.shift = down;
    };
    window.addEventListener("keydown", (e) => {
      if (isEditableInput(e.target) || (typeof window !== "undefined" && window.__isWorldInputBlocked?.())) {
        this.keys.w = this.keys.a = this.keys.s = this.keys.d = this.keys.shift = false;
        return;
      }
      mapKey(e.code, true);
    });
    window.addEventListener("keyup", (e) => mapKey(e.code, false));
    window.addEventListener("blur", () => {
      this.keys.w = this.keys.a = this.keys.s = this.keys.d = this.keys.shift = false;
    });
  }

  sitDown(seat) {
    if (!seat) return false;
    this.sitStandPos = this.position.clone();
    this.isSitting = true;
    this.sitSeat = seat;
    this.sitT = 0;
    this.vel.set(0, 0, 0);
    this.jumpY = 0;
    this.jumpVel = 0;
    this.position.set(seat.x, seat.y, seat.z);
    if (typeof seat.yaw === "number") {
      this.facingYaw = seat.yaw;
      this.targetFacingYaw = seat.yaw;
    }
    this.root.position.copy(this.position);
    this.root.rotation.y = -this.facingYaw;
    return true;
  }

  standUp() {
    if (!this.isSitting) return false;
    const restore = this.sitStandPos;
    this.isSitting = false;
    this.sitSeat = null;
    this.sitStandPos = null;
    if (restore) {
      this.position.copy(restore);
      this.root.position.copy(this.position);
    }
    this.squash = 0.88;
    return true;
  }

  _ensureMagicBookMesh() {
    if (!this.bodyPivot) return null;
    if (this.magicBookGroup && this.magicBookGroup.parent === this.bodyPivot) return this.magicBookGroup;
    const g = new THREE.Group();
    g.name = "player_magic_book";
    const coverMat = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
    const pageMat = new THREE.MeshLambertMaterial({ color: 0xfef9c3 });
    const goldMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x78350f });

    // Spine
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.34), goldMat);
    g.add(spine);
    // Left cover & page (opened at readable V-angle)
    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.34), coverMat);
    leftCover.position.set(-0.13, 0.03, 0);
    leftCover.rotation.z = -0.28;
    g.add(leftCover);
    const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.3), pageMat);
    leftPage.position.set(-0.125, 0.052, 0);
    leftPage.rotation.z = -0.28;
    g.add(leftPage);
    // Right cover & page
    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.34), coverMat);
    rightCover.position.set(0.13, 0.03, 0);
    rightCover.rotation.z = 0.28;
    g.add(rightCover);
    const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.3), pageMat);
    rightPage.position.set(0.125, 0.052, 0);
    rightPage.rotation.z = 0.28;
    g.add(rightPage);
    // Glowing magic gem hovering slightly above the open pages
    const gem = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), goldMat);
    gem.position.set(0, 0.17, 0);
    gem.name = "magic_book_gem";
    g.add(gem);

    g.position.set(0, 0.78, -0.82);
    g.rotation.set(0.36, 0, 0);
    g.visible = Boolean(this.isHoldingBook);
    this.bodyPivot.add(g);
    this.magicBookGroup = g;
    return g;
  }

  setHoldingBook(active) {
    const next = Boolean(active);
    if (next && this.isSitting) this.standUp();
    this.isHoldingBook = next;
    this.bookT = 0;
    const g = this._ensureMagicBookMesh();
    if (g) g.visible = next;
    if (next) this.squash = 0.9;
    return this.isHoldingBook;
  }

  hop() {
    if (this.isHoldingBook) this.setHoldingBook(false);
    if (this.isSitting) {
      this.standUp();
    }
    if (this.jumpY <= 0.01 && this.jumpVel <= 0) {
      this.jumpVel = 7.5;
      this.squash = 0.78;
    }
  }

  celebrate() {
    this.celebrateT = 1.6;
    this.hop();
  }

  cycleSkin() {
    this.skinIndex = (this.skinIndex + 1) % ANIMAL_SKINS.length;
    this.buildCharacter();
    this.hop();
    return ANIMAL_SKINS[this.skinIndex];
  }

  setCustomSkin(skinObj) {
    this.customSkin = skinObj || null;
    if (typeof skinObj?.legacySkinIndex === "number") {
      this.skinIndex = ((skinObj.legacySkinIndex % ANIMAL_SKINS.length) + ANIMAL_SKINS.length) % ANIMAL_SKINS.length;
    }
    this.buildCharacter();
    if (skinObj?.proportion && this.bodyPivot) {
      this.bodyPivot.scale.set(
        skinObj.proportion.x || 1,
        skinObj.proportion.y || 1,
        skinObj.proportion.z || 1
      );
    } else if (this.bodyPivot) {
      this.bodyPivot.scale.set(1, 1, 1);
    }
    return this.customSkin || ANIMAL_SKINS[this.skinIndex];
  }

  setSkinIndex(idx) {
    const safe = ((idx % ANIMAL_SKINS.length) + ANIMAL_SKINS.length) % ANIMAL_SKINS.length;
    if (safe !== this.skinIndex) {
      this.skinIndex = safe;
      this.buildCharacter();
    }
    return ANIMAL_SKINS[this.skinIndex];
  }

  get currentSkin() {
    return ANIMAL_SKINS[this.skinIndex];
  }

  buildCharacter() {
    while (this.bodyPivot.children.length > 0) {
      this.bodyPivot.remove(this.bodyPivot.children[0]);
    }
    this.mixer = null;
    this.actions = {};
    this.activeActionName = "";
    this.xrayGroup = null;
    const skin = this.customSkin || ANIMAL_SKINS[this.skinIndex];

    // If this skin uses a real sculpted 3D character GLB (or our unified Link's Awakening Toy-Diorama Chibi Hero!):
    const dioramaHeroUrl = "./assets/hq/diorama/hero_chibi_angler.glb";
    if (skin.glb || typeof window !== "undefined") {
      this.torso = new THREE.Group();
      this.torso.position.y = 0.0;
      this.bodyPivot.add(this.torso);
      this.head = new THREE.Group();
      this.ears = [];
      this.capPivot = new THREE.Group();
      this.leftArm = new THREE.Group();
      this.rightArm = new THREE.Group();
      this.leftLeg = new THREE.Group();
      this.rightLeg = new THREE.Group();
      this.tail = new THREE.Group();
      this.handAnchor.position.set(0.46, 0.72, -0.22);
      this.torso.add(this.handAnchor);

      const expectedSkinId = skin.id;
      const glbUrl = skin.glb || dioramaHeroUrl;
      const isDioramaChibi = !skin.glb;
      loadGLB(glbUrl, isDioramaChibi ? { targetHeight: 1.88, preservePivot: true } : { targetHeight: 1.78, rotY: Math.PI }).then((model) => {
        if (!model || !this.torso.parent || this.currentSkin.id !== expectedSkinId) return;
        this.torso.add(model);
        if (isDioramaChibi) {
          // Bind bouncy Link's Awakening / Animal Crossing limb pivots straight to our Blender 5.3 named sub-objects!
          const h = model.getObjectByName("HeroHead");
          const al = model.getObjectByName("HeroArmL");
          const ar = model.getObjectByName("HeroArmR");
          const ll = model.getObjectByName("HeroLegL");
          const lr = model.getObjectByName("HeroLegR");
          if (h) this.head = h;
          if (al) this.leftArm = al;
          if (ar) this.rightArm = ar;
          if (ll) this.leftLeg = ll;
          if (lr) this.rightLeg = lr;
          // Subtle skin-specific tunic & scarf tint so all 5 selectable skins look distinct yet 100% cohesive!
          model.traverse((o) => {
            if (!o.isMesh || !o.material) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              const nm = String(m.name || "");
              if (nm.startsWith("Tunic") && typeof skin.tunic === "number") m.color.setHex(skin.tunic);
              if (nm.startsWith("Scarf") && typeof skin.scarf === "number") m.color.setHex(skin.scarf);
            }
          });
        }
        const clips = model.userData.animations || [];
        if (clips.length) {
          this.mixer = new THREE.AnimationMixer(model);
          for (const clipName of ["idle", "walk", "sprint", "jump", "emote-yes"]) {
            const clip = clips.find((c) => c.name === clipName);
            if (clip) this.actions[clipName] = this.mixer.clipAction(clip);
          }
          if (this.actions.idle) {
            this.actions.idle.play();
            this.activeActionName = "idle";
          }
        }
        this._attachXrayProxy(this.torso, 0.78, 0.34);
      });
      return;
    }

    const furMat = toon(skin.fur);
    const bellyMat = toon(skin.belly);
    const earInnerMat = toon(skin.earInner);
    const tunicMat = toon(skin.tunic);
    const capMat = toon(skin.cap);
    const scarfMat = toon(skin.scarf);
    const beltMat = toon(0x5c3a21);
    const buckleMat = toon(0xf5cf62);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x101820 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const noseMat = toon(0x241c1a);
    const cheekMat = toon(0xff8e9e);

    // --- Chubby plush torso (Zelda Link green tunic) ---
    this.torso = new THREE.Group();
    this.torso.position.y = 0.52;
    this.bodyPivot.add(this.torso);

    const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), tunicMat);
    bodyMesh.scale.set(1.02, 1.08, 0.94);
    bodyMesh.castShadow = true;
    this.torso.add(bodyMesh);

    // Tunic skirt flare
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.41, 0.24, 14), tunicMat);
    skirt.position.y = -0.22;
    skirt.castShadow = true;
    this.torso.add(skirt);

    // Adventurer belt + gold buckle
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 18), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = -0.11;
    this.torso.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.06), buckleMat);
    buckle.position.set(0, -0.11, -0.35);
    this.torso.add(buckle);

    // Adventurer leather backpack + rolled map on the back so 3rd-person view looks detailed & charming!
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.2), beltMat);
    pack.position.set(0, 0.04, 0.32);
    pack.castShadow = true;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), buckleMat);
    flap.position.set(0, 0.18, 0.32);
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 10), scarfMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.26, 0.32);
    this.torso.add(pack, flap, bedroll);

    // Cute scarf / collar
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.3;
    this.torso.add(scarf);

    // --- Big plush Party Animals head ---
    this.head = new THREE.Group();
    this.head.position.set(0, 0.54, -0.02);
    this.torso.add(this.head);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), furMat);
    headMesh.scale.set(1.08, 0.96, 1.02);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    // Chubby muzzle / snout (facing -Z)
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), bellyMat);
    muzzle.scale.set(1.2, 0.85, 0.95);
    muzzle.position.set(0, -0.06, -0.28);
    this.head.add(muzzle);

    // Button nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), noseMat);
    nose.scale.set(1.2, 0.85, 0.8);
    nose.position.set(0, -0.01, -0.42);
    this.head.add(nose);

    // Glossy cute eyes & rosy cheeks
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), eyeMat);
      eye.position.set(s * 0.15, 0.05, -0.31);
      this.head.add(eye);

      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), shineMat);
      shine.position.set(s * 0.14, 0.07, -0.355);
      this.head.add(shine);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), cheekMat);
      cheek.scale.set(1.1, 0.65, 0.4);
      cheek.position.set(s * 0.24, -0.05, -0.26);
      this.head.add(cheek);
    }

    // Ears (springy!)
    this.ears = [];
    for (const s of [-1, 1]) {
      const earPivot = new THREE.Group();
      if (skin.earStyle === "floppy") {
        earPivot.position.set(s * 0.31, 0.12, 0.02);
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 6, 10), furMat);
        ear.position.y = -0.14;
        ear.rotation.z = s * 0.22;
        ear.castShadow = true;
        earPivot.add(ear);
      } else {
        earPivot.position.set(s * 0.22, 0.26, -0.02);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), furMat);
        ear.position.y = 0.09;
        ear.rotation.z = -s * 0.32;
        ear.castShadow = true;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 6), earInnerMat);
        inner.position.set(0, 0.07, -0.04);
        inner.rotation.z = -s * 0.32;
        earPivot.add(ear, inner);
      }
      this.head.add(earPivot);
      this.ears.push(earPivot);
    }

    // Zelda Link Pointy Adventurer Cap
    this.capPivot = new THREE.Group();
    this.capPivot.position.set(0, 0.25, 0.06);
    this.head.add(this.capPivot);

    const capBrim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 18), buckleMat);
    capBrim.rotation.x = Math.PI / 2 - 0.18;
    this.capPivot.add(capBrim);

    const capCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.62, 12), capMat);
    capCone.position.set(0, 0.22, 0.16);
    capCone.rotation.x = 0.72;
    capCone.castShadow = true;
    this.capPivot.add(capCone);

    // ZELDA_REBOOT: Swap crude cone cap & blocky backpack for Blender 5.3 woven adventurer straw hat,
    // flowing crimson seaside cape & wicker fishing creel on Web HQ!
    const targetTorso = this.torso;
    const legacyCap = this.capPivot;
    loadZeldaExactGLB(ZELDA_ASSETS.heroOutfit).then((outfit) => {
      if (!outfit || !targetTorso.parent || this.torso !== targetTorso) return;
      outfit.position.set(0, -0.52, 0);
      outfit.scale.setScalar(1.0);
      targetTorso.add(outfit);
      if (legacyCap) legacyCap.visible = false;
      pack.visible = false;
      flap.visible = false;
      bedroll.visible = false;
    });

    // --- Stubby plush arms ---
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.36, 0.16, -0.02);
    const lPaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.2, 6, 10), furMat);
    lPaw.position.y = -0.12;
    lPaw.rotation.z = 0.28;
    lPaw.castShadow = true;
    this.leftArm.add(lPaw);
    this.torso.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.36, 0.16, -0.05);
    const rPaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.2, 6, 10), furMat);
    rPaw.position.set(0, -0.06, -0.1);
    rPaw.rotation.x = -1.1;
    rPaw.castShadow = true;
    this.rightArm.add(rPaw);

    // Attach rod hand anchor to right paw
    this.handAnchor.position.set(0.04, -0.02, -0.22);
    this.rightArm.add(this.handAnchor);
    this.torso.add(this.rightArm);

    // --- Stubby plush legs ---
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.15, 0.24, 0);
    const lFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.14, 6, 10), furMat);
    lFoot.position.y = -0.12;
    lFoot.castShadow = true;
    this.leftLeg.add(lFoot);
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.15, 0.24, 0);
    const rFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.14, 6, 10), furMat);
    rFoot.position.y = -0.12;
    rFoot.castShadow = true;
    this.rightLeg.add(rFoot);
    this.bodyPivot.add(this.rightLeg);

    // --- Fluffy wagging tail ---
    this.tail = new THREE.Group();
    this.tail.position.set(0, -0.16, 0.34);
    const tailMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bellyMat);
    tailMesh.scale.set(0.85, 0.85, 1.35);
    tailMesh.position.z = 0.08;
    this.tail.add(tailMesh);
    this.torso.add(this.tail);

    // --- X-Ray See-Through Silhouette (透视轮廓：被船舱/船帆遮挡时自动发光透视！) ---
    this._attachXrayProxy(this.torso, 0.25, 0.42);
  }

  _attachXrayProxy(parent, centerY = 0.25, radius = 0.36) {
    const g = new THREE.Group();
    g.visible = false; // ONLY shown when camera raycast confirms the ship is actually occluding the character!
    const xrayMat = new THREE.MeshBasicMaterial({
      color: 0x62f5ff,
      transparent: true,
      opacity: 0.42,
      depthTest: false,
      depthWrite: false,
    });
    const bodySil = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.82, 0.44, 6, 12), xrayMat);
    bodySil.position.y = centerY;
    bodySil.renderOrder = 25;
    const headSil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.78, 12, 10), xrayMat);
    headSil.position.y = centerY + 0.54;
    headSil.renderOrder = 25;
    g.add(bodySil, headSil);
    parent.add(g);
    this.xrayGroup = g;
  }

  setOccluded(occluded) {
    if (this.xrayGroup) this.xrayGroup.visible = Boolean(occluded);
  }

  _playGlbAction(name) {
    if (!this.mixer || this.activeActionName === name) return;
    const next = this.actions[name] || this.actions.idle;
    if (!next) return;
    const prev = this.actions[this.activeActionName];
    next.reset().fadeIn(0.15).play();
    if (prev && prev !== next) prev.fadeOut(0.15);
    this.activeActionName = name;
  }

  /** Called when traveling to a new fishing spot. */
  setSpawn(spot, walkBounds, extraZones = []) {
    this.position.copy(spot);
    this.root.position.copy(spot);
    this.bounds = walkBounds || {
      minX: spot.x - 1.1,
      maxX: spot.x + 1.1,
      minZ: spot.z - 1.2,
      maxZ: spot.z + 9.0,
      y: spot.y,
    };
    this.extraZones = extraZones;
    this.facingYaw = 0;
    this.targetFacingYaw = 0;
    this.root.rotation.y = 0;
    this.vel.set(0, 0, 0);
    this.jumpY = 0;
    this.jumpVel = 0;
  }

  /** Tapered boat-hull clamping so character NEVER clips out tapered V-shaped bows or sterns! */
  _clampToTaperedRect(nx, nz, r) {
    const cz = clamp(nz, r.minZ, r.maxZ);
    const spanZ = Math.max(0.01, r.maxZ - r.minZ);
    const t = (cz - r.minZ) / spanZ; // 0 = bow (front), 1 = stern (rear)
    const bowTaper = r.bowTaper ?? 1.0;
    const sternTaper = r.sternTaper ?? 1.0;

    let widthFactor = 1.0;
    if (t < 0.38) {
      // Smooth curved bow taper matching real boat prows
      const k = t / 0.38;
      widthFactor = lerp(bowTaper, 1.0, Math.pow(k, 0.65));
    } else if (t > 0.78) {
      const k = (t - 0.78) / 0.22;
      widthFactor = lerp(1.0, sternTaper, k * k);
    }

    const halfW = ((r.maxX - r.minX) * 0.5) * widthFactor;
    const midX = (r.minX + r.maxX) * 0.5;
    const cx = clamp(nx, midX - halfW, midX + halfW);
    return { x: cx, z: cz, y: r.y };
  }

  setObstacles(list = []) {
    this.obstacles = Array.isArray(list) ? list : [];
  }

  /** Keeps character cleanly inside the boat deck / island AND prevents clipping through solid house walls. */
  clampToWalkable(nx, nz) {
    let best;
    if (!this.extraZones.length) {
      best = this._clampToTaperedRect(nx, nz, this.bounds);
    } else {
      const all = [this.bounds, ...this.extraZones];
      best = null;
      let bestD2 = Infinity;
      for (const r of all) {
        const pt = this._clampToTaperedRect(nx, nz, r);
        const d2 = (pt.x - nx) * (pt.x - nx) + (pt.z - nz) * (pt.z - nz);
        if (d2 < bestD2) {
          bestD2 = d2;
          best = pt;
        }
      }
    }
    if (this.obstacles.length && best) {
      const rad = 0.42;
      for (let pass = 0; pass < 2; pass++) {
        for (const o of this.obstacles) {
          // TASK 09: Respect Y-axis height intervals so L3 Lighthouse/Pavilion never block L2 ground underneath!
          if (typeof o.minY === "number" && this.position.y < o.minY - 0.8) continue;
          if (typeof o.maxY === "number" && this.position.y > o.maxY + 0.2) continue;
          // Support solid cylindrical/circular colliders (rocks, trees, lamps, shrubs, posts)
          if (typeof o.r === "number" && typeof o.ox === "number" && typeof o.oz === "number") {
            const cdx = best.x - o.ox;
            const cdz = best.z - o.oz;
            const minD = o.r + rad;
            const cd2 = cdx * cdx + cdz * cdz;
            if (cd2 < minD * minD) {
              const cd = Math.sqrt(cd2);
              if (cd > 1e-5) {
                best.x = o.ox + (cdx / cd) * minD;
                best.z = o.oz + (cdz / cd) * minD;
              } else {
                best.z = o.oz + minD;
              }
            }
            continue;
          }
          // Support rotated local-space OBB colliders (e.g. angled Teahouse/Fishing Shop walls & counters!)
          let px = best.x, pz = best.z;
          let cosR = 1, sinR = 0;
          if (o.rotY) {
            cosR = Math.cos(o.rotY);
            sinR = Math.sin(o.rotY);
            const relX = best.x - o.ox;
            const relZ = best.z - o.oz;
            // Inverse rotate world -> building local space (Three.js +Y rotation)
            px = relX * cosR - relZ * sinR;
            pz = relX * sinR + relZ * cosR;
          }
          const cx = clamp(px, o.minX, o.maxX);
          const cz = clamp(pz, o.minZ, o.maxZ);
          const dx = px - cx;
          const dz = pz - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 < rad * rad) {
            let nx = px, nz = pz;
            if (d2 > 1e-6) {
              const d = Math.sqrt(d2);
              const push = rad - d;
              nx += (dx / d) * push;
              nz += (dz / d) * push;
            } else {
              const dl = Math.abs(px - o.minX);
              const dr = Math.abs(o.maxX - px);
              const dt = Math.abs(pz - o.minZ);
              const db = Math.abs(o.maxZ - pz);
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) nx = o.minX - rad;
              else if (m === dr) nx = o.maxX + rad;
              else if (m === dt) nz = o.minZ - rad;
              else nz = o.maxZ + rad;
            }
            if (o.rotY) {
              // Forward rotate local -> world space
              best.x = o.ox + nx * cosR + nz * sinR;
              best.z = o.oz - nx * sinR + nz * cosR;
            } else {
              best.x = nx;
              best.z = nz;
            }
          }
        }
      }
    }
    return best;
  }

  getWorldPos(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.root.getWorldPosition(out);
  }

  getGroundWorldPos(out = new THREE.Vector3()) {
    return this.root.parent.localToWorld(out.copy(this.position));
  }

  getHandWorldPos(out = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.handAnchor.getWorldPosition(out);
  }

  setStrain(t) {
    this.strain = clamp(t, 0, 1);
  }

  /**
   * @param {number} dt
   * @param {object} opts { canMove: boolean, aimYaw: number, reeling: boolean, sampleDeck?: fn, sailingSpot?: Vector3 }
   */
  updateWaterPose(dt, position, yaw, moving, swimming, diving = false) {
    this.position.copy(position);
    this.root.position.copy(position);
    this.facingYaw = yaw;
    this.targetFacingYaw = yaw;
    this.root.rotation.y = -yaw;
    this.idleT += dt;
    // Authentic Freestyle (自由泳) / Streamlined Underwater Diving (OCEAN_DIVING_V1)
    this.waddleT += dt * (moving ? (diving ? 8.2 : 10.5) : 3.6);
    const stroke = Math.sin(this.waddleT);
    const kick = Math.sin(this.waddleT * (diving ? 1.6 : 2.1));
    if (this.contactShadow) this.contactShadow.visible = false;
    if (this.swimRing) {
      this.swimRing.visible = Boolean(swimming && !diving);
      this.swimRing.position.set(0, swimming && moving ? 0.46 : 0.62, 0);
      this.swimRing.rotation.y = this.idleT * 0.6;
    }
    if (diving) {
      this.bodyPivot.rotation.x = moving ? -1.42 : -1.08;
      this.bodyPivot.rotation.z = moving ? stroke * 0.14 : 0;
      this.head.rotation.x = moving ? 0.62 : 0.35;
      this.head.rotation.y = moving ? stroke * 0.18 : 0;
      this.leftArm.rotation.x = moving ? -0.9 + stroke * 0.65 : -0.45 + stroke * 0.25;
      this.rightArm.rotation.x = moving ? -0.9 - stroke * 0.65 : -0.45 - stroke * 0.25;
      this.leftLeg.rotation.x = moving ? kick * 0.52 : stroke * 0.22;
      this.rightLeg.rotation.x = moving ? -kick * 0.52 : -stroke * 0.22;
    } else {
      // Character faces -Z, so negative rotation.x pitches head forward into prone Freestyle (自由泳)!
      this.bodyPivot.rotation.x = swimming ? (moving ? -1.18 : -0.45) : -0.06;
      this.bodyPivot.rotation.z = swimming && moving ? stroke * 0.22 : 0;
      this.head.rotation.x = swimming && moving ? 0.48 : 0;
      this.head.rotation.y = swimming && moving ? stroke * 0.34 : 0;
      this.leftArm.rotation.x = swimming ? (moving ? -this.waddleT : stroke * 0.45 - 0.4) : -0.55;
      this.rightArm.rotation.x = swimming ? (moving ? -(this.waddleT + Math.PI) : -stroke * 0.45 - 0.4) : -0.55;
      this.leftLeg.rotation.x = swimming ? (moving ? kick * 0.58 : -stroke * 0.3) : 0.24;
      this.rightLeg.rotation.x = swimming ? (moving ? -kick * 0.58 : stroke * 0.3) : -0.24;
    }
    if (this.mixer) {
      this._playGlbAction(swimming ? (moving ? "walk" : "idle") : "jump");
      this.mixer.update(dt);
    }
  }

  update(dt, opts = {}) {
    if (this.swimRing) this.swimRing.visible = false;
    this.bodyPivot.rotation.x = 0;
    this.bodyPivot.rotation.z = 0;
    this.head.rotation.x = 0;
    this.head.rotation.y = 0;
    this.idleT += dt;
    const canMove = Boolean(opts.canMove);

    // While sailing with fixed camera, gently return character cleanly to helm/bow spot so they never clip rails!
    if (opts.sailingSpot) {
      this.vel.set(0, 0, 0);
      this.position.x = lerp(this.position.x, opts.sailingSpot.x, 1 - Math.exp(-8 * dt));
      this.position.z = lerp(this.position.z, opts.sailingSpot.z, 1 - Math.exp(-8 * dt));
      const surf = opts.sampleDeck ? opts.sampleDeck(this.position.x, this.position.z, opts.sailingSpot.y) : null;
      const targetY = surf?.valid ? surf.y : opts.sailingSpot.y;
      this.position.y = lerp(this.position.y, targetY, 1 - Math.exp(-10 * dt));
      this.targetFacingYaw = 0;
    }

    let ix = 0;
    let iz = 0;
    if (canMove) {
      if (this.keys.w) iz -= 1;
      if (this.keys.s) iz += 1;
      if (this.keys.a) ix -= 1;
      if (this.keys.d) ix += 1;
    }

    if (this.isHoldingBook) {
      if (ix !== 0 || iz !== 0 || opts.sailingSpot || !canMove || this.jumpY > 0.05) {
        this.setHoldingBook(false);
      } else {
        this.bookT += dt;
        const bg = this._ensureMagicBookMesh();
        if (bg) {
          bg.visible = true;
          bg.position.y = 0.78 + Math.sin(this.bookT * 3.2) * 0.035;
          const gem = bg.getObjectByName("magic_book_gem");
          if (gem) {
            gem.rotation.y = this.bookT * 2.4;
            gem.position.y = 0.17 + Math.sin(this.bookT * 4.5) * 0.02;
          }
        }
      }
    }
    if (this.isSitting) {
      if (ix !== 0 || iz !== 0 || opts.sailingSpot || !canMove) {
        this.standUp();
      } else {
        // Adorable seated pose: legs bent forward & gently dangling, torso lowered cleanly on seat!
        this.sitT += dt;
        const swing = Math.sin(this.sitT * 2.8) * 0.14;
        const breath = Math.sin(this.sitT * 2.2) * 0.015;
        this.vel.set(0, 0, 0);
        this.root.position.copy(this.position);
        this.root.rotation.y = -this.facingYaw;
        this.bodyPivot.position.y = -0.14;
        this.bodyPivot.scale.set(1, 1, 1);
        const baseTorsoY = this.currentSkin.glb ? 0 : 0.52;
        this.torso.position.y = baseTorsoY + breath;
        this.torso.rotation.set(0.06, 0, 0);
        this.head.rotation.set(Math.sin(this.sitT * 1.4) * 0.04, Math.sin(this.sitT * 0.8) * 0.12, 0);
        this.leftLeg.rotation.x = -1.25 + swing;
        this.rightLeg.rotation.x = -1.25 - swing;
        this.leftArm.rotation.x = -0.45;
        this.rightArm.rotation.x = -0.45;
        this.tail.rotation.y = Math.sin(this.sitT * 4.2) * 0.3;
        if (this.contactShadow) this.contactShadow.visible = false;
        if (this.mixer) {
          this._playGlbAction("idle");
          this.mixer.update(dt);
        }
        return;
      }
    }

    const moving = !opts.sailingSpot && (ix !== 0 || iz !== 0);
    const speed = this.keys.shift ? 6.2 : 4.2;

    if (moving) {
      const len = Math.hypot(ix, iz);
      ix /= len;
      iz /= len;
      const myaw = opts.moveYaw || 0;
      const cosM = Math.cos(myaw);
      const sinM = Math.sin(myaw);
      const wx = ix * cosM - iz * sinM;
      const wz = ix * sinM + iz * cosM;
      this.vel.x = lerp(this.vel.x, wx * speed, 1 - Math.exp(-12 * dt));
      this.vel.z = lerp(this.vel.z, wz * speed, 1 - Math.exp(-12 * dt));
      this.targetFacingYaw = Math.atan2(wx, -wz);
    } else if (!opts.sailingSpot) {
      this.vel.x = lerp(this.vel.x, 0, 1 - Math.exp(-14 * dt));
      this.vel.z = lerp(this.vel.z, 0, 1 - Math.exp(-14 * dt));
      if (typeof opts.aimYaw === "number") {
        this.targetFacingYaw = opts.aimYaw;
      }
    }

    if (!opts.sailingSpot) {
      const nextX = this.position.x + this.vel.x * dt;
      const nextZ = this.position.z + this.vel.z * dt;
      let clamped = this.clampToWalkable(nextX, nextZ);

      // Authoritative OBB swept capsule collision with unified physical foot Y (baseY + jumpY, RISK-002)
      if (buildingColliders.colliders.length > 0 && this.root?.parent) {
        const physFootY = this.position.y + this.jumpY;
        const curWorld = this.root.parent.localToWorld(new THREE.Vector3(this.position.x, physFootY, this.position.z));
        const tgtWorld = this.root.parent.localToWorld(new THREE.Vector3(clamped.x, physFootY, clamped.z));
        const resolved = buildingColliders.resolveCapsuleMovement({
          currentPosition: curWorld,
          desiredMovement: new THREE.Vector3(tgtWorld.x - curWorld.x, 0, tgtWorld.z - curWorld.z),
          radius: 0.38,
          height: 1.42,
        });
        const backLocal = this.root.parent.worldToLocal(resolved.position.clone());
        clamped.x = backLocal.x;
        clamped.z = backLocal.z;
      }

      if (opts.sampleDeck) {
        // Real 3D deck mesh raycast guarantees character NEVER falls off the hull into water!
        const hitFull = opts.sampleDeck(clamped.x, clamped.z, this.position.y);
        if (hitFull.valid) {
          this.position.x = clamped.x;
          this.position.z = clamped.z;
          let targetY = hitFull.y;
          if (buildingColliders.colliders.length > 0 && this.root?.parent && this.jumpY <= 0.02) {
            const wPos = this.root.parent.localToWorld(new THREE.Vector3(clamped.x, this.position.y, clamped.z));
            const surf = buildingColliders.resolveWalkableSurface({
              x: wPos.x,
              z: wPos.z,
              currentFootY: wPos.y,
              terrainQuery: () => ({ valid: true, y: hitFull.y, surfaceId: "terrain" }),
              maxStepHeight: 0.65,
              airborne: false,
            });
            if (surf && typeof surf.y === "number") targetY = surf.y;
          }
          this.position.y = lerp(this.position.y, targetY, 1 - Math.exp(-14 * dt));
        } else {
          // Try sliding smoothly along X or Z edge of the curved hull
          const hitX = opts.sampleDeck(clamped.x, this.position.z, this.position.y);
          const hitZ = opts.sampleDeck(this.position.x, clamped.z, this.position.y);
          if (hitX.valid) {
            this.position.x = clamped.x;
            this.position.y = lerp(this.position.y, hitX.y, 1 - Math.exp(-14 * dt));
          } else if (hitZ.valid) {
            this.position.z = clamped.z;
            this.position.y = lerp(this.position.y, hitZ.y, 1 - Math.exp(-14 * dt));
          } else {
            // Never step off cliffs/piers into thin air: snap Y cleanly to last solid surface!
            const stay = opts.sampleDeck(this.position.x, this.position.z, this.position.y);
            if (stay.valid) this.position.y = lerp(this.position.y, stay.y, 1 - Math.exp(-14 * dt));
          }
        }
      } else {
        this.position.x = clamped.x;
        this.position.z = clamped.z;
        this.position.y = lerp(this.position.y, clamped.y, 1 - Math.exp(-14 * dt));
      }
    }

    // Smooth shortest-angle yaw turn
    let diff = this.targetFacingYaw - this.facingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.facingYaw += diff * (1 - Math.exp(-11 * dt));
    this.root.rotation.y = -this.facingYaw;

    // Hop / Jump physics with real ceiling & door-header head-clearance check
    if (this.jumpY > 0 || this.jumpVel > 0) {
      this.jumpY += this.jumpVel * dt;
      // Always enforce ceiling head-clearance while airborne (RISK-002)
      if (buildingColliders.colliders.length > 0 && this.root?.parent) {
        const wPos = this.root.parent.localToWorld(new THREE.Vector3(this.position.x, this.position.y, this.position.z));
        const ceilY = buildingColliders.queryCeilingHeight(wPos.x, wPos.z, wPos.y, 0.38);
        const maxJumpY = Math.max(0, ceilY - (wPos.y + 1.42));
        if (this.jumpY > maxJumpY) {
          this.jumpY = maxJumpY;
          this.jumpVel = Math.min(0, this.jumpVel);
        }
      }
      this.jumpVel -= 14.5 * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVel = 0;
        this.squash = 0.82; // squishy Party Animals landing
      }
    }
    this.root.position.copy(this.position);
    this.root.position.y += this.jumpY;
    if (this.contactShadow) {
      const hFade = clamp(1 - this.jumpY * 0.55, 0, 1);
      const hScale = clamp(1 - this.jumpY * 0.2, 0.45, 1.0);
      this.contactShadow.visible = hFade > 0.02;
      this.contactShadow.position.y = 0.03 - this.jumpY;
      this.contactShadow.scale.setScalar(hScale);
      this.contactShadowMat.opacity = getContactShadowOpacity() * hFade;
    }
    this.squash = lerp(this.squash, 1, 1 - Math.exp(-11 * dt));

    // Party Animals bouncy waddle animation!
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const moveRatio = clamp(horizSpeed / 3.4, 0, 1.4);

    if (moveRatio > 0.05) {
      this.waddleT += dt * (9.5 + moveRatio * 3.5);
    }
    const wSin = Math.sin(this.waddleT);
    const wCos = Math.cos(this.waddleT);

    // Torso waddle roll + bounce + fish-fight lean back
    const bounce = Math.abs(wSin) * 0.11 * moveRatio;
    const idleBreath = Math.sin(this.idleT * 2.6) * 0.018;
    this.bodyPivot.position.y = bounce;

    const sx = 1 / Math.sqrt(this.squash);
    this.bodyPivot.scale.set(sx, this.squash, sx);

    this.torso.rotation.z = wSin * 0.22 * moveRatio;
    this.torso.rotation.x =
      moveRatio * 0.14 - this.strain * 0.36 + (opts.reeling ? Math.sin(this.idleT * 18) * 0.04 : 0);
    const baseTorsoY = (this.currentSkin.glb || typeof window !== "undefined") ? 0 : 0.52;
    this.torso.position.y = baseTorsoY + idleBreath;

    // Head bob & floppy ears
    this.head.rotation.z = -wSin * 0.14 * moveRatio + Math.sin(this.idleT * 1.8) * 0.03;
    this.head.rotation.x = Math.sin(this.idleT * 2.2) * 0.03 + this.strain * 0.18;
    for (let i = 0; i < this.ears.length; i++) {
      const s = i === 0 ? -1 : 1;
      this.ears[i].rotation.z = s * (0.08 + Math.abs(wSin) * 0.24 * moveRatio + (this.jumpY > 0.05 ? 0.3 : 0));
    }
    this.capPivot.rotation.z = -wSin * 0.18 * moveRatio;

    // Legs & arms swing wildly like Party Animals
    this.leftLeg.rotation.x = wSin * 0.85 * moveRatio;
    this.rightLeg.rotation.x = -wSin * 0.85 * moveRatio;
    this.leftArm.rotation.x = -wSin * 0.9 * moveRatio + (this.celebrateT > 0 ? -2.2 : 0);
    this.rightArm.rotation.x = wSin * 0.35 * moveRatio - this.strain * 0.25;

    // Tail wags faster when moving or celebrating!
    const wagSpeed = this.celebrateT > 0 ? 20 : moving ? 14 : 6;
    this.tail.rotation.y = Math.sin(this.idleT * wagSpeed) * 0.45;

    // Update real GLB character AnimationMixer (idle / walk / sprint / jump — no T-pose!)
    if (this.mixer) {
      const targetClip =
        this.jumpY > 0.08
          ? "jump"
          : this.celebrateT > 0
            ? "emote-yes"
            : moveRatio > 0.95
              ? "sprint"
              : moveRatio > 0.1
                ? "walk"
                : "idle";
      this._playGlbAction(targetClip);
      this.mixer.update(dt);
    }

    if (this.celebrateT > 0) {
      this.celebrateT = Math.max(0, this.celebrateT - dt);
      if (this.jumpY <= 0.01 && this.celebrateT > 0.3) this.hop();
    }
  }
}
