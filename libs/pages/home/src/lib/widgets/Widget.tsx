import React, { Component } from 'react';
import { IconSettings, IconPlus, IconTrash } from '@tabler/icons-react';
import classes from '../home.module.css';
import classNames from 'classnames';
import {
  Modal,
  Select,
  Button,
  ActionIcon,
  Checkbox,
  Group,
  Input,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  AccessMode,
  devicesApi,
  formatKeywordLabel,
  keywordsApi,
} from '@yadoms/domain/keywords';
import {
  Acquisition,
  AcquisitionListener,
  YadomsConnectionContext,
} from '@yadoms/shared';
import { WidgetDetails, widgetsApi } from '@yadoms/domain/widgets';
import { getI18n } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { DeviceStatusIcons } from './DeviceStatusIcons';

const SIGNAL_POWER_CAPACITY = 'signalPower';
const BATTERY_LEVEL_CAPACITY = 'batteryLevel';

export interface WidgetCreation {
  configuration: object;
  onCreate: (title: string, configuration: object) => Promise<void>;
  onCancel: () => void;
}

export interface WidgetProps {
  // Undefined while the widget is being created
  id?: number;
  creation?: WidgetCreation;
  title?: string;
  defaultTitle?: string;
  hideTitle?: boolean;
  keywordId?: number;
  keywordIds?: number[];
  keywordCapacities?: string[];
  keywordUnits?: string[];
  keywordAccessMode?: AccessMode;
  hasKeywords?: boolean;
  showDeviceStatus?: boolean;
  onSettingsChanged?: (
    keywordIds: number[],
    title: string,
    hideTitle: boolean
  ) => Promise<void> | void;
  onSettingsClick?: () => void;
  renderSettings?: (
    selectedKeywordCapacities: (string | undefined)[]
  ) => React.ReactNode;
  children?: React.ReactNode;
  size?: 'small' | 'wide';
  editMode?: boolean;
  onDelete?: () => void;
}

export function loadWidget<T>({
  id,
  creation,
}: WidgetProps): Promise<WidgetDetails<T>> {
  if (creation)
    return Promise.resolve({
      title: '',
      configuration: creation.configuration as T,
    });
  if (id === undefined) return Promise.reject(new Error('Widget has no id'));
  return widgetsApi.getWidget<T>(id);
}

export function saveWidget<T>(
  { id, creation }: WidgetProps,
  details: WidgetDetails<T>
): Promise<void> {
  if (creation)
    return creation.onCreate(details.title, details.configuration as object);
  if (id === undefined) return Promise.reject(new Error('Widget has no id'));
  return widgetsApi.updateWidget(id, details);
}

type SettingsButtonProps = {
  onClick?: () => void;
  title?: string; //TODO utile ? A traduire si oui.
  size?: number;
  className?: string;
};

/**
 * Reusable Settings Button component using Tabler icon
 */
export function SettingsButton({
  onClick,
  title = 'Paramètres',
  size = 20,
  className = '',
}: SettingsButtonProps) {
  return (
    <button
      aria-label={title}
      title={title}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        padding: 0,
        background: 'transparent',
        border: 'none',
      }}
    >
      <IconSettings size={size} stroke={2} />
    </button>
  );
}

interface WidgetState {
  settingsModalOpen: boolean;
  title: string;
  hideTitle: boolean;
  selectedKeywords: (number | null)[];
  keywordsOptions: { value: string; label: string; capacityName: string }[];
  saving: boolean;
  saveError: string | null;
  signalPower?: number | null;
  batteryLevel?: number | null;
}

class DeviceStatusAcquisitionListener implements AcquisitionListener {
  constructor(onNewAcquisition: (newAcquisition: Acquisition) => void) {
    this.uuid = uuidv4();
    this.onNewAcquisition = onNewAcquisition;
  }
  uuid: string;
  onReceived(newAcquisition: Acquisition): void {
    this.onNewAcquisition(newAcquisition);
  }
  private onNewAcquisition: (newAcquisition: Acquisition) => void;
}

function parsePercent(value: unknown): number | null {
  const percent = parseFloat(String(value));
  return Number.isNaN(percent) ? null : percent;
}

export class Widget extends Component<WidgetProps, WidgetState> {
  static contextType = YadomsConnectionContext;
  context!: React.ContextType<typeof YadomsConnectionContext>;

  private deviceStatusListener: DeviceStatusAcquisitionListener;
  private deviceStatusCapacities = new Map<number, string>();
  private deviceStatusRequest = 0;

  constructor(props: WidgetProps) {
    super(props);

    this.state = {
      settingsModalOpen: false,
      title: '',
      hideTitle: false,
      selectedKeywords: [null],
      keywordsOptions: [],
      saving: false,
      saveError: null,
    };

    this.deviceStatusListener = new DeviceStatusAcquisitionListener(
      this.onDeviceStatusAcquisition.bind(this)
    );

    this.handleSettingsClick = this.handleSettingsClick.bind(this);
    this.closeModal = this.closeModal.bind(this);
    this.handleKeywordChange = this.handleKeywordChange.bind(this);
    this.addKeyword = this.addKeyword.bind(this);
    this.removeKeyword = this.removeKeyword.bind(this);
    this.saveSettings = this.saveSettings.bind(this);
  }

