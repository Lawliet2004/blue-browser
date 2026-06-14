import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic } from 'lucide-react';
import { useWhisper } from '@/hooks/useWhisper';
import { cn } from '@/lib/cn';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTranscriptionComplete: (text: string) => void;
}

export function VoiceSearchModal({ isOpen, onClose, onTranscriptionComplete }: VoiceSearchModalProps) {
  const whisper = useWhisper();

  // Start recording automatically when opened
  useEffect(() => {
    if (isOpen) {
      whisper.start().catch(console.error);
    } else {
      whisper.stop();
    }
  }, [isOpen]);

  useEffect(() => {
    if (whisper.status === 'idle' && whisper.text && isOpen) {
      onTranscriptionComplete(whisper.text);
    }
  }, [whisper.status, whisper.text, isOpen, onTranscriptionComplete]);

  const handleStop = () => {
    whisper.stop();
    onClose();
  };

  const handleStart = () => {
    whisper.start().catch(console.error);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleStop}
            className="absolute inset-0 bg-black/60 backdrop-blur-md"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-md rounded-3xl bg-neutral-950 border border-neutral-800 p-8 shadow-2xl z-10 text-center flex flex-col items-center gap-6 text-white"
          >
            <button
              onClick={handleStop}
              aria-label="Close voice search"
              className="absolute top-4 right-4 text-neutral-400 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            
            <h3 className="text-xl font-medium text-white">Voice Search</h3>

            <div className="relative flex items-center justify-center my-6">
              {!whisper.error && whisper.status === 'recording' && (
                <motion.div
                  animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0, 0.5] }}
                  transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                  className="absolute h-24 w-24 rounded-full bg-accent-500/20"
                />
              )}
              <div className={cn(
                "h-16 w-16 rounded-full flex items-center justify-center text-white shadow-lg",
                whisper.error ? "bg-red-500" : "bg-accent-500"
              )}>
                <Mic size={28} />
              </div>
            </div>

            {/* Status / live transcript / error message */}
            <div className="min-h-[3rem] flex flex-col items-center gap-2">
              {whisper.error ? (
                <p className="text-sm text-red-400 px-4 leading-relaxed">{whisper.error}</p>
              ) : whisper.status === 'loading-model' ? (
                <>
                  <p className="text-sm text-white/80">Loading speech model… (first time only)</p>
                  <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-accent-50 transition duration-200 origin-left"
                      style={{ transform: `scaleX(${whisper.modelProgress / 100})` }}
                    />
                  </div>
                </>
              ) : whisper.status === 'recording' ? (
                <p className="text-lg text-white/90 font-light">Listening… click Stop when done</p>
              ) : whisper.status === 'transcribing' ? (
                <p className="text-lg text-white/90 font-light flex items-center gap-2">
                  <span className="inline-block w-3 h-3 rounded-full border-2 border-accent-500 border-t-transparent animate-spin" />
                  Transcribing…
                </p>
              ) : whisper.text ? (
                <p className="text-lg text-white/90 font-light px-4">{whisper.text}</p>
              ) : (
                <p className="text-sm text-white/60">Press Start to record</p>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex gap-2 pt-2">
              {whisper.status === 'recording' ? (
                <button
                  onClick={handleStop}
                  className="px-5 h-10 rounded-full bg-accent-500 text-white text-xs font-semibold hover:bg-accent-600 transition active:scale-95"
                >
                  Stop
                </button>
              ) : whisper.status === 'idle' && !whisper.text ? (
                <button
                  onClick={handleStart}
                  className="px-5 h-10 rounded-full bg-accent-500 text-white text-xs font-semibold hover:bg-accent-600 transition active:scale-95"
                >
                  Start
                </button>
              ) : null}
              {whisper.error && (
                <button
                  onClick={handleStart}
                  className="px-5 h-10 rounded-full bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition active:scale-95"
                >
                  Try Again
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
