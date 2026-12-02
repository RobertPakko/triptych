import { type CSSProperties, type FocusEvent, useMemo, useRef } from 'react';
import { ActionIcon } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { IconZoomIn, IconZoomOut, IconZoomReset } from '@tabler/icons-react';
import { type ReactZoomPanPinchRef, TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import type { LearnMovement } from '../game/learn';
import { thumb } from '../game/puzzles';
import { hangSalon } from '../game/salon';
import { WALL_THUMB } from './MovementViewer';
import classes from './SalonWall.module.css';

interface Props {
  movements: LearnMovement[];
  onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void;
}

const FRAME = 22;
const FRAMES = ['gilt', 'walnut', 'gilt', 'ebony', 'gilt', 'walnut', 'ebony'];
/** Narrower screens get a wall this wide, which they pan around, rather than a squashed one. */
const MIN_WALL = 960;

/**
 * Plaque text size that fits the frame: engraved capitals at most 13px, smaller on narrow frames.
 * Spaced serif capitals run up to about 0.9em each; the plate has 12px of padding a side.
 */
const plaqueSize = (name: string, frameWidth: number) => Math.max(7, Math.min(13, (frameWidth - 10 - 24) / (name.length * 0.9)));

/**
 * Every movement's signature painting, hung frame to frame on a gallery wall the player can
 * drag around and zoom. Each frame carries a brass plaque with the movement's name.
 */
export function SalonWall({ movements, onOpen }: Props) {
  const { ref: viewport, width: viewWidth, height: viewHeight } = useElementSize();
  const api = useRef<ReactZoomPanPinchRef>(null);
  const width = Math.min(2000, Math.max(MIN_WALL, Math.round(viewWidth)));
  const compact = viewWidth < 700;

  const wall = useMemo(() => {
    const covers = movements.map((m) => m.works[0]);
    const scale = width / 1400;
    return hangSalon(
      covers.map((w) => w.width / w.height),
      {
        width,
        frame: FRAME,
        gapX: 34,
        gapY: 44,
        margin: compact ? 32 : 56,
        rowHeights: [220, 170, 200, 160, 235, 185].map((h) => Math.round(h * Math.max(0.75, Math.min(1.2, scale)))),
      },
    );
  }, [movements, width, compact]);

  // Phones start zoomed in on the wall's top-left corner, so the plaques are readable.
  const fitScale = viewWidth ? viewWidth / width : 1;
  const initialScale = compact ? Math.min(1, Math.max(fitScale, viewWidth / 620)) : fitScale;

  // Keyboard users tabbing through the frames: bring each one into view.
  const onFocus = (e: FocusEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.matches(':focus-visible') || !api.current) return;
    api.current.zoomToElement(e.currentTarget, api.current.state.scale, 300);
  };

  return (
    <div ref={viewport} className={classes.viewport}>
      {viewWidth > 0 && viewHeight > 0 && (
        <TransformWrapper
          // A new layout (after a resize) starts from a fresh view.
          key={`${width}`}
          ref={api}
          initialScale={initialScale}
          minScale={Math.min(fitScale, viewHeight / wall.height)}
          maxScale={3}
          limitToBounds
          doubleClick={{ disabled: true }}
          // The wheel scrolls the wall like a page; pinch (or Ctrl + wheel) zooms.
          wheel={{ step: 0.08, wheelDisabled: true }}
          trackPadPanning={{ disabled: false }}
          panning={{ velocityDisabled: false }}
        >
          {({ zoomIn, zoomOut, resetTransform }) => (
            <>
              <TransformComponent wrapperClass={classes.wrapper}>
                <div className={classes.wall} style={{ width, height: wall.height }}>
                  {movements.map((m, i) => {
                    const box = wall.items[i];
                    const work = m.works[0];
                    const frameStyle = {
                      left: box.x,
                      top: box.y,
                      width: box.width,
                      height: box.height,
                      '--frame': `${FRAME}px`,
                    } as CSSProperties;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={classes.frame}
                        data-frame={FRAMES[i % FRAMES.length]}
                        style={frameStyle}
                        onClick={(e) => onOpen(m, e.currentTarget.querySelector('img'))}
                        onFocus={onFocus}
                        aria-label={`${m.name}: ${work.title} by ${work.artist}`}
                      >
                        <span className={classes.canvas}>
                          <img
                            data-work={work.id}
                            src={thumb(work.image, WALL_THUMB)}
                            srcSet={`${thumb(work.image, WALL_THUMB)} ${WALL_THUMB}w, ${thumb(work.image, 960)} 960w`}
                            sizes={`${Math.round(box.width - 2 * FRAME)}px`}
                            alt=""
                            loading="lazy"
                            draggable={false}
                          />
                        </span>
                        <span className={classes.plaque} style={{ fontSize: plaqueSize(m.name, box.width) }}>
                          {m.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </TransformComponent>
              <div className={classes.tools}>
                <ActionIcon variant="filled" color="dark" radius="xl" size="lg" className={classes.zoomStep} onClick={() => zoomOut()} aria-label="Zoom out"><IconZoomOut size={18} /></ActionIcon>
                <ActionIcon variant="filled" color="dark" radius="xl" size="lg" onClick={() => resetTransform()} aria-label="Reset view"><IconZoomReset size={18} /></ActionIcon>
                <ActionIcon variant="filled" color="dark" radius="xl" size="lg" className={classes.zoomStep} onClick={() => zoomIn()} aria-label="Zoom in"><IconZoomIn size={18} /></ActionIcon>
              </div>
            </>
          )}
        </TransformWrapper>
      )}
    </div>
  );
}
