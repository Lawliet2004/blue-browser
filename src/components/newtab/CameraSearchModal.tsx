import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Camera } from 'lucide-react';

interface CameraSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSearchComplete: (url: string) => void;
}

export function CameraSearchModal({ isOpen, onClose, onSearchComplete }: CameraSearchModalProps) {
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);

  const startWebcam = async () => {
    try {
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      webcamStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setIsWebcamActive(true);
    } catch (err: any) {
      console.error('Failed to open webcam:', err);
      setCameraError('Could not access camera. Please make sure it is not in use and permissions are granted.');
    }
  };

  const stopWebcam = () => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach(track => track.stop());
      webcamStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsWebcamActive(false);
  };

  const handleCapture = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const base64 = canvas.toDataURL('image/jpeg', 0.85);
    
    stopWebcam();
    await performImageSearch(base64);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      await performImageSearch(base64);
    };
    reader.readAsDataURL(file);
  };

  const performImageSearch = async (base64Data: string) => {
    setLoading(true);
    setCameraError(null);
    try {
      const redirectUrl = await window.bridge.searchByImage(base64Data);
      if (redirectUrl) {
        onSearchComplete(redirectUrl);
      } else {
        setCameraError('Google Search by Image request failed.');
      }
    } catch (err) {
      setCameraError('Failed to search image.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    stopWebcam();
    onClose();
  };

  useEffect(() => {
    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-md"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="relative w-full max-w-2xl rounded-3xl bg-neutral-950 border border-neutral-800 p-8 shadow-2xl z-10 flex flex-col gap-6 text-white"
          >
            <button
              onClick={handleClose}
              aria-label="Close search by image"
              className="absolute top-4 right-4 text-neutral-400 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            
            <div className="text-center">
              <h3 className="text-xl font-semibold">Search by Image</h3>
              <p className="text-sm text-neutral-400 mt-1">Search any image with Google Lens</p>
            </div>
            
            {cameraError && (
              <div className="p-3.5 bg-red-900/30 border border-red-500/30 rounded-2xl text-red-200 text-xs font-medium text-center">
                {cameraError}
              </div>
            )}
            
            {loading ? (
              <div className="h-64 flex flex-col items-center justify-center gap-4">
                <div className="animate-spin rounded-full h-10 w-10 border-2 border-accent-500 border-t-transparent" />
                <p className="text-sm text-neutral-400">Uploading and searching image...</p>
              </div>
            ) : isWebcamActive ? (
              <div className="relative h-72 rounded-2xl overflow-hidden bg-black flex items-center justify-center">
                <video
                  ref={videoRef}
                  className="h-full w-full object-cover scale-x-[-1]"
                  playsInline
                  muted
                />
                <div className="absolute inset-12 border-2 border-dashed border-white/20 rounded-xl pointer-events-none flex items-center justify-center">
                  <div className="h-4 w-4 border-2 border-white/60 rounded-full" />
                </div>
                
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-3">
                  <button
                    onClick={handleCapture}
                    className="px-6 h-10 rounded-full bg-accent-500 hover:bg-accent-600 text-white font-semibold text-xs shadow-md transition hover:scale-105 active:scale-95"
                  >
                    Capture Photo
                  </button>
                  <button
                    onClick={stopWebcam}
                    className="px-6 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition active:scale-95"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-72">
                <label className="border border-neutral-800 hover:border-accent-500/60 hover:bg-white/[0.02] rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition duration-300">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <div className="h-12 w-12 rounded-full bg-neutral-800 flex items-center justify-center text-accent-500">
                    <Camera size={22} />
                  </div>
                  <div className="text-center px-4">
                    <p className="text-sm font-medium">Upload an image</p>
                    <p className="text-xs text-neutral-400 mt-1">Drag file here or click to browse</p>
                  </div>
                </label>
                
                <button
                  onClick={startWebcam}
                  className="border border-neutral-800 hover:border-accent-500/40 bg-neutral-900 hover:bg-white/[0.02] rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition duration-300 group"
                >
                  <div className="h-12 w-12 rounded-full bg-neutral-800 flex items-center justify-center text-purple-500 group-hover:scale-105 transition-transform duration-300">
                    <Camera size={22} />
                  </div>
                  <div className="text-center px-4">
                    <p className="text-sm font-medium">Use Camera</p>
                    <p className="text-xs text-neutral-400 mt-1">Take a photo using your webcam</p>
                  </div>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
