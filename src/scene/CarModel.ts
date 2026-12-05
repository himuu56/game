import * as THREE from 'three';
import { GearId } from '../sim/CarConfig';
import {
  createCockpitGaugeTexture,
  createWornDashTexture,
} from './NightEnvironment';
import { createContactShadowTexture } from './ProceduralTextures';
import { HeadlightMode, IndicatorState } from './VisualSettings';

/**
 * CarModel.ts
 * Smooth 90s sport-compact hatchback / sedan with detailed night interior:
 * - Curved spline-profile body & glasshouse (high-detail vehicle silhouette)
 * - Worn dull dashboard plastics, dim amber backlit gauges with live RPM & speed needles
 * - Steering wheel + left (indicator/lights) & right (wiper) stalks + ignition key
 * - Animated H-pattern gear stick (with Reverse lift collar), handbrake lever, and 3 floor pedals
 * - Working dual windshield wipers + rain-fogged windshield overlay
 * - Real dual headlight SpotLights (Low / High beam) + visible volumetric cones + blinkers
 */
export interface CarRig {
  root: THREE.Group;
  chassis: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheelMeshes: THREE.Group[];
  steeringWheelMesh: THREE.Group;
  shifterPivot: THREE.Group;
  shifterStick: THREE.Group;
  handbrakeLever: THREE.Group;
  ignitionKey: THREE.Group;
  leftStalk: THREE.Group;
  rightStalk: THREE.Group;
  clutchPedal: THREE.Group;
  brakePedal: THREE.Group;
  gasPedal: THREE.Group;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  tachNeedle: THREE.Group;
  speedNeedle: THREE.Group;
  leftBlinkerGlow: THREE.MeshStandardMaterial;
  rightBlinkerGlow: THREE.MeshStandardMaterial;
  stallWarnMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  headlightConeLeft: THREE.Mesh;
  headlightConeRight: THREE.Mesh;
  rainGlassOverlay: THREE.Mesh;
  cabinFillLight: THREE.PointLight;
  clusterGlowLight: THREE.PointLight;
  cupholderBottle: THREE.Group;
  airFreshener: THREE.Group;
  setGearVisual: (gear: GearId, liftAmt: number) => void;
  setPedalsVisual: (clutch: number, brake: number, gas: number) => void;
  setHeadlights: (mode: HeadlightMode, showCones?: boolean) => void;
  setInteriorLightsEnabled: (enabled: boolean) => void;
  setIndicators: (state: IndicatorState, blinkOn: boolean) => void;
  setWipersAngle: (angleRad: number, raining: boolean) => void;
  dispose: () => void;
}

