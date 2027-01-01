import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '../context/ThemeContext';
import { FONT } from '../theme/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const APP_LOGO = require('../../assets/logo-emblem.png');

interface AnimatedLoaderProps {
  message?: string;
  fullScreen?: boolean;
  dark?: boolean;
}

/**
 * Premium pulsing & orbiting APARNA SEA FOODS circular logo loader.
 */
export const AnimatedLoader: React.FC<AnimatedLoaderProps> = ({
  message = 'Loading...',
  fullScreen = false,
  dark = false,
}) => {
  const { palette } = useAppTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.95)).current;
  const dots = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    const pulseLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1,
            duration: 1400,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
          Animated.timing(pulse, {
            toValue: 0,
            duration: 0,
            useNativeDriver: useNative,
          }),
        ]),
        Animated.sequence([
          Animated.timing(logoScale, {
            toValue: 1.05,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: useNative,
          }),
          Animated.timing(logoScale, {
            toValue: 0.95,
            duration: 700,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: useNative,
          }),
        ]),
      ])
    );

    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1600,
        easing: Easing.linear,
        useNativeDriver: useNative,
      })
    );

    const dotsLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(dots, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(dots, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ])
    );

    pulseLoop.start();
    spinLoop.start();
    dotsLoop.start();
    return () => {
      pulseLoop.stop();
      spinLoop.stop();
      dotsLoop.stop();
    };
  }, [logoScale, pulse, spin, dots]);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.52] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0.55, 0.18, 0] });
  const spinDeg = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const dot1Y = dots.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -5, 0] });
  const dot2Y = dots.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-4, 1, -4] });
  const dot3Y = dots.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -5, 0] });

  const bg = dark ? palette.primaryDark : palette.background;
  const ringColor = dark ? palette.goldLight : palette.accent;
  const textColor = dark ? palette.goldLight : palette.textSecondary;

  return (
    <View style={[fullScreen ? styles.full : styles.inline, { backgroundColor: bg }]}>
      <View style={styles.logoWrap}>
        {/* Expanding ripple */}
        <Animated.View
          style={[
            styles.ring,
            {
              borderColor: ringColor,
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />

        {/* Rotating orbital arc */}
        <Animated.View
          style={[styles.orbitWrap, { transform: [{ rotate: spinDeg }] }]}
          pointerEvents="none"
        >
          <Svg width={104} height={104} viewBox="0 0 104 104">
            <Circle
              cx={52}
              cy={52}
              r={49}
              stroke={ringColor}
              strokeWidth={2.5}
              strokeDasharray="78 230"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* Circular Logo Only */}
        <Animated.View style={[styles.logoFrame, { transform: [{ scale: logoScale }] }]}>
          <Image source={APP_LOGO} style={styles.logoImg} resizeMode="contain" />
        </Animated.View>
      </View>

      <Text style={[styles.brand, { color: dark ? '#FFFFFF' : palette.primary }]}>
        APARNA SEA FOODS
      </Text>
      <Text style={[styles.msg, { color: textColor }]}>{message}</Text>

      <View style={styles.dotsRow}>
        <Animated.View
          style={[styles.dot, { backgroundColor: ringColor, transform: [{ translateY: dot1Y }] }]}
        />
        <Animated.View
          style={[styles.dot, { backgroundColor: palette.gold, transform: [{ translateY: dot2Y }] }]}
        />
        <Animated.View
          style={[styles.dot, { backgroundColor: ringColor, transform: [{ translateY: dot3Y }] }]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  full: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  inline: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  logoWrap: {
    width: 116,
    height: 116,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  ring: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
  },
  orbitWrap: {
    position: 'absolute',
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFrame: {
    width: 88,
    height: 88,
    borderRadius: 44,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brand: {
    fontSize: 19,
    fontFamily: FONT.display,
    letterSpacing: 1.2,
  },
  msg: {
    fontSize: 13,
    fontFamily: FONT.medium,
    marginTop: 5,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
