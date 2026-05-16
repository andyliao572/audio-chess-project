import type { ComponentType } from 'react';
import { SquareLoopScreen } from './squareLoop/SquareLoopScreen';

export type FeatureDefinition = {
  id: string;
  title: string;
  description: string;
  icon: string;
  screen: ComponentType<any>;
};

export const FEATURES = [
  {
    id: 'SquareLoop',
    title: 'Square Loop',
    description:
      'Hear a random square, its color, then the square again — looping at your pace.',
    icon: 'chess-board',
    screen: SquareLoopScreen,
  },
] as const satisfies readonly FeatureDefinition[];
