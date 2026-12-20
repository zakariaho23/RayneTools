import React, { createContext, useContext, useState, useCallback } from "react";
import { audioFeedback } from "../lib/audioFeedback";

interface AudioCtxValue {
  muted: boolean;
  toggleMute: () => void;
  playClick: () => void;
}

const AudioCtx = createContext<AudioCtxValue>({
  muted: false,
  toggleMute: () => {},
  playClick: () => {},
});

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [muted, setMuted] = useState(false);

  const toggleMute = useCallback(() => {
    const next = audioFeedback.toggle();
    setMuted(next);
  }, []);

  const playClick = useCallback(() => {
    audioFeedback.play("click");
  }, []);

  return (
    <AudioCtx.Provider value={{ muted, toggleMute, playClick }}>
      {children}
    </AudioCtx.Provider>
  );
};

export const useAudio = () => useContext(AudioCtx);