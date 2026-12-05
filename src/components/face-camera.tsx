import {useEffect,useRef,useState} from "react";
import {MathUtils} from "three";
export function CameraNavigator({ onMove }: { onMove: (point: [number, number, number] | null) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "error">("starting");
  const [message, setMessage] = useState("Initialisation locale de la navigation gestuelle…");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let landmarker: { detectForVideo: (video: HTMLVideoElement, time: number) => { faceLandmarks?: { x: number; y: number; z: number }[][]; facialTransformationMatrixes?: {data:number[]}[] }; close: () => void } | null = null;
    let frame = 0;
    let active = true;
    let lastDetectionAt = 0;
    let smooth: [number, number, number] = [0, 0, 0];
    let center: [number, number, number] | null = null;
    const dead=(v:number)=>Math.sign(v)*Math.max(0,Math.abs(v)-.12)/.88;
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
          outputFacialTransformationMatrixes: true,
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
        setMessage("Tourne légèrement la tête pour explorer le cadrage. Maintiens les flèches pour avancer ou reculer.");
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
            const left=result.faceLandmarks?.[0]?.[33], right=result.faceLandmarks?.[0]?.[263];
            const m=result.facialTransformationMatrixes?.[0]?.data;
            if (nose && left && right && m && m.length===16) {
              const yaw=Math.atan2(m[8],m[10]);
              const pitch=Math.atan2(-m[9],Math.hypot(m[8],m[10]));
              const depth=Math.abs(m[14]);
              center ??= [yaw,Math.max(depth,.001),pitch];
              const target:[number,number,number]=[
                dead(MathUtils.clamp((yaw-center[0])*4,-1,1)),
                dead(MathUtils.clamp((1-depth/center[1])*5,-1,1)),
                dead(MathUtils.clamp((pitch-center[2])*4,-1,1))
              ];
              smooth=[smooth[0]+(target[0]-smooth[0])*.13,smooth[1]+(target[1]-smooth[1])*.13,smooth[2]+(target[2]-smooth[2])*.13];
              onMove(smooth);
            } else {
              smooth=[0,0,0];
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
  return <div style={{position:"fixed",left:8,bottom:8,zIndex:15,pointerEvents:"none"}}>
    <video ref={videoRef} muted playsInline aria-hidden="true" style={{position:"absolute",width:1,height:1,opacity:0,pointerEvents:"none"}}/>
    <span role="status" title={message} aria-label={status==="live"?"Suivi facial actif":message} style={{display:"block",width:6,height:6,borderRadius:"50%",background:status==="live"?"#83c8ad":status==="error"?"#e2a479":"#a59ab9",opacity:.8}}/>
  </div>;
}
