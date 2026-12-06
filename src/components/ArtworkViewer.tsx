import { useRef, type MouseEvent, type PointerEvent } from 'react';
import { ActionIcon, Anchor, CloseButton, Group, Text } from '@mantine/core';
import { IconZoomIn, IconZoomOut, IconZoomReset } from '@tabler/icons-react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { formatYear, thumb } from '../game/puzzles';
import type { Work } from '../game/types';
import { morphOrigin } from '../morph';
import { ArtImage } from './ArtImage';
import { Lightbox } from './Lightbox';
import classes from './ArtworkViewer.module.css';

interface Props {
  work: Work | null;
  revealed: boolean;
  onClose: () => void;
  /** Zoom up from the clicked painting (see morph.ts). Off when opened over another viewer. */
  morph?: boolean;
  /** A smaller copy already loaded, shown at once while the large one loads. */
  low?: string;
  /** Width over height, if known. */
  aspect?: number;
}

/**
 * Full-screen pan/zoom viewer. It opens on the thumbnail the player clicked (zooming up from
 * it, see morph.ts) and sharpens to a large Commons thumbnail, never the possibly huge original.
 */
export function ArtworkViewer({ work, revealed, onClose, morph = true, low, aspect }: Props) {
  // Where the last press started, so a click on the backdrop closes but a pan that ends there doesn't.
  const pressAt = useRef<{ x: number; y: number } | null>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  if (!work) return null;

  const origin = morphOrigin(work.id);
  const stageProps = {
    onPointerDown: (e: PointerEvent) => (pressAt.current = { x: e.clientX, y: e.clientY }),
    onClick: (e: MouseEvent) => {
      const start = pressAt.current;
      const moved = !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6;
      // The pan/zoom library turns off pointer events on the image, so test its bounds instead.
      const r = imageRef.current?.getBoundingClientRect();
      const onImage = r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!moved && !onImage) onClose();
    },
  };

  return (
    <Lightbox label={work.title} onClose={onClose} className={classes.root}>
      <TransformWrapper key={work.id} minScale={1} maxScale={8} doubleClick={{ mode: 'toggle', step: 2.5 }} centerOnInit>
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            <div className={classes.toolbar}>
              <Text c="gray.3" fz="sm" lineClamp={1} style={{ flex: 1 }}>
                {work.title}
                {/* The year would point to the right museum room, and Commons file names often
                    name the artist, so both wait for the reveal. */}
                {revealed && work.year && `, ${formatYear(work.year)}`}
                {revealed && (
                  <>
                    {' · '}
                    <Anchor href={work.source} target="_blank" rel="noreferrer" c="gray.4" fz="sm">
                      Wikimedia Commons
                    </Anchor>
                  </>
                )}
              </Text>
              <Group gap={6} wrap="nowrap">
                <ActionIcon variant="subtle" color="gray" c="gray.3" className={`${classes.tool} ${classes.zoomStep}`} onClick={() => zoomOut()} aria-label="Zoom out"><IconZoomOut /></ActionIcon>
                <ActionIcon variant="subtle" color="gray" c="gray.3" className={classes.tool} onClick={() => resetTransform()} aria-label="Reset zoom"><IconZoomReset /></ActionIcon>
                <ActionIcon variant="subtle" color="gray" c="gray.3" className={`${classes.tool} ${classes.zoomStep}`} onClick={() => zoomIn()} aria-label="Zoom in"><IconZoomIn /></ActionIcon>
                <CloseButton className={classes.tool} c="gray.3" variant="subtle" size="lg" aria-label="Close" onClick={onClose} />
              </Group>
            </div>
            <TransformComponent wrapperClass={classes.stage} contentClass={classes.stageContent} wrapperProps={stageProps}>
              <ArtImage
                ref={imageRef}
                src={thumb(work.image, 2560)}
                low={low ?? origin?.src}
                aspect={aspect ?? (origin?.aspect || undefined)}
                alt={work.title}
                morph={morph}
              />
            </TransformComponent>
          </>
        )}
      </TransformWrapper>
    </Lightbox>
  );
}
