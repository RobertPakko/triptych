import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react';
import { ActionIcon, Button, CloseButton, Text } from '@mantine/core';
import { IconArrowLeft, IconArrowRight, IconMap } from '@tabler/icons-react';
import hall from '../data/hall.json';
import { type LearnMovement, type MuseumRoom, museumEntrance, museumRooms, roomNumber } from '../game/learn';
import { thumb } from '../game/puzzles';
import { Lightbox } from './Lightbox';
import { SalonWall } from './SalonWall';
import classes from './Museum.module.css';

/** The entrance hall's rendered images (see scripts/hall), by file name. */
const hallImages = import.meta.glob<string>('../assets/hall/*.webp', { eager: true, query: '?url', import: 'default' });
const hallImage = (file: string) => hallImages[`../assets/hall/${file}`];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** A room's dates on its door sign, broken after the first word ("1600" over "to 1800"). */
function DatesOnSign({ label }: { label: string }) {
  const gap = label.indexOf(' ');
  if (gap < 0) return <span className={classes.lintelDates}>{label}</span>;
  return (
    <span className={classes.lintelDates}>
      <span>{label.slice(0, gap)}</span> <span>{label.slice(gap + 1)}</span>
    </span>
  );
}

type Point = number[];

/** The middle of a polygon's points, good enough for placing a label. */
const middle = (pts: Point[]) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

/** A polygon's points for an SVG drawn over the panorama in fractions of its size. */
const svgPoints = (pts: Point[]) => pts.map(([x, y]) => `${x},${y}`).join(' ');

/** The smallest box around some points, in percent of the panorama. */
function boxStyle(pts: Point[]): CSSProperties {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return {
    left: `${x0 * 100}%`,
    top: `${y0 * 100}%`,
    width: `${(Math.max(...xs) - x0) * 100}%`,
    height: `${(Math.max(...ys) - y0) * 100}%`,
    '--sh': Math.max(...ys) - y0,
  } as CSSProperties;
}

const HALL_ASPECT = hall.width / hall.height;

/** Across the panorama, the middle of each door, and then of the pillar (which lights no door). */
const LOOK_TARGETS = [...hall.doors.map((d) => middle(d.door)[0]), middle(hall.piece)[0]];

/**
 * Without a mouse to point with, light up whichever door the visitor is facing: as the view pans,
 * the door nearest the middle of it comes on, as if they were pointing at it, and the light moves
 * along with them. Facing the pillar lights nothing. Only on screens that can't hover and only
 * when the hall pans.
 */
function useLightWhereLooking(scroller: RefObject<HTMLDivElement | null>, setLit: (i: number | null) => void) {
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const noHover = window.matchMedia('(hover: none)');
    let facing = LOOK_TARGETS.length - 1;
    let frame = 0;
    const look = () => {
      frame = 0;
      if (!noHover.matches || el.scrollWidth <= el.clientWidth + 1) return;
      const centre = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
      const away = (i: number) => Math.abs(LOOK_TARGETS[i] - centre);
      let nearest = facing;
      LOOK_TARGETS.forEach((_, i) => {
        if (away(i) < away(nearest)) nearest = i;
      });
      // Hold on to the door already lit until another is clearly nearer, so the light doesn't
      // flicker between two doors when the view stops halfway.
      if (nearest === facing || away(facing) - away(nearest) < 0.01) return;
      facing = nearest;
      setLit(nearest < hall.doors.length ? nearest : null);
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(look);
    };
    el.addEventListener('scroll', scroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', scroll);
    };
  }, [scroller, setLit]);
}

/**
 * A sign's lettering laid on its tablet: the tablet is seen at an angle, so in the picture its
 * sides stay upright but its top and bottom slope. The text is sheared to the same slope.
 * Corners come top left, top right, bottom right, bottom left.
 */
