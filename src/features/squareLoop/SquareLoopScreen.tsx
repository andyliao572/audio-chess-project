import Slider from '@react-native-community/slider';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Divider, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { squareColor } from './chess';
import { listEnglishVoices, pickDefaultVoice, type VoiceInfo } from './speech';
import { useSquareLoop } from './useSquareLoop';

export function SquareLoopScreen() {
  const theme = useTheme();
  const [rate, setRate] = useState(1.0);
  const [delayMs, setDelayMs] = useState(10000);
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [voiceId, setVoiceId] = useState<string | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    listEnglishVoices().then((vs) => {
      if (!alive) return;
      setVoices(vs);
      setVoiceId(pickDefaultVoice(vs));
    });
    return () => {
      alive = false;
    };
  }, []);

  const options = useMemo(() => ({ rate, delayMs, voiceId }), [rate, delayMs, voiceId]);
  const { isRunning, currentSquare, start, stop } = useSquareLoop(options);

  const color = currentSquare ? squareColor(currentSquare) : null;
  const displayBg =
    color === 'white' ? '#f0d9b5' : color === 'black' ? '#b58863' : theme.colors.surfaceVariant;
  const displayFg = color === 'black' ? '#fff' : '#222';

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card mode="elevated">
          <Card.Content style={[styles.display, { backgroundColor: displayBg }]}>
            <Text variant="displayLarge" style={{ color: displayFg, fontWeight: '700' }}>
              {currentSquare ? currentSquare.toUpperCase() : '—'}
            </Text>
            {color && (
              <Text variant="titleMedium" style={{ color: displayFg, opacity: 0.85 }}>
                {color}
              </Text>
            )}
          </Card.Content>
        </Card>

        <View style={styles.controls}>
          {isRunning ? (
            <Button mode="contained-tonal" icon="stop" onPress={stop}>
              Stop
            </Button>
          ) : (
            <Button mode="contained" icon="play" onPress={start}>
              Start
            </Button>
          )}
        </View>

        <Card mode="outlined">
          <Card.Content style={styles.sliderGroup}>
            <View>
              <View style={styles.sliderHeader}>
                <Text variant="titleSmall">Pause between each spoken item</Text>
                <Text variant="bodyMedium">{(delayMs / 1000).toFixed(1)}s</Text>
              </View>
              <Slider
                minimumValue={1000}
                maximumValue={19000}
                step={500}
                value={delayMs}
                onValueChange={setDelayMs}
              />
            </View>

            <Divider />

            <View>
              <View style={styles.sliderHeader}>
                <Text variant="titleSmall">Voice speed</Text>
                <Text variant="bodyMedium">{rate.toFixed(2)}×</Text>
              </View>
              <Slider
                minimumValue={0.5}
                maximumValue={1.5}
                step={0.05}
                value={rate}
                onValueChange={setRate}
              />
            </View>
          </Card.Content>
        </Card>

        {voices.length > 0 && (
          <Card mode="outlined">
            <Card.Title title="Voice" titleVariant="titleSmall" />
            <Card.Content>
              <Text variant="bodySmall" style={{ opacity: 0.7, marginBottom: 8 }}>
                Tap to switch. Female voices are preferred where available.
              </Text>
              <View style={styles.voiceList}>
                {voices.map((v) => (
                  <Button
                    key={v.identifier}
                    mode={v.identifier === voiceId ? 'contained' : 'outlined'}
                    compact
                    onPress={() => setVoiceId(v.identifier)}
                    style={styles.voiceChip}
                  >
                    {v.name}
                  </Button>
                ))}
              </View>
            </Card.Content>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 16 },
  display: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    borderRadius: 12,
    gap: 8,
  },
  controls: { flexDirection: 'row', justifyContent: 'center' },
  sliderGroup: { gap: 16 },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  voiceList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  voiceChip: {},
});
