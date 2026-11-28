import { useMemo } from 'react';
import { Badge, Group, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { Link } from 'react-router';
import { PageShell } from '../components/PageShell';
import { availableDays, MAX_SCORE, puzzleNumber, todayKey, totalScore } from '../game/puzzles';
import { allProgress } from '../game/storage';
import type { GameProgress } from '../game/types';
import classes from './ArchivePage.module.css';

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });

function Status({ progress, rounds }: { progress?: GameProgress; rounds: number }) {
  const n = progress?.results.length ?? 0;
  if (n >= rounds) {
    const score = totalScore(progress!.results);
    return (
      <Badge variant="light" color={score === MAX_SCORE ? 'teal' : 'oxblood'} size="lg" radius="sm">
        {score}/{MAX_SCORE}
      </Badge>
    );
  }
  if (n > 0) {
    return (
      <Badge variant="outline" color="gray" size="lg" radius="sm">
        Round {n + 1} of {rounds}
      </Badge>
    );
  }
  return (
    <Text fz="sm" c="oxblood.8" fw={600}>
      Play
    </Text>
  );
}

export function ArchivePage() {
  const today = todayKey();
  const days = availableDays(today);
  const progress = useMemo(() => new Map(allProgress().map((p) => [p.date, p])), []);
  const played = days.filter((d) => (progress.get(d.date)?.results.length ?? 0) >= d.rounds.length).length;

  return (
    <PageShell
      title="Archive"
      subtitle={`Every Triptych so far. You’ve finished ${played} of ${days.length}.`}
    >
      <Stack gap={0} className={classes.list}>
        {days.map((d) => (
          <UnstyledButton
            key={d.date}
            component={Link}
            to={d.date === today ? '/play' : `/play/${d.date}`}
            className={classes.row}
          >
            <Group justify="space-between" wrap="nowrap" gap="sm">
              <Group gap="md" wrap="nowrap" className={classes.info}>
                <Text fz={20} fw={600} w={48} c="dimmed" lh={1} className={classes.number}>
                  #{puzzleNumber(d.date)}
                </Text>
                <Stack gap={0} miw={0}>
                  <Text fw={600}>{d.date === today ? 'Today' : formatDate(d.date)}</Text>
                  {d.date === today && (
                    <Text fz="sm" c="dimmed">
                      {formatDate(d.date)}
                    </Text>
                  )}
                </Stack>
              </Group>
              <Group gap={6} wrap="nowrap" className={classes.status}>
                <Status progress={progress.get(d.date)} rounds={d.rounds.length} />
                <IconChevronRight size={18} color="var(--mantine-color-gray-5)" />
              </Group>
            </Group>
          </UnstyledButton>
        ))}
      </Stack>
      <Text fz="sm" c="dimmed" ta="center">
        A new puzzle joins the archive every day at midnight.
      </Text>
    </PageShell>
  );
}
