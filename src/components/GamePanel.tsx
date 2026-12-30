import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from 'react';
import { Anchor, Badge, Box, Button, Collapse, Divider, Group, Paper, SegmentedControl, Select, type SelectProps, Skeleton, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import { useClipboard, useMediaQuery } from '@mantine/hooks';
import {
  IconArchive,
  IconArrowLeft,
  IconArrowRight,
  IconBuildingBank,
  IconBulb,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconMinus,
  IconCopy,
  IconShare,
  IconStarFilled,
  IconX,
} from '@tabler/icons-react';
import { Link } from 'react-router';
import { artists, bonusScore, isPerfect, movementPoints, movements, movementScore, MAX_SCORE, ROUNDS_PER_DAY, shareText, totalScore } from '../game/puzzles';
import { type Community, communityEnabled, loadCommunity, standing } from '../game/community';
import { ChoiceLabCard } from './ChoiceLabCard';
import { foldedFilter } from '../game/search';
import { learnMovements } from '../game/learn';
import type { Option, Round, RoundResult } from '../game/types';
import classes from './GamePanel.module.css';

const toData = (opts: Option[]) => opts.map((o) => ({ value: o.id, label: o.name }));
const nameOf = (opts: Option[], id: string) => opts.find((o) => o.id === id)?.name ?? id;

/**
 * The movement suggestions are the museum's movements, so every option has a page to learn from
 * (and every answer is one of them: data:build checks it). The fuller `movements` list stays for
 * naming guesses made before the suggestions were trimmed.
 */
const museumOptions: Option[] = learnMovements
  .map(({ id, name }) => ({ id, name }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** One dot per round, coloured by points. With `onSelect` (a finished game) each dot opens its round. */
export function RoundDots({ results, current, onSelect }: { results: RoundResult[]; current: number; onSelect?: (i: number) => void }) {
  return (
    <Group gap={onSelect ? 2 : 6} aria-label={`Round ${current + 1} of ${ROUNDS_PER_DAY}`}>
      {Array.from({ length: ROUNDS_PER_DAY }, (_, i) => {
        const r = results[i];
        // The gold star is only for the bonus artist; a round with no artist tops out at a green dot.
        const pts = r ? Number(r.artistCorrect) + movementPoints(r) : -1;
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

/** A searchable select that stays quiet until the player types: no list on focus, only matches. */
function SearchSelect({ nothingFoundMessage, ...props }: SelectProps) {
  const [search, setSearch] = useState('');
  return (
    <Select
      {...props}
      searchable
      clearable
      limit={8}
      searchValue={search}
      onSearchChange={setSearch}
      filter={(input) => (input.search.trim() ? foldedFilter(input) : [])}
      // With no message, an empty list hides the dropdown entirely.
      nothingFoundMessage={search.trim() ? nothingFoundMessage : undefined}
    />
  );
}

interface ExpandableCardProps {
  className: string;
  badge: ReactNode;
  title: string;
  children: ReactNode;
}

/** A card whose header (badge and one line of text) toggles its body. */
function ExpandableCard({ className, badge, title, children }: ExpandableCardProps) {
  const [opened, setOpened] = useState(false);
  return (
    <Paper className={className} p={0}>
      <UnstyledButton className={classes.cardHeader} onClick={() => setOpened((o) => !o)} aria-expanded={opened}>
        <Group gap="xs" wrap="nowrap">
          {badge}
          <Text fz="sm" fw={500} style={{ flex: 1 }}>
            {title}
          </Text>
          <IconChevronDown size={16} className={classes.cardChevron} data-opened={opened || undefined} />
        </Group>
      </UnstyledButton>
      <Collapse expanded={opened}>
        <Box px="sm" pb="sm">
          {children}
        </Box>
      </Collapse>
    </Paper>
  );
}

/** Movement is the main guess; the artist is an optional bonus point (an empty string if skipped). */
export function GuessForm({ onSubmit, onMuseum, hasArtist = true }: { onSubmit: (artist: string, movement: string) => void; onMuseum: () => void; hasArtist?: boolean }) {
  const artistData = useMemo(() => toData(artists), []);
  const movementData = useMemo(() => toData(museumOptions), []);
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
        if (movement) onSubmit(artist ?? '', movement);
      }}
    >
      <Stack gap="sm">
        <SearchSelect
          label="Movement"
          placeholder="Start typing a movement…"
          data={movementData}
          value={movement}
          onChange={setMovement}
          nothingFoundMessage="No movement by that name"
          comboboxProps={comboboxProps}
          maxDropdownHeight={maxDropdownHeight}
        />
        <ExpandableCard
          className={classes.hint}
          title="Want some help?"
          badge={
            <Badge variant="light" color="blue" size="sm" leftSection={<IconBulb size={10} />}>
              Hint
            </Badge>
          }
        >
          <Button onClick={onMuseum} variant="default" fullWidth leftSection={<IconBuildingBank size={18} />}>
            Find it in the museum
          </Button>
        </ExpandableCard>
        {hasArtist && (
        <ExpandableCard
          className={classes.bonus}
          title="Know the exact artist?"
          badge={
            <Badge variant="light" color="yellow" size="sm" leftSection={<IconStarFilled size={10} />}>
              Bonus
            </Badge>
          }
        >
          <SearchSelect
            aria-label="Artist"
            placeholder="Start typing a name…"
            data={artistData}
            value={artist}
            onChange={setArtist}
            nothingFoundMessage="No artist by that name"
            comboboxProps={comboboxProps}
            maxDropdownHeight={maxDropdownHeight}
          />
        </ExpandableCard>
        )}
        <Button type="submit" disabled={!movement} fullWidth mt={4}>
          Submit guess
        </Button>
      </Stack>
    </form>
  );
}

interface VerdictProps {
  label: string;
  correct: boolean;
  answer: string;
  /** The guess's display name; empty if the player skipped it. */
  guess: string;
  /** A bonus answer: missing it is shown in gray rather than red. */
  bonus?: boolean;
  /** A near miss, worth half a point. */
  close?: boolean;
}

interface AnswerIconProps {
  correct: boolean;
  /** A near miss, worth half a point. */
  close?: boolean;
  /** A missed bonus is gray rather than red. */
  bonus?: boolean;
  size: number;
  label?: string;
}

/**
 * A tick, ½ or cross in a circle. All one SVG, because the browser rounds a separate icon to
 * whole pixels, which leaves it off centre wherever the circle sits at a fraction of one.
 */
function AnswerIcon({ correct, close, bonus, size, label }: AnswerIconProps) {
  const color = correct ? 'teal-filled' : close ? 'orange-5' : bonus ? 'gray-light' : 'red-filled';
  const icon = { x: 4.5, y: 4.5, size: 15 };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={classes.answerIcon}
      color={!correct && !close && bonus ? 'var(--mantine-color-gray-light-color)' : 'white'}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <circle cx={12} cy={12} r={12} fill={`var(--mantine-color-${color})`} />
      {correct ? (
        <IconCheck {...icon} />
      ) : close ? (
        <svg x={4.5} y={4.5} width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5.5 6.5 3.5V11M18 4 6 20M15.5 15a2.25 2.25 0 0 1 4.5 0c0 1.75-4.5 3-4.5 5.5H20" />
        </svg>
      ) : (
        <IconX {...icon} />
      )}
    </svg>
  );
}

function Verdict({ label, correct, answer, guess, bonus, close }: VerdictProps) {
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <Box className={classes.verdictIcon}>
        <AnswerIcon correct={correct} close={close} bonus={bonus} size={28} />
      </Box>
      <Box>
        <Text fz="xs" tt="uppercase" c="dimmed" fw={600} style={{ letterSpacing: '0.08em' }}>
          {label}
        </Text>
        <Text fw={600}>{answer}</Text>
        {!correct && (
          <Text fz="sm" c="dimmed">
            {guess ? `You guessed ${guess}` : 'No guess this time'}
          </Text>
        )}
        {/* A guess the round also accepts (Art Nouveau for Klimt's Vienna Secession round). */}
        {correct && guess && guess !== answer && (
          <Text fz="sm" c="dimmed">
            You guessed {guess}, which also counts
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
  /** Opens the movement's explainer: "How can you tell?" after a miss, "Learn more" after a hit. */
  onExplain?: () => void;
}

export function RoundReveal({ round, result, nextLabel, onNext, backIcon, onExplain }: RevealProps) {
  return (
    <Stack gap="md">
      <Verdict
        label={result.movementClose ? 'Movement · close!' : 'Movement'}
        correct={result.movementCorrect}
        close={result.movementClose}
        answer={round.movement.name}
        guess={nameOf(movements, result.movementGuess)}
      />
      {onExplain && (
        <Button
          variant="light"
          leftSection={result.movementCorrect ? <IconBuildingBank size={18} /> : <IconBulb size={18} />}
          onClick={onExplain}
          className={classes.explain}
        >
          {result.movementCorrect ? 'Learn more' : 'How can you tell?'}
        </Button>
      )}
      {round.artist && (
      <Verdict
        label={result.artistCorrect ? 'Artist · bonus star!' : 'Artist · bonus'}
        correct={result.artistCorrect}
        answer={round.artist.name}
        guess={result.artistGuess ? nameOf(artists, result.artistGuess) : ''}
        bonus
      />
      )}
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
    <Text fz="sm" fw={600} c="oxblood.8" mt={8} lh="22px">
      {text}
    </Text>
  );
}

/** The histogram always shows at least 0 to this score, so a quiet day doesn't look lopsided. */
const HIST_MIN_TOP = 5;

/**
 * Everyone's final scores, with the player's own column highlighted. The axis runs from 0 to
 * the best score anyone has got (at least HIST_MIN_TOP), not all the way to MAX_SCORE. One
 * column per whole score, with the half above it counted in (3 and 3.5 together).
 */
function Histogram({ community, score }: { community: Community; score: number }) {
  const mine = Math.floor(score);
  const whole = Array.from({ length: MAX_SCORE + 1 }, (_, s) => community.distribution[s * 2] + (community.distribution[s * 2 + 1] ?? 0));
  const best = whole.reduce((top, n, s) => (n > 0 ? s : top), 0);
  const distribution = whole.slice(0, Math.max(HIST_MIN_TOP, best, mine) + 1);
  const peak = Math.max(1, ...distribution);
  const columns = { gridTemplateColumns: `repeat(${distribution.length}, 1fr)` };
  return (
    <Box>
      <div className={classes.histogram} style={columns} role="img" aria-label={`Scores of all ${plural(community.players, 'player')}`}>
        {distribution.map((n, s) => (
          <div key={s} className={classes.histCol} title={plural(n, 'player')}>
            <div
              className={classes.histBar}
              data-mine={s === mine || undefined}
              style={{ height: `${n ? Math.max(6, (n / peak) * 100) : 0}%` }}
            />
          </div>
        ))}
      </div>
      <div className={classes.histAxis} style={columns} aria-hidden>
        {distribution.map((_, s) => (
          <span key={s} data-mine={s === mine || undefined}>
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
 * The pie's ring is green, orange or red for the player's own answer, so both views read at once.
 */
function Mark({ correct, close, share, bonus }: { correct: boolean; close?: boolean; share?: number; bonus?: boolean }) {
  const verdict = correct ? 'Correct' : close ? 'Close' : 'Wrong';
  if (share === undefined)
    return (
      <div className={classes.markCol}>
        <AnswerIcon correct={correct} close={close} bonus={bonus} size={24} label={verdict} />
      </div>
    );
  const percent = Math.round(share * 100);
  return (
    <div className={classes.markCol} aria-label={`${verdict}. ${percent}% of players got this right`}>
      <span className={classes.pie} data-correct={correct || undefined} data-close={close || undefined} data-bonus={bonus || undefined} style={{ '--share': `${percent}%` } as CSSProperties} />
      <span className={classes.pieLabel}>{percent}%</span>
    </div>
  );
}

/**
 * A title for the game, by total points (movements plus bonus artists, 0 to MAX_SCORE).
 * The middle bands are wide so most games earn a warm title; the top needs a perfect game.
 */
const RANKS: { min: number; title: string }[] = [
  { min: 7, title: 'Art Connoisseur' },
  { min: 3, title: 'Gallery Regular' },
  { min: 1, title: 'Museum Wanderer' },
  { min: 0, title: 'Budding Enthusiast' },
];

function Rank({ score, perfect }: { score: number; perfect: boolean }) {
  const rank = perfect ? { title: 'Art Historian' } : RANKS.find((r) => score >= r.min)!;
  return (
    <Text fw={700} fz="lg" ff="heading" mt={10}>
      {rank.title}
    </Text>
  );
}

export function Summary({ date, results, rounds, shown, onReview }: SummaryProps) {
  const clipboard = useClipboard({ timeout: 2000 });
  const score = totalScore(results);
  const text = shareText(date, results);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator && matchMedia('(pointer: coarse)').matches;
  const community = useCommunity(date, results);
  const loading = community === undefined;
  const crowd = community && community.players > 1 ? community : null;
  const [view, setView] = useState<'you' | 'everyone'>('you');
  const everyone = crowd && view === 'everyone' ? crowd : null;

  return (
    <Stack gap="md">
      <Box ta="center">
        <Title order={2} fz={56} lh={0.9} mt={-14}>
          {movementScore(results)}
          <Text span fz={28} c="dimmed">
            /{ROUNDS_PER_DAY}
          </Text>
          {bonusScore(results) > 0 && (
            <Text span fz={30} c="yellow.6" ml={10} aria-label={`plus ${plural(bonusScore(results), 'bonus star')}`}>
              {'★'.repeat(bonusScore(results))}
            </Text>
          )}
        </Title>
        <Rank score={score} perfect={isPerfect(results)} />
        {community && <Standing community={community} score={score} />}
        {/* Placeholders sized to match what replaces them: one 22px line, then the 77px histogram. */}
        {loading && <Skeleton height={14} width={160} mx="auto" mt={12} mb={4} />}
      </Box>
      {crowd && <Histogram community={crowd} score={score} />}
      {loading && <Skeleton height={77} />}
      <Box>
        {/* Shown disabled while loading so the rows below don't jump when the numbers arrive. */}
        {(crowd || loading) && (
          <SegmentedControl
            disabled={loading}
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
          <span className={classes.markCol}>Movement</span>
          <span className={classes.markCol}>Artist</span>
          <span className={classes.chevronCol} />
        </div>
        <Stack gap={2}>
          {rounds.map((r, i) => (
            <UnstyledButton
              key={i}
              className={classes.roundRow}
              data-shown={i === shown || undefined}
              onClick={() => onReview(i)}
              aria-label={`Review round ${i + 1}: ${r.movement.name}${r.artist ? `, ${r.artist.name}` : ''}`}
            >
              <div className={classes.roundGrid}>
                <div className={classes.roundName}>
                  <Text span c="dimmed" fz="xs">
                    {i + 1}
                  </Text>
                  <Box miw={0}>
                    <Text fz="sm" lh={1.3}>
                      {r.movement.name}
                    </Text>
                    <Text fz="xs" c="dimmed" lh={1.3}>
                      {r.artist?.name ?? 'Artist unknown'}
                    </Text>
                  </Box>
                </div>
                {/* Community counts stay stored as [artist, movement] per round. */}
                <Mark correct={!!results[i]?.movementCorrect} close={results[i]?.movementClose} share={everyone ? everyone.correct[i * 2 + 1] / everyone.players : undefined} />
                {r.artist ? (
                  <Mark bonus correct={!!results[i]?.artistCorrect} share={everyone ? everyone.correct[i * 2] / everyone.players : undefined} />
                ) : (
                  <div className={classes.markCol} aria-label="No artist to guess">
                    <IconMinus size={15} color="var(--mantine-color-dimmed)" aria-hidden />
                  </div>
                )}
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
        <Button variant="default" component={Link} to="/archive" leftSection={<IconArchive size={18} />}>
          Archive
        </Button>
      </Group>
      <ChoiceLabCard />
    </Stack>
  );
}
