import * as Speech from 'expo-speech';

export type VoiceInfo = {
  identifier: string;
  name: string;
  language: string;
};

const FEMALE_HINTS = [
  'female',
  'samantha',
  'karen',
  'moira',
  'tessa',
  'fiona',
  'serena',
  'allison',
  'ava',
  'susan',
  'kate',
  'zoe',
  'joanna',
  'salli',
  'kimberly',
  'sara',
  'amy',
  'emma',
];

export async function listEnglishVoices(): Promise<VoiceInfo[]> {
  try {
    const all = await Speech.getAvailableVoicesAsync();
    return all
      .filter((v) => (v.language ?? '').toLowerCase().startsWith('en'))
      .map((v) => ({
        identifier: v.identifier,
        name: v.name ?? v.identifier,
        language: v.language ?? '',
      }));
  } catch {
    return [];
  }
}

export function pickDefaultVoice(voices: VoiceInfo[]): string | undefined {
  if (voices.length === 0) return undefined;
  const lower = (s: string) => s.toLowerCase();
  const female = voices.find((v) =>
    FEMALE_HINTS.some((h) => lower(v.name).includes(h) || lower(v.identifier).includes(h)),
  );
  return (female ?? voices[0]).identifier;
}

export function speak(
  text: string,
  options: { rate: number; voice?: string },
): Promise<void> {
  return new Promise((resolve, reject) => {
    Speech.speak(text, {
      rate: options.rate,
      voice: options.voice,
      language: 'en-US',
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: (e) => reject(e),
    });
  });
}

export function stopSpeaking() {
  Speech.stop();
}
