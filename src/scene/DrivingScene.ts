import * as THREE from 'three';
import { GearId } from '../sim/CarConfig';
import { VehicleTelemetry } from '../sim/VehicleController';
import { CameraController, CameraMode } from './CameraController';
import { CarRig, createCarModel } from './CarModel';
import { DriverRig } from './DriverRig';
import {
  createNightAsphaltTexture,
  createNightGrassTexture,
  createNightReflectionScene,
  createWetAsphaltRoughnessTexture,
  NightRainSystem,
} from './NightEnvironment';
import { PixelPostPipeline } from './PixelPostPipeline';
import { createSignTexture } from './ProceduralTextures';
import { TrafficManager, TrafficStepEvents } from '../sim/TrafficManager';
import { TrafficRenderer } from './TrafficRenderer';
import {
  DebugVisualFlags,
  DEFAULT_DEBUG_FLAGS,
  DEFAULT_VISUAL_SETTINGS,
  HeadlightMode,
  IndicatorState,
  VisualSettings,
} from './VisualSettings';

/**
 * DrivingScene.ts
 * Renders the moody night proving ground into a low-res pixel-art RenderTarget
 * with wet asphalt reflections, warm streetlamps, real headlight SpotLights,
 * optional rain/wipers, and animated cockpit driver hands & legs.
 */