function signStyle([tl, tr, br, bl]: Point[]): CSSProperties {
  const left = Math.min(tl[0], bl[0]);
  const width = Math.max(tr[0], br[0]) - left;
  const height = (bl[1] - tl[1] + (br[1] - tr[1])) / 2;
  const centre = (tl[1] + tr[1] + br[1] + bl[1]) / 4;
  // The average slope of the top and bottom edges, in the picture's own pixels.
  const slope = ((tr[1] - tl[1] + (br[1] - bl[1])) / 2 / width) / HALL_ASPECT;
  return {
    left: `${left * 100}%`,
    top: `${(centre - height / 2) * 100}%`,
    width: `${width * 100}%`,
    height: `${height * 100}%`,
    transform: `skewY(${Math.atan(slope)}rad)`,
    '--sh': height,
  } as CSSProperties;
}

/**
 * Drag to look around with a mouse, and turn the wheel to pan, as touch screens already do by
 * swiping. Returns whether the last press turned into a drag, so the click that ends it is ignored.
 */
function usePanning(scroller: RefObject<HTMLDivElement | null>) {
  const dragged = useRef(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Start in the middle, looking straight ahead at the pillar.
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;

    let start: { x: number; left: number } | null = null;
    const down = (e: PointerEvent) => {
      dragged.current = false;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      start = { x: e.clientX, left: el.scrollLeft };
    };
    const move = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      if (Math.abs(dx) > 5) dragged.current = true;
      if (dragged.current) el.scrollLeft = start.left - dx;
    };
    const up = () => {
      start = null;
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    // Keep looking at the same spot when the view changes size.
    let centre = 0.5;
    const scroll = () => {
      if (el.scrollWidth > el.clientWidth) centre = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    };
    const resize = new ResizeObserver(() => {
      el.scrollLeft = centre * el.scrollWidth - el.clientWidth / 2;
      // Only offer to drag when there's somewhere to drag to.
      el.toggleAttribute('data-pans', el.scrollWidth > el.clientWidth + 1);
    });
    resize.observe(el);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('scroll', scroll, { passive: true });
    return () => {
      resize.disconnect();
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('scroll', scroll);
    };
  }, [scroller]);

  return dragged;
}

/**
 * The entrance: a rendered panorama of a round hall with a doorway into each room around its far
 * side, in date order from left to right like the model, and in the middle a pillar with the
 * handprint on its face and the model of the museum on top (see scripts/hall). Pointing at a door
 * lights up the room behind it; on a touch screen, the door the visitor is facing lights up as
 * they look around. Either way, one click or tap on a door goes in.
 */
export function MuseumMap({ onEnter, onOpen }: { onEnter: (room: MuseumRoom) => void; onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void }) {
  const entrance = museumEntrance;
  const piece = entrance?.works[0];
  const rooms = museumRooms.slice(0, 6);
  const scroller = useRef<HTMLDivElement>(null);
  const dragged = usePanning(scroller);
  const [lit, setLit] = useState<number | null>(null);
  const [looked, setLooked] = useState(false);
  useLightWhereLooking(scroller, setLit);

  const door = (i: number) => {
    if (!dragged.current) onEnter(rooms[i]);
  };

  return (
    <div className={classes.hall}>
      <div
        ref={scroller}
        className={classes.hallScroller}
        onPointerDown={() => setLooked(true)}
      >
        <div className={classes.pano} style={{ '--aspect': HALL_ASPECT } as CSSProperties}>
          <img
            className={classes.panoImage}
            src={hallImage('hall-small.webp')}
            srcSet={`${hallImage('hall-small.webp')} ${hall.smallWidth}w, ${hallImage('hall-large.webp')} ${hall.width}w`}
            sizes={`${Math.round(HALL_ASPECT * 100)}vh`}
            alt=""
            draggable={false}
          />
          {hall.doors.map((d, i) => (
            <img
              key={d.room}
              className={classes.doorLight}
              src={hallImage(d.light.file)}
              data-on={lit === i || undefined}
              style={{ left: `${d.light.x * 100}%`, top: `${d.light.y * 100}%`, width: `${d.light.w * 100}%`, height: `${d.light.h * 100}%` }}
              alt=""
              draggable={false}
            />
          ))}
          {/* The model's rooms glow along with their doors. */}
          {hall.model.map((wedge, i) => (
            <svg key={i} className={classes.wedgeGlow} data-on={lit === i || undefined} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
              <polygon points={svgPoints(wedge)} />
            </svg>
          ))}
          {rooms.map((room, i) => {
            const n = roomNumber(room);
            return (
              <div key={room.id} className={classes.sign} style={signStyle(hall.doors[i].sign)} data-on={lit === i || undefined} aria-hidden>
                <span className={classes.signNumber}>{ROMAN[n - 1]}</span>
                <DatesOnSign label={room.label} />
              </div>
            );
          })}
          <svg className={classes.hotspots} viewBox="0 0 1 1" preserveAspectRatio="none">
            {rooms.map((room, i) => {
              const d = hall.doors[i];
              return (
                <g
                  key={room.id}
                  role="link"
                  tabIndex={0}
                  className={classes.hotspot}
                  aria-label={`Room ${roomNumber(room)}: ${room.label}`}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setLit(i)}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setLit((l) => (l === i ? null : l))}
                  // Only from the keyboard: on a touch screen the lit door is the one being faced.
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && setLit(i)}
                  onBlur={() => setLit((l) => (l === i ? null : l))}
                  onClick={(e) => {
                    e.stopPropagation();
                    door(i);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEnter(room);
                    }
                  }}
                >
                  <polygon points={svgPoints(d.door)} />
                  <polygon points={svgPoints(d.sign)} />
                  <polygon points={svgPoints(hall.model[i])} />
                </g>
              );
            })}
          </svg>
          {entrance && piece && (
            <button
              type="button"
              className={classes.hallPiece}
              style={boxStyle(hall.piece)}
              onClick={(e) => {
                e.stopPropagation();
                if (!dragged.current) onOpen(entrance, e.currentTarget.querySelector('img'));
              }}
              aria-label={`${entrance.name}: ${piece.title}`}
            >
              <img src={thumb(piece.image, 300)} alt={piece.title} data-work={piece.id} draggable={false} />
            </button>
          )}
        </div>
      </div>
      <div className={classes.lookHint} data-gone={looked || undefined} aria-hidden>
        Swipe to look around
      </div>
    </div>
  );
}

