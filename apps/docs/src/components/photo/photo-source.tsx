'use client';

import type { StaticImageData } from 'next/image';
import { useEffect, useMemo, useState } from 'react';

import { useResize, useShaderContext, useStaticSceneHint } from '@camp-dev/shaders';
import { texture, uniform, uv } from 'three/tsl';
import {
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  Vector2,
} from 'three/webgpu';

import { coverShare } from './cover';

export function usePhoto(source: StaticImageData | string): HTMLImageElement | null {
  const url = typeof source === 'string' ? source : source.src;
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();

    image.src = url;
    image.decode().then(
      () => {
        if (!cancelled) setPhoto(image);
      },
      (error: unknown) => {
        console.error('PhotoSource: the photo failed to load.', error);
      },
    );

    return () => {
      cancelled = true;
    };
  }, [url]);

  return photo;
}

export function PhotoSource({
  photo,
  frame,
}: {
  photo: HTMLImageElement;
  frame?: readonly [number, number];
}) {
  const shaderContext = useShaderContext();
  const resize = useResize();
  const frameWidth = frame?.[0];
  const frameHeight = frame?.[1];

  useStaticSceneHint(true);

  const coverVector = useMemo(() => new Vector2(1, 1), []);
  const coverUniform = useMemo(() => uniform(coverVector), [coverVector]);

  useEffect(() => {
    const apply = () => {
      const [width, height] = resize.get();

      if (width <= 0 || height <= 0) return;
      const photoAspect = photo.naturalWidth / photo.naturalHeight;
      const fitFrame =
        frameWidth === undefined || frameHeight === undefined
          ? undefined
          : ([frameWidth, frameHeight] as const);

      coverVector.set(...coverShare(photoAspect, [width, height], fitFrame));
      shaderContext?.scheduler.requestRender();
    };

    apply();

    return resize.on('change', apply);
  }, [coverVector, frameHeight, frameWidth, photo, resize, shaderContext]);

  useEffect(() => {
    if (!shaderContext) return;

    const map = new Texture(photo);

    map.colorSpace = SRGBColorSpace;
    map.needsUpdate = true;

    const material = new MeshBasicNodeMaterial();

    material.colorNode = texture(map, uv().sub(0.5).mul(coverUniform).add(0.5));

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);
    shaderContext.scheduler.requestRender();

    return () => {
      shaderContext.scene.remove(mesh);
      material.dispose();
      mesh.geometry.dispose();
      map.dispose();
    };
  }, [coverUniform, photo, shaderContext]);

  return null;
}
