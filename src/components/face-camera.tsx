import {saveFaceTracking,smoothHeadPose} from "@/lib/head-response";
import type {FaceLandmarker} from "@mediapipe/tasks-vision";
import {useEffect,useRef,useState} from "react";
import {MathUtils} from "three";
import {Camera,Eye,EyeOff,VideoOff} from "lucide-react";
export function CameraNavigator({ onMove, onClose }: { onMove: (point: [number, number, number] | null) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [preview,setPreview]=useState(false),[panel,setPanel]=useState(false);
  const indicator=useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "error">("starting");
  const [hasFace,setHasFace]=useState(false);
  const [message, setMessage] = useState("Initialisation locale de la navigation gestuelle…");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;
    let rebuildOnCPU: (() => Promise<FaceLandmarker>) | null = null;
    let lastVideoTime = -1;
    let frame = 0;
    let active = true;
    let lastDetectionAt = 0;
    let smooth: [number, number, number] = [0, 0, 0];
    let center: [number, number, number] | null = null;
    const dead=(v:number)=>Math.sign(v)*Math.max(0,Math.abs(v)-.12)/.88;
    const resumeVideo = () => {
      if (active && !document.hidden && videoRef.current?.paused && videoRef.current.srcObject) {
        void videoRef.current.play().catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", resumeVideo);
    window.addEventListener("pageshow", resumeVideo);
    const fail = (message: string) => {
      if (!active) return;
      stream?.getTracks().forEach((track) => track.stop());
      onMove(null); setHasFace(false); setStatus("error"); setMessage(message);
    };
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 360 }, audio: false });
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
        if (!active) return;
        saveFaceTracking(true);
        const vision = await import("@mediapipe/tasks-vision");
        const asset = (path: string) => new URL(import.meta.env.BASE_URL + path, document.baseURI).href;
        const files = await vision.FilesetResolver.forVisionTasks(asset("mediapipe/wasm"), false);
        const options = {
          baseOptions: { modelAssetPath: asset("models/face_landmarker.task"), delegate: "GPU" as const },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: true,
        } as const;
        const cpu = () => vision.FaceLandmarker.createFromOptions(files, {
          ...options, baseOptions: { ...options.baseOptions, delegate: "CPU" },
        });
        try {
          landmarker = await vision.FaceLandmarker.createFromOptions(files, options);
          rebuildOnCPU = cpu;
        } catch {
          if (!active) return;
          landmarker = await cpu();
        }
        if (!active) { landmarker.close(); landmarker = null; return; }
        setStatus("live");
        setMessage("Tourne légèrement la tête pour explorer le cadrage. Maintiens les flèches pour avancer ou reculer.");
        const track = () => {
          const video = videoRef.current;
          if (!active) return;
          if (!video || video.readyState < 2 || !landmarker) { frame = requestAnimationFrame(track); return; }
          const now = performance.now();
          if (video.currentTime !== lastVideoTime && now - lastDetectionAt > 55) {
            lastDetectionAt = now;
            lastVideoTime = video.currentTime;
            let result;
            try { result = landmarker.detectForVideo(video, now); } catch {
              const restore = rebuildOnCPU;
              rebuildOnCPU = null;
              if (!restore) {
                fail("Suivi indisponible. Tu peux toujours glisser pour naviguer.");
                return;
              }
              try { landmarker.close(); } catch { /* A lost GPU context may already be closed. */ }
              landmarker = null;
              setHasFace(false); onMove(null);
              void restore().then(next => {
                if (!active) { next.close(); return; }
                landmarker = next; lastVideoTime = -1;
                frame = requestAnimationFrame(track);
              }).catch(() => fail("Suivi indisponible. Tu peux toujours glisser pour naviguer."));
              return;
            }
            const nose = result.faceLandmarks?.[0]?.[1];
            const left=result.faceLandmarks?.[0]?.[33], right=result.faceLandmarks?.[0]?.[263];
            const m=result.facialTransformationMatrixes?.[0]?.data;
            if (nose && left && right && m && m.length===16) {
              setHasFace(true);
              const yaw=Math.atan2(m[8],m[10]);
              const pitch=Math.atan2(-m[9],Math.hypot(m[8],m[10]));
              const depth=Math.abs(m[14]);
              center ??= [yaw,Math.max(depth,.001),pitch];
              const target:[number,number,number]=[
                dead(MathUtils.clamp((yaw-center[0])*4,-1,1)),
                dead(MathUtils.clamp((1-depth/center[1])*5,-1,1)),
                dead(MathUtils.clamp((pitch-center[2])*4,-1,1))
              ];
              smooth=smoothHeadPose(smooth,target);
              onMove(smooth);
            } else {
              setHasFace(false);
              smooth=[0,0,0];
              onMove(null);
            }
          }
          frame = requestAnimationFrame(track);
        };
        frame = requestAnimationFrame(track);
      } catch (error) {
        if (!active) return;
        const denied = error instanceof Error && error.name === "NotAllowedError";
        if (denied) saveFaceTracking(false);
        fail(denied
          ? "Accès refusé. Autorise la caméra dans le navigateur, puis désactive et réactive le suivi."
          : "Navigation faciale indisponible sur cet appareil. Le pointeur et le clavier restent actifs.");
      }
    };
    void start();
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", resumeVideo);
      window.removeEventListener("pageshow", resumeVideo);
      cancelAnimationFrame(frame);
      try { landmarker?.close(); } catch { /* The renderer may have already lost its context. */ }
      stream?.getTracks().forEach((track) => track.stop());
      onMove(null);
    };
  }, [onMove]);
  const label=status==="live"?"Caméra active":status==="error"?"Caméra indisponible":"Activation de la caméra";
  const visible=panel&&preview;
  return (
    <div className="camera-control" onKeyDown={e=>{if(e.key==="Escape"&&panel){e.stopPropagation();setPanel(false);indicator.current?.focus();}}}>
      <button ref={indicator} className="icon quiet-icon camera-indicator" data-state={status==="live"&&!hasFace?"looking":status} title={status==="live"&&!hasFace?"Caméra active, visage non détecté":label} aria-label={label+" : réglages"} aria-expanded={panel} aria-controls="camera-settings" onClick={()=>setPanel(v=>!v)}>
        {status==="error"?<VideoOff size={17}/>:<Camera size={17}/>}<span aria-hidden="true" className="status-dot"/>
      </button>
      <span className="sr-only" role="status">{label}</span>
      <section id="camera-settings" className={panel?"camera-panel":"camera-panel camera-hidden"} aria-label="Réglages de la caméra" aria-hidden={!panel}>
        {panel&&<><div className="card-topline"><strong>{label}</strong><button className="icon quiet-icon" onClick={()=>setPreview(v=>!v)} disabled={status==="error"} aria-label={preview?"Masquer la vidéo":"Afficher la vidéo"}>{preview?<EyeOff size={16}/>:<Eye size={16}/>}</button></div><p>{status==="live"&&!hasFace?"Caméra active. Place ton visage dans le champ de la caméra.":message}</p><button onClick={onClose}>Désactiver la caméra</button></>}
        {visible&&<p className="mini-label">Traitement local · aucun flux envoyé.</p>}
      </section>
      <video ref={videoRef} className={visible?"camera-preview camera-live-preview":"camera-feed"} muted autoPlay playsInline aria-hidden="true" />
    </div>
  );
}
