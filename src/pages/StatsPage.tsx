import { useMemo } from 'react';
import { Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { IconFlame, IconPlayerPlay } from '@tabler/icons-react';
import { Link } from 'react-router';
import { PageShell } from '../components/PageShell';
import { MAX_SCORE, todayKey, totalScore } from '../game/puzzles';
import { computeStats, isFinished } from '../game/stats';
import { allProgress } from '../game/storage';
import classes from './StatsPage.module.css';

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <Paper className={classes.stat} p="md" ta="center">
      <Text fz={34} fw={600} lh={1.1}>
        {value}
      </Text>
      <Text fz="xs" tt="uppercase" c="dimmed" fw={600} style={{ letterSpacing: '0.06em' }}>
        {label}
      </Text>
    </Paper>
  );
}

function Accuracy({ label, value }: { label: string; value: number }) {
  return (
    <Stack gap={6}>
      <Group justify="space-between">
        <Text fw={500}>{label}</Text>
        <Text fw={600}>{value}%</Text>
      </Group>
      <div className={classes.track}>
        <div className={classes.fill} style={{ width: `${value}%` }} />
      </div>
    </Stack>
  );
}

export function StatsPage() {
  const games = useMemo(allProgress, []);
  const stats = useMemo(() => computeStats(games), [games]);
  const today = todayKey();
  const todayProgress = games.find((g) => g.date === today);
  const todayScore = todayProgress && isFinished(todayProgress) ? totalScore(todayProgress.results) : null;
  const peak = Math.max(1, ...stats.distribution);

  if (stats.played === 0) {
    return (
      <PageShell title="Stats">
        <Paper className={classes.stat} p="xl" ta="center">
          <Stack align="center" gap="md">
            <Text>Finish your first Triptych and your stats will appear here.</Text>
            <Button component={Link} to="/play" leftSection={<IconPlayerPlay size={18} />}>
              Play today’s puzzle
            </Button>
          </Stack>
        </Paper>
      </PageShell>
    );
  }

  return (
    <PageShell title="Stats">
      <SimpleGrid cols={{ base: 2, xs: 4 }} spacing="sm">
        <Stat value={stats.played} label="Played" />
        <Stat value={stats.average.toFixed(1)} label="Avg score" />
        <Stat value={stats.best} label="Best" />
        <Stat value={stats.perfect} label="Perfect" />
      </SimpleGrid>

      <Paper className={classes.stat} p="md">
        <Group justify="space-around" ta="center">
          <Stack gap={0} align="center">
            <Group gap={6} align="center">
              <IconFlame size={26} color="var(--mantine-color-orange-6)" />
              <Text fz={34} fw={600} lh={1.1}>
                {stats.currentStreak}
              </Text>
            </Group>
            <Text fz="xs" tt="uppercase" c="dimmed" fw={600} style={{ letterSpacing: '0.06em' }}>
              Current streak
            </Text>
          </Stack>
          <Stack gap={0} align="center">
            <Text fz={34} fw={600} lh={1.1}>
              {stats.maxStreak}
            </Text>
            <Text fz="xs" tt="uppercase" c="dimmed" fw={600} style={{ letterSpacing: '0.06em' }}>
              Longest streak
            </Text>
          </Stack>
        </Group>
      </Paper>

      <Stack gap="sm">
        <Title order={2} fz={28}>
          Score distribution
        </Title>
        <Stack gap={4}>
          {stats.distribution
            .map((count, score) => ({ count, score }))
            .reverse()
            .map(({ count, score }) => (
              <Group key={score} gap="sm" wrap="nowrap">
                <Text fz="sm" fw={600} w={22} ta="right">
                  {score}
                </Text>
                <div className={classes.barTrack}>
                  <div
                    className={classes.bar}
                    data-today={score === todayScore || undefined}
                    data-empty={count === 0 || undefined}
                    style={{ width: `${Math.max(count ? 8 : 0, (count / peak) * 100)}%` }}
                  >
                    {count > 0 && <span>{count}</span>}
                  </div>
                </div>
              </Group>
            ))}
        </Stack>
        <Text fz="xs" c="dimmed">
          Out of {MAX_SCORE}.{todayScore !== null && ' Today’s score is highlighted.'}
        </Text>
      </Stack>

      <Stack gap="md">
        <Title order={2} fz={28}>
          Accuracy
        </Title>
        <Accuracy label="Artists" value={stats.artistAccuracy} />
        <Accuracy label="Movements" value={stats.movementAccuracy} />
      </Stack>
    </PageShell>
  );
}
