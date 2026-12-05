import { type TouchEvent, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ActionIcon, Anchor, Button, CloseButton, Text, Title, UnstyledButton } from '@mantine/core';
import { IconArrowsLeftRight, IconArrowsMaximize, IconChevronLeft, IconChevronRight, IconExternalLink } from '@tabler/icons-react';
import { type LearnMovement, wikipediaUrl } from '../game/learn';
import { formatYear, thumb } from '../game/puzzles';
import type { Work } from '../game/types';
import { morphOrigin } from '../morph';
import { ArtImage } from './ArtImage';
import { ArtworkViewer } from './ArtworkViewer';
import { Lightbox } from './Lightbox';
import classes from './MovementViewer.module.css';

/** The wall's thumbnail width: the viewer shows it first when zooming up from the wall. */
export const WALL_THUMB = 500;

interface Slide {
  work: Work;
  artist: string;
  aspect?: number;
  /** A small tag shown on the caption, e.g. "This round". */
  tag?: string;
}

interface Props {
  movement: LearnMovement;
  /** Paintings shown before the movement's own examples, e.g. the round the player just missed. */
  lead?: { tag: string; artist: string; works: Work[] };
  /** Heading above the movement's name. */
  eyebrow?: string;
  /** Another movement to jump to, e.g. the player's wrong guess, with the button's text. */
  compare?: { movement: LearnMovement; label: string };
  onCompare?: (movement: LearnMovement) => void;
  onClose: () => void;
}

/** A movement's description beside its example paintings, which the player can step through. */
export function MovementViewer({ movement, lead, eyebrow, compare, onCompare, onClose }: Props) {
  const leadIds = new Set(lead?.works.map((w) => w.id));
  const slides: Slide[] = [
    ...(lead?.works.map((work) => ({ work, artist: lead.artist, tag: lead.tag })) ?? []),
    ...movement.works.filter((w) => !leadIds.has(w.id)).map((work) => ({ work, artist: work.artist, aspect: work.width / work.height })),
  ];
  const [index, setIndex] = useState(0);
  // A painting full screen, to pinch and zoom: landscape works are small on phones. It lives in
  // history state on top of whatever page this is, as the round viewer does, so Back just closes it.
  const location = useLocation();
  const navigate = useNavigate();
  const fullId = (location.state as { fullWork?: string } | null)?.fullWork;
  const full = fullId ? slides.find((s) => s.work.id === fullId) : undefined;
  const openFull = () => navigate(location.pathname, { state: { ...(location.state ?? {}), fullWork: slide.work.id } });
  const slide = slides[index];
  const go = (step: number) => setIndex((i) => (i + step + slides.length) % slides.length);
  const origin = morphOrigin(slide.work.id);
  const aspect = slide.aspect ?? (origin?.aspect || undefined);

  // Swipe between paintings on touch screens.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY });
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };

  return (
    <Lightbox label={`${movement.name}: how to recognise it`} onClose={onClose} onArrow={go} className={classes.root}>
      <CloseButton className={classes.close} size="lg" variant="subtle" aria-label="Close" onClick={onClose} />
      <section className={classes.viewer} aria-label="Paintings">
        <div className={classes.stage} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <ArtImage
            key={slide.work.id}
            src={thumb(slide.work.image, 1280)}
            low={origin?.src ?? (slide.aspect ? thumb(slide.work.image, WALL_THUMB) : undefined)}
            aspect={aspect}
            alt={slide.artist ? `${slide.work.title} by ${slide.artist}` : slide.work.title}
            morph
            className={classes.painting}
            onClick={openFull}
          />
          <ActionIcon className={classes.expand} variant="filled" color="dark" radius="xl" size="lg" onClick={openFull} aria-label="View full screen">
            <IconArrowsMaximize size={18} />
          </ActionIcon>
          {slides.length > 1 && (
            <>
              <ActionIcon className={`${classes.arrow} ${classes.prev}`} variant="filled" color="dark" radius="xl" size="xl" onClick={() => go(-1)} aria-label="Previous painting">
                <IconChevronLeft />
              </ActionIcon>
              <ActionIcon className={`${classes.arrow} ${classes.next}`} variant="filled" color="dark" radius="xl" size="xl" onClick={() => go(1)} aria-label="Next painting">
                <IconChevronRight />
              </ActionIcon>
            </>
          )}
        </div>
        <div className={classes.caption} aria-live="polite">
          {slide.tag && <span className={classes.tag}>{slide.tag}</span>}
          <Text component="span" fw={600} c="gray.1" fz="sm">
            {slide.work.title}
          </Text>
          <Text component="span" c="gray.5" fz="sm">
            {' '}
            {[slide.artist, slide.work.year && formatYear(slide.work.year)].filter(Boolean).join(', ')}
            {' · '}
            <Anchor href={slide.work.source} target="_blank" rel="noreferrer" c="gray.5" fz="sm">
              Commons
            </Anchor>
          </Text>
        </div>
        <div className={classes.strip}>
          {slides.map((s, i) => (
            <UnstyledButton
              key={s.work.id}
              className={classes.thumb}
              data-active={i === index || undefined}
              data-lead={!!s.tag || undefined}
              data-last-lead={(s.tag && !slides[i + 1]?.tag) || undefined}
              onClick={() => setIndex(i)}
              aria-label={`Show ${s.work.title}`}
              aria-current={i === index || undefined}
            >
              <img src={thumb(s.work.image, 120)} alt="" loading="lazy" draggable={false} />
            </UnstyledButton>
          ))}
        </div>
      </section>

      <aside className={classes.panel} key={movement.id}>
        {eyebrow && <Text className={classes.eyebrow}>{eyebrow}</Text>}
        <Title order={2} fz={{ base: 34, sm: 40 }} lh={1.05}>
          {movement.name}
        </Title>
        <Text c="dimmed" fz="sm" mt={6}>
          {movement.era}
        </Text>
        <Text mt="md" lh={1.6}>
          {movement.summary}
        </Text>
        <Text className={classes.heading}>Look for</Text>
        <ul className={classes.cues}>
          {movement.cues.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {movement.mistakes.length > 0 && (
          <>
            <Text className={classes.heading}>Common mistakes</Text>
            <ul className={classes.cues}>
              {movement.mistakes.map((m) => (
                <li key={m.vs}>
                  <b>{m.vs}:</b> {m.text}
                </li>
              ))}
            </ul>
          </>
        )}
        {compare && onCompare && (
          <Button
            variant="light"
            mt="lg"
            fullWidth
            leftSection={<IconArrowsLeftRight size={18} />}
            onClick={() => onCompare(compare.movement)}
            styles={{ label: { whiteSpace: 'normal', textAlign: 'left' }, root: { height: 'auto', paddingBlock: 10 } }}
          >
            {compare.label}
          </Button>
        )}
        <Anchor href={wikipediaUrl(movement.id)} target="_blank" rel="noreferrer" fz="sm" mt="lg" className={classes.wiki}>
          Read more on Wikipedia <IconExternalLink size={14} />
        </Anchor>
      </aside>
      {full && (
        <ArtworkViewer
          work={full.work}
          revealed
          morph={false}
          low={thumb(full.work.image, 1280)}
          aspect={full.aspect}
          onClose={() => navigate(-1)}
        />
      )}
    </Lightbox>
  );
}
