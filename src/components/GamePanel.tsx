import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import { Anchor, Box, Button, Divider, Group, Paper, SegmentedControl, Select, Skeleton, Stack, Text, ThemeIcon, Title, UnstyledButton } from '@mantine/core';
import { useClipboard, useMediaQuery } from '@mantine/hooks';
import {
  IconArchive,
  IconArrowLeft,
  IconArrowRight,
  IconChartBar,
  IconCheck,
  IconChevronRight,
  IconCopy,
  IconShare,
  IconX,
} from '@tabler/icons-react';
import { Link } from 'react-router';
import { artists, MAX_SCORE, movements, puzzleNumber, ROUNDS_PER_DAY, shareText, todayKey, totalScore } from '../game/puzzles';
import { type Community, communityEnabled, loadCommunity, standing } from '../game/community';
import { ChoiceLabCard } from './ChoiceLabCard';
import { foldedFilter } from '../game/search';
import type { Option, Round, RoundResult } from '../game/types';
import classes from './GamePanel.module.css';

const toData = (opts: Option[]) => opts.map((o) => ({ value: o.id, label: o.name }));
const nameOf = (opts: Option[], id: string) => opts.find((o) => o.id === id)?.name ?? id;

/** One dot per round, coloured by points. With `onSelect` (a finished game) each dot opens its round. */
export function RoundDots({ results, current, onSelect }: { results: RoundResult[]; current: number; onSelect?: (i: number) => void }) {
  return (
    <Group gap={onSelect ? 2 : 6} aria-label={`Round ${current + 1} of ${ROUNDS_PER_DAY}`}>
      {Array.from({ length: ROUNDS_PER_DAY }, (_, i) => {
        const r = results[i];
        const pts = r ? Number(r.artistCorrect) + Number(r.movementCorrect) : -1;
        const dot = <span className={classes.dot} data-points={pts} data-current={i === current || undefined} />;
        return onSelect ? (
          <UnstyledButton key={i} className={classes.dotButton} onClick={() => onSelect(i)} aria-label={`Show round ${i + 1}`}>
            {dot}
          </UnstyledButton>
        ) : (
          <span key={i}>{dot}</span>
        );
      })}
    </Group>
  );
}

export function GuessForm({ onSubmit }: { onSubmit: (artist: string, movement: string) => void }) {
  const artistData = useMemo(() => toData(artists), []);
  const movementData = useMemo(() => toData(movements), []);
  const [artist, setArtist] = useState<string | null>(null);
  const [movement, setMovement] = useState<string | null>(null);
  // Desktop: the panel is the bottom-right quadrant, so open upward. Phones: the form is at the
  // top of the page with the keyboard below, so open downward and keep the list short.
  const desktop = useMediaQuery('(min-width: 62em)', true);
  const comboboxProps = { position: desktop ? 'top' : 'bottom', middlewares: { flip: true, shift: true } } as const;
  const maxDropdownHeight = desktop ? 280 : 200;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (artist && movement) onSubmit(artist, movement);
      }}
    >
      <Stack gap="sm">
        <Select
          label="Artist"
          placeholder="Start typing a name…"
          data={artistData}
          value={artist}
          onChange={setArtist}
          searchable
          clearable
          limit={8}
          filter={foldedFilter}
          nothingFoundMessage="No artist by that name"
          comboboxProps={comboboxProps}
          maxDropdownHeight={maxDropdownHeight}
        />
        <Select
          label="Movement"
          placeholder="Start typing a movement…"
          data={movementData}
          value={movement}
          onChange={setMovement}
          searchable
          clearable
          limit={8}
          filter={foldedFilter}
          nothingFoundMessage="No movement by that name"
          comboboxProps={comboboxProps}
          maxDropdownHeight={maxDropdownHeight}
        />
        <Button type="submit" disabled={!artist || !movement} fullWidth mt={4}>
          Submit guess
        </Button>
      </Stack>
    </form>
  );
}

function Verdict({ label, correct, answer, guess }: { label: string; correct: boolean; answer: string; guess: string }) {
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <ThemeIcon color={correct ? 'teal' : 'red'} radius="xl" size="md" mt={2}>
        {correct ? <IconCheck size={16} /> : <IconX size={16} />}
      </ThemeIcon>
      <Box>
        <Text fz="xs" tt="uppercase" c="dimmed" fw={600} style={{ letterSpacing: '0.08em' }}>
          {label}
        </Text>
        <Text fw={600}>{answer}</Text>
        {!correct && (
          <Text fz="sm" c="dimmed">
            You guessed {guess}
          </Text>
        )}
      </Box>
    </Group>
  );
}

