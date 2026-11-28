import { useMemo, useState } from 'react';
import { Anchor, Box, Button, Divider, Group, Paper, Select, Stack, Text, ThemeIcon, Title, UnstyledButton } from '@mantine/core';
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
  /** The round whose works are on the board. */
  shown: number;
  /** Show a round's works and its answer again. */
  onReview: (index: number) => void;
}

export function Summary({ date, results, rounds, shown, onReview }: SummaryProps) {
  const clipboard = useClipboard({ timeout: 2000 });
  const score = totalScore(results);
  const text = shareText(date, results);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator && matchMedia('(pointer: coarse)').matches;
  const isToday = date === todayKey();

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
      </Box>
      <Stack gap={2}>
        {rounds.map((r, i) => (
          <UnstyledButton
            key={i}
            className={classes.roundRow}
            data-shown={i === shown || undefined}
            onClick={() => onReview(i)}
            aria-label={`Review round ${i + 1}: ${r.artist.name}, ${r.movement.name}`}
          >
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Text fz="sm" lineClamp={1}>
                <Text span c="dimmed" fz="xs" mr={6}>{i + 1}</Text>
                {r.artist.name} <Text span c="dimmed">· {r.movement.name}</Text>
              </Text>
              <Group gap={6} wrap="nowrap">
                <Text fz="sm" style={{ whiteSpace: 'nowrap' }}>
                  {results[i]?.artistCorrect ? '🟩' : '🟥'}
                  {results[i]?.movementCorrect ? '🟩' : '🟥'}
                </Text>
                <IconChevronRight size={14} className={classes.rowChevron} />
              </Group>
            </Group>
          </UnstyledButton>
        ))}
        <Text fz="xs" c="dimmed" ta="center" mt={4}>
          Tap a round to see its paintings and answer again.
        </Text>
      </Stack>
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
      <Text fz="xs" c="dimmed" ta="center">
        {isToday ? 'A new Triptych arrives at midnight. ' : ''}
        Missed a day? Catch up in the{' '}
        <Anchor component={Link} to="/archive" fz="xs">
          archive
        </Anchor>
        .
      </Text>
      <ChoiceLabCard />
    </Stack>
  );
}
