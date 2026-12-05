import {useEffect,useRef,useState} from "react";
import {MathUtils} from "three";
import {X} from "lucide-react";
export function CameraNavigator({ onMove, onClose }: { onMove: (point: [number, number] | null) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "error">("starting");
  const [message, setMessage] = useState("Initialisation locale de la navigation gestuelle…");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let landmarker: { detectForVideo: (video: HTMLVideoElement, time: number) => { faceLandmarks?: { x: number; y: number }[][] }; close: () => void } | null = null;
    let frame = 0;
    let active = true;
    let lastDetectionAt = 0;
    let smooth: [number, number] = [0, 0];
    let center: [number, number] | null = null;
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 360 }, audio: false });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
        const vision = await import("@mediapipe/tasks-vision");
        const asset = (path: string) => new URL(import.meta.env.BASE_URL + path, document.baseURI).href;
        const files = await vision.FilesetResolver.forVisionTasks(asset("mediapipe/wasm"), false);
        const options = {
          baseOptions: { modelAssetPath: asset("models/face_landmarker.task"), delegate: "GPU" as const },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: false,
        } as const;
        try {
          landmarker = await vision.FaceLandmarker.createFromOptions(files, options);
        } catch {
          landmarker = await vision.FaceLandmarker.createFromOptions(files, {
            ...options,
            baseOptions: { ...options.baseOptions, delegate: "CPU" },
          });
        }
        if (!active) { landmarker.close(); return; }
        setStatus("live");
        setMessage("Déplacez doucement votre tête pour orienter le regard.");
        const track = () => {
          const video = videoRef.current;
          if (!active) return;
          if (!video || video.readyState < 2 || !landmarker) { frame = requestAnimationFrame(track); return; }
          const now = performance.now();
          if (now - lastDetectionAt > 55) {
            lastDetectionAt = now;
            let result;
            try { result = landmarker.detectForVideo(video, now); } catch {
              stream?.getTracks().forEach((track) => track.stop());
              onMove(null); setStatus("error"); setMessage("Suivi indisponible. Tu peux toujours glisser pour naviguer."); return;
            }
            const nose = result.faceLandmarks?.[0]?.[1];
            if (nose) {
              center ??= [nose.x, nose.y];
              const target: [number, number] = [
                MathUtils.clamp((center[0] - nose.x) * 3.2, -1, 1),
                MathUtils.clamp((center[1] - nose.y) * 3, -1, 1),
              ];
              smooth = [smooth[0] + (target[0] - smooth[0]) * .13, smooth[1] + (target[1] - smooth[1]) * .13];
              onMove(smooth);
            } else {
              onMove(null);
            }
          }
          frame = requestAnimationFrame(track);
        };
        frame = requestAnimationFrame(track);
      } catch (error) {
        stream?.getTracks().forEach((track) => track.stop());
        setStatus("error");
        setMessage(error instanceof Error && error.name === "NotAllowedError"
          ? "Accès refusé. Autorisez la caméra ou fermez ce panneau pour reprendre les commandes classiques."
          : "Navigation faciale indisponible sur cet appareil. Le pointeur et le clavier restent actifs.");
      }
    };
    void start();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      landmarker?.close();
      stream?.getTracks().forEach((track) => track.stop());
      onMove(null);
    };
  }, [onMove]);
  return (
    <section className="camera-panel" aria-label="Navigation caméra">
      <div className="card-topline"><span className="tiny-tag">Navigation opt-in</span><button className="modal-close" onClick={onClose} aria-label="Désactiver la caméra"><X size={15} /></button></div>
      <p className="camera-copy">{message}</p>
      <video ref={videoRef} className="camera-preview" muted playsInline />
       <div className="mini-label" style={{ marginTop: 9 }}>{status === "live" ? "Traitement local · aucun flux envoyé" : status === "error" ? "Caméra non active" : "Chargement du modèle local"}</div>
    </section>
  );
}

