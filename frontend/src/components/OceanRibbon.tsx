import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useAppTheme } from '../context/ThemeContext';

/**
 * Slim, realistic bottom ocean-wave ribbon with vector leaping fish,
 * leaping prawn, and water-entry splash ripples. No card or box wrapper.
 */
export const OceanRibbon: React.FC = () => {
  const { palette } = useAppTheme();

  const wavePhase1 = useRef(new Animated.Value(0)).current;
  const wavePhase2 = useRef(new Animated.Value(0)).current;
  const fishArc = useRef(new Animated.Value(0)).current;
  const prawnArc = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';

    // Seamless continuous wave glide (one full 200px wavelength)
    const w1 = Animated.loop(
      Animated.timing(wavePhase1, {
        toValue: 1,
        duration: 4200,
        easing: Easing.linear,
        useNativeDriver: useNative,
      })
    );
    const w2 = Animated.loop(
      Animated.timing(wavePhase2, {
        toValue: 1,
        duration: 5800,
        easing: Easing.linear,
        useNativeDriver: useNative,
      })
    );

    // Realistic parabolic fish leap + pause beneath wave
    const fishLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(300),
        Animated.timing(fishArc, {
          toValue: 1,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.delay(1400),
        Animated.timing(fishArc, {
          toValue: 0,
          duration: 0,
          useNativeDriver: useNative,
        }),
      ])
    );

    // Staggered prawn leap
    const prawnLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1500),
        Animated.timing(prawnArc, {
          toValue: 1,
          duration: 1750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.delay(950),
        Animated.timing(prawnArc, {
          toValue: 0,
          duration: 0,
          useNativeDriver: useNative,
        }),
      ])
    );

    w1.start();
    w2.start();
    fishLoop.start();
    prawnLoop.start();

    return () => {
      w1.stop();
      w2.stop();
      fishLoop.stop();
      prawnLoop.stop();
    };
  }, [wavePhase1, wavePhase2, fishArc, prawnArc]);

  const wave1X = wavePhase1.interpolate({ inputRange: [0, 1], outputRange: [0, -200] });
  const wave2X = wavePhase2.interpolate({ inputRange: [0, 1], outputRange: [-200, 0] });

  // Fish trajectory (left-to-right arc)
  const fishX = fishArc.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-68, -22, 24] });
  const fishY = fishArc.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [18, -11, -20, -10, 18],
  });
  const fishRot = fishArc.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['-40deg', '-22deg', '0deg', '24deg', '42deg'],
  });
  const fishOpacity = fishArc.interpolate({
    inputRange: [0, 0.14, 0.5, 0.86, 1],
    outputRange: [0, 1, 1, 1, 0],
  });
  const fishRippleScale = fishArc.interpolate({
    inputRange: [0, 0.78, 0.9, 1],
    outputRange: [0.3, 0.3, 1.3, 1.8],
  });
  const fishRippleOpacity = fishArc.interpolate({
    inputRange: [0, 0.78, 0.88, 1],
    outputRange: [0, 0, 0.7, 0],
  });

  // Prawn trajectory (right-to-left arc)
  const prawnX = prawnArc.interpolate({ inputRange: [0, 0.5, 1], outputRange: [74, 34, -6] });
  const prawnY = prawnArc.interpolate({
    inputRange: [0, 0.28, 0.52, 0.76, 1],
    outputRange: [18, -8, -16, -7, 18],
  });
  const prawnRot = prawnArc.interpolate({
    inputRange: [0, 0.28, 0.52, 0.76, 1],
    outputRange: ['34deg', '16deg', '0deg', '-18deg', '-36deg'],
  });
  const prawnOpacity = prawnArc.interpolate({
    inputRange: [0, 0.15, 0.52, 0.86, 1],
    outputRange: [0, 1, 1, 1, 0],
  });
  const prawnRippleScale = prawnArc.interpolate({
    inputRange: [0, 0.78, 0.9, 1],
    outputRange: [0.3, 0.3, 1.2, 1.7],
  });
  const prawnRippleOpacity = prawnArc.interpolate({
    inputRange: [0, 0.78, 0.88, 1],
    outputRange: [0, 0, 0.65, 0],
  });

  // Seamless 800px repeating sine wave (200px period)
  const wavePathBack =
    'M0,14 C50,4 150,24 200,14 C250,4 350,24 400,14 C450,4 550,24 600,14 C650,4 750,24 800,14 L800,32 L0,32 Z';
  const wavePathFront =
    'M0,16 C50,24 150,6 200,16 C250,24 350,6 400,16 C450,24 550,6 600,16 C650,24 750,6 800,16 L800,32 L0,32 Z';

  return (
    <View style={styles.container} pointerEvents="none">
      {/* Leaping Vector Fish */}
      <Animated.View
        style={[
          styles.actor,
          {
            opacity: fishOpacity,
            transform: [{ translateX: fishX }, { translateY: fishY }, { rotate: fishRot }],
          },
        ]}
      >
        <Svg width={26} height={16} viewBox="0 0 26 16">
          <Path
            d="M4,8 C8,2 17,2 22,8 C17,14 8,14 4,8 Z M4,8 L0,3 L1.5,8 L0,13 Z"
            fill={palette.accent}
          />
          <Path d="M16,6.5 A1,1 0 1,1 16,6.6 Z" fill="#FFFFFF" />
        </Svg>
      </Animated.View>

      {/* Fish Entry Ripple */}
      <Animated.View
        style={[
          styles.ripple,
          {
            borderColor: palette.accent,
            opacity: fishRippleOpacity,
            transform: [{ translateX: 24 }, { scaleX: fishRippleScale }, { scaleY: 0.45 }],
          },
        ]}
      />

      {/* Leaping Vector Prawn */}
      <Animated.View
        style={[
          styles.actor,
          {
            opacity: prawnOpacity,
            transform: [{ translateX: prawnX }, { translateY: prawnY }, { rotate: prawnRot }],
          },
        ]}
      >
        <Svg width={24} height={16} viewBox="0 0 24 16">
          <Path
            d="M6,5 C10,2 16,3 18,8 C19,11 16,13 13,12 C15,10 14,7 10,7 C7,7 5,9 4,11 L1,13 L3,9 C3,7 4,6 6,5 Z"
            fill="#D97706"
          />
          <Path d="M6,5 C3,3 1,3 0,4" stroke="#D97706" strokeWidth={1.1} fill="none" />
        </Svg>
      </Animated.View>

      {/* Prawn Entry Ripple */}
      <Animated.View
        style={[
          styles.ripple,
          {
            borderColor: palette.accent,
            opacity: prawnRippleOpacity,
            transform: [{ translateX: -6 }, { scaleX: prawnRippleScale }, { scaleY: 0.45 }],
          },
        ]}
      />

      {/* Back Translucent Wave */}
      <Animated.View style={[styles.waveLayer, { transform: [{ translateX: wave1X }] }]}>
        <Svg width={800} height={24} viewBox="0 0 800 24">
          <Defs>
            <LinearGradient id="waveGrad1" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.accent} stopOpacity="0.35" />
              <Stop offset="1" stopColor={palette.accent} stopOpacity="0.08" />
            </LinearGradient>
          </Defs>
          <Path d={wavePathBack} fill="url(#waveGrad1)" />
        </Svg>
      </Animated.View>

      {/* Front Ocean Wave */}
      <Animated.View style={[styles.waveLayer, { transform: [{ translateX: wave2X }] }]}>
        <Svg width={800} height={24} viewBox="0 0 800 24">
          <Defs>
            <LinearGradient id="waveGrad2" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.primary} stopOpacity="0.65" />
              <Stop offset="1" stopColor={palette.accent} stopOpacity="0.22" />
            </LinearGradient>
          </Defs>
          <Path d={wavePathFront} fill="url(#waveGrad2)" />
        </Svg>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 36,
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  actor: {
    position: 'absolute',
    bottom: 6,
    zIndex: 1,
  },
  ripple: {
    position: 'absolute',
    bottom: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    zIndex: 2,
  },
  waveLayer: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    zIndex: 3,
  },
});
