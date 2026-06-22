import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { type Square } from './chess';
import { renderSession, sessionFileExists, type ScheduleEntry, type Session } from './session';

type Options = {
  rate: number;
  delayMs: number;
};

const isNative = Platform.OS !== 'web';

// Bind/unbind the media foreground service so the continuous stream keeps
// playing with the screen off (and shows lock-screen controls). No-op on web.
function setBackgroundPlayback(player: AudioPlayer, active: boolean): void {
  if (!isNative) return;
  try {
    if (active) {
      player.setActiveForLockScreen(true, { title: 'Square Loop', artist: 'Audio Chess' });
    } else {
      player.setActiveForLockScreen(false);
    }
  } catch {
    // non-fatal
  }
}

export function useSquareLoop(opts: Options) {
  const [isRunning, setIsRunning] = useState(false);
  const [currentSquare, setCurrentSquare] = useState<Square | null>(null);
  // Rendering the (large) session file takes a few seconds; surface it.
  const [isPreparing, setIsPreparing] = useState(false);
  const [prepProgress, setPrepProgress] = useState(0);

  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  const playerRef = useRef<AudioPlayer | null>(null);
  if (playerRef.current === null) {
    playerRef.current = createAudioPlayer(null);
  }

  // Bumped on every start/stop; async work tagged with an older id is stale.
  const runIdRef = useRef(0);
  const scheduleRef = useRef<ScheduleEntry[]>([]);
  const scheduleIdxRef = useRef(0);
  const wantPlayingRef = useRef(false);
  // True once the current stream has actually begun playing. Used to tell the
  // initial kick-off apart from a later external pause (e.g. losing audio focus
  // to another app), which we must NOT fight by re-issuing play().
  const playStartedRef = useRef(false);
  // Last rendered session, reused on replay when the pause length is unchanged.
  const lastSessionRef = useRef<{ session: Session; delayMs: number } | null>(null);

  // Keep voice speed in sync with the slider live.
  useEffect(() => {
    if (isNative && isRunning) {
      try {
        playerRef.current?.setPlaybackRate(opts.rate);
      } catch {
        // ignore
      }
    }
  }, [opts.rate, isRunning]);

  // Renders (or reuses) a session and starts playing it.
  const playSession = useCallback(async (runId: number, reuse: boolean) => {
    const player = playerRef.current;
    if (!player) return;

    // Quiet the status-listener logic until the new stream is queued, so it
    // doesn't re-play the previous (finished) source during a render.
    wantPlayingRef.current = false;
    playStartedRef.current = false;

    let session: Session | null = null;
    const last = lastSessionRef.current;
    if (reuse && last && last.delayMs === optsRef.current.delayMs && sessionFileExists()) {
      session = last.session; // replay the existing file instantly
    }

    if (!session) {
      setIsPreparing(true);
      setPrepProgress(0);
      session = await renderSession(optsRef.current.delayMs, (f) => {
        if (runId === runIdRef.current) setPrepProgress(f);
      }).finally(() => {
        if (runId === runIdRef.current) setIsPreparing(false);
      });
      if (runId !== runIdRef.current) return; // stopped/restarted while rendering
      lastSessionRef.current = { session, delayMs: optsRef.current.delayMs };
    }

    scheduleRef.current = session.schedule;
    scheduleIdxRef.current = 0;
    playStartedRef.current = false;
    setCurrentSquare(session.schedule[0]?.square ?? null);

    wantPlayingRef.current = true;
    player.replace(session.uri);
    try {
      player.seekTo(0);
      player.setPlaybackRate(optsRef.current.rate);
    } catch {
      // ignore
    }
    player.play();
  }, []);

  const start = useCallback(async () => {
    if (!isNative) return;
    if (isRunning) return;
    const runId = ++runIdRef.current;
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
    if (runId !== runIdRef.current) return;

    const player = playerRef.current!;
    setBackgroundPlayback(player, true);

    try {
      await playSession(runId, true);
    } catch {
      if (runId === runIdRef.current) {
        setBackgroundPlayback(player, false);
        setIsRunning(false);
      }
    }
  }, [isRunning, playSession]);

  const stop = useCallback(() => {
    runIdRef.current++;
    wantPlayingRef.current = false;
    playStartedRef.current = false;
    const player = playerRef.current;
    if (player) {
      player.pause();
      setBackgroundPlayback(player, false);
    }
    setIsRunning(false);
    setIsPreparing(false);
    setCurrentSquare(null);
  }, []);

  // Called when playback is paused by something outside the app (another app
  // taking audio focus). We yield: stop, and let the user restart manually.
  const handleExternalPause = useCallback(() => {
    wantPlayingRef.current = false;
    playStartedRef.current = false;
    const player = playerRef.current;
    if (player) setBackgroundPlayback(player, false);
    setIsRunning(false);
  }, []);

  // Drive the on-screen square, kick off the initial play, auto-continue at the
  // end of a session, and detect external pauses.
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const sub = player.addListener('playbackStatusUpdate', (status) => {
      // Initial kick-off: re-issue play() until the stream actually starts.
      // (expo-audio won't auto-play after replace(), and load-time status
      // updates can be sparse.) Stops once playback has begun, so we never
      // fight a later external pause.
      if (
        wantPlayingRef.current &&
        !playStartedRef.current &&
        status.isLoaded &&
        !status.playing &&
        !status.didJustFinish
      ) {
        player.play();
        return;
      }

      if (status.playing) {
        playStartedRef.current = true;
        if (scheduleRef.current.length) {
          const ms = status.currentTime * 1000;
          const sched = scheduleRef.current;
          let i = scheduleIdxRef.current;
          while (i + 1 < sched.length && sched[i + 1].atMs <= ms) i++;
          if (i !== scheduleIdxRef.current) {
            scheduleIdxRef.current = i;
            setCurrentSquare(sched[i].square);
          }
        }
        return;
      }

      // Session finished — render and play the next one.
      if (status.didJustFinish && wantPlayingRef.current) {
        playStartedRef.current = false;
        const runId = runIdRef.current;
        playSession(runId, false).catch(() => {});
        return;
      }

      // Loaded, not playing, after playback had started, and we didn't stop it:
      // another app took audio focus → pause and wait for a manual restart.
      if (wantPlayingRef.current && playStartedRef.current && status.isLoaded) {
        handleExternalPause();
      }
    });

    return () => sub.remove();
  }, [playSession, handleExternalPause]);

  // Tear down on unmount.
  useEffect(
    () => () => {
      runIdRef.current++;
      wantPlayingRef.current = false;
      const player = playerRef.current;
      if (player) {
        setBackgroundPlayback(player, false);
        player.remove();
      }
      playerRef.current = null;
    },
    [],
  );

  return { isRunning, isPreparing, prepProgress, currentSquare, start, stop };
}
