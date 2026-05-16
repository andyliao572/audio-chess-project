import { useCallback, useEffect, useRef, useState } from 'react';

import { randomSquare, squareColor, type Square } from './chess';
import { speak, stopSpeaking } from './speech';

type Options = {
  rate: number;
  delayMs: number;
  voiceId?: string;
};

function cancellableSleep(ms: number, runningRef: { current: boolean }): Promise<void> {
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = () => {
      if (!runningRef.current) return resolve();
      const elapsed = Date.now() - start;
      if (elapsed >= ms) return resolve();
      setTimeout(tick, Math.min(50, ms - elapsed));
    };
    tick();
  });
}

function spokenSquare(sq: Square): string {
  return `${sq[0].toUpperCase()} ${sq[1]}`;
}

export function useSquareLoop(opts: Options) {
  const [isRunning, setIsRunning] = useState(false);
  const [currentSquare, setCurrentSquare] = useState<Square | null>(null);

  const runningRef = useRef(false);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setIsRunning(true);

    let prev: Square | undefined;
    try {
      while (runningRef.current) {
        const sq = randomSquare(prev);
        prev = sq;
        setCurrentSquare(sq);

        const sequence = [spokenSquare(sq), squareColor(sq)];
        for (const text of sequence) {
          if (!runningRef.current) break;
          await speak(text, {
            rate: optsRef.current.rate,
            voice: optsRef.current.voiceId,
          });
          if (!runningRef.current) break;
          await cancellableSleep(optsRef.current.delayMs, runningRef);
        }
      }
    } finally {
      setIsRunning(false);
    }
  }, []);

  const stop = useCallback(() => {
    runningRef.current = false;
    stopSpeaking();
    setIsRunning(false);
  }, []);

  useEffect(
    () => () => {
      runningRef.current = false;
      stopSpeaking();
    },
    [],
  );

  return { isRunning, currentSquare, start, stop };
}
