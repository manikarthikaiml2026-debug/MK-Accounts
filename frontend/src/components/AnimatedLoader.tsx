import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useAppTheme } from '../context/ThemeContext';

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const APP_LOGO = require('../../assets/logo-emblem.png');

interface AnimatedLoaderProps {
  message?: string;
  fullScreen?: boolean;
  dark?: boolean;
}

/**
 * Premium pulsing APARNA SEAFOODS logo loader (zero external dependencies).
 */
export const AnimatedLoader: React.FC<AnimatedLoaderProps> = ({
  message = 'Loading...',
  fullScreen = false,
  dark = false,
}) => {
  const { palette } = useAppTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1,
            duration: 1200,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(pulse, {
            toValue: 0,
            duration: 0,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]),
        Animated.sequence([
          Animated.timing(logoScale, {
            toValue: 1.04,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(logoScale, {
            toValue: 0.96,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [logoScale, pulse]);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.55, 0.18, 0] });

  const bg = dark ? palette.primaryDark : palette.background;
  const textColor = dark ? palette.goldLight : palette.primary;

  return (
    <View style={[fullScreen ? styles.full : styles.inline, { backgroundColor: bg }]}>
      <View style={styles.logoWrap}>
        <Animated.View
          style={[
            styles.ring,
            {
              borderColor: dark ? palette.gold : '#1B8A9E',
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.logoFrame,
            {
              borderColor: dark ? palette.gold : '#1B8A9E',
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <Image source={APP_LOGO} style={styles.logoImg} resizeMode="cover" />
        </Animated.View>
      </View>

      <Text
        style={[
          styles.brand,
          { color: dark ? '#FFFFFF' : palette.primary },
        ]}
      >
        APARNA SEA FOODS
      </Text>
      <Text style={[styles.msg, { color: textColor }]}>{message}</Text>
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
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  ring: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2.5,
  },
  logoFrame: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: '#121212',
    elevation: 6,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brand: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  msg: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
    opacity: 0.85,
  },
});
