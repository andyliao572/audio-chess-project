import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PaperProvider, MD3LightTheme } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HomeScreen } from './src/screens/HomeScreen';
import { FEATURES } from './src/features/registry';

export type RootStackParamList = {
  Home: undefined;
} & {
  [K in (typeof FEATURES)[number]['id']]: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <SafeAreaProvider>
      <PaperProvider
        theme={MD3LightTheme}
        settings={{ icon: (props) => <MaterialCommunityIcons {...props} /> }}
      >
        <NavigationContainer>
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{ headerTitleAlign: 'center' }}
          >
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{ title: 'Audio Chess' }}
            />
            {FEATURES.map((feature) => (
              <Stack.Screen
                key={feature.id}
                name={feature.id}
                component={feature.screen}
                options={{ title: feature.title }}
              />
            ))}
          </Stack.Navigator>
          <StatusBar style="auto" />
        </NavigationContainer>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
