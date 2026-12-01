import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ActionIcon, Anchor, Group, Loader, Modal, Text } from '@mantine/core';
import { IconZoomIn, IconZoomOut, IconZoomReset } from '@tabler/icons-react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { thumb } from '../game/puzzles';
import type { Work } from '../game/types';
import classes from './ArtworkViewer.module.css';

interface Props {
  work: Work | null;
  revealed: boolean;
  onClose: () => void;
}

/** Full-screen pan/zoom viewer. Loads a large Commons thumbnail, never the (possibly huge) original. */
export function ArtworkViewer({ work, revealed, onClose }: Props) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const src = work ? thumb(work.image, 2560) : '';
  // Where the last press started, so a click on the backdrop closes but a pan that ends there doesn't.
  const pressAt = useRef<{ x: number; y: number } | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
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
    <Modal
      opened={!!work}
      onClose={onClose}
      fullScreen
      padding={0}
      withCloseButton={false}
      classNames={{ content: classes.content, body: classes.body }}
      transitionProps={{ transition: 'fade', duration: 150 }}
    >
      {work && (
        <TransformWrapper key={work.id} minScale={1} maxScale={8} doubleClick={{ mode: 'toggle', step: 2.5 }} centerOnInit>
          {({ zoomIn, zoomOut, resetTransform }) => (
            <>
              <div className={classes.toolbar}>
                <Text c="gray.3" fz="sm" lineClamp={1} style={{ flex: 1 }}>
                  {work.title}
                  {work.year && `, ${work.year}`}
                  {/* Commons file names often name the artist, so the link waits for the reveal. */}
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
                  <ActionIcon variant="subtle" color="gray" c="gray.3" className={classes.tool} onClick={() => zoomOut()} aria-label="Zoom out"><IconZoomOut /></ActionIcon>
                  <ActionIcon variant="subtle" color="gray" c="gray.3" className={classes.tool} onClick={() => resetTransform()} aria-label="Reset zoom"><IconZoomReset /></ActionIcon>
                  <ActionIcon variant="subtle" color="gray" c="gray.3" className={classes.tool} onClick={() => zoomIn()} aria-label="Zoom in"><IconZoomIn /></ActionIcon>
                  <Modal.CloseButton className={classes.tool} c="gray.3" variant="subtle" size="lg" aria-label="Close" />
                </Group>
              </div>
              {loadedSrc !== src && <Loader color="gray.5" className={classes.loader} />}
              <TransformComponent wrapperClass={classes.stage} contentClass={classes.stageContent} wrapperProps={stageProps}>
                <img ref={imageRef} src={src} alt={work.title} className={classes.image} onLoad={() => setLoadedSrc(src)} />
              </TransformComponent>
            </>
          )}
        </TransformWrapper>
      )}
    </Modal>
  );
}