interface RevealProps {
  round: Round;
  result: RoundResult;
  nextLabel: string;
  onNext: () => void;
  /** Icon for the button; defaults to a forward arrow on the right. */
  backIcon?: boolean;
}

export function RoundReveal({ round, result, nextLabel, onNext, backIcon }: RevealProps) {
  return (
    <Stack gap="md">
      <Verdict label="Artist" correct={result.artistCorrect} answer={round.artist.name} guess={nameOf(artists, result.artistGuess)} />
      <Verdict label="Movement" correct={result.movementCorrect} answer={round.movement.name} guess={nameOf(movements, result.movementGuess)} />
      <Paper className={classes.fact} p="sm">
        <Text fz="sm">{round.fact}</Text>
      </Paper>
      <Text fz="xs" c="dimmed">
        Images:{' '}
        {round.works.map((w, i) => (
          <span key={w.id}>
            {i > 0 && ' · '}
            <Anchor href={w.source} target="_blank" rel="noreferrer" fz="xs">
              {w.title}
            </Anchor>
          </span>
        ))}{' '}
        (Wikimedia Commons)
      </Text>
      <Button
        onClick={onNext}
        variant={backIcon ? 'default' : 'filled'}
        leftSection={backIcon ? <IconArrowLeft size={18} /> : undefined}
        rightSection={backIcon ? undefined : <IconArrowRight size={18} />}
        fullWidth
      >
        {nextLabel}
      </Button>
    </Stack>
  );
}

interface SummaryProps {
  date: string;
  results: RoundResult[];
  rounds: Round[];
  /** The round the player last opened from this screen, if any. */
  shown: number | null;
  /** Show a round's works and its answer again. */
  onReview: (index: number) => void;
}

