import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioController } from './audio/AudioController';
import { DashboardUI, HudToastAlert } from './components/DashboardUI';
import { DebugPanel } from './components/DebugPanel';
import { MobileControlsOverlay } from './components/MobileControlsOverlay';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { VisualSettingsPanel } from './components/VisualSettingsPanel';
import { MobileInputManager } from './input/MobileInputManager';
import { CameraMode } from './scene/CameraController';
import { createDrivingScene, DrivingSceneHandle } from './scene/DrivingScene';
import {
  DebugVisualFlags,
  DEFAULT_DEBUG_FLAGS,
  DEFAULT_VISUAL_SETTINGS,
  HeadlightMode,
  IndicatorState,
  VisualSettings,
} from './scene/VisualSettings';
import { DEFAULT_CAR_CONFIG } from './sim/CarConfig';
import { VehicleController, VehicleTelemetry } from './sim/VehicleController';

type GameState = 'title' | 'playing' | 'paused';

function getInitialGameState(): GameState {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'title';
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [gameState, setGameState] = useState<GameState>(getInitialGameState);
  const gameStateRef = useRef<GameState>(gameState);

  const carRef = useRef<VehicleController>(new VehicleController(DEFAULT_CAR_CONFIG));
  const inputRef = useRef<MobileInputManager>(new MobileInputManager());
  const audioRef = useRef<AudioController | null>(null);
  const sceneRef = useRef<DrivingSceneHandle | null>(null);

  const [telemetry, setTelemetry] = useState<VehicleTelemetry>(() =>
    carRef.current.getTelemetry()
  );
  const [cameraMode, setCameraMode] = useState<CameraMode>('cockpit');
  const [muted, setMuted] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('debug') === '1';
    }
    return false;
  });
  const [isHdrTarget, setIsHdrTarget] = useState(true);
  const [visualSettings, setVisualSettings] = useState<VisualSettings>(DEFAULT_VISUAL_SETTINGS);
  const [debugFlags, setDebugFlags] = useState<DebugVisualFlags>(DEFAULT_DEBUG_FLAGS);

  const [headlights, setHeadlights] = useState<HeadlightMode>('low');
  const [indicators, setIndicators] = useState<IndicatorState>('off');
  const [wipersActive, setWipersActive] = useState(false);
  const [blinkOn, setBlinkOn] = useState(false);
  const [toastAlert, setToastAlert] = useState<HudToastAlert | null>(null);

  const headlightsRef = useRef<HeadlightMode>('low');
  const indicatorsRef = useRef<IndicatorState>('off');
  const wipersRef = useRef<boolean>(false);
  const visualSettingsRef = useRef<VisualSettings>(DEFAULT_VISUAL_SETTINGS);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: HudToastAlert['tone']) => {
    setToastAlert({ text, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastAlert(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    headlightsRef.current = headlights;
  }, [headlights]);

  useEffect(() => {
    indicatorsRef.current = indicators;
  }, [indicators]);

  useEffect(() => {
    wipersRef.current = wipersActive;
  }, [wipersActive]);

  const handleVisualSettingsChange = useCallback((next: VisualSettings) => {
    visualSettingsRef.current = next;
    setVisualSettings(next);
    sceneRef.current?.updateVisualSettings(next);
    if (next.rain && !wipersRef.current) {
      wipersRef.current = true;
      setWipersActive(true);
    }
  }, []);

  const handleDebugFlagsChange = useCallback((next: DebugVisualFlags) => {
    setDebugFlags(next);
    sceneRef.current?.updateDebugFlags(next);
  }, []);

  useEffect(() => {
    gameStateRef.current = gameState;
    document.body.dataset.state = gameState;
    if (gameState !== 'playing') {
      audioRef.current?.setHorn(false);
      audioRef.current?.suspendForPause();
      inputRef.current.clearAllHeld();
    }
  }, [gameState]);

  const startDriving = useCallback(() => {
    audioRef.current?.unlock();
    inputRef.current.clearAllHeld();
    const car = carRef.current;
    sceneRef.current?.resetCamera(car.x, car.z, car.headingRad);
    setGameState('playing');
  }, []);

  const resetCar = useCallback(() => {
    const car = carRef.current;
    car.reset();
    inputRef.current.handbrake = true;
    inputRef.current.clearAllHeld();
    sceneRef.current?.resetTraffic(car.z);
    sceneRef.current?.resetCamera(car.x, car.z, car.headingRad);
    setTelemetry(car.getTelemetry());
    setGameState('playing');
  }, []);

  const cycleCamera = useCallback(() => {
    if (!sceneRef.current) return;
    const next = sceneRef.current.cycleCamera();
    setCameraMode(next);
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    setMuted(audio.toggleMute());
  }, []);

  useEffect(() => {
    const onTitleKey = (e: KeyboardEvent) => {
      if (gameStateRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startDriving();
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [startDriving]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const input = inputRef.current;
    input.attach();
    const audio = new AudioController();
    const scene = createDrivingScene(mountEl);

    audioRef.current = audio;
    sceneRef.current = scene;
    setIsHdrTarget(scene.isHdrTarget);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let lastHudSync = 0;
    let blinkTimer = 0;
    let localBlink = false;
    let wasHornHeld = false;

    const afterDraw = (cb: () => void) => {
      const canvas = mountEl.querySelector('canvas');
      const gl = canvas?.getContext('webgl2') as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const state = gameStateRef.current;
      const actions = input.consumeActions();
      const car = carRef.current;

      if (state === 'playing') {
        if (actions.togglePause) {
          setSettingsOpen(false);
          setGameState('paused');
        } else {
          if (actions.toggleMute) {
            audio.unlock();
            setMuted(audio.toggleMute());
          }
          if (actions.toggleHud) {
            setHudHidden((h) => !h);
          }
          if (actions.toggleDebug) {
            setDebugOpen((d) => !d);
          }
          if (actions.cycleCamera) {
            setCameraMode(scene.cycleCamera());
          }
          if (actions.toggleHeadlights) {
            audio.unlock();
            const order: HeadlightMode[] = ['low', 'high', 'off'];
            const next = order[(order.indexOf(headlightsRef.current) + 1) % order.length];
            headlightsRef.current = next;
            setHeadlights(next);
            scene.triggerLeftStalkHand();
            audio.playShiftClick();
          }
          if (actions.toggleLeftIndicator) {
            audio.unlock();
            const next: IndicatorState = indicatorsRef.current === 'left' ? 'off' : 'left';
            indicatorsRef.current = next;
            setIndicators(next);
            scene.triggerLeftStalkHand();
            audio.playIndicatorTick(true);
          }
          if (actions.toggleRightIndicator) {
            audio.unlock();
            const next: IndicatorState = indicatorsRef.current === 'right' ? 'off' : 'right';
            indicatorsRef.current = next;
            setIndicators(next);
            scene.triggerLeftStalkHand();
            audio.playIndicatorTick(true);
          }
          if (actions.toggleWipers) {
            audio.unlock();
            const next = !wipersRef.current;
            wipersRef.current = next;
            setWipersActive(next);
            scene.triggerWiperStalkHand();
            audio.playShiftClick();
          }
          if (actions.toggleHandbrake) {
            audio.unlock();
            input.handbrake = car.toggleHandbrake();
            scene.triggerHandbrakeHand();
            audio.playHandbrakeClick();
          }
          if (actions.toggleIgnition) {
            audio.unlock();
            const res = car.toggleIgnition();
            scene.triggerIgnitionHand();
            if (res === 'started_cranking') audio.playStarter();
          }
          if (actions.triggerPuff) {
            audio.unlock();
            if (!visualSettingsRef.current.cigarette) {
              const next = { ...visualSettingsRef.current, cigarette: true };
              visualSettingsRef.current = next;
              setVisualSettings(next);
              scene.updateVisualSettings(next);
            }
            scene.triggerPuffHand();
          }
          if (actions.triggerDrink) {
            audio.unlock();
            scene.triggerDrinkHand();
            audio.playSipSound();
            showToast('Taking a sip from cupholder bottle', 'sky');
          }

          // Horn continuous press
          const hornHeld = input.isHornHeld();
          if (hornHeld && !wasHornHeld) {
            audio.unlock();
            scene.triggerHornHand();
          }
          wasHornHeld = hornHeld;
          audio.setHorn(hornHeld);

          // Indicator flash relay
          if (indicatorsRef.current !== 'off') {
            blinkTimer += dt;
            if (blinkTimer >= 0.42) {
              blinkTimer = 0;
              localBlink = !localBlink;
              setBlinkOn(localBlink);
              audio.playIndicatorTick(localBlink);
            }
          } else if (localBlink) {
            localBlink = false;
            blinkTimer = 0;
            setBlinkOn(false);
          }

          const vehicleInputs = input.sampleVehicleInputs(dt);
          if (visualSettingsRef.current.impairedSway) {
            const drift =
              Math.sin(now * 0.0014) * 0.22 + Math.cos(now * 0.0009) * 0.12;
            vehicleInputs.steer = Math.max(-1, Math.min(1, vehicleInputs.steer + drift));
          }
          const handleShiftOutcome = (outcome: {
            success: boolean;
            grind: boolean;
            currentGear: VehicleTelemetry['gear'];
          }) => {
            audio.unlock();
            if (outcome.grind) {
              audio.playGearGrind();
              input.triggerHaptic([45, 30, 45]);
            } else if (outcome.success) {
              scene.triggerShiftHand(outcome.currentGear);
              audio.playShiftClick();
              input.triggerHaptic(22);
            }
          };

          if (actions.shiftUp) handleShiftOutcome(car.shiftUp(vehicleInputs.clutch));
          if (actions.shiftDown) handleShiftOutcome(car.shiftDown(vehicleInputs.clutch));
          if (actions.shiftNeutral) handleShiftOutcome(car.shiftTo('N', vehicleInputs.clutch));
          if (actions.shiftReverse) handleShiftOutcome(car.shiftTo('R', vehicleInputs.clutch));

          const events = car.step(dt, vehicleInputs);
          if (events.justStalled) {
            audio.playStall();
            input.triggerHaptic([80, 40, 80]);
          }
          if (events.justStarted) {
            audio.playShiftClick();
          }

          const trafficEv = scene.stepTraffic(dt, car.x, car.z, car.forwardSpeedMs);
          if (trafficEv.collided) {
            car.forwardSpeedMs = Math.max(
              -12,
              Math.min(25, car.forwardSpeedMs + trafficEv.collisionImpulseMs)
            );
            audio.playCollisionThud();
            input.triggerHaptic([70, 35, 70]);
            showToast('Traffic collision! Keep safe distance', 'rose');
          } else if (trafficEv.pedestrianWarning) {
            showToast('Yield! Pedestrians crossing on RED', 'rose');
          } else if (trafficEv.redLightViolation) {
            showToast('Red light violation at junction!', 'amber');
          }
          if (trafficEv.honkDistanceM !== null) {
            audio.playTrafficHorn(trafficEv.honkDistanceM);
          }
          if (trafficEv.passByRelSpeedMs !== null) {
            audio.playTrafficPassBy(trafficEv.passByRelSpeedMs);
          }

          const tel = car.getTelemetry();
          audio.updateEngine(tel.rpm, tel.throttle, tel.running, tel.starting, true);
          scene.updateCar(dt, tel, 'playing', {
            headlights: headlightsRef.current,
            indicators: indicatorsRef.current,
            blinkOn: localBlink,
            wipersActive: wipersRef.current,
          });

          if (now - lastHudSync > 65) {
            lastHudSync = now;
            setTelemetry(tel);
          }
        }
      } else if (state === 'paused') {
        if (actions.togglePause) {
          setGameState('playing');
        }
        scene.updateCar(dt, car.getTelemetry(), 'paused', {
          headlights: headlightsRef.current,
          indicators: indicatorsRef.current,
          blinkOn: localBlink,
          wipersActive: wipersRef.current,
        });
      } else {
        scene.updateCar(dt, car.getTelemetry(), 'title', {
          headlights: headlightsRef.current,
          indicators: indicatorsRef.current,
          blinkOn: false,
          wipersActive: wipersRef.current,
        });
      }

      scene.renderFrame();

      if (scene.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (scene.isSoftwareGl) {
      scene.renderFrame();
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      input.dispose();
      audio.dispose();
      scene.dispose();
    };
  }, []);

  const dragLookRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-neutral-950">
      <div
        ref={canvasMountRef}
        data-testid="driving-canvas"
        onPointerDown={(e) => {
          audioRef.current?.unlock();
          if (gameState === 'playing' && cameraMode === 'cockpit') {
            dragLookRef.current = { active: true, x: e.clientX, y: e.clientY };
          }
        }}
        onPointerMove={(e) => {
          if (dragLookRef.current.active) {
            const dx = e.clientX - dragLookRef.current.x;
            const dy = e.clientY - dragLookRef.current.y;
            dragLookRef.current.x = e.clientX;
            dragLookRef.current.y = e.clientY;
            sceneRef.current?.addCockpitLook(dx, dy);
          }
        }}
        onPointerUp={() => {
          dragLookRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragLookRef.current.active = false;
        }}
        className="w-full h-full"
      />

      {gameState === 'title' && <TitleOverlay onStart={startDriving} />}

      {gameState === 'playing' && (
        <>
          <DashboardUI
            telemetry={telemetry}
            cameraMode={cameraMode}
            headlights={headlights}
            indicators={indicators}
            blinkOn={blinkOn}
            muted={muted}
            hudHidden={hudHidden}
            settingsOpen={settingsOpen}
            impairedSway={visualSettings.impairedSway}
            toastAlert={toastAlert}
            onCycleCamera={cycleCamera}
            onToggleMute={toggleMute}
            onToggleHud={() => setHudHidden((h) => !h)}
            onToggleSettings={() => setSettingsOpen((o) => !o)}
            onPause={() => {
              setSettingsOpen(false);
              setGameState('paused');
            }}
          />
          {settingsOpen && (
            <VisualSettingsPanel
              settings={visualSettings}
              onChange={handleVisualSettingsChange}
              onOpenDebug={() => {
                setDebugOpen((d) => !d);
                setSettingsOpen(false);
              }}
              onClose={() => setSettingsOpen(false)}
            />
          )}
          {debugOpen && (
            <DebugPanel
              flags={debugFlags}
              isHdrTarget={isHdrTarget}
              onChange={handleDebugFlagsChange}
              onClose={() => setDebugOpen(false)}
            />
          )}
          <MobileControlsOverlay
            input={inputRef.current}
            telemetry={telemetry}
            headlights={headlights}
            indicators={indicators}
            wipersActive={wipersActive}
            cigaretteEnabled={visualSettings.cigarette}
            hudHidden={hudHidden}
          />
        </>
      )}

      {gameState === 'paused' && (
        <PauseModal
          telemetry={telemetry}
          onResume={() => setGameState('playing')}
          onRestart={resetCar}
          onReturnToTitle={() => {
            resetCar();
            setGameState('title');
          }}
        />
      )}
    </main>
  );
}
