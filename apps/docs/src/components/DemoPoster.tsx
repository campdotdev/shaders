'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';

import { ShaderPoster } from '@camp-dev/shaders/poster';

interface DemoPosterProps {
  src: string;
  alt: string;
  pixelSize?: readonly [number, number];
  children?: ReactNode;
}

export function DemoPoster({ src, alt, pixelSize, children }: DemoPosterProps) {
  return (
    <ShaderPoster
      poster={
        pixelSize ? (
          <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
            <Image
              alt={alt}
              height={pixelSize[1]}
              priority
              src={src}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: pixelSize[0],
                height: pixelSize[1],
                maxWidth: 'none',
              }}
              width={pixelSize[0]}
            />
          </div>
        ) : (
          <Image alt={alt} fill priority sizes="100vw" src={src} style={{ objectFit: 'cover' }} />
        )
      }
    >
      {children}
    </ShaderPoster>
  );
}
