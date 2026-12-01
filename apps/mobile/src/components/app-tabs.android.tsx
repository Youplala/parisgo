import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { SymbolView, type SFSymbolName } from '@/components/symbol';
import { FloatingTabBar, Fonts, Palette, Radius, Spacing, Typography, floatingTabBarTop } from '@/constants/theme';
import { usePhotosAwaitingAction } from '@/hooks/use-photos-awaiting';

const TABS: readonly { name: string; label: string; icon: SFSymbolName }[] = [
  { name: 'index', label: 'Autour', icon: 'location' },
  { name: 'map', label: 'Carte', icon: 'map' },
  { name: 'photos', label: 'Mes photos', icon: 'photo.on.rectangle' },
  { name: 'collective', label: 'Communauté', icon: 'person.2.fill' },
];

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: Palette.fog } }}
      tabBar={(props) => <FloatingTabBarView {...props} />}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.label }} />
      ))}
    </Tabs>
  );
}

function FloatingTabBarView({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { total: awaiting } = usePhotosAwaitingAction();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboardVisible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: floatingTabBarTop(insets.bottom) - FloatingTabBar.height }]}>
      <View pointerEvents="none" style={[styles.systemInset, { height: insets.bottom }]} />
      <View role="tablist" style={styles.bar}>
        {state.routes.map((route, index) => {
          const tab = TABS.find((candidate) => candidate.name === route.name);
          if (!tab) return null;
          const focused = index === state.index;
          const showBadge = route.name === 'photos' && awaiting > 0;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityHint={showBadge ? `${awaiting} ${awaiting === 1 ? 'photo' : 'photos'} en attente` : undefined}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View style={styles.indicator}>
                {/* Garder le fond monté préserve son arrondi au changement d’onglet sous Android. */}
                <View style={[styles.indicatorFill, { opacity: focused ? 1 : 0 }]} />
                <SymbolView
                  name={tab.icon}
                  size={22}
                  weight={focused ? 'semibold' : undefined}
                  tintColor={focused ? Palette.go : Palette.inkSoft}
                />
                {showBadge ? (
                  <View style={styles.badge} importantForAccessibility="no-hide-descendants">
                    <Text style={styles.badgeLabel}>{awaiting}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={[styles.label, focused && styles.labelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  systemInset: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: Palette.fog },
  bar: {
    height: FloatingTabBar.height,
    marginHorizontal: Spacing.three,
    paddingHorizontal: Spacing.twoHalf,
    borderRadius: Radius.pill,
    backgroundColor: Palette.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Palette.line,
    flexDirection: 'row',
    shadowColor: Palette.blueDeep,
    elevation: 10,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pressed: { opacity: 0.7 },
  indicator: { width: 52, height: 30, alignItems: 'center', justifyContent: 'center' },
  indicatorFill: { ...StyleSheet.absoluteFill, borderRadius: Radius.pill, backgroundColor: Palette.goSoft },
  label: {
    ...Typography.caption,
    maxWidth: '100%',
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlign: 'center',
    color: Palette.inkSoft,
    fontFamily: Fonts.sans,
  },
  labelActive: { color: Palette.go, fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: 0,
    left: '65%',
    minWidth: 16,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.one,
    backgroundColor: Palette.go,
    alignItems: 'center',
  },
  badgeLabel: { color: Palette.white, fontFamily: Fonts.sans, fontSize: 10, lineHeight: 16, fontWeight: '700' },
});