/** The puzzle's community numbers: undefined while loading, null if unavailable. */
function useCommunity(date: string, results: RoundResult[]): Community | null | undefined {
  const [community, setCommunity] = useState<Community | null | undefined>(communityEnabled ? undefined : null);
  useEffect(() => {
    if (!communityEnabled) return;
    let live = true;
    setCommunity(undefined);
    loadCommunity({ date, results }).then(
      (c) => live && setCommunity(c),
      () => live && setCommunity(null),
    );
    return () => {
      live = false;
    };
    // Results don't change once the game is over; the date is the identity.
  }, [date]);
  return community;
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** "Top 12% of 340 players" in the top half; "Better than 30% …" below it, which reads kinder. */
function Standing({ community, score }: { community: Community; score: number }) {
  const { atLeast, below } = standing(community, score);
  const players = plural(community.players, 'player');
  let text: string;
  if (community.players <= 1) text = 'You’re the first to finish this one';
  else if (atLeast <= 0.5) text = `Top ${Math.max(1, Math.round(atLeast * 100))}% of ${players}`;
  else if (below > 0) text = `Better than ${Math.round(below * 100)}% of ${players}`;
  else text = players;
  return (
    <Text fz="sm" fw={600} c="oxblood.8" mt={8}>
      {text}
    </Text>
  );
}

/** Everyone's final scores, 0 to MAX_SCORE, with the player's own column highlighted. */
function Histogram({ community, score }: { community: Community; score: number }) {
  const peak = Math.max(1, ...community.distribution);
  const columns = { gridTemplateColumns: `repeat(${community.distribution.length}, 1fr)` };
  return (
    <Box>
      <div className={classes.histogram} style={columns} role="img" aria-label={`Scores of all ${plural(community.players, 'player')}`}>
        {community.distribution.map((n, s) => (
          <div key={s} className={classes.histCol} title={`${s}/${MAX_SCORE}: ${plural(n, 'player')}`}>
            <div
              className={classes.histBar}
              data-mine={s === score || undefined}
              style={{ height: `${n ? Math.max(6, (n / peak) * 100) : 0}%` }}
            />
          </div>
        ))}
      </div>
      <div className={classes.histAxis} style={columns} aria-hidden>
        {community.distribution.map((_, s) => (
          <span key={s} data-mine={s === score || undefined}>
            {s}
          </span>
        ))}
      </div>
    </Box>
  );
}

/**
 * One answer's cell: the player's tick or cross, or with `share` set, a pie of how many
 * players got it right (green) and wrong (gray) in the same spot, its percentage beneath.
 * The pie's ring is green or red for the player's own answer, so both views read at once.
 */
function Mark({ correct, share }: { correct: boolean; share?: number }) {
  if (share === undefined)
    return (
      <div className={classes.markCol}>
        <ThemeIcon color={correct ? 'teal' : 'red'} radius="xl" size={24} aria-label={correct ? 'Correct' : 'Wrong'}>
          {correct ? <IconCheck size={15} /> : <IconX size={15} />}
        </ThemeIcon>
      </div>
    );
  const percent = Math.round(share * 100);
  return (
    <div className={classes.markCol} aria-label={`${correct ? 'Correct' : 'Wrong'}. ${percent}% of players got this right`}>
      <span className={classes.pie} data-correct={correct || undefined} style={{ '--share': `${percent}%` } as CSSProperties} />
      <span className={classes.pieLabel}>{percent}%</span>
    </div>
  );
}

export function Summary({ date, results, rounds, shown, onReview }: SummaryProps) {
  const clipboard = useClipboard({ timeout: 2000 });
  const score = totalScore(results);
  const text = shareText(date, results);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator && matchMedia('(pointer: coarse)').matches;
  const isToday = date === todayKey();
  const community = useCommunity(date, results);
  const loading = community === undefined;
  const crowd = community && community.players > 1 ? community : null;
  const [view, setView] = useState<'you' | 'everyone'>('you');
  const everyone = crowd && view === 'everyone' ? crowd : null;

  return (
    <Stack gap="md">
      <Box ta="center">
        <Text fz="xs" tt="uppercase" c="dimmed" fw={600} style={{ letterSpacing: '0.12em' }}>
          Triptych #{puzzleNumber(date)}
        </Text>
        <Title order={2} fz={56} lh={1.1}>
          {score}
          <Text span fz={28} c="dimmed">
            /{MAX_SCORE}
          </Text>
        </Title>
        {community && <Standing community={community} score={score} />}
        {loading && <Skeleton height={14} width={160} mx="auto" mt={10} />}
      </Box>
      {crowd && <Histogram community={crowd} score={score} />}
      {loading && <Skeleton height={78} />}
      <Box>
        {crowd && (
          <SegmentedControl
            fullWidth
            size="xs"
            mb="sm"
            value={view}
            onChange={(v) => setView(v as 'you' | 'everyone')}
            data={[
              { value: 'you', label: 'Your score' },
              { value: 'everyone', label: 'All players' },
            ]}
          />
        )}
        <div className={classes.roundHead} aria-hidden>
          <span />
          <span className={classes.markCol}>Artist</span>
          <span className={classes.markCol}>Movement</span>
          <span className={classes.chevronCol} />
        </div>
        <Stack gap={2}>
          {rounds.map((r, i) => (
            <UnstyledButton
              key={i}
              className={classes.roundRow}
              data-shown={i === shown || undefined}
              onClick={() => onReview(i)}
              aria-label={`Review round ${i + 1}: ${r.artist.name}, ${r.movement.name}`}
            >
              <div className={classes.roundGrid}>
                <div className={classes.roundName}>
                  <Text span c="dimmed" fz="xs">
                    {i + 1}
                  </Text>
                  <Box miw={0}>
                    <Text fz="sm" lh={1.3}>
                      {r.artist.name}
                    </Text>
                    <Text fz="xs" c="dimmed" lh={1.3}>
                      {r.movement.name}
                    </Text>
                  </Box>
                </div>
                <Mark correct={!!results[i]?.artistCorrect} share={everyone ? everyone.correct[i * 2] / everyone.players : undefined} />
                <Mark correct={!!results[i]?.movementCorrect} share={everyone ? everyone.correct[i * 2 + 1] / everyone.players : undefined} />
                <IconChevronRight size={14} className={classes.rowChevron} />
              </div>
            </UnstyledButton>
          ))}
        </Stack>
      </Box>
      <Divider />
      <Group grow>
        <Button
          leftSection={canShare ? <IconShare size={18} /> : <IconCopy size={18} />}
          onClick={() => (canShare ? navigator.share({ text }).catch(() => {}) : clipboard.copy(text))}
        >
          {clipboard.copied ? 'Copied!' : canShare ? 'Share' : 'Copy result'}
        </Button>
        {isToday ? (
          <Button variant="default" component={Link} to="/stats" leftSection={<IconChartBar size={18} />}>
            Stats
          </Button>
        ) : (
          <Button variant="default" component={Link} to="/archive" leftSection={<IconArchive size={18} />}>
            Archive
          </Button>
        )}
      </Group>
      <ChoiceLabCard />
    </Stack>
  );
}
