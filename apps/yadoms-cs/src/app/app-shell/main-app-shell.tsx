import {
  ActionIcon,
  Alert,
  Center,
  Flex,
  Loader,
  Overlay,
  Paper,
  Progress,
  rem,
  Stack,
  Text,
  Title,
  Tooltip,
  UnstyledButton,
  useMantineColorScheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconAdjustments,
  IconDevices2,
  IconHome2,
  IconHomeCog,
  IconListCheck,
  IconLogout,
  IconMailForward,
  IconMoonStars,
  IconPlugConnectedX,
  IconRobot,
  IconSun,
} from '@tabler/icons-react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Logo,
  YadomsConnection,
  YadomsConnectionContext,
} from '@yadoms/shared';
import { Summary } from '@yadoms/pages/summary';
import { Home } from '@yadoms/pages/home';
import { Plugins } from '@yadoms/pages/plugins';
import { Devices } from '@yadoms/pages/devices';
import { Maintenance } from '@yadoms/pages/maintenance';
import { useDisclosure } from '@mantine/hooks';
import classes from './MainAppShell.module.css';

interface NavbarLinkProps {
  icon: React.FC<any>;
  label: string;
  active?: boolean;

  route: string;

  onClick?(): void;
}

function NavbarLink({
  icon: Icon,
  label,
  active,
  onClick,
  route,
}: NavbarLinkProps) {
  const { t } = useTranslation();
  return (
    <Tooltip
      label={t(`side-bar.${label}`)}
      position="right"
      transitionProps={{ duration: 0 }}
    >
      <UnstyledButton
        component={Link}
        to={route}
        onClick={onClick}
        className={classes.link}
        data-active={active || undefined}
      >
        <Icon style={{ width: rem(20), height: rem(20) }} stroke={1.5} />
      </UnstyledButton>
    </Tooltip>
  );
}

const linksData = [
  { icon: IconHome2, label: 'home', route: '/' },
  { icon: IconListCheck, label: 'summary', route: '/summary' },
  { icon: IconPlugConnectedX, label: 'plugins', route: '/plugins' },
  { icon: IconDevices2, label: 'devices', route: '/devices' },
  { icon: IconRobot, label: 'automation-center', route: '/' },
  { icon: IconMailForward, label: 'recipients', route: '/' },
  { icon: IconAdjustments, label: 'install-and-update', route: '/' },
  { icon: IconHomeCog, label: 'maintenance', route: '/maintenance' },
];

function MainAppShell() {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const dark = colorScheme === 'dark';
  const { t } = useTranslation();
  const { connected, blockingTask, blockingTaskError, clearBlockingTaskError } =
    useContext(YadomsConnectionContext) as YadomsConnection;

  useEffect(() => {
    if (!blockingTaskError) return;
    notifications.show({
      color: 'red',
      message: blockingTaskError.message || t('blockingOperation.failed'),
    });
    clearBlockingTaskError();
  }, [blockingTaskError, clearBlockingTaskError, t]);

  const location = useLocation();
  const { pathname } = location;
  const activeIndex = linksData.findIndex((link) => link.route === pathname);

  const [active, setActive] = useState(activeIndex);

  // Several links share the same route, keep the clicked one if it matches
  useEffect(() => {
    setActive((current) =>
      linksData[current]?.route === pathname ? current : activeIndex
    );
  }, [pathname, activeIndex]);

  const links = linksData.map((link, index) => (
    <NavbarLink
      {...link}
      key={link.label}
      active={index === active}
      onClick={() => setActive(index)}
    />
  ));

  const blockingProgression =
    blockingTask?.phase === 'restarting'
      ? 100
      : blockingTask?.task.progression ?? 0;

  const blockingTitle = blockingTask
    ? blockingTask.phase === 'restarting'
      ? t('blockingOperation.restarting')
      : blockingTask.taskType === 'restoreBackup'
      ? t('blockingOperation.restoreTitle')
      : t('blockingOperation.updateTitle')
    : '';

  const blockingMessage = blockingTask
    ? blockingTask.phase === 'restarting'
      ? t('blockingOperation.restartingMessage')
      : blockingTask.task.message ||
        (blockingTask.taskType === 'restoreBackup'
          ? t('maintenance.backups.restoreInProgress')
          : t('blockingOperation.updateTitle'))
    : '';

  return (
    <Flex direction={'row'}>
      {blockingTask ? (
        <Overlay
          fixed
          center
          color="#000"
          backgroundOpacity={0.75}
          zIndex={10000}
        >
          <Paper shadow="lg" p="xl" radius="md" w={440} maw="90vw">
            <Stack gap="md" align="center">
              <Loader size="md" />
              <Title order={4} ta="center">
                {blockingTitle}
              </Title>
              <Progress
                value={
                  blockingProgression > 0
                    ? Math.min(blockingProgression, 100)
                    : 100
                }
                size="lg"
                w="100%"
                animated
                aria-label={blockingTitle}
              />
              <Text size="sm" c="dimmed" ta="center">
                {blockingMessage}
                {blockingTask.phase === 'running' &&
                blockingProgression > 0 &&
                blockingProgression < 100
                  ? ` (${Math.round(blockingProgression)}%)`
                  : ''}
              </Text>
            </Stack>
          </Paper>
        </Overlay>
      ) : (
        connected === false && (
          <Overlay fixed center color="#000" backgroundOpacity={0.6}>
            <Alert color="red" variant="filled">
              {t('connection.lost')}
            </Alert>
          </Overlay>
        )
      )}
      <nav className={classes.navbar}>
        <Center>
          <Logo />
        </Center>

        <div className={classes.navbarMain}>
          <Stack justify="center" gap={0}>
            {links}
          </Stack>
        </div>

        <Stack justify="center" gap={0}>
          <NavbarLink icon={IconLogout} label="Logout" route={'/'} />
        </Stack>
      </nav>
      <Flex direction={'column'} style={{ width: '100%' }}>
        <header className={classes.header}>
          <div className={classes.inner}>
            <ActionIcon
              variant="default"
              color={dark ? 'yellow' : 'blue'}
              onClick={() => toggleColorScheme()}
              size={30}
            >
              {colorScheme === 'dark' ? (
                <IconSun size={16} />
              ) : (
                <IconMoonStars size={16} />
              )}
            </ActionIcon>
          </div>
        </header>

        <div style={{ padding: '10px' }}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/summary" element={<Summary />} />
            <Route path="/plugins" element={<Plugins />} />
            <Route path="/devices" element={<Devices />} />
            <Route path="/maintenance" element={<Maintenance />} />
          </Routes>
        </div>
      </Flex>
    </Flex>
  );
}

export default MainAppShell;
