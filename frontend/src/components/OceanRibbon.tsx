import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useAppTheme } from '../context/ThemeContext';

/**
 * Slim, realistic bottom ocean-wave ribbon with anatomically detailed
 * vector fish & prawn silhouettes leaping over dual sine waves.
 */
export const OceanRibbon: React.FC = () => {
  const { palette } = useAppTheme();

  const wavePhase1 = useRef(new Animated.Value(0)).current;
  const wavePhase2 = useRef(new Animated.Value(0)).current;
  const fishArc = useRef(new Animated.Value(0)).current;
  const prawnArc = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';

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

  const fishX = fishArc.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-72, -24, 24] });
  const fishY = fishArc.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [20, -11, -21, -10, 20],
  });
  const fishRot = fishArc.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['-38deg', '-20deg', '0deg', '22deg', '40deg'],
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

  const prawnX = prawnArc.interpolate({ inputRange: [0, 0.5, 1], outputRange: [76, 34, -8] });
  const prawnY = prawnArc.interpolate({
    inputRange: [0, 0.28, 0.52, 0.76, 1],
    outputRange: [20, -9, -17, -8, 20],
  });
  const prawnRot = prawnArc.interpolate({
    inputRange: [0, 0.28, 0.52, 0.76, 1],
    outputRange: ['30deg', '14deg', '0deg', '-16deg', '-34deg'],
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

  const wavePathBack =
    'M0,14 C50,4 150,24 200,14 C250,4 350,24 400,14 C450,4 550,24 600,14 C650,4 750,24 800,14 L800,32 L0,32 Z';
  const wavePathFront =
    'M0,16 C50,24 150,6 200,16 C250,24 350,6 400,16 C450,24 550,6 600,16 C650,24 750,6 800,16 L800,32 L0,32 Z';

  return (
    <View style={styles.container} pointerEvents="none">
      {/* Realistic Vector Fish (Dorsal fin, forked tail, pectoral fin, gill & eye) */}
      <Animated.View
        style={[
          styles.actor,
          {
            opacity: fishOpacity,
            transform: [{ translateX: fishX }, { translateY: fishY }, { rotate: fishRot }],
          },
        ]}
      >
        <Svg width={42} height={22} viewBox="0 0 42 22">
          <Defs>
            <LinearGradient id="fishBodyGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#0E74B8" />
              <Stop offset="0.55" stopColor="#1491B8" />
              <Stop offset="1" stopColor="#0B2A4A" />
            </LinearGradient>
          </Defs>
          {/* Dorsal fin */}
          <Path d="M16,5 C19,1 25,1.5 27,6 Z" fill="#0B2A4A" opacity={0.85} />
          {/* Ventral fin */}
          <Path d="M19,16 C20.5,19.5 24,19 25,15.5 Z" fill="#0B2A4A" opacity={0.75} />
          {/* Forked tail */}
          <Path d="M10,11 L1,4 L4,11 L1,18 Z" fill="#0E74B8" />
          {/* Main streamlined body */}
          <Path
            d="M9,11 C15,4.5 29,4 39,11 C29,18 15,17.5 9,11 Z"
            fill="url(#fishBodyGrad)"
          />
          {/* Silver belly highlight */}
          <Path
            d="M13,12.5 C19,15.5 28,15.2 35,12 C28,13.6 19,13.6 13,12.5 Z"
            fill="#E0F2FE"
            opacity={0.7}
          />
          {/* Gill curve */}
          <Path
            d="M29.5,7.5 C27.8,9.8 27.8,12.2 29.5,14.5"
            stroke="#081F3A"
            strokeWidth={1.1}
            fill="none"
            opacity={0.6}
          />
          {/* Eye */}
          <Circle cx={33.5} cy={10} r={1.6} fill="#FFFFFF" />
          <Circle cx={33.9} cy={10} r={0.9} fill="#081F3A" />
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

      {/* Realistic Vector Prawn (Segmented shell, rostrum, sweeping antennae, tail fan) */}
      <Animated.View
        style={[
          styles.actor,
          {
            opacity: prawnOpacity,
            transform: [{ translateX: prawnX }, { translateY: prawnY }, { rotate: prawnRot }],
          },
        ]}
      >
        <Svg width={38} height={22} viewBox="0 0 38 22">
          <Defs>
            <LinearGradient id="prawnGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#F59E0B" />
              <Stop offset="0.5" stopColor="#EA580C" />
              <Stop offset="1" stopColor="#C2410C" />
            </LinearGradient>
          </Defs>
          {/* Sweeping antennae */}
          <Path d="M10,7 C5,3 2,2 0,3.5" stroke="#EA580C" strokeWidth={0.9} fill="none" />
          <Path d="M9.5,8.5 C5,6 2,6.5 0.5,8" stroke="#F59E0B" strokeWidth={0.8} fill="none" />
          {/* Tiny swimmeret legs */}
          <Path
            d="M15,12 L13.5,16 M18,12 L16.8,16 M21,12.5 L20,16 M24,13.5 L23.5,16.5"
            stroke="#C2410C"
            strokeWidth={0.9}
            strokeLinecap="round"
          />
          {/* Head / Carapace + Rostrum */}
          <Path d="M7,7.5 L12,5.5 C16,5 18,7.5 17,11 L11,11.5 Z" fill="url(#prawnGrad)" />
          {/* Segmented curved abdomen */}
          <Path
            d="M16,6.2 C21,5.5 25.5,7 28.5,10 C30.5,12 30.5,15.5 28.5,18 L24.5,16.5 C26,14.5 25.5,12 22,11.5 C19.5,11.2 17,11.2 16,11 Z"
            fill="url(#prawnGrad)"
          />
          {/* Segment lines */}
          <Path
            d="M19.5,6.4 L19,11.2 M23,7.1 L22,11.5 M26.5,8.7 L24.8,12.6"
            stroke="#FFF7ED"
            strokeWidth={0.8}
            opacity={0.75}
          />
          {/* Tail fan */}
          <Path d="M28.5,17.5 L34,15.5 L31.5,19 L34.5,21 L27.5,19.5 Z" fill="#C2410C" />
          {/* Eye */}
          <Circle cx={11.2} cy={8} r={1.1} fill="#081F3A" />
        </Svg>
      </Animated.View>

      {/* Prawn Entry Ripple */}
      <Animated.View
        style={[
          styles.ripple,
          {
            borderColor: palette.accent,
            opacity: prawnRippleOpacity,
            transform: [{ translateX: -8 }, { scaleX: prawnRippleScale }, { scaleY: 0.45 }],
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
    height: 38,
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
