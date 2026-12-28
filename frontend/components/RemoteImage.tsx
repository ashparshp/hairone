import React, { useMemo, useRef, useState } from 'react';
import { StyleProp, StyleSheet, ImageStyle, View, ViewStyle } from 'react-native';
import { Scissors } from 'lucide-react-native';
import { Image, ImageContentFit, ImageProps } from 'expo-image';
import { useTheme } from '../context/ThemeContext';
import { getStableImageKey } from '../utils/shopImageCache';

type ResizeMode = 'cover' | 'contain' | 'stretch' | 'center' | 'repeat';

interface RemoteImageProps extends Omit<ImageProps, 'source' | 'style' | 'contentFit'> {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
  /** RN Image compat — mapped to expo-image contentFit */
  resizeMode?: ResizeMode;
  recyclingKey?: string;
}

const RESIZE_TO_CONTENT_FIT: Record<ResizeMode, ImageContentFit> = {
  cover: 'cover',
  contain: 'contain',
  stretch: 'fill',
  center: 'none',
  repeat: 'cover',
};

/** A photo from the server, or a quiet sign where there is none. */
export function RemoteImage({
  uri,
  style,
  resizeMode = 'cover',
  recyclingKey,
  onError,
  transition = 150,
  cachePolicy = 'disk',
  ...props
}: RemoteImageProps) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const prevUriRef = useRef(uri);

  if (uri !== prevUriRef.current) {
    prevUriRef.current = uri;
    if (failed) setFailed(false);
  }

  const cacheKey = useMemo(() => (uri ? getStableImageKey(uri) : undefined), [uri]);

  if (!uri || failed) {
    return (
      <View
        style={[
          { backgroundColor: colors.surfaceStrong },
          style as StyleProp<ViewStyle>,
          styles.empty,
        ]}
      >
        <Scissors size={24} color={colors.textMuted} />
      </View>
    );
  }

  return (
    <Image
      {...props}
      source={{ uri, cacheKey }}
      style={[{ backgroundColor: colors.surfaceStrong }, style]}
      contentFit={RESIZE_TO_CONTENT_FIT[resizeMode] ?? 'cover'}
      cachePolicy={cachePolicy}
      recyclingKey={recyclingKey || cacheKey}
      transition={transition}
      onError={(event) => {
        setFailed(true);
        onError?.(event);
      }}
    />
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
