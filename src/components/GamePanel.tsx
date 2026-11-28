import { useMemo, useState } from 'react';
import { Anchor, Box, Button, Divider, Group, Paper, Select, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { useClipboard } from '@mantine/hooks';
import { IconArrowRight, IconCheck, IconCopy, IconHome, IconShare, IconX } from '@tabler/icons-react';
import { Link } from 'react-router';
import { artists, MAX_SCORE, movements, puzzleNumber, ROUNDS_PER_DAY, shareText, totalScore } from '../game/puzzles';
import { foldedFilter } from '../game/search';
import type { Option, Round, RoundResult } from '../game/types';
import classes from './GamePanel.module.css';

const toData = (opts: Option[]) => opts.map((o) => ({ value: o.id, label: o.name }));
const nameOf = (opts: Option[], id: string) => opts.find((o) => o.id === id)?.name ?? id;

export function RoundDots({ results, current }: { results: RoundResult[]; current: number }) {
  return (
    <Group gap={6} aria-label={`Round ${current + 1} of ${ROUNDS_PER_DAY}`}>
      {Array.from({ length: ROUNDS_PER_DAY }, (_, i) => {
        const r = results[i];
        const pts = r ? Number(r.artistCorrect) + Number(r.movementCorrect) : -1;
        return <span key={i} className={classes.dot} data-points={pts} data-current={i === current || undefined} />;
      })}
    </Group>
  );
}

export function GuessForm({ onSubmit }: { onSubmit: (artist: string, movement: string) => void }) {
  const artistData = useMemo(() => toData(artists), []);
  const movementData = useMemo(() => toData(movements), []);
  const [artist, setArtist] = useState<string | null>(null);
  const [movement, setMovement] = useState<string | null>(null);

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
          comboboxProps={{ position: 'top', middlewares: { flip: true, shift: true } }}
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
          comboboxProps={{ position: 'top', middlewares: { flip: true, shift: true } }}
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

export function RoundReveal({ round, result, isLast, onNext }: { round: Round; result: RoundResult; isLast: boolean; onNext: () => void }) {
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
      <Button onClick={onNext} rightSection={<IconArrowRight size={18} />} fullWidth>
        {isLast ? 'See your score' : 'Next round'}
      </Button>
    </Stack>
  );
}

export function Summary({ date, results, rounds }: { date: string; results: RoundResult[]; rounds: Round[] }) {
  const clipboard = useClipboard({ timeout: 2000 });
  const score = totalScore(results);
  const text = shareText(date, results);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator && matchMedia('(pointer: coarse)').matches;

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
      <Stack gap={6}>
        {rounds.map((r, i) => (
          <Group key={i} justify="space-between" wrap="nowrap" gap="xs">
            <Text fz="sm" lineClamp={1}>
              {r.artist.name} <Text span c="dimmed">· {r.movement.name}</Text>
            </Text>
            <Text fz="sm" style={{ whiteSpace: 'nowrap' }}>
              {results[i]?.artistCorrect ? '🟩' : '🟥'}
              {results[i]?.movementCorrect ? '🟩' : '🟥'}
            </Text>
          </Group>
        ))}
      </Stack>
      <Divider />
      <Group grow>
        <Button
          leftSection={canShare ? <IconShare size={18} /> : <IconCopy size={18} />}
          onClick={() => (canShare ? navigator.share({ text }).catch(() => {}) : clipboard.copy(text))}
        >
          {clipboard.copied ? 'Copied!' : canShare ? 'Share' : 'Copy result'}
        </Button>
        <Button variant="default" component={Link} to="/" leftSection={<IconHome size={18} />}>
          Home
        </Button>
      </Group>
      <Text fz="xs" c="dimmed" ta="center">
        A new Triptych arrives at midnight.
      </Text>
    </Stack>
  );
}
