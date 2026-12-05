import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { type MuseumRoom, museumRooms, roomNumber } from '../game/learn';
import classes from './MuseumModel.module.css';

/*
 * An architect's model of the museum, built in CSS 3D and seen from the front, tilted toward the
 * viewer. Every size here is in the model's own pixels; the whole thing is measured once it's
 * drawn and scaled to fit its box.
 *
 * The plan: a half-round antechamber at the front, with the rooms fanning out behind it like the
 * wedges of a pie, each with a flat back wall. They run in date order from left to right:
 *
 *         3   4
 *      2         5
 *    1   (ante)    6
 *        [door]
 */

/** The antechamber's radius. */
const ANTE_R = 70;
/** Where the rooms start and end, measured out from the antechamber's centre. */
const ROOM_IN = ANTE_R + 6;
const ROOM_OUT = 250;
/** Each room's share of the half circle, less a sliver for the walls between rooms. */
const SPREAD = 180 / 6;
const HALF_ANGLE = SPREAD / 2 - 1.6;
const WALL_H = 22;
/** The inner walls, toward the antechamber, are cut down so the floors stay in view. */
const LOW_WALL_H = 7;
/** Half a doorway's width. */
const DOOR = 12;
/** The board the model is built on: a half disc, with a strip in front of the door. */
const BOARD_R = ROOM_OUT + 22;
const FRONT = 26;
const BOARD_H = 10;

const rad = (deg: number) => (deg * Math.PI) / 180;
const tan = Math.tan(rad(HALF_ANGLE));
const W_IN = 2 * ROOM_IN * tan;
const W_OUT = 2 * ROOM_OUT * tan;
/** The side walls' length, along the slant. */
const SIDE_L = (ROOM_OUT - ROOM_IN) / Math.cos(rad(HALF_ANGLE));
/** The antechamber's centre on the board. */
const CX = BOARD_R;
const CY = BOARD_R;

/** Room n's direction from the antechamber, in degrees from straight back; negative is left. */
const angleOf = (n: number) => -90 + SPREAD * (n - 0.5);

/** A mask that cuts a doorway out of the middle of a wall. */
const DOOR_MASK = `linear-gradient(90deg, #000 calc(50% - ${DOOR}px), transparent 0 calc(50% + ${DOOR}px), #000 0)`;

/** A sign standing over a spot on the model, turned to face the viewer. */
function Sign({
  x,
  y,
  z = WALL_H + 2,
  anchor = 50,
  className,
  children,
}: {
  x: number;
  y: number;
  z?: number;
  /** Where along the sign (in %) its stand is, so a sign can hang to one side of its spot. */
  anchor?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`${classes.sign} ${className ?? ''}`} style={{ left: x, top: y, '--z': `${z}px`, '--anchor': `${anchor}%` } as CSSProperties}>
      {children}
    </div>
  );
}

/**
 * One wedge-shaped room, drawn pointing straight back from the antechamber's centre and then
 * turned into place. The floor is a trapezoid; the walls fold up from its edges.
 */
function Wedge({ room, here, onEnter }: { room: MuseumRoom; here?: MuseumRoom; onEnter: (room: MuseumRoom) => void }) {
  const n = roomNumber(room);
  const angle = angleOf(n);
  const depth = ROOM_OUT - ROOM_IN;
  const inset = ((W_OUT - W_IN) / 2 / W_OUT) * 100;
  return (
    <div className={classes.turn} style={{ left: CX, top: CY, '--a': `${angle}deg` } as CSSProperties}>
      <button
        type="button"
        className={classes.room}
        style={{ left: -W_OUT / 2, top: -ROOM_OUT, width: W_OUT, height: depth }}
        data-wall={room.wall}
        aria-current={room === here ? 'location' : undefined}
        aria-label={`Room ${n}: ${room.label}`}
        onClick={() => onEnter(room)}
      >
        <div className={classes.floor} style={{ clipPath: `polygon(0 0, 100% 0, ${100 - inset}% 100%, ${inset}% 100%)` }} />
        {/* The flat back wall. */}
        <div className={classes.backWall} style={{ height: WALL_H }} />
        {/* The low wall onto the antechamber, with the doorway. */}
        <div className={classes.innerWall} style={{ left: `${inset}%`, width: W_IN, height: LOW_WALL_H, maskImage: DOOR_MASK }} />
        {/* The two slanted side walls, each turned to run along its edge. */}
        <div className={classes.edge} style={{ left: `${inset}%`, top: depth, '--e': `${-HALF_ANGLE}deg` } as CSSProperties}>
          <div className={classes.sideWall} data-side="left" style={{ width: WALL_H, height: SIDE_L }} />
        </div>
        <div className={classes.edge} style={{ left: `${100 - inset}%`, top: depth, '--e': `${HALF_ANGLE}deg` } as CSSProperties}>
          <div className={classes.sideWall} data-side="right" style={{ width: WALL_H, height: SIDE_L }} />
        </div>
        {/* Rooms 3 and 4 meet at the middle, so their signs hang outward to keep clear of each other. */}
        <Sign x={W_OUT / 2} y={depth * 0.06} anchor={n === 3 ? 72 : n === 4 ? 28 : 50} className={classes.label}>
          <span className={classes.dates}>
            <span className={classes.number}>{n}</span>
            {room.label}
          </span>
        </Sign>
      </button>
    </div>
  );
}