/** The model unfolded over a room, so the visitor can head anywhere without walking back to the entrance. */
function MapOverlay({ here, onEnter, onHall, onClose }: { here: MuseumRoom; onEnter: (room: MuseumRoom) => void; onHall: () => void; onClose: () => void }) {
  return (
    <Lightbox label="Museum map" onClose={onClose} className={classes.mapOverlay}>
      <div className={classes.mapBackdrop} onClick={onClose} aria-hidden />
      <div className={classes.mapCard}>
        <CloseButton size="md" radius="xl" className={classes.mapClose} onClick={onClose} aria-label="Close the map" />
        <Miniature
          here={here}
          onEnter={(room) => {
            onClose();
            if (room !== here) onEnter(room);
          }}
          onHall={() => {
            onClose();
            onHall();
          }}
        />
      </div>
    </Lightbox>
  );
}

const mini = hall.miniature;

/**
 * The model of the museum from the entrance hall's pillar, rendered on its own (see scripts/hall):
 * each room's floor is a door to it, labelled with its dates, and the little antechamber leads
 * back to the entrance hall.
 */
function Miniature({ here, onEnter, onHall }: { here: MuseumRoom; onEnter: (room: MuseumRoom) => void; onHall: () => void }) {
  const rooms = museumRooms.slice(0, 6);
  const [lit, setLit] = useState<number | null>(null);
  const entrance = middle(mini.entrance);

  return (
    <nav className={classes.mini} style={{ aspectRatio: `${mini.width} / ${mini.height}` }} aria-label="Museum map">
      <img className={classes.miniImage} src={hallImage('model.webp')} alt="" draggable={false} />
      {rooms.map((room, i) => (
        <svg
          key={room.id}
          className={classes.miniGlow}
          data-on={lit === i || room === here || undefined}
          data-here={room === here || undefined}
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          aria-hidden
        >
          <polygon points={svgPoints(mini.rooms[i].floor)} />
        </svg>
      ))}
      <svg className={classes.hotspots} viewBox="0 0 1 1" preserveAspectRatio="none">
        {rooms.map((room, i) => (
          <polygon
            key={room.id}
            role="link"
            tabIndex={0}
            className={classes.miniRoom}
            points={svgPoints(mini.rooms[i].floor)}
            aria-label={`Room ${roomNumber(room)}: ${room.label}${room === here ? ' (you are here)' : ''}`}
            onPointerEnter={() => setLit(i)}
            onPointerLeave={() => setLit((l) => (l === i ? null : l))}
            onFocus={() => setLit(i)}
            onBlur={() => setLit((l) => (l === i ? null : l))}
            onClick={() => onEnter(room)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onEnter(room);
              }
            }}
          />
        ))}
        <polygon
          role="link"
          tabIndex={0}
          className={classes.miniRoom}
          points={svgPoints(mini.entrance)}
          aria-label="Entrance hall"
          onClick={onHall}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onHall();
            }
          }}
        />
      </svg>
      {rooms.map((room, i) => (
        <span
          key={room.id}
          className={classes.miniLabel}
          data-here={room === here || undefined}
          style={{ left: `${mini.rooms[i].label[0] * 100}%`, top: `${mini.rooms[i].label[1] * 100}%` }}
          aria-hidden
        >
          <span className={classes.signNumber}>{ROMAN[i]}</span>
          <DatesOnSign label={room.label} />
        </span>
      ))}
      <span className={`${classes.miniLabel} ${classes.miniEntrance}`} style={{ left: `${entrance[0] * 100}%`, top: `${entrance[1] * 100}%` }} aria-hidden>
        Entrance
      </span>
    </nav>
  );
}

