import { type CSSProperties, type Ref, useState } from 'react';
import { Loader } from '@mantine/core';
import { MORPH_NAME } from '../morph';
import classes from './ArtImage.module.css';

interface Props {
  /** The sharp image, which fades in over `low` once it loads. */
  src: string;
  /** An image already on screen elsewhere (e.g. the clicked thumbnail), shown at once underneath. */
  low?: string;
  /** Width over height. With it, the box is exactly the painting's shape before anything loads. */
  aspect?: number;
  alt: string;
  /** Carry the shared view-transition name, so the painting zooms in from (and back to) the page. */
  morph?: boolean;
  className?: string;
  ref?: Ref<HTMLDivElement>;
  onClick?: () => void;
}

/**
 * A painting fitted inside its parent, which must be a size container (`container-type: size`).
 * Never cropped: the box takes the painting's aspect ratio and the largest size that fits.
 */
export function ArtImage({ src, low, aspect, alt, morph, className, ref, onClick }: Props) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [lowLoaded, setLowLoaded] = useState(false);
  const ready = loaded === src;
  // The low layer sits under the sharp one, which needs a box of known shape.
  const base = aspect && low && low !== src ? low : null;
  const style = {
    ...(aspect ? { '--ar': aspect } : {}),
    ...(morph ? { viewTransitionName: MORPH_NAME } : {}),
  } as CSSProperties;

  return (
    <div ref={ref} className={`${classes.box} ${className ?? ''}`} data-sized={!!aspect || undefined} data-morph-target={morph || undefined} style={style} onClick={onClick}>
      {base && (
        <img src={base} alt="" aria-hidden className={classes.img} onLoad={() => setLowLoaded(true)} draggable={false} />
      )}
      <img
        key={src}
        src={src}
        alt={alt}
        className={classes.img}
        data-top
        data-loaded={ready || low === src || undefined}
        onLoad={() => setLoaded(src)}
        draggable={false}
      />
      {!ready && !(base && lowLoaded) && low !== src && <Loader color="gray.5" size="sm" className={classes.loader} />}
    </div>
  );
}
