import React, { FC, useEffect, useState } from 'react';
import styled from 'styled-components';

import {
  spacing,
  animate,
  SpacingProps,
  AnimateProps,
  height,
  width,
  FlexProps,
  flex,
  TransformProps,
  transform,
  PositionProps,
  position,
  BorderProps,
  border,
  HeightProps,
  WidthProps,
} from '../utils';

export interface ImageProps
  extends SpacingProps,
    AnimateProps,
    Omit<HeightProps, 'height'>,
    Omit<WidthProps, 'width'>,
    TransformProps,
    PositionProps,
    FlexProps,
    BorderProps {
  fallbackSrc?: string;
  showFallbackUntilLoaded?: boolean;
  src: string;
  alt: string;
  onError?: React.ReactEventHandler<HTMLImageElement>;
}

const ImageStyle = styled.img<ImageProps>`
  ${spacing}
  ${animate}
  ${height}
  ${width}
  ${transform}
  ${position}
  ${flex}
  ${border}
`;

export const Image: FC<ImageProps> = ({
  src,
  fallbackSrc,
  showFallbackUntilLoaded,
  alt,
  onError,
  ...props
}) => {
  const useFallbackFirst = Boolean(showFallbackUntilLoaded && fallbackSrc);
  const [imageSrc, setImageSrc] = useState(
    useFallbackFirst ? (fallbackSrc as string) : src,
  );

  const handleError = (error: any) => {
    if (fallbackSrc) {
      setImageSrc(fallbackSrc);
    }

    if (onError) {
      onError(error);
    }
  };

  useEffect(() => {
    if (!useFallbackFirst) {
      setImageSrc(src);
      return undefined;
    }

    let cancelled = false;
    setImageSrc(fallbackSrc as string);

    if (!src) return undefined;

    const loader = new window.Image();
    loader.onload = () => {
      if (!cancelled) setImageSrc(src);
    };
    loader.src = src;

    return () => {
      cancelled = true;
      loader.onload = null;
    };
  }, [src, fallbackSrc, useFallbackFirst]);

  return (
    <ImageStyle {...props} src={imageSrc} alt={alt} onError={handleError} />
  );
};

Image.defaultProps = {
  fallbackSrc: undefined,
  showFallbackUntilLoaded: false,
  onError: undefined,
};
