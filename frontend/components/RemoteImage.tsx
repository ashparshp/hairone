import React, { useMemo, useRef, useState } from 'react';
import { StyleProp, ImageStyle } from 'react-native';
import { Image, ImageContentFit, ImageProps } from 'expo-image';
import { FALLBACK_SHOP_IMAGE } from '../constants/Images';
import { useTheme } from '../context/ThemeContext';
import { getStableImageKey } from '../utils/shopImageCache';

type ResizeMode = 'cover' | 'contain' | 'stretch' | 'center' | 'repeat';

interface RemoteImageProps extends Omit<ImageProps, 'source' | 'style' | 'contentFit'> {
  uri?: string | null;
  fallbackUri?: string;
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

export function RemoteImage({
  uri,
  fallbackUri = FALLBACK_SHOP_IMAGE,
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

  const currentUri = !uri || failed ? fallbackUri : uri;
  const cacheKey = useMemo(() => getStableImageKey(currentUri), [currentUri]);

  return (
    <Image
      {...props}
      source={{ uri: currentUri, cacheKey }}
      style={[{ backgroundColor: colors.surfaceStrong }, style]}
      contentFit={RESIZE_TO_CONTENT_FIT[resizeMode] ?? 'cover'}
      cachePolicy={cachePolicy}
      recyclingKey={recyclingKey || cacheKey}
      transition={transition}
      onError={(event) => {
        if (uri && !failed) {
          setFailed(true);
        }
        onError?.(event);
      }}
    />
  );
}
