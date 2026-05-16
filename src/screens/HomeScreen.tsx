import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RootStackParamList } from '../../App';
import { FEATURES } from '../features/registry';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export function HomeScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text variant="titleMedium" style={styles.intro}>
          Pick a training drill
        </Text>
        <View style={styles.grid}>
          {FEATURES.map((feature) => (
            <Card
              key={feature.id}
              mode="elevated"
              style={styles.card}
              onPress={() => navigation.navigate(feature.id)}
            >
              <Card.Title
                title={feature.title}
                titleVariant="titleLarge"
                left={(props) => (
                  <View {...props} style={styles.iconWrap}>
                    <Text variant="headlineSmall">♞</Text>
                  </View>
                )}
              />
              <Card.Content>
                <Text variant="bodyMedium">{feature.description}</Text>
              </Card.Content>
            </Card>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  intro: { marginBottom: 4, opacity: 0.7 },
  grid: { gap: 12 },
  card: {},
  iconWrap: { alignItems: 'center', justifyContent: 'center' },
});
