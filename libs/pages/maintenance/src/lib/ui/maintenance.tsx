import { Flex, Stack, Title } from '@mantine/core';
import { BreadCrumbs } from '@yadoms/shared';
import { useTranslation } from 'react-i18next';
import { AcquisitionsExportSection } from './acquisitions-export-section';
import { BackupsSection } from './backups-section';
import { LogsSection } from './logs-section';
import { UpdatesSection } from './updates-section';

export function Maintenance() {
  const { t } = useTranslation();

  const breadcrumbsItems = [
    { title: 'home', href: '/' },
    { title: 'maintenance', href: '/maintenance' },
  ];

  return (
    <Flex direction="column">
      <BreadCrumbs breadcrumbsItems={breadcrumbsItems} />
      <Title order={3} size="h3" mt="md" mb="md">
        {t('maintenance.description')}
      </Title>
      <Stack gap="md">
        <UpdatesSection />
        <BackupsSection />
        <LogsSection />
        <AcquisitionsExportSection />
      </Stack>
    </Flex>
  );
}

export default Maintenance;
