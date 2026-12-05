import { VehicleInputs } from '../sim/VehicleController';

/**
 * MobileInputManager.ts
 * Unified touch + keyboard input hub separating continuous held axes
 * (steering, throttle, brake, analog clutch 0..1) from edge-triggered
 * one-shot actions (shift up/down, ignition, handbrake, camera, pause, mute).
 */
export interface InputActions {
  shiftUp: boolean;
  shiftDown: boolean;
  shiftNeutral: boolean;
  shiftReverse: boolean;
  toggleIgnition: boolean;
  toggleHandbrake: boolean;
  cycleCamera: boolean;
  togglePause: boolean;
  toggleMute: boolean;
  toggleHud: boolean;
  toggleHeadlights: boolean;
  toggleLeftIndicator: boolean;
  toggleRightIndicator: boolean;
  toggleWipers: boolean;
  toggleDebug: boolean;
  triggerPuff: boolean;
  triggerDrink: boolean;
  startTrigger: boolean;
}

export class MobileInputManager {
  private heldKeys = new Set<string>();
  private touchSteerLeft = false;
  private touchSteerRight = false;
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchClutch: number | null = null; // null = keyboard clutch drives pedal
  private touchHorn = false;
  private keyClutchLevel = 0;

  public handbrake = true;

  private pendingActions: InputActions = {
    shiftUp: false,
    shiftDown: false,
    shiftNeutral: false,
    shiftReverse: false,
    toggleIgnition: false,
    toggleHandbrake: false,
    cycleCamera: false,
    togglePause: false,
    toggleMute: false,
    toggleHud: false,
    toggleHeadlights: false,
    toggleLeftIndicator: false,
    toggleRightIndicator: false,
    toggleWipers: false,
    toggleDebug: false,
    triggerPuff: false,
    triggerDrink: false,
    startTrigger: false,
  };

  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private blurHandler: () => void;

  private attached = false;

  constructor() {
    this.keyDownHandler = (e: KeyboardEvent) => {
      const code = e.code;
      const isRepeat = this.heldKeys.has(code);
      this.heldKeys.add(code);

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (isRepeat) return;

      if (code === 'KeyE') this.pendingActions.shiftUp = true;
      else if (code === 'KeyQ') this.pendingActions.shiftDown = true;
      else if (code === 'KeyN') this.pendingActions.shiftNeutral = true;
      else if (code === 'KeyR') this.pendingActions.shiftReverse = true;
      else if (code === 'KeyI') this.pendingActions.toggleIgnition = true;
      else if (code === 'KeyH') this.pendingActions.toggleHandbrake = true;
      else if (code === 'KeyL') this.pendingActions.toggleHeadlights = true;
      else if (code === 'KeyZ') this.pendingActions.toggleLeftIndicator = true;
      else if (code === 'KeyX') this.pendingActions.toggleRightIndicator = true;
      else if (code === 'KeyT') this.pendingActions.toggleWipers = true;
      else if (code === 'KeyG') this.pendingActions.triggerPuff = true;
      else if (code === 'KeyB') this.pendingActions.triggerDrink = true;
      else if (code === 'KeyC') this.pendingActions.cycleCamera = true;
      else if (code === 'KeyM') this.pendingActions.toggleMute = true;
      else if (code === 'KeyV') this.pendingActions.toggleHud = true;
      else if (code === 'F9' || code === 'Backquote') {
        e.preventDefault();
        this.pendingActions.toggleDebug = true;
      }
      else if (code === 'Escape' || code === 'KeyP') this.pendingActions.togglePause = true;
      else if (code === 'Enter') this.pendingActions.startTrigger = true;
    };

    this.keyUpHandler = (e: KeyboardEvent) => {
      this.heldKeys.delete(e.code);
    };

    this.blurHandler = () => {
      this.clearAllHeld();
    };
  }

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);
  }

  public clearAllHeld(): void {
    this.heldKeys.clear();
    this.touchSteerLeft = false;
    this.touchSteerRight = false;
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchClutch = null;
    this.touchHorn = false;
  }

  public setTouchHorn(pressed: boolean): void {
    this.touchHorn = pressed;
  }

  public isHornHeld(): boolean {
    return this.touchHorn || this.heldKeys.has('KeyF');
  }

  // Touch setters called from MobileControlsOverlay
  public setTouchSteerLeft(pressed: boolean): void {
    this.touchSteerLeft = pressed;
  }

  public setTouchSteerRight(pressed: boolean): void {
    this.touchSteerRight = pressed;
  }

  public setTouchThrottle(val: number): void {
    this.touchThrottle = Math.max(0, Math.min(1, val));
  }

  public setTouchBrake(val: number): void {
    this.touchBrake = Math.max(0, Math.min(1, val));
  }

  public setTouchClutch(val: number | null): void {
    this.touchClutch = val === null ? null : Math.max(0, Math.min(1, val));
  }

  public queueAction(action: keyof InputActions): void {
    this.pendingActions[action] = true;
  }

  public triggerHaptic(pattern: number | number[]): void {
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Ignore if unsupported
    }
  }

  public isKeyHeld(code: string): boolean {
    return this.heldKeys.has(code);
  }

  public consumeActions(): InputActions {
    const out = { ...this.pendingActions };
    this.pendingActions.shiftUp = false;
    this.pendingActions.shiftDown = false;
    this.pendingActions.shiftNeutral = false;
    this.pendingActions.shiftReverse = false;
    this.pendingActions.toggleIgnition = false;
    this.pendingActions.toggleHandbrake = false;
    this.pendingActions.cycleCamera = false;
    this.pendingActions.togglePause = false;
    this.pendingActions.toggleMute = false;
    this.pendingActions.toggleHud = false;
    this.pendingActions.toggleHeadlights = false;
    this.pendingActions.toggleLeftIndicator = false;
    this.pendingActions.toggleRightIndicator = false;
    this.pendingActions.toggleWipers = false;
    this.pendingActions.toggleDebug = false;
    this.pendingActions.triggerPuff = false;
    this.pendingActions.triggerDrink = false;
    this.pendingActions.startTrigger = false;
    return out;
  }

  public sampleVehicleInputs(dt: number): VehicleInputs {
    const steerLeft =
      this.touchSteerLeft || this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const steerRight =
      this.touchSteerRight || this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');
    const steer = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);

    const keyThrottle =
      this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0;
    const keyBrake =
      this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0;

    // Keyboard clutch (ShiftLeft / ShiftRight / Space): presses quickly,
    // releases smoothly through the bite zone so keyboard players can feel the bite point too!
    const keyClutchPressed =
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.heldKeys.has('Space');

    const clutchRate = keyClutchPressed ? 16.0 : 2.6;
    const targetKeyClutch = keyClutchPressed ? 1 : 0;
    this.keyClutchLevel +=
      (targetKeyClutch - this.keyClutchLevel) * Math.min(1, dt * clutchRate);

    const clutch =
      this.touchClutch !== null ? this.touchClutch : this.keyClutchLevel;

    return {
      throttle: Math.max(this.touchThrottle, keyThrottle),
      brake: Math.max(this.touchBrake, keyBrake),
      clutch,
      steer,
      handbrake: this.handbrake,
    };
  }

  public dispose(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('blur', this.blurHandler);
  }
}