  componentDidMount() {
    void this.loadDeviceStatus();
    if (this.props.creation) void this.handleSettingsClick();
  }

  componentDidUpdate(prevProps: WidgetProps) {
    if (
      prevProps.keywordId !== this.props.keywordId ||
      prevProps.keywordIds?.[0] !== this.props.keywordIds?.[0] ||
      prevProps.showDeviceStatus !== this.props.showDeviceStatus
    ) {
      void this.loadDeviceStatus();
    }
  }

  componentWillUnmount() {
    this.deviceStatusRequest++;
    this.context?.subscribeToKeywordAcquisitions([], this.deviceStatusListener);
  }

  private get hasKeywords() {
    return this.props.hasKeywords ?? true;
  }

  private get showDeviceStatus() {
    return this.props.showDeviceStatus ?? true;
  }

  private get statusKeywordId() {
    return this.props.keywordId ?? this.props.keywordIds?.[0];
  }

  private applyDeviceStatus(capacity: string, value: unknown) {
    const percent = parsePercent(value);
    if (capacity === SIGNAL_POWER_CAPACITY) {
      this.setState({ signalPower: percent });
    } else if (capacity === BATTERY_LEVEL_CAPACITY) {
      this.setState({ batteryLevel: percent });
    }
  }

  private async loadDeviceStatus() {
    const request = ++this.deviceStatusRequest;
    this.deviceStatusCapacities = new Map();
    this.setState({ signalPower: undefined, batteryLevel: undefined });

    const keywordId = this.statusKeywordId;
    if (!this.showDeviceStatus || keywordId === undefined) {
      this.context?.subscribeToKeywordAcquisitions(
        [],
        this.deviceStatusListener
      );
      return;
    }

    try {
      const [keyword] = await keywordsApi.getKeywords([keywordId]);
      if (!keyword || request !== this.deviceStatusRequest) return;

      const statusKeywords = await keywordsApi.getDeviceKeywords(
        keyword.deviceId,
        [SIGNAL_POWER_CAPACITY, BATTERY_LEVEL_CAPACITY],
        AccessMode.Get
      );
      if (request !== this.deviceStatusRequest) return;

      for (const statusKeyword of statusKeywords) {
        this.deviceStatusCapacities.set(
          statusKeyword.id,
          statusKeyword.capacityName
        );
        this.applyDeviceStatus(
          statusKeyword.capacityName,
          statusKeyword.lastAcquisitionValue
        );
      }
      this.context?.subscribeToKeywordAcquisitions(
        [...this.deviceStatusCapacities.keys()],
        this.deviceStatusListener
      );
    } catch (err) {
      console.error('Failed to load device status', err);
    }
  }

  private onDeviceStatusAcquisition(acquisition: Acquisition) {
    const capacity = this.deviceStatusCapacities.get(acquisition.keyword);
    if (capacity) this.applyDeviceStatus(capacity, acquisition.value);
  }

  private get isMultiKeywords() {
    return this.props.keywordIds !== undefined;
  }

  private initialKeywords(): (number | null)[] {
    if (this.isMultiKeywords) {
      return this.props.keywordIds?.length
        ? [...this.props.keywordIds]
        : [null];
    }
    return [this.props.keywordId ?? null];
  }