interface RoomProps {
  room: MuseumRoom;
  /** The movements hanging in this room, already without any from unanswered rounds. */
  movements: LearnMovement[];
  /** Shown in the game's overlay, whose close button sits in the top-right corner. */
  inOverlay?: boolean;
  /** Walk back out to the entrance hall. */
  onEntrance: () => void;
  /** Walk to the room next door. */
  onRoom: (room: MuseumRoom) => void;
  onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void;
}

/** One room: its wall of paintings, with a map to unfold and doors to the rooms either side. */
export function MuseumRoomView({ room, movements, inOverlay, onEntrance, onRoom, onOpen }: RoomProps) {
  const [mapOpen, setMapOpen] = useState(false);
  const i = museumRooms.indexOf(room);
  const earlier = museumRooms[i - 1];
  const later = museumRooms[i + 1];

  return (
    <div className={classes.roomView}>
      {movements.length > 0 ? (
        <SalonWall key={room.id} movements={movements} wall={room.wall} onOpen={onOpen} />
      ) : (
        <div className={classes.emptyRoom} data-wall={room.wall}>
          <Text>This room is being rehung. Try another one.</Text>
        </div>
      )}
      <div className={classes.roomBar} data-overlay={inOverlay || undefined}>
        <Button
          className={classes.mapButton}
          variant="white"
          color="dark"
          radius="xl"
          size="sm"
          leftSection={<IconMap size={16} />}
          onClick={() => setMapOpen(true)}
        >
          Map
        </Button>
        {/* Phones get the map as an icon, so the room's dates fit beside the arrows. */}
        <ActionIcon
          className={classes.mapIcon}
          variant="white"
          color="dark"
          radius="xl"
          size={36}
          onClick={() => setMapOpen(true)}
          aria-label="Map"
        >
          <IconMap size={18} />
        </ActionIcon>
        <div className={classes.roomTitle} aria-live="polite">
          <span className={classes.roomTitleNumber}>Room {i + 1}</span>
          <span>{room.label}</span>
        </div>
        <ActionIcon
          variant="white"
          color="dark"
          radius="xl"
          size={30}
          disabled={!earlier}
          onClick={() => earlier && onRoom(earlier)}
          aria-label={earlier ? `Previous room: ${earlier.label}` : 'No earlier room'}
          title={earlier?.label}
        >
          <IconArrowLeft size={16} />
        </ActionIcon>
        <ActionIcon
          variant="white"
          color="dark"
          radius="xl"
          size={30}
          disabled={!later}
          onClick={() => later && onRoom(later)}
          aria-label={later ? `Next room: ${later.label}` : 'No later room'}
          title={later?.label}
        >
          <IconArrowRight size={16} />
        </ActionIcon>
      </div>
      {mapOpen && <MapOverlay here={room} onEnter={onRoom} onHall={onEntrance} onClose={() => setMapOpen(false)} />}
    </div>
  );
}
