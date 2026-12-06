type FacePose = [number, number, number];
type Rotation = [number, number];

// A stronger but bounded "open window" rotation. Depth never drives movement.
const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));
export function headAngles(pose: FacePose | null, paused: boolean): Rotation {
  if (!pose || paused) return [0, 0];
  return [clampUnit(pose[0]) * .155, -clampUnit(pose[2]) * .115];
}

export function headBlend(seconds: number): number {
  return 1 - Math.exp(-Math.max(0, Math.min(seconds, .07)) * 10);
}

export function smoothHeadPose(previous: FacePose, target: FacePose): FacePose {
  const change = Math.max(Math.abs(target[0] - previous[0]), Math.abs(target[2] - previous[2]));
  // Small variations stay soft; distinct turns catch up quicker.
  const blend = .14 + .10 * Math.min(1, change / .55);
  return [
    previous[0] + (target[0] - previous[0]) * blend,
    previous[1] + (target[1] - previous[1]) * .13,
    previous[2] + (target[2] - previous[2]) * blend,
  ];
}

// The saved choice is opt-in only. Browser permissions still control the camera.
const faceTrackingKey = "subrosa.face-tracking.v1";
export function savedFaceTracking(): boolean {
  try { return localStorage.getItem(faceTrackingKey) === "on"; } catch { return false; }
}
export function saveFaceTracking(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(faceTrackingKey, "on");
    else localStorage.removeItem(faceTrackingKey);
  } catch { /* The current session still works if browser storage is blocked. */ }
}