  private async loadKeywords() {
    try {
      const [res, deviceNames] = await Promise.all([
        keywordsApi.loadKeywords(
          undefined,
          undefined,
          this.props.keywordCapacities
        ),
        devicesApi.getFriendlyNames(),
      ]);
      const options = res.keywords
        .filter(
          (keyword) =>
            !this.props.keywordAccessMode ||
            keyword.accessMode === this.props.keywordAccessMode
        )
        .filter(
          (keyword) =>
            !this.props.keywordUnits?.length ||
            this.props.keywordUnits.some((unit) =>
              String(keyword.units).endsWith(unit)
            )
        )
        .map((k) => ({
          value: String(k.id),
          label: formatKeywordLabel(k, deviceNames.get(k.deviceId)),
          capacityName: k.capacityName,
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
      this.setState({ keywordsOptions: options });
    } catch (err) {
      console.error('Failed to load keywords for selection', err);
    }
  }

  private async handleSettingsClick() {
    this.setState({
      settingsModalOpen: true,
      title: this.props.title ?? '',
      hideTitle: this.props.hideTitle ?? false,
      selectedKeywords: this.initialKeywords(),
      saveError: null,
    });
    if (this.hasKeywords && this.state.keywordsOptions.length === 0) {
      await this.loadKeywords();
    }

    this.props.onSettingsClick?.();
  }

  private closeModal() {
    this.setState({ settingsModalOpen: false });
    this.props.creation?.onCancel();
  }

  handleKeywordChange(index: number, value: string | null) {
    this.setState((prevState) => ({
      selectedKeywords: prevState.selectedKeywords.map((kw, i) =>
        i === index ? (value ? parseInt(value, 10) : null) : kw
      ),
    }));
  }

  private addKeyword() {
    this.setState((prevState) => ({
      selectedKeywords: [...prevState.selectedKeywords, null],
    }));
  }

  private removeKeyword(index: number) {
    this.setState((prevState) =>
      prevState.selectedKeywords.length <= 1
        ? null
        : {
            selectedKeywords: prevState.selectedKeywords.filter(
              (_, i) => i !== index
            ),
          }
    );
  }

  private optionsFor(index: number) {
    const usedElsewhere = new Set(
      this.state.selectedKeywords
        .filter((kw, i) => i !== index && kw !== null)
        .map(String)
    );
    return this.state.keywordsOptions.filter(
      (option) => !usedElsewhere.has(option.value)
    );
  }

  private selectedKeywordCapacities() {
    return this.state.selectedKeywords.map(
      (kw) =>
        this.state.keywordsOptions.find((option) => option.value === String(kw))
          ?.capacityName
    );
  }

  private async saveSettings() {
    const keywordIds = this.hasKeywords
      ? this.state.selectedKeywords.filter((kw): kw is number => kw !== null)
      : [];
    if (this.hasKeywords && keywordIds.length === 0) return;

    this.setState({ saving: true, saveError: null });
    try {
      await this.props.onSettingsChanged?.(
        keywordIds,
        this.state.title.trim(),
        this.state.hideTitle
      );
      this.setState({ saving: false, settingsModalOpen: false });
    } catch (err) {
      console.error('Failed to save widget settings', err);
      this.setState({
        saving: false,
        saveError: 'Failed to save settings',
      });
    }
  }

  render() {
    const sizeClass = this.props.size === 'wide' ? classes.wide : classes.small;
    const { selectedKeywords } = this.state;
    const canRemove = selectedKeywords.length > 1;
    const hasSelectedKeyword =
      !this.hasKeywords || selectedKeywords.some((kw) => kw !== null);

    return (
      <div className={classNames(classes.card, sizeClass)}>
        <div className="relative" style={{ position: 'relative' }}>
          <Modal
            opened={this.state.settingsModalOpen}
            onClose={this.closeModal}
            title="Widget settings"
          >
            <Stack gap="xs">
              <Group align="flex-end" gap="sm" wrap="nowrap">
                <TextInput
                  style={{ flex: 1 }}
                  label="Title"
                  value={this.state.title}
                  onChange={(event) =>
                    this.setState({ title: event.currentTarget.value })
                  }
                  placeholder={this.props.defaultTitle}
                  disabled={this.state.hideTitle}
                />
                <Checkbox
                  mb={8}
                  label="Hide"
                  checked={this.state.hideTitle}
                  onChange={(event) =>
                    this.setState({ hideTitle: event.currentTarget.checked })
                  }
                />
              </Group>
              {this.hasKeywords && (
                <>
                  <Input.Label>
                    {this.isMultiKeywords ? 'Equipements' : 'Equipement'}
                  </Input.Label>
                  {selectedKeywords.map((keyword, index) => (
                    <Group key={index} gap="xs" wrap="nowrap">
                      <Select
                        style={{ flex: 1 }}
                        data={this.optionsFor(index)}
                        value={keyword !== null ? String(keyword) : null}
                        onChange={(val) => this.handleKeywordChange(index, val)}
                        placeholder="Choose a keyword"
                        searchable
                      />
                      {this.isMultiKeywords && (
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label="Remove keyword"
                          title="Remove keyword"
                          disabled={!canRemove}
                          onClick={() => this.removeKeyword(index)}
                        >
                          <IconTrash size={18} />
                        </ActionIcon>
                      )}
                    </Group>
                  ))}
                  {this.isMultiKeywords && (
                    <Button
                      variant="light"
                      leftSection={<IconPlus size={16} />}
                      onClick={this.addKeyword}
                    >
                      Add keyword
                    </Button>
                  )}
                </>
              )}
              {this.props.renderSettings?.(this.selectedKeywordCapacities())}
            </Stack>
            {this.state.saveError && (
              <Text c="red" size="sm" mt="sm">
                {this.state.saveError}
              </Text>
            )}
            <div style={{ marginTop: 12 }}>
              <Button
                onClick={this.saveSettings}
                disabled={!hasSelectedKeyword}
                loading={this.state.saving}
              >
                Save
              </Button>
            </div>
          </Modal>
          <div
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {this.showDeviceStatus && (
              <DeviceStatusIcons
                signalPower={this.state.signalPower}
                batteryLevel={this.state.batteryLevel}
                size={20}
              />
            )}
            {this.props.editMode && (
              <SettingsButton onClick={this.handleSettingsClick} />
            )}
            {this.props.editMode && this.props.onDelete && (
              <ActionIcon
                variant="subtle"
                color="red"
                size={20}
                aria-label={
                  getI18n()?.t('home.deleteWidget') ?? 'Supprimer le widget'
                }
                title={
                  getI18n()?.t('home.deleteWidget') ?? 'Supprimer le widget'
                }
                onClick={this.props.onDelete}
              >
                <IconTrash size={20} stroke={2} />
              </ActionIcon>
            )}
          </div>
        </div>
        {this.props.children}
      </div>
    );
  }
}