export interface DrivingSceneHandle {
  updateCar: (
    dt: number,
    telemetry: VehicleTelemetry,
    mode: 'title' | 'playing' | 'paused',
    extras: {
      headlights: HeadlightMode;
      indicators: IndicatorState;
      blinkOn: boolean;
      wipersActive: boolean;
    }
  ) => void;
  updateVisualSettings: (settings: VisualSettings) => void;
  updateDebugFlags: (flags: DebugVisualFlags) => void;
  isHdrTarget: boolean;
  triggerShiftHand: (gear: GearId) => void;
  triggerHandbrakeHand: () => void;
  triggerIgnitionHand: () => void;
  triggerLeftStalkHand: () => void;
  triggerWiperStalkHand: () => void;
  triggerHornHand: () => void;
  triggerPuffHand: () => void;
  triggerDrinkHand: () => void;
  stepTraffic: (dt: number, playerX: number, playerZ: number, playerSpeedMs: number) => TrafficStepEvents;
  resetTraffic: (playerZ: number) => void;
  cycleCamera: () => CameraMode;
  resetCamera: (carX: number, carZ: number, headingRad: number) => void;
  addCockpitLook: (dx: number, dy: number) => void;
  renderFrame: () => void;
  isSoftwareGl: boolean;
  dispose: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createDrivingScene(mountEl: HTMLElement): DrivingSceneHandle {
  const isSoftwareGl = detectSoftwareWebGL();
  let visualSettings: VisualSettings = { ...DEFAULT_VISUAL_SETTINGS };
  let debugFlags: DebugVisualFlags = { ...DEFAULT_DEBUG_FLAGS };

  const renderer = new THREE.WebGLRenderer({
    antialias: false, // Sharp pixel art rendering
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setPixelRatio(1); // Low-res RenderTarget handles scaling cleanly
  renderer.shadowMap.enabled = false; // Night mood relies on SpotLights + baked pools
  const initW = mountEl.clientWidth || window.innerWidth;
  const initH = Math.max(1, mountEl.clientHeight || window.innerHeight);
  renderer.setSize(initW, initH);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.imageRendering = 'pixelated';
  mountEl.appendChild(renderer.domElement);

  const postPipeline = new PixelPostPipeline(
    renderer,
    initW,
    initH,
    visualSettings,
    debugFlags
  );

  const scene = new THREE.Scene();
  const nightSky = new THREE.Color(0x040912);
  const nightFog = new THREE.FogExp2(0x050c16, 0.0175);
  scene.background = nightSky;
  scene.fog = nightFog;

  const camera = new THREE.PerspectiveCamera(80, initW / initH, 0.06, 320);

  // Baked night reflection cubemap (subtle blue sky + muted lamp glints)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const nightEnvScene = createNightReflectionScene();
  const envTex = pmremGenerator.fromScene(nightEnvScene, 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  // Dark blue/teal moonlight ambient + directional fill (warm light ONLY from headlights/lamps)
  const hemiLight = new THREE.HemisphereLight(0x2b4c73, 0x08111c, 0.50);
  scene.add(hemiLight);

  const moonDir = new THREE.DirectionalLight(0x5e88ba, 0.45);
  moonDir.position.set(-22, 34, 14);
  scene.add(moonDir);

  const disposables: Array<{ dispose: () => void }> = [envTex];

  // Night Grass Terrain
  const grassTex = createNightGrassTexture();
  disposables.push(grassTex);
  const grassGeo = new THREE.PlaneGeometry(900, 2400);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTex,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });
  disposables.push(grassGeo, grassMat);
  const grassFloor = new THREE.Mesh(grassGeo, grassMat);
  grassFloor.rotation.x = -Math.PI / 2;
  grassFloor.position.set(0, 0, -700);
  scene.add(grassFloor);

  // Wet Night Asphalt with puddle roughnessMap + reflective envMap smears
  const roadTex = createNightAsphaltTexture();
  const roadRough = createWetAsphaltRoughnessTexture();
  disposables.push(roadTex, roadRough);
  const roadGeo = new THREE.PlaneGeometry(16, 2000);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadTex,
    roughnessMap: roadRough,
    roughness: 0.56,
    metalness: 0.25,
    envMapIntensity: 0.52,
  });
  disposables.push(roadGeo, roadMat);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0.02, -750);
  scene.add(roadMesh);

  // Dark concrete curbs
  const curbGeo = new THREE.BoxGeometry(1.1, 0.06, 2000);
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x242c38,
    roughness: 0.85,
    metalness: 0.05,
  });
  disposables.push(curbGeo, curbMat);
  const leftCurb = new THREE.Mesh(curbGeo, curbMat);
  leftCurb.position.set(-8.55, 0.03, -750);
  const rightCurb = new THREE.Mesh(curbGeo, curbMat);
  rightCurb.position.set(8.55, 0.03, -750);
  scene.add(leftCurb, rightCurb);

  // Baked warm sodium streetlamp light pools localized under lamps (zero real-time light cost!)
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 64;
  poolCanvas.height = 64;
  const pCtx = poolCanvas.getContext('2d')!;
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 28);
  pGrad.addColorStop(0, 'rgba(255, 165, 65, 0.36)');
  pGrad.addColorStop(0.45, 'rgba(220, 115, 35, 0.14)');
  pGrad.addColorStop(1, 'rgba(180, 80, 20, 0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  poolTex.minFilter = THREE.NearestFilter;
  poolTex.magFilter = THREE.NearestFilter;
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const poolGeo = new THREE.PlaneGeometry(11, 14);
  disposables.push(poolTex, poolMat, poolGeo);

  // Streetlamp poles + glowing sodium bulbs + baked road pools
  const lampCount = 56;
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 6.2, 6);
  const armGeo = new THREE.BoxGeometry(2.2, 0.1, 0.1);
  const bulbGeo = new THREE.BoxGeometry(0.6, 0.16, 0.28);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.8 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  disposables.push(poleGeo, armGeo, bulbGeo, poleMat, bulbMat);

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, lampCount);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lampCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < lampCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const zPos = 80 - i * 32;
    const xPole = side * 9.3;

    dummy.position.set(xPole, 3.1, zPos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(xPole - side * 1.0, 6.1, zPos);
    dummy.updateMatrix();
    arms.setMatrixAt(i, dummy.matrix);

    dummy.position.set(xPole - side * 1.9, 5.95, zPos);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);

    dummy.position.set(xPole - side * 3.0, 0.035, zPos);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pools.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  pools.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  pools.computeBoundingSphere();
  scene.add(poles, arms, bulbs, pools);

  // Landmark Gantry Arch downrange at z = -26m
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(0, 0, -26);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x263140, metalness: 0.65, roughness: 0.45 });
  const pillarGeo = new THREE.BoxGeometry(0.55, 5.8, 0.55);
  const beamGeo = new THREE.BoxGeometry(18.2, 0.7, 0.65);
  const signTex = createSignTexture('CLUTCH MASTER', 'NIGHT TEST STRIP', '#0d1522');
  signTex.minFilter = THREE.NearestFilter;
  signTex.magFilter = THREE.NearestFilter;
  const signGeo = new THREE.PlaneGeometry(10.5, 2.2);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: 0xffc670,
    emissiveIntensity: 0.32,
    roughness: 0.6,
  });
  disposables.push(steelMat, pillarGeo, beamGeo, signTex, signGeo, signMat);

  const lp = new THREE.Mesh(pillarGeo, steelMat);
  lp.position.set(-8.8, 2.9, 0);
  const rp = new THREE.Mesh(pillarGeo, steelMat);
  rp.position.set(8.8, 2.9, 0);
  const beam = new THREE.Mesh(beamGeo, steelMat);
  beam.position.set(0, 5.7, 0);
  const signFront = new THREE.Mesh(signGeo, signMat);
  signFront.position.set(0, 5.7, 0.36);
  const signBack = new THREE.Mesh(signGeo, signMat);
  signBack.position.set(0, 5.7, -0.36);
  signBack.rotation.y = Math.PI;
  gantryGroup.add(lp, rp, beam, signFront, signBack);
  scene.add(gantryGroup);

  // Roadside Pine Silhouettes in the dark fog
  const treeCount = 120;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6);
  const crownGeo = new THREE.ConeGeometry(1.75, 4.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.96 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  disposables.push(trunkGeo, crownGeo, trunkMat, crownMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const treeColor = new THREE.Color();
  let tSeed = 777;
  const tRand = () => {
    tSeed = (tSeed * 16807) % 2147483647;
    return (tSeed - 1) / 2147483646;
  };
  for (let i = 0; i < treeCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const zPos = 140 - row * 26 + (tRand() - 0.5) * 8;
    const xPos = side * (16 + tRand() * 24);
    const s = 0.85 + tRand() * 0.35;

    dummy.position.set(xPos, 1.1 * s, zPos);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, tRand() * Math.PI * 2, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(xPos, 4.2 * s, zPos);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    treeColor.setHSL(0.42 + (tRand() - 0.5) * 0.04, 0.38, 0.06 + tRand() * 0.04);
    crowns.setColorAt(i, treeColor);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  scene.add(trunks, crowns);

  // Car Rig + Live First-Person Driver Hands/Legs Rig
  const carRig: CarRig = createCarModel(isSoftwareGl);
  const driverRig = new DriverRig();
  driverRig.setAppearance(visualSettings.skinTone, visualSettings.sleeveStyle);
  driverRig.setCigaretteEnabled(visualSettings.cigarette);
  carRig.chassis.add(driverRig.group);
  scene.add(carRig.root);

  // Pooled AI Traffic, Signalized Junctions & Crosswalk Pedestrians
  const trafficManager = new TrafficManager(visualSettings.trafficDensity);
  const trafficRenderer = new TrafficRenderer(trafficManager);
  scene.add(trafficRenderer.group);

  const rainSystem = new NightRainSystem();
  scene.add(rainSystem.lines);

  const cameraCtrl = new CameraController();
  cameraCtrl.resetToGameplay(0, 0, 0);

  let wiperPhase = 0;
  let elapsedSec = 0;

  const handleResize = () => {
    const w = mountEl.clientWidth || window.innerWidth;
    const h = Math.max(1, mountEl.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postPipeline.resize(w, h, visualSettings, debugFlags);
  };
  window.addEventListener('resize', handleResize);

  return {
    isSoftwareGl,
    isHdrTarget: postPipeline.isHdrTarget,
    updateVisualSettings: (next) => {
      visualSettings = { ...next };
      postPipeline.updateSettings(visualSettings, debugFlags);
      driverRig.setAppearance(next.skinTone, next.sleeveStyle);
      driverRig.setCigaretteEnabled(next.cigarette);
      trafficManager.setDensity(next.trafficDensity);
    },
    updateDebugFlags: (next) => {
      debugFlags = { ...next };
      postPipeline.updateSettings(visualSettings, debugFlags);
      carRig.setInteriorLightsEnabled(debugFlags.interiorLights);
      bulbs.visible = debugFlags.streetLights;
      pools.visible = debugFlags.streetLights;
      scene.fog = debugFlags.fog ? nightFog : null;
    },
    triggerShiftHand: (gear) => driverRig.triggerShift(gear),
    triggerHandbrakeHand: () => driverRig.triggerHandbrake(),
    triggerIgnitionHand: () => driverRig.triggerIgnition(),
    triggerLeftStalkHand: () => driverRig.triggerLeftStalk(),
    triggerWiperStalkHand: () => driverRig.triggerWiperStalk(),
    triggerHornHand: () => driverRig.triggerHorn(),
    triggerPuffHand: () => driverRig.triggerPuff(),
    triggerDrinkHand: () => driverRig.triggerDrink(),
    stepTraffic: (dt, playerX, playerZ, playerSpeedMs) =>
      trafficManager.step(dt, playerX, playerZ, playerSpeedMs),
    resetTraffic: (playerZ) => trafficManager.reset(playerZ),
    updateCar: (dt, tel, mode, extras) => {
      elapsedSec += dt;
      carRig.root.position.set(tel.x, 0, tel.z);
      carRig.root.rotation.y = tel.headingRad;

      const shudderOsc =
        tel.shudder > 0.02
          ? Math.sin(performance.now() * 0.095) * tel.shudder * 0.012
          : 0;
      const startOsc = tel.starting ? Math.sin(performance.now() * 0.14) * 0.008 : 0;
      const idleHum = tel.running ? Math.sin(performance.now() * 0.055) * 0.0018 : 0;

      carRig.chassis.position.y = shudderOsc + startOsc + idleHum;
      carRig.chassis.rotation.x = tel.pitchRad;
      carRig.chassis.rotation.z = tel.rollRad;

      // Steering wheel & front wheel knuckles
      const wheelRotZ = tel.steerAngleRad * 2.6;
      carRig.frontLeftSteer.rotation.y = tel.steerAngleRad;
      carRig.frontRightSteer.rotation.y = tel.steerAngleRad;
      carRig.steeringWheelMesh.rotation.z = wheelRotZ;

      for (let i = 0; i < carRig.wheelMeshes.length; i++) {
        carRig.wheelMeshes[i].rotation.x = -tel.wheelRotationRad;
      }

      // Interior live gauges (Tach & Speed needles + Stall LED)
      const rpmNorm = Math.min(1, tel.rpm / 7000);
      carRig.tachNeedle.rotation.z = 2.1 - rpmNorm * 4.2;
      const speedNorm = Math.min(1, tel.speedKmh / 160);
      carRig.speedNeedle.rotation.z = 2.1 - speedNorm * 4.2;
      carRig.stallWarnMat.emissiveIntensity = tel.stalled ? 2.4 : 0.0;

      // Pedals, Shifter, Handbrake, Ignition Key
      carRig.setPedalsVisual(tel.clutchPedal, tel.brake, tel.throttle);
      carRig.setGearVisual(tel.gear, tel.gear === 'R' ? 1 : 0);
      const targetHbRot = tel.handbrake ? 0.36 : 0.0;
      carRig.handbrakeLever.rotation.x += (targetHbRot - carRig.handbrakeLever.rotation.x) * 0.25;
      carRig.ignitionKey.rotation.z = tel.starting ? -0.65 : tel.running ? -0.35 : 0;

      // Wipers & Rain
      if (extras.wipersActive) {
        wiperPhase += dt * 4.2;
      } else if (Math.abs(Math.sin(wiperPhase)) > 0.05) {
        wiperPhase += dt * 3.5;
      }
      const wiperAngle =
        extras.wipersActive || Math.abs(Math.sin(wiperPhase)) > 0.05
          ? -0.25 + (Math.sin(wiperPhase) * 0.5 + 0.5) * 1.18
          : -0.25;
      carRig.setWipersAngle(wiperAngle, visualSettings.rain);
      carRig.rightStalk.rotation.z = extras.wipersActive ? -0.18 : 0;
      rainSystem.update(dt, visualSettings.rain, tel.x, tel.z);

      // Headlights, Indicators & Brake lights
      carRig.setHeadlights(extras.headlights, debugFlags.headlightCone);
      carRig.setInteriorLightsEnabled(debugFlags.interiorLights);
      carRig.setIndicators(extras.indicators, extras.blinkOn);
      const braking = tel.brake > 0.05 || tel.handbrake;
      carRig.brakeLightMat.emissiveIntensity = braking ? 2.8 : 0.55;

      // Driver hands & legs only shown in cockpit view (and if enabled in settings)
      const showBody =
        visualSettings.showDriverBody && mode !== 'title' && cameraCtrl.mode === 'cockpit';
      driverRig.update(
        dt,
        showBody,
        wheelRotZ,
        tel.clutchPedal,
        tel.brake,
        tel.throttle,
        tel.handbrake
      );

      // Hide resting console bottle while the driver's hand is holding it
      carRig.cupholderBottle.visible = !driverRig.bottleInHand;

      // Sway hanging air freshener with cornering roll & braking pitch
      const targetFreshenerZ = -tel.rollRad * 2.8 + Math.sin(elapsedSec * 2.3) * 0.045;
      const targetFreshenerX = tel.pitchRad * 2.4;
      carRig.airFreshener.rotation.z += (targetFreshenerZ - carRig.airFreshener.rotation.z) * Math.min(1, dt * 8);
      carRig.airFreshener.rotation.x += (targetFreshenerX - carRig.airFreshener.rotation.x) * Math.min(1, dt * 8);

      trafficRenderer.update(trafficManager, extras.blinkOn);

      if (mode === 'title') {
        cameraCtrl.updateTitleOrbit(dt, camera, tel.x, tel.z);
      } else {
        cameraCtrl.update(
          dt,
          camera,
          tel.x,
          tel.z,
          tel.headingRad,
          tel.speedMs,
          tel.shudder,
          tel.pitchRad,
          tel.starting,
          visualSettings.headBob
        );
      }
    },
    cycleCamera: () => cameraCtrl.cycleMode(),
    resetCamera: (carX, carZ, headingRad) =>
      cameraCtrl.resetToGameplay(carX, carZ, headingRad),
    addCockpitLook: (dx, dy) => cameraCtrl.addCockpitLook(dx, dy),
    renderFrame: () => {
      postPipeline.render(scene, camera, elapsedSec);
    },
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      postPipeline.dispose();
      driverRig.dispose();
      trafficRenderer.dispose();
      rainSystem.dispose();
      carRig.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
}
