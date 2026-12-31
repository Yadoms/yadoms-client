import {
  Accordion,
  Anchor,
  Badge,
  Paper,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { IconScale } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';

interface ThirdPartyComponent {
  name: string;
  license: string;
  scope?: string;
}

const BACKEND_COMPONENTS: ThirdPartyComponent[] = [
  {
    name: 'yadoms-shared',
    license: 'LGPL-3.0',
    scope: 'Yadoms Shared Library',
  },
  { name: 'Boost', license: 'BSL-1.0' },
  { name: 'OpenSSL', license: 'Apache-2.0' },
  { name: 'oatpp / oatpp-websocket / oatpp-openssl', license: 'Apache-2.0' },
  { name: 'Protobuf', license: 'BSD-3-Clause' },
  { name: 'CLI11', license: 'BSD-3-Clause' },
  { name: 'libarchive', license: 'BSD-2-Clause' },
  { name: 'curl', license: 'curl (MIT-like)' },
  { name: 'curlpp', license: 'MIT' },
  { name: 'fmt', license: 'MIT' },
  { name: 'spdlog', license: 'MIT' },
  { name: 'RapidJSON', license: 'MIT' },
  { name: 'zlib', license: 'Zlib' },
  { name: 'SQLite', license: 'Public Domain' },
  { name: 'OpenZWave', license: 'LGPL-3.0', scope: 'ZWave plugin' },
  {
    name: 'hidapi',
    license: 'GPL-3.0 / BSD / HIDAPI',
    scope: 'StreamDeck plugin',
  },
  {
    name: 'OpenCV',
    license: 'Apache-2.0 / BSD-3-Clause',
    scope: 'StreamDeck plugin',
  },
  {
    name: 'libpifacedigital / libmcp23s17',
    license: 'GPL-3.0+',
    scope: 'Piface2 plugin',
  },
  { name: 'Gammu', license: 'GPL-2.0', scope: 'SmsDialer plugin' },
  { name: 'Python 3', license: 'PSF-2.0', scope: 'yPython3 interpreter' },
];

const FRONTEND_COMPONENTS: ThirdPartyComponent[] = [
  { name: 'React & React DOM', license: 'MIT' },
  {
    name: 'Mantine (@mantine/core, dates, form, hooks, modals, notifications)',
    license: 'MIT',
  },
  { name: 'Mantine React Table', license: 'MIT' },
  { name: 'Redux Toolkit & React Redux', license: 'MIT' },
  { name: 'TanStack React Query', license: 'MIT' },
  { name: 'React Router DOM', license: 'MIT' },
  { name: 'Axios', license: 'MIT' },
  {
    name: 'i18next & react-i18next & i18next-browser-languagedetector',
    license: 'MIT',
  },
  { name: 'Leaflet', license: 'BSD-2-Clause' },
  { name: 'Tabler Icons React', license: 'MIT' },
  { name: 'Emotion (@emotion/react)', license: 'MIT' },
  { name: 'Day.js', license: 'MIT' },
  { name: 'classnames', license: 'MIT' },
  { name: 'uuid', license: 'MIT' },
];

function ComponentsTable({
  components,
  componentHeader,
  licenseHeader,
}: {
  components: ThirdPartyComponent[];
  componentHeader: string;
  licenseHeader: string;
}) {
  return (
    <Table striped highlightOnHover>
      <thead>
        <tr>
          <th>{componentHeader}</th>
          <th>{licenseHeader}</th>
        </tr>
      </thead>
      <tbody>
        {components.map((item) => (
          <tr key={item.name}>
            <td>
              <Text size="sm">
                {item.name}
                {item.scope ? (
                  <Text span size="xs" c="dimmed" ml="xs">
                    ({item.scope})
                  </Text>
                ) : null}
              </Text>
            </td>
            <td>
              <Badge variant="light" size="sm">
                {item.license}
              </Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function LicensesSection() {
  const { t } = useTranslation();

  return (
    <Paper shadow="xs" p="md" mt="md">
      <Stack gap="sm">
        <Title order={4} size="h4">
          {t('summary.licenses.title')}
        </Title>

        <Text size="sm">
          {t('summary.licenses.yadomsNotice')}{' '}
          <Anchor
            href="https://github.com/Yadoms/yadoms/blob/master/LICENSE.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('summary.licenses.viewLicense')}
          </Anchor>
          {' · '}
          <Anchor
            href="https://www.gnu.org/licenses/gpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            GNU GPL v3
          </Anchor>
          {' · '}
          <Anchor
            href="https://www.gnu.org/licenses/lgpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            GNU LGPL v3
          </Anchor>
        </Text>

        <Text size="xs" c="dimmed">
          {t('summary.licenses.noWarranty')}
        </Text>

        <Accordion variant="separated" mt="xs">
          <Accordion.Item value="frontend">
            <Accordion.Control icon={<IconScale size={18} stroke={1.5} />}>
              {t('summary.licenses.frontendTitle')}
            </Accordion.Control>
            <Accordion.Panel>
              <ComponentsTable
                components={FRONTEND_COMPONENTS}
                componentHeader={t('summary.licenses.componentColumn')}
                licenseHeader={t('summary.licenses.licenseColumn')}
              />
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="backend">
            <Accordion.Control icon={<IconScale size={18} stroke={1.5} />}>
              {t('summary.licenses.backendTitle')}
            </Accordion.Control>
            <Accordion.Panel>
              <ComponentsTable
                components={BACKEND_COMPONENTS}
                componentHeader={t('summary.licenses.componentColumn')}
                licenseHeader={t('summary.licenses.licenseColumn')}
              />
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Stack>
    </Paper>
  );
}

export default LicensesSection;
