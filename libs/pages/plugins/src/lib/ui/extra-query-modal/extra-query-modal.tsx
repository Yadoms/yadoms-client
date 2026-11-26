import { Button, Flex, Group, Modal, Text } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getFromInitialValuesTest,
  PluginConfigurationSchema,
  PluginExtraQuery,
  withDefaultValues,
} from '@yadoms/domain/plugins';
import renderPluginField from '../render-plugin-field/render-plugin-field';
import { validateForm } from '../plugin-configuration-modal/plugins-configuration-forms';

export interface ExtraQueryModalProps {
  query: string;
  extraQuery: PluginExtraQuery;
  onClose: () => void;
  onSend: (data: Record<string, unknown>) => Promise<void>;
}

export function ExtraQueryModal({
  query,
  extraQuery,
  onClose,
  onSend,
}: ExtraQueryModalProps) {
  const { t } = useTranslation();
  const [sending, setSending] = useState(false);

  const commandData = withDefaultValues(
    extraQuery.commandData ?? ({} as PluginConfigurationSchema)
  );
  const form = useForm({
    initialValues: {
      type: query,
      displayName: extraQuery.name ?? query,
      configuration: commandData as Record<string, unknown>,
    },
    validate: (values) => validateForm(values),
  });

  const send = form.onSubmit(async (values) => {
    setSending(true);
    try {
      await onSend(values.configuration);
      onClose();
    } catch {
      // Error already notified
    } finally {
      setSending(false);
    }
  });

  return (
    <Modal
      opened
      onClose={onClose}
      size="lg"
      title={
        <Text fw={600} size="lg">
          {extraQuery.name ?? query}
        </Text>
      }
    >
      {extraQuery.description && (
        <Text size="sm" c="dimmed" mb="md">
          {extraQuery.description}
        </Text>
      )}
      <form onSubmit={send}>
        <Flex direction="column" gap={10}>
          {getFromInitialValuesTest(commandData).map(({ key, path, field }) =>
            renderPluginField({
              field,
              path,
              pluginKey: key,
              form,
            })
          )}
        </Flex>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={sending}>
            {t('plugins.modal.instance.extraQuerySend')}
          </Button>
        </Group>
      </form>
    </Modal>
  );
}

export default ExtraQueryModal;