/** The stage the scene is drawn on, before it's measured and cropped to the model. */
const STAGE = 1200;

/**
 * Fits the model to its box: measures where the drawn model actually lands on the stage (3D makes
 * that hard to work out by hand), then scales and shifts the stage so the model fills the box's width.
 */
function useFit(maxScale: number) {
  const box = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [bounds, setBounds] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setWidth(el.clientWidth);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const s = stage.current;
      if (!s) return;
      const sr = s.getBoundingClientRect();
      const k = sr.width / STAGE;
      if (!k) return;
      let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
      for (const e of s.querySelectorAll<HTMLElement>('[data-measure] *')) {
        const rect = e.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        l = Math.min(l, rect.left);
        t = Math.min(t, rect.top);
        r = Math.max(r, rect.right);
        b = Math.max(b, rect.bottom);
      }
      if (l < r) setBounds({ x: (l - sr.left) / k, y: (t - sr.top) / k, w: (r - l) / k, h: (b - t) / k });
    };
    measure();
    // Labels change size once the web fonts arrive.
    document.fonts?.ready.then(measure);
  }, []);

  const scale = bounds && width ? Math.min(maxScale, width / bounds.w) : 0.5;
  const style: CSSProperties = bounds
    ? { transform: `translate(${width / 2 - (bounds.x + bounds.w / 2) * scale}px, ${-bounds.y * scale}px) scale(${scale})` }
    : { visibility: 'hidden' };
  return { box, stage, height: bounds ? bounds.h * scale : 0, stageStyle: style };
}

interface Props {
  /** The room the visitor is standing in (outlined), or undefined in the antechamber. */
  here?: MuseumRoom;
  onEnter: (room: MuseumRoom) => void;
  /** Walk back to the antechamber; without it the model's antechamber is just part of the model. */
  onHall?: () => void;
  /** The most the model may be scaled up. */
  maxScale?: number;
  /** On the entrance hall's pillar, where the signs over the hall's doors stand in for the model's labels. */
  inHall?: boolean;
}

/**
 * The museum in miniature. Rooms show only their dates, not the movements inside, so finding the
 * right one is part of the hunt.
 */
export function MuseumModel({ here, onEnter, onHall, maxScale = 1.3, inHall }: Props) {
  const { box, stage, height, stageStyle } = useFit(maxScale);
  const boardW = BOARD_R * 2;
  const boardD = BOARD_R + FRONT;

  const ante = (
    <>
      <div className={classes.anteFloor} style={{ width: ANTE_R * 2, height: ANTE_R }}>
        {onHall && <span className={classes.anteWord}>Entrance</span>}
      </div>
      {/* The front wall, with the museum's own front door in it. */}
      <div className={classes.frontWall} style={{ width: ANTE_R * 2, height: LOW_WALL_H, maskImage: DOOR_MASK }} />
    </>
  );
  const anteStyle = { left: CX - ANTE_R, top: CY - ANTE_R, width: ANTE_R * 2, height: ANTE_R };

  return (
    <nav ref={box} className={classes.box} style={{ height }} data-in-hall={inHall || undefined} aria-label="Museum model">
      <div ref={stage} className={classes.stage} style={{ width: STAGE, height: STAGE, ...stageStyle }}>
        <div className={classes.scene} style={{ width: boardW, height: boardD }}>
          <div className={classes.layer} data-measure>
            {/* The board: a half disc with a straight front, and its front edge. */}
            <div className={classes.board} style={{ width: boardW, height: BOARD_R, borderRadius: `${BOARD_R}px ${BOARD_R}px 0 0` }} />
            <div className={classes.boardStrip} style={{ top: BOARD_R, width: boardW, height: FRONT }} />
            <div className={classes.boardEdge} style={{ top: boardD, width: boardW, height: BOARD_H }} />

            <div className={classes.floorLevel}>
              {museumRooms.slice(0, 6).map((room) => (
                <Wedge key={room.id} room={room} here={here} onEnter={onEnter} />
              ))}
              {onHall ? (
                <button type="button" className={`${classes.room} ${classes.ante}`} style={anteStyle} onClick={onHall} aria-label="Entrance hall">
                  {ante}
                </button>
              ) : (
                <div className={`${classes.room} ${classes.ante}`} style={anteStyle} aria-hidden>
                  {ante}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