export function createCarModel(isSoftwareGl: boolean): CarRig {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const dashTex = trackTex(createWornDashTexture());
  const gaugeTex = trackTex(createCockpitGaugeTexture());

  // Worn, muted midnight-compatible materials
  const bodyPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8c2824, // Worn dark crimson/burgundy sedan paint
      metalness: 0.35,
      roughness: 0.42,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16181c,
      metalness: 0.08,
      roughness: 0.85,
    })
  );

  const wornDashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dashTex,
      metalness: 0.04,
      roughness: 0.9,
    })
  );

  const cabinFabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2026,
      metalness: 0.02,
      roughness: 0.94,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      metalness: 0.82,
      roughness: 0.32,
    })
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121417,
      metalness: 0.03,
      roughness: 0.92,
    })
  );

  const alloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c8594,
      metalness: 0.72,
      roughness: 0.38,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xffe4b5,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    })
  );

  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c1111,
      emissive: 0xdc2626,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    })
  );

  const leftBlinkerGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452708,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    })
  );

  const rightBlinkerGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452708,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    })
  );

  const stallWarnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b0a0a,
      emissive: 0xef4444,
      emissiveIntensity: 0.0,
    })
  );

  // 1. Ground contact shadow
  const shadowTex = trackTex(createContactShadowTexture());
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  const shadowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.45, 4.65)), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // 2. Smooth Curvy 90s Hatchback/Sedan Body with TRULY HOLLOW Interior Cabin
  const hullWidth = 1.68;

  // Front nose, fenders & sloped hood (stops cleanly at firewall z = -0.74)
  const frontProfile = new THREE.Shape();
  frontProfile.moveTo(-2.06, 0.24);
  frontProfile.quadraticCurveTo(-2.12, 0.44, -2.02, 0.59);
  frontProfile.quadraticCurveTo(-1.82, 0.72, -1.04, 0.83);
  frontProfile.lineTo(-0.74, 0.85);
  frontProfile.lineTo(-0.74, 0.24);
  frontProfile.lineTo(-0.88, 0.24);
  frontProfile.absarc(-1.28, 0.31, 0.39, 0, Math.PI, false);
  frontProfile.lineTo(-1.68, 0.24);
  frontProfile.closePath();

  const frontGeo = trackGeo(
    new THREE.ExtrudeGeometry(frontProfile, {
      depth: hullWidth,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 18,
    })
  );
  frontGeo.translate(0, 0, -hullWidth / 2);
  frontGeo.rotateY(-Math.PI / 2);
  frontGeo.computeVertexNormals();
  chassis.add(new THREE.Mesh(frontGeo, bodyPaintMat));

  // Rear hatch deck & quarter panels (starts behind cabin at z = +0.52)
  const rearProfile = new THREE.Shape();
  rearProfile.moveTo(0.52, 0.24);
  rearProfile.lineTo(0.52, 0.86);
  rearProfile.lineTo(1.72, 0.86);
  rearProfile.quadraticCurveTo(2.04, 0.84, 2.05, 0.58);
  rearProfile.lineTo(2.02, 0.30);
  rearProfile.lineTo(1.75, 0.24);
  rearProfile.lineTo(1.68, 0.24);
  rearProfile.absarc(1.28, 0.31, 0.39, 0, Math.PI, false);
  rearProfile.lineTo(0.88, 0.24);
  rearProfile.closePath();

  const rearGeo = trackGeo(
    new THREE.ExtrudeGeometry(rearProfile, {
      depth: hullWidth,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 18,
    })
  );
  rearGeo.translate(0, 0, -hullWidth / 2);
  rearGeo.rotateY(-Math.PI / 2);
  rearGeo.computeVertexNormals();
  chassis.add(new THREE.Mesh(rearGeo, bodyPaintMat));

  // Left & Right Door Panels framing the open cockpit tub
  const doorGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.61, 1.32));
  const leftDoor = new THREE.Mesh(doorGeo, bodyPaintMat);
  leftDoor.position.set(-0.80, 0.545, -0.11);
  const rightDoor = new THREE.Mesh(doorGeo, bodyPaintMat);
  rightDoor.position.set(0.80, 0.545, -0.11);
  chassis.add(leftDoor, rightDoor);

  // 3. Smooth Cabin Roof & Pillars (open interior cavity for cockpit camera!)
  const roofCurve = new THREE.Shape();
  roofCurve.moveTo(-0.44, 1.31);
  roofCurve.quadraticCurveTo(0.24, 1.38, 0.92, 1.32);
  roofCurve.lineTo(0.92, 1.27);
  roofCurve.quadraticCurveTo(0.24, 1.33, -0.44, 1.26);
  roofCurve.closePath();

  const roofGeo = trackGeo(
    new THREE.ExtrudeGeometry(roofCurve, {
      depth: 1.44,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 14,
    })
  );
  roofGeo.translate(0, 0, -0.72);
  roofGeo.rotateY(-Math.PI / 2);
  roofGeo.computeVertexNormals();
  const roofMesh = new THREE.Mesh(roofGeo, bodyPaintMat);
  roofMesh.castShadow = true;
  chassis.add(roofMesh);

  // Slim A-pillars, B-pillars & C-pillars framing the windshield & windows
  const aPillarGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.075, 0.78));
  const leftAPillar = new THREE.Mesh(aPillarGeo, darkTrimMat);
  leftAPillar.position.set(-0.71, 1.07, -0.71);
  leftAPillar.rotation.x = -0.68;
  const rightAPillar = new THREE.Mesh(aPillarGeo, darkTrimMat);
  rightAPillar.position.set(0.71, 1.07, -0.71);
  rightAPillar.rotation.x = -0.68;
  chassis.add(leftAPillar, rightAPillar);

  const bPillarGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.46, 0.1));
  const leftBPillar = new THREE.Mesh(bPillarGeo, darkTrimMat);
  leftBPillar.position.set(-0.72, 1.08, 0.25);
  const rightBPillar = new THREE.Mesh(bPillarGeo, darkTrimMat);
  rightBPillar.position.set(0.72, 1.08, 0.25);
  chassis.add(leftBPillar, rightBPillar);

  const cPillarGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.08, 0.92));
  const leftCPillar = new THREE.Mesh(cPillarGeo, bodyPaintMat);
  leftCPillar.position.set(-0.69, 1.09, 1.28);
  leftCPillar.rotation.x = 0.54;
  const rightCPillar = new THREE.Mesh(cPillarGeo, bodyPaintMat);
  rightCPillar.position.set(0.69, 1.09, 1.28);
  rightCPillar.rotation.x = 0.54;
  chassis.add(leftCPillar, rightCPillar);

  // Tinted Glass Panels (cool slate, low env reflection so never yellow/emissive)
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x07101a,
      metalness: 0.05,
      roughness: 0.08,
      clearcoat: 0.45,
      envMapIntensity: 0.25,
      transparent: true,
      opacity: isSoftwareGl ? 0.14 : 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const frontGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.38, 0.78)), glassMat);
  frontGlass.position.set(0, 1.07, -0.71);
  frontGlass.rotation.x = -0.9;
  frontGlass.renderOrder = 4;
  chassis.add(frontGlass);

  // Rain/Fog overlay plane just inside windshield
  const rainGlassMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x4b6a82,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const rainGlassOverlay = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.36, 0.76)),
    rainGlassMat
  );
  rainGlassOverlay.position.set(0, 1.07, -0.705);
  rainGlassOverlay.rotation.x = -0.9;
  rainGlassOverlay.renderOrder = 5;
  chassis.add(rainGlassOverlay);

  const rearGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.32, 0.88)), glassMat);
  rearGlass.position.set(0, 1.09, 1.28);
  rearGlass.rotation.x = 1.02;
  rearGlass.renderOrder = 4;
  chassis.add(rearGlass);

  // Dual Windshield Wipers on cowl
  const createWiper = (xPos: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, 0.85, -0.98);
    pivot.rotation.x = -0.75;
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.44, 0.015)), darkTrimMat);
    arm.position.set(0, 0.22, 0);
    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.36, 0.02)), darkTrimMat);
    blade.position.set(0.02, 0.35, 0.01);
    blade.rotation.z = -0.18;
    pivot.add(arm, blade);
    return pivot;
  };
  const wiperLeft = createWiper(-0.42);
  const wiperRight = createWiper(0.08);
  chassis.add(wiperLeft, wiperRight);

  // 4. Detailed Interior: Floor, Seats, Center Console, Dashboard & Glowing Gauges
  const floorPan = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.48, 0.05, 1.85)),
    cabinFabricMat
  );
  floorPan.position.set(0, 0.28, -0.05);
  chassis.add(floorPan);

  // Driver & Passenger Seats (backrest clears cockpit camera at z=+0.16)
  const buildSeat = (xPos: number) => {
    const seat = new THREE.Group();
    seat.position.set(xPos, 0.35, 0.24);
    const cushion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.10, 0.48)), cabinFabricMat);
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.56, 0.10)), cabinFabricMat);
    back.position.set(0, 0.31, 0.22);
    back.rotation.x = -0.16;
    const headrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.16, 0.09)), cabinFabricMat);
    headrest.position.set(0, 0.64, 0.26);
    seat.add(cushion, back, headrest);
    return seat;
  };
  chassis.add(buildSeat(-0.34), buildSeat(0.34));

  // Dashboard Upper Cowl (slim high brow at y=0.79 so footwell & pedals stay completely visible below)
  const dashMain = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.48, 0.12, 0.24)),
    wornDashMat
  );
  dashMain.position.set(0, 0.78, -0.68);
  chassis.add(dashMain);

  // Instrument Binnacle Visor Brow (sits above gauges, doesn't block them)
  const dashHood = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.22)),
    wornDashMat
  );
  dashHood.position.set(-0.34, 0.965, -0.61);
  chassis.add(dashHood);

  // Dim Amber Backlit Instrument Cluster Face + Live Rotating Needles
  const gaugeFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: gaugeTex,
      emissiveMap: gaugeTex,
      emissive: 0xffa842,
      emissiveIntensity: 1.8,
      roughness: 0.4,
    })
  );
  const gaugeFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.36, 0.14)),
    gaugeFaceMat
  );
  gaugeFace.position.set(-0.34, 0.88, -0.555);
  gaugeFace.rotation.x = -0.12;
  chassis.add(gaugeFace);

  const needleGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.044, 0.005));
  needleGeo.translate(0, 0.018, 0);
  const needleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a36,
      emissive: 0xff5a36,
      emissiveIntensity: 2.0,
    })
  );
  const tachNeedle = new THREE.Group();
  tachNeedle.position.set(-0.425, 0.88, -0.548);
  tachNeedle.add(new THREE.Mesh(needleGeo, needleMat));
  const speedNeedle = new THREE.Group();
  speedNeedle.position.set(-0.255, 0.88, -0.548);
  speedNeedle.add(new THREE.Mesh(needleGeo, needleMat));
  chassis.add(tachNeedle, speedNeedle);

  // Tiny Dashboard Indicator & Stall Warning LEDs
  const ledGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.012, 0.006));
  const leftIndLed = new THREE.Mesh(ledGeo, leftBlinkerGlow);
  leftIndLed.position.set(-0.37, 0.92, -0.548);
  const rightIndLed = new THREE.Mesh(ledGeo, rightBlinkerGlow);
  rightIndLed.position.set(-0.31, 0.92, -0.548);
  const stallLed = new THREE.Mesh(ledGeo, stallWarnMat);
  stallLed.position.set(-0.34, 0.84, -0.548);
  chassis.add(leftIndLed, rightIndLed, stallLed);

  // Subtle cockpit-only cool night fill (Layer 2) + localized dim amber instrument cluster glow
  const cabinFillLight = new THREE.PointLight(0x9cb9db, 0.78, 1.75, 2.0);
  cabinFillLight.position.set(-0.28, 1.04, -0.02);
  cabinFillLight.layers.set(2);
  chassis.add(cabinFillLight);

  const clusterGlowLight = new THREE.PointLight(0xe69138, 0.24, 0.65, 2.0);
  clusterGlowLight.position.set(-0.34, 0.87, -0.44);
  clusterGlowLight.layers.set(2);
  chassis.add(clusterGlowLight);

  // Center Console Tunnel
  const centerTunnel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.22, 1.05)),
    wornDashMat
  );
  centerTunnel.position.set(0, 0.39, -0.22);
  chassis.add(centerTunnel);

  // Steering Column + Left/Right Stalks + Ignition Key
  const colShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.046, 0.28, 10)),
    darkTrimMat
  );
  colShaft.rotation.x = Math.PI / 2 - 0.32;
  colShaft.position.set(-0.34, 0.80, -0.46);
  chassis.add(colShaft);

  const leftStalk = new THREE.Group();
  leftStalk.position.set(-0.38, 0.81, -0.43);
  const lStalkMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.015, 0.015)), darkTrimMat);
  lStalkMesh.position.set(-0.055, 0, 0);
  leftStalk.add(lStalkMesh);
  chassis.add(leftStalk);

  const rightStalk = new THREE.Group();
  rightStalk.position.set(-0.30, 0.81, -0.43);
  const rStalkMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.015, 0.015)), darkTrimMat);
  rStalkMesh.position.set(0.055, 0, 0);
  rightStalk.add(rStalkMesh);
  chassis.add(rightStalk);

  const ignitionKey = new THREE.Group();
  ignitionKey.position.set(-0.27, 0.77, -0.44);
  const keyFob = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.022, 0.01)), chromeMat);
  keyFob.position.set(0.02, 0, 0.01);
  ignitionKey.add(keyFob);
  chassis.add(ignitionKey);

  // 5. Steering Wheel (Radius = 0.155m, center at (-0.34, 0.84, -0.34))
  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(-0.34, 0.84, -0.34);
  steeringWheelGroup.rotation.x = -0.32;

  const rimMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.155, 0.018, 10, 24)),
    darkTrimMat
  );
  steeringWheelGroup.add(rimMesh);

  const hubMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.032, 12)),
    wornDashMat
  );
  hubMesh.rotation.x = Math.PI / 2;
  steeringWheelGroup.add(hubMesh);

  const spokeHoriz = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.026, 0.016)),
    alloyMat
  );
  const spokeVert = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.028, 0.13, 0.016)),
    alloyMat
  );
  spokeVert.position.y = -0.075;
  steeringWheelGroup.add(spokeHoriz, spokeVert);

  const topStripe = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.02, 0.036, 0.038)),
    bodyPaintMat
  );
  topStripe.position.set(0, 0.155, 0);
  steeringWheelGroup.add(topStripe);
  chassis.add(steeringWheelGroup);

  // 6. H-Pattern Gear Shifter Stick & Gate Plate (center at (0, 0.52, -0.28))
  const gatePlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.13, 0.012, 0.15)),
    chromeMat
  );
  gatePlate.position.set(0, 0.525, -0.28);
  chassis.add(gatePlate);

  const shifterPivot = new THREE.Group();
  shifterPivot.position.set(0, 0.52, -0.28);
  const shifterStick = new THREE.Group();
  const stalkShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.009, 0.012, 0.19, 8)),
    chromeMat
  );
  stalkShaft.position.y = 0.095;
  const shiftKnob = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.026, 10, 8)),
    darkTrimMat
  );
  shiftKnob.position.y = 0.195;
  shifterStick.add(stalkShaft, shiftKnob);
  shifterPivot.add(shifterStick);
  chassis.add(shifterPivot);

  // 7. Handbrake Lever + Pleated Boot (beside driver seat at (-0.06, 0.52, -0.02))
  const hbBoot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.04, 0.14)), darkTrimMat);
  hbBoot.position.set(-0.06, 0.51, -0.04);
  chassis.add(hbBoot);

  const handbrakeLever = new THREE.Group();
  handbrakeLever.position.set(-0.06, 0.52, -0.02);
  const hbArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.026, 0.24)), darkTrimMat);
  hbArm.position.set(0, 0.01, -0.10);
  const hbGrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.032, 0.09)), wornDashMat);
  hbGrip.position.set(0, 0.01, -0.18);
  handbrakeLever.add(hbArm, hbGrip);
  chassis.add(handbrakeLever);

  // 7b. Cabin Interior Details: Shifter Boot, Cupholder + Glass Bottle, HVAC Vents, Mirror + Air Freshener, Door Armrests, Sun Visors
  const shiftBoot = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.058, 0.075, 4)),
    darkTrimMat
  );
  shiftBoot.position.set(0, 0.555, -0.28);
  shiftBoot.rotation.y = Math.PI / 4;
  chassis.add(shiftBoot);

  // Cupholder ring on console at (-0.03, 0.505, -0.42)
  const cupRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 12, 1, true)),
    darkTrimMat
  );
  cupRim.position.set(-0.03, 0.508, -0.42);
  chassis.add(cupRim);

  // Resting glass bottle in cupholder (hidden when driver hand holds it)
  const cupholderBottle = new THREE.Group();
  cupholderBottle.position.set(-0.03, 0.565, -0.42);
  const bottleGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b7a57,
      roughness: 0.18,
      metalness: 0.15,
    })
  );
  const bBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.029, 0.11, 10)), bottleGlassMat);
  const bNeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.024, 0.06, 10)), bottleGlassMat);
  bNeck.position.y = 0.082;
  const bLabel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0295, 0.0295, 0.048, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd99b38, roughness: 0.65 }))
  );
  bLabel.position.y = 0.005;
  cupholderBottle.add(bBody, bNeck, bLabel);
  chassis.add(cupholderBottle);

  // Center HVAC Vents & Dim Green Stereo Face + Passenger Glovebox
  const ventGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.04, 0.018));
  const ventLeft = new THREE.Mesh(ventGeo, darkTrimMat);
  ventLeft.position.set(-0.05, 0.80, -0.558);
  const ventRight = new THREE.Mesh(ventGeo, darkTrimMat);
  ventRight.position.set(0.05, 0.80, -0.558);
  const stereoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111820,
      emissive: 0x22c55e,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    })
  );
  const stereoFace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.042, 0.015)), stereoMat);
  stereoFace.position.set(0, 0.745, -0.558);
  const glovebox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.10, 0.016)), darkTrimMat);
  glovebox.position.set(0.36, 0.75, -0.558);
  chassis.add(ventLeft, ventRight, stereoFace, glovebox);

  // Door Armrests / Grab Handles
  const armRestGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.048, 0.42));
  const leftArmRest = new THREE.Mesh(armRestGeo, darkTrimMat);
  leftArmRest.position.set(-0.72, 0.68, -0.14);
  const rightArmRest = new THREE.Mesh(armRestGeo, darkTrimMat);
  rightArmRest.position.set(0.72, 0.68, -0.14);
  chassis.add(leftArmRest, rightArmRest);

  // Sun Visors along top windshield header
  const visorGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.09, 0.018));
  const leftVisor = new THREE.Mesh(visorGeo, cabinFabricMat);
  leftVisor.position.set(-0.34, 1.24, -0.42);
  leftVisor.rotation.x = -0.35;
  const rightVisor = new THREE.Mesh(visorGeo, cabinFabricMat);
  rightVisor.position.set(0.34, 1.24, -0.42);
  rightVisor.rotation.x = -0.35;
  chassis.add(leftVisor, rightVisor);

  // Rearview Mirror + Swaying Pine Air Freshener
  const mirrorStem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.06, 0.018)), darkTrimMat);
  mirrorStem.position.set(0, 1.24, -0.46);
  const rvMirror = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.19, 0.052, 0.022)), darkTrimMat);
  rvMirror.position.set(0, 1.20, -0.45);
  chassis.add(mirrorStem, rvMirror);

  const airFreshener = new THREE.Group();
  airFreshener.position.set(0, 1.175, -0.45);
  const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.002, 0.002, 0.048, 4)), chromeMat);
  cord.position.y = -0.024;
  const pine = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.028, 0.068, 4)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2a7a54, roughness: 0.85 }))
  );
  pine.position.y = -0.072;
  airFreshener.add(cord, pine);
  chassis.add(airFreshener);

  // 8. 3 Animated Floor Pedals (Clutch x=-0.47, Brake x=-0.34, Gas x=-0.22)
  const buildPedal = (xPos: number, w: number, h: number, colorHex: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, 0.56, -0.66);
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.17, 0.016)), chromeMat);
    arm.position.set(0, -0.085, 0.025);
    arm.rotation.x = -0.32;
    const padMat = trackMat(
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.55 })
    );
    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.022)), padMat);
    pad.position.set(0, -0.155, 0.055);
    pad.rotation.x = -0.52;
    pivot.add(arm, pad);
    return pivot;
  };
  const clutchPedal = buildPedal(-0.47, 0.060, 0.075, 0x94a3b8);
  const brakePedal = buildPedal(-0.34, 0.080, 0.070, 0x94a3b8);
  const gasPedal = buildPedal(-0.22, 0.052, 0.098, 0x94a3b8);
  chassis.add(clutchPedal, brakePedal, gasPedal);

  // 9. Exterior Bumpers, Grille, Mirrors, Lights & Real SpotLight Headlights
  const frontGrille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.16, 0.06)), darkTrimMat);
  frontGrille.position.set(0, 0.45, -2.11);
  const rearDiffuser = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.12, 0.18)), darkTrimMat);
  rearDiffuser.position.set(0, 0.27, 2.02);
  const exhaustTip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 12)), chromeMat);
  exhaustTip.rotation.x = Math.PI / 2;
  exhaustTip.position.set(0.48, 0.25, 2.07);
  chassis.add(frontGrille, rearDiffuser, exhaustTip);

  const mirrorGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.085, 0.11));
  const leftMirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
  leftMirror.position.set(-0.92, 0.92, -0.60);
  const rightMirror = new THREE.Mesh(mirrorGeo, bodyPaintMat);
  rightMirror.position.set(0.92, 0.92, -0.60);
  chassis.add(leftMirror, rightMirror);

  // Exterior Headlights + Rear Tail Lights + Turn Signals
  const lampGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.10, 0.07));
  const hlLeft = new THREE.Mesh(lampGeo, headlightMat);
  hlLeft.position.set(-0.60, 0.59, -2.06);
  const hlRight = new THREE.Mesh(lampGeo, headlightMat);
  hlRight.position.set(0.60, 0.59, -2.06);
  chassis.add(hlLeft, hlRight);

  const tailGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.10, 0.08));
  const tlLeft = new THREE.Mesh(tailGeo, brakeLightMat);
  tlLeft.position.set(-0.58, 0.66, 2.06);
  const tlRight = new THREE.Mesh(tailGeo, brakeLightMat);
  tlRight.position.set(0.58, 0.66, 2.06);
  chassis.add(tlLeft, tlRight);

  const blinkerGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.08, 0.08));
  const flBlink = new THREE.Mesh(blinkerGeo, leftBlinkerGlow);
  flBlink.position.set(-0.78, 0.59, -2.04);
  const rlBlink = new THREE.Mesh(blinkerGeo, leftBlinkerGlow);
  rlBlink.position.set(-0.78, 0.66, 2.04);
  const frBlink = new THREE.Mesh(blinkerGeo, rightBlinkerGlow);
  frBlink.position.set(0.78, 0.59, -2.04);
  const rrBlink = new THREE.Mesh(blinkerGeo, rightBlinkerGlow);
  rrBlink.position.set(0.78, 0.66, 2.04);
  chassis.add(flBlink, rlBlink, frBlink, rrBlink);

  // Dual Real Headlight SpotLights + Exterior-Only Soft Camera-Distance-Faded Volumetric Cones (Layer 1)
  const coneMatUniforms: Array<{ uOpacity: { value: number } }> = [];
  const createHeadlight = (xPos: number) => {
    const spot = new THREE.SpotLight(0xfff0d4, 62, 85, Math.PI / 5.0, 0.65, 1.55);
    spot.position.set(xPos, 0.60, -2.05);
    const target = new THREE.Object3D();
    target.position.set(xPos * 0.85, -0.12, -24);
    chassis.add(spot, target);
    spot.target = target;

    const coneGeo = trackGeo(new THREE.ConeGeometry(2.1, 15, 14, 1, true));
    coneGeo.translate(0, -7.5, 0);
    coneGeo.rotateX(Math.PI / 2); // Base projects FORWARD (-Z) in front of bumper
    const uniforms = {
      uColor: { value: new THREE.Color(0xffe6b3) },
      uOpacity: { value: 0.036 },
    };
    coneMatUniforms.push(uniforms);
    const coneMat = trackMat(
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          varying vec3 vWorldPos;
          varying float vLenFrac;
          void main() {
            vLenFrac = clamp(-position.z / 15.0, 0.0, 1.0);
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            vec4 mvPos = viewMatrix * worldPos;
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          varying vec3 vWorldPos;
          varying float vLenFrac;
          void main() {
            float camDist = length(cameraPosition - vWorldPos);
            float camFade = smoothstep(2.2, 5.5, camDist);
            float lenFade = pow(1.0 - vLenFrac, 1.85) * smoothstep(0.0, 0.12, vLenFrac);
            float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.45);
            float alpha = uOpacity * camFade * lenFade * fresnel;
            gl_FragColor = vec4(uColor * alpha, alpha);
          }
        `,
      })
    );
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(xPos, 0.60, -2.08);
    cone.rotation.x = -0.04;
    cone.layers.set(1); // Exterior camera only (cockpit camera disables layer 1)
    chassis.add(cone);
    return { spot, target, cone, uniforms };
  };

  const leftBeam = createHeadlight(-0.60);
  const rightBeam = createHeadlight(0.60);

  // 10. 4 Multi-Part Wheels
  const tireGeo = trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.23, 20));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.236, 14));
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.245, 0.036, 0.35));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.25, 10));
  hubGeo.rotateZ(Math.PI / 2);

  const createWheel = (): THREE.Group => {
    const wg = new THREE.Group();
    wg.add(new THREE.Mesh(tireGeo, tireMat));
    wg.add(new THREE.Mesh(rimGeo, alloyMat));
    const s1 = new THREE.Mesh(spokeGeo, alloyMat);
    const s2 = new THREE.Mesh(spokeGeo, alloyMat);
    s2.rotation.x = Math.PI / 3;
    const s3 = new THREE.Mesh(spokeGeo, alloyMat);
    s3.rotation.x = (2 * Math.PI) / 3;
    wg.add(s1, s2, s3, new THREE.Mesh(hubGeo, darkTrimMat));
    return wg;
  };

  const frontLeftSteer = new THREE.Group();
  frontLeftSteer.position.set(-0.79, 0.31, -1.28);
  const frontRightSteer = new THREE.Group();
  frontRightSteer.position.set(0.79, 0.31, -1.28);

  const flWheel = createWheel();
  const frWheel = createWheel();
  const rlWheel = createWheel();
  rlWheel.position.set(-0.79, 0.31, 1.28);
  const rrWheel = createWheel();
  rrWheel.position.set(0.79, 0.31, 1.28);

  frontLeftSteer.add(flWheel);
  frontRightSteer.add(frWheel);
  root.add(frontLeftSteer, frontRightSteer, rlWheel, rrWheel);

  // H-Pattern Stick Mapping
  const gearTargets: Record<GearId, { rx: number; rz: number }> = {
    N: { rx: 0, rz: 0 },
    1: { rx: -0.22, rz: 0.18 },
    2: { rx: 0.22, rz: 0.18 },
    3: { rx: -0.22, rz: 0.0 },
    4: { rx: 0.22, rz: 0.0 },
    5: { rx: -0.22, rz: -0.18 },
    R: { rx: 0.22, rz: -0.22 },
  };

  return {
    root,
    chassis,
    frontLeftSteer,
    frontRightSteer,
    wheelMeshes: [flWheel, frWheel, rlWheel, rrWheel],
    steeringWheelMesh: steeringWheelGroup,
    shifterPivot,
    shifterStick,
    handbrakeLever,
    ignitionKey,
    leftStalk,
    rightStalk,
    clutchPedal,
    brakePedal,
    gasPedal,
    wiperLeft,
    wiperRight,
    tachNeedle,
    speedNeedle,
    leftBlinkerGlow,
    rightBlinkerGlow,
    stallWarnMat,
    brakeLightMat,
    headlightMat,
    headlightLeft: leftBeam.spot,
    headlightRight: rightBeam.spot,
    headlightConeLeft: leftBeam.cone,
    headlightConeRight: rightBeam.cone,
    rainGlassOverlay,
    cabinFillLight,
    clusterGlowLight,
    cupholderBottle,
    airFreshener,
    setGearVisual: (gear, liftAmt) => {
      const target = gearTargets[gear];
      shifterPivot.rotation.x += (target.rx - shifterPivot.rotation.x) * 0.28;
      shifterPivot.rotation.z += (target.rz - shifterPivot.rotation.z) * 0.28;
      shifterStick.position.y = liftAmt * 0.028;
    },
    setPedalsVisual: (clutch, brake, gas) => {
      clutchPedal.rotation.x = clutch * 0.42;
      brakePedal.rotation.x = brake * 0.36;
      gasPedal.rotation.x = gas * 0.42;
    },
    setHeadlights: (mode, showCones = true) => {
      const on = mode !== 'off';
      const isHigh = mode === 'high';
      leftBeam.spot.intensity = !on ? 0 : isHigh ? 108 : 62;
      rightBeam.spot.intensity = !on ? 0 : isHigh ? 108 : 62;
      leftBeam.spot.angle = isHigh ? Math.PI / 4.2 : Math.PI / 5.0;
      rightBeam.spot.angle = isHigh ? Math.PI / 4.2 : Math.PI / 5.0;
      leftBeam.spot.distance = isHigh ? 125 : 85;
      rightBeam.spot.distance = isHigh ? 125 : 85;
      leftBeam.target.position.y = isHigh ? 0.22 : -0.12;
      rightBeam.target.position.y = isHigh ? 0.22 : -0.12;

      headlightMat.emissiveIntensity = !on ? 0.15 : isHigh ? 2.6 : 1.7;
      leftBeam.cone.visible = on && showCones;
      rightBeam.cone.visible = on && showCones;
      leftBeam.uniforms.uOpacity.value = isHigh ? 0.055 : 0.032;
      rightBeam.uniforms.uOpacity.value = isHigh ? 0.055 : 0.032;
    },
    setInteriorLightsEnabled: (enabled) => {
      cabinFillLight.visible = enabled;
      clusterGlowLight.visible = enabled;
    },
    setIndicators: (state, blinkOn) => {
      leftBlinkerGlow.emissiveIntensity = state === 'left' && blinkOn ? 2.4 : 0.0;
      rightBlinkerGlow.emissiveIntensity = state === 'right' && blinkOn ? 2.4 : 0.0;
      const targetRot = state === 'left' ? -0.18 : state === 'right' ? 0.18 : 0;
      leftStalk.rotation.z += (targetRot - leftStalk.rotation.z) * 0.25;
    },
    setWipersAngle: (angleRad, raining) => {
      wiperLeft.rotation.z = angleRad;
      wiperRight.rotation.z = angleRad;
      (rainGlassOverlay.material as THREE.MeshBasicMaterial).opacity = raining ? 0.14 : 0.0;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
