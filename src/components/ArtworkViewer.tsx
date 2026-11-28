import { useState } from 'react';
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
                  {revealed ? (
                    <>
                      {work.title}
                      {work.year && `, ${work.year}`} ·{' '}
                      <Anchor href={work.source} target="_blank" rel="noreferrer" c="gray.4" fz="sm">
                        Wikimedia Commons
                      </Anchor>
                    </>
                  ) : (
                    'Scroll or pinch to zoom · drag to pan · double-click to toggle zoom'
                  )}
                </Text>
                <Group gap={6} wrap="nowrap">
                  <ActionIcon variant="subtle" color="gray" onClick={() => zoomOut()} aria-label="Zoom out"><IconZoomOut /></ActionIcon>
                  <ActionIcon variant="subtle" color="gray" onClick={() => resetTransform()} aria-label="Reset zoom"><IconZoomReset /></ActionIcon>
                  <ActionIcon variant="subtle" color="gray" onClick={() => zoomIn()} aria-label="Zoom in"><IconZoomIn /></ActionIcon>
                  <Modal.CloseButton c="gray.3" variant="subtle" size="lg" aria-label="Close" />
                </Group>
              </div>
              {loadedSrc !== src && <Loader color="gray.5" className={classes.loader} />}
              <TransformComponent wrapperClass={classes.stage} contentClass={classes.stageContent}>
                <img src={src} alt={revealed ? work.title : 'Artwork'} className={classes.image} onLoad={() => setLoadedSrc(src)} />
              </TransformComponent>
            </>
          )}
        </TransformWrapper>
      )}
    </Modal>
  );
}
