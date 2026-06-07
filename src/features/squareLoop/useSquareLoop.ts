import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioSource,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { randomSquare, squareColor, type Square } from './chess';
import { colorClips, squareClips } from './clips';

type Options = {
  rate: number;
  delayMs: number;
};

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

// Starting/stopping the media foreground service. On Android this keeps the
// app process (and the JS loop timers) alive while backgrounded; without it the
// OS suspends playback the moment the app leaves the foreground. No-op on web.
function setBackgroundPlayback(player: AudioPlayer, active: boolean): void {
  if (Platform.OS === 'web') return;
  try {
    if (active) {
      player.setActiveForLockScreen(true, {
        title: 'Square Loop',
        artist: 'Audio Chess',
      });
    } else {
      player.setActiveForLockScreen(false);
    }
  } catch {
    // non-fatal — playback still works in the foreground
  }
}

function playClip(
  player: AudioPlayer,
  source: AudioSource,
  rate: number,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();

    let finished = false;
    let observedPlaying = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      sub.remove();
      signal.removeEventListener('abort', onAbort);
      resolve();
    };

    const onAbort = () => {
      try {
        player.pause();
      } catch {
        // ignore
      }
      finish();
    };

    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (finished) return;
      if (status.playing) observedPlaying = true;
      // Once the new source is loaded, make sure playback is actually running.
      // expo-audio won't auto-play after replace(), and status updates can be
      // sparse while paused, so we (re)issue play() until it takes.
      if (status.isLoaded && !status.playing && !observedPlaying && !status.didJustFinish) {
        player.setPlaybackRate(rate);
        player.play();
      }
      if (status.didJustFinish) {
        finish();
      }
    });

    signal.addEventListener('abort', onAbort, { once: true });

    player.replace(source);
    // Best-effort immediate start; the listener above is the fallback for
    // platforms where play() before the load completes is a no-op.
    player.setPlaybackRate(rate);
    player.play();
  });
}

export function useSquareLoop(opts: Options) {
  const [isRunning, setIsRunning] = useState(false);
  const [currentSquare, setCurrentSquare] = useState<Square | null>(null);

  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  const playerRef = useRef<AudioPlayer | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (playerRef.current === null) {
    playerRef.current = createAudioPlayer(null);
  }

  const start = useCallback(async () => {
    if (abortRef.current && !abortRef.current.signal.aborted) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      });
    } catch {
      // non-fatal
    }

    const player = playerRef.current!;
    const signal = controller.signal;

    setBackgroundPlayback(player, true);

    let prev: Square | undefined;
    try {
      while (!signal.aborted) {
        const sq = randomSquare(prev);
        prev = sq;
        setCurrentSquare(sq);

        await playClip(player, squareClips[sq], optsRef.current.rate, signal);
        if (signal.aborted) break;
        await sleep(optsRef.current.delayMs, signal);
        if (signal.aborted) break;

        await playClip(player, colorClips[squareColor(sq)], optsRef.current.rate, signal);
        if (signal.aborted) break;
        await sleep(optsRef.current.delayMs, signal);
      }
    } finally {
      setBackgroundPlayback(player, false);
      setIsRunning(false);
    }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    const player = playerRef.current;
    if (player) {
      player.pause();
      setBackgroundPlayback(player, false);
    }
    setIsRunning(false);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      const player = playerRef.current;
      if (player) {
        setBackgroundPlayback(player, false);
        player.remove();
      }
      playerRef.current = null;
    },
    [],
  );

  return { isRunning, currentSquare, start, stop };
}
