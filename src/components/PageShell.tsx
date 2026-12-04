import type { ReactNode } from 'react';
import { Anchor, Container, Group, Stack, Text, Title } from '@mantine/core';
import { IconArchive, IconBuildingBank, IconChartBar, IconInfoCircle } from '@tabler/icons-react';
import { Link, NavLink } from 'react-router';
import { usePageTitle } from '../usePageTitle';
import classes from './PageShell.module.css';

const NAV = [
  { to: '/museum', label: 'Museum', icon: IconBuildingBank },
  { to: '/archive', label: 'Archive', icon: IconArchive },
  { to: '/stats', label: 'Stats', icon: IconChartBar },
  { to: '/about', label: 'About', icon: IconInfoCircle },
];

/** Links to the secondary pages; shared by the home page and the shell's header. */
export function SiteNav() {
  return (
    <Group gap={4} justify="center" component="nav" aria-label="Pages">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className={classes.navLink}>
          <Icon size={16} />
          <span>{label}</span>
        </NavLink>
      ))}
    </Group>
  );
}

/** The wordmark back home and the page links. */
export function SiteHeader() {
  return (
    <header className={classes.header}>
      <Anchor component={Link} to="/" underline="never" c="inherit">
        <Title order={3} fz={26}>Triptych</Title>
      </Anchor>
      <SiteNav />
    </header>
  );
}

/** Layout for the text pages (archive, stats, about): a header back home, a title, and a column. */
export function PageShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  usePageTitle(title);
  return (
    <div className={classes.page}>
      <SiteHeader />
      <Container size={600} py={{ base: 28, sm: 48 }}>
        <Stack gap="xl">
          <Stack gap={4}>
            <Title order={1} fz={{ base: 40, sm: 48 }} lh={1.05}>
              {title}
            </Title>
            {subtitle && <Text c="dimmed">{subtitle}</Text>}
          </Stack>
          {children}
        </Stack>
      </Container>
    </div>
  );
}
