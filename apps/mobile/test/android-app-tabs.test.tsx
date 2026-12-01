import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import AppTabs from '@/components/app-tabs.android';

const mockNavigateToTab = jest.fn();
const mockEmit = jest.fn((event: { type: string; target?: string }) => ({
  ...event, defaultPrevented: false, preventDefault: jest.fn(),
}));
let mockAwaiting = 0;

jest.mock('@/components/symbol', () => ({ SymbolView: () => null }));
jest.mock('@/hooks/use-photos-awaiting', () => ({
  usePhotosAwaitingAction: () => ({ total: mockAwaiting }),
}));
jest.mock('expo-router/js-tabs', () => ({
  Tabs: Object.assign(({ tabBar }: { tabBar: (props: BottomTabBarProps) => React.ReactNode }) => (
    tabBar({
      state: {
        index: 0,
        routes: ['index', 'map', 'photos', 'collective'].map((name) => ({ name, key: name })),
      },
      descriptors: {},
      emitter: { emit: mockEmit },
      navigateToTab: mockNavigateToTab,
      insets: { top: 0, bottom: 24, left: 0, right: 0 },
    } as BottomTabBarProps)
  ), { Screen: () => null }),
}));

test('la barre Android garde les quatre onglets, la navigation et la pastille conditionnelle', async () => {
  let renderer!: ReturnType<typeof create>;
  const tabs = () => renderer.root.findAll((node) =>
    node.props.accessibilityRole === 'tab' && typeof node.props.onPress === 'function',
  );
  await act(async () => { renderer = create(<AppTabs />); });
  try {
    const buttons = tabs();
    expect(buttons.map(({ props }) => props.accessibilityLabel)).toEqual([
      'Autour', 'Carte', 'Mes photos', 'Communauté',
    ]);
    expect(buttons[0].props.accessibilityState.selected).toBe(true);
    expect(buttons[2].findAllByType(Text).map(({ props }) => props.children)).toEqual(['Mes photos']);

    buttons[2].props.onPress();
    expect(mockEmit).toHaveBeenCalledWith({ type: 'tabPress', target: 'photos', canPreventDefault: true });
    expect(mockNavigateToTab).toHaveBeenCalledWith('photos');

    mockAwaiting = 2;
    await act(async () => { renderer.update(<AppTabs />); });
    const photos = tabs()[2];
    expect(photos.findAllByType(Text).map(({ props }) => props.children)).toEqual([2, 'Mes photos']);
  } finally {
    mockAwaiting = 0;
    await act(async () => { renderer.unmount(); });
  }
});

test('la zone système Android masque le contenu défilant et laisse passer les gestes', async () => {
  let renderer!: ReturnType<typeof create>;
  await act(async () => { renderer = create(<AppTabs />); });
  try {
    expect(renderer.root.findAll((node) => node.props.pointerEvents === 'none').some(({ props }) => {
      const style = StyleSheet.flatten(props.style);
      return style?.bottom === 0 && style.height === 24 && Boolean(style.backgroundColor);
    })).toBe(true);
  } finally {
    await act(async () => { renderer.unmount(); });
  }
});
