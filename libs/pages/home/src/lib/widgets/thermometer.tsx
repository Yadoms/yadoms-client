import { Component } from 'react';
import { Group, NumberInput, Text } from '@mantine/core';
import { getI18n } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import {
  Acquisition,
  AcquisitionListener,
  YadomsConnectionContext,
} from '@yadoms/shared';
import {
  AccessMode,
  devicesApi,
  formatKeywordLabel,
  keywordsApi,
} from '@yadoms/domain/keywords';
import { Widget, WidgetProps, loadWidget, saveWidget } from './Widget';

export interface ThermometerConfiguration {
  keywordId: number;
  minimum?: number;
  maximum?: number;
  hideTitle?: boolean;
}

interface ThermometerState {
  title: string;
  hideTitle: boolean;
  keywordLabel?: string;
  unitSymbol: string;
  value: number | null;
  minimum: number;
  maximum: number;
  settingsMinimum: number;
  settingsMaximum: number;
}

class ThermometerAcquisitionListener implements AcquisitionListener {
  constructor(onNewAcquisition: (newAcquisition: Acquisition) => void) {
    this.uuid = uuidv4();
    this.onNewAcquisition = onNewAcquisition;
  }
  uuid: string;
  onReceived(acquisition: Acquisition): void {
    this.onNewAcquisition(acquisition);
  }
  private onNewAcquisition: (newAcquisition: Acquisition) => void;
}

function unitSymbol(units: string | undefined): string {
  const name = units?.split('.').pop() ?? '';
  if (name === 'degreesCelcius') return '°C';
  if (name === 'degreesFarenheit') return '°F';
  if (name === 'degrees') return '°';
  return '';
}

export class ThermometerWidget extends Component<
  WidgetProps,
  ThermometerState
> {
  static contextType = YadomsConnectionContext;
  context!: React.ContextType<typeof YadomsConnectionContext>;

  private listener: ThermometerAcquisitionListener;
  configuration?: ThermometerConfiguration;

  constructor(props: WidgetProps) {
    super(props);
    this.state = {
      title: '',
      hideTitle: false,
      unitSymbol: '',
      value: null,
      minimum: 0,
      maximum: 40,
      settingsMinimum: 0,
      settingsMaximum: 40,
    };
    this.listener = new ThermometerAcquisitionListener(
      this.onNewAcquisition.bind(this)
    );
    this.handleSettingsClick = this.handleSettingsClick.bind(this);
    this.renderSettings = this.renderSettings.bind(this);
    this.handleSettingsChanged =
      this.handleSettingsChanged.bind(this);
  }

  async componentDidMount() {
    try {
      const widget = await loadWidget<ThermometerConfiguration>(this.props);
      this.configuration = widget.configuration;
      this.setState({
        title: widget.title,
        hideTitle: widget.configuration?.hideTitle ?? false,
        minimum: widget.configuration?.minimum ?? 0,
        maximum: widget.configuration?.maximum ?? 40,
        settingsMinimum: widget.configuration?.minimum ?? 0,
        settingsMaximum: widget.configuration?.maximum ?? 40,
      });
      await this.applyKeyword();
    } catch (error) {
      console.error('Failed to load thermometer configuration:', error);
    }
  }

  componentWillUnmount() {
    this.context?.subscribeToKeywordAcquisitions([], this.listener);
  }

  private onNewAcquisition(acquisition: Acquisition) {
    const value = parseFloat(acquisition.value);
    this.setState({ value: Number.isNaN(value) ? null : value });
  }

  private async applyKeyword() {
    const keywordId = this.configuration?.keywordId;
    if (!keywordId) {
      this.context?.subscribeToKeywordAcquisitions([], this.listener);
      return;
    }

    this.context?.subscribeToKeywordAcquisitions(
      [keywordId],
      this.listener
    );

    try {
      const [keyword] = await keywordsApi.getKeywords([keywordId]);
      if (keyword) {
        const deviceFriendlyName = await devicesApi.getFriendlyName(
          keyword.deviceId
        );
        const symbol = unitSymbol(keyword.units);
        this.setState({
          keywordLabel: formatKeywordLabel(keyword, deviceFriendlyName),
          unitSymbol: symbol,
          minimum: this.configuration?.minimum ?? 0,
          maximum: this.configuration?.maximum ?? 40,
        });
      }

      const latest = await keywordsApi.getLatestAcquisition(keywordId);
      if (latest) {
        const value = parseFloat(String(latest.value));
        this.setState({ value: Number.isNaN(value) ? null : value });
      }
    } catch (error) {
      console.error('Failed to load thermometer keyword:', error);
    }
  }

  private async handleSettingsChanged(
    keywordIds: number[],
    title: string,
    hideTitle: boolean
  ) {
    if (!this.configuration)
      throw new Error('Widget configuration is not loaded');

    const newConfiguration: ThermometerConfiguration = {
      ...this.configuration,
      keywordId: keywordIds[0],
      minimum: this.state.settingsMinimum,
      maximum: this.state.settingsMaximum,
      hideTitle,
    };
    await saveWidget(this.props, {
      title,
      configuration: newConfiguration,
    });
    if (this.props.creation) return;

    this.configuration = newConfiguration;
    this.setState({
      title,
      hideTitle,
      keywordLabel: undefined,
      unitSymbol: '',
      value: null,
      minimum: newConfiguration.minimum ?? 0,
      maximum: newConfiguration.maximum ?? 40,
    });
    await this.applyKeyword();
  }

  private handleSettingsClick() {
    this.setState({
      settingsMinimum: this.configuration?.minimum ?? 0,
      settingsMaximum: this.configuration?.maximum ?? 40,
    });
  }

  private renderSettings() {
    const t = getI18n()?.t;
    return (
      <Group mt="xs" gap="sm" grow>
        <NumberInput
          label={t?.('widgets.thermometer.minimum') ?? 'Minimum'}
          value={this.state.settingsMinimum}
          decimalScale={2}
          onChange={(value) =>
            this.setState({
              settingsMinimum:
                typeof value === 'number' ? value : Number(value) || 0,
            })
          }
        />
        <NumberInput
          label={t?.('widgets.thermometer.maximum') ?? 'Maximum'}
          value={this.state.settingsMaximum}
          decimalScale={2}
          onChange={(value) =>
            this.setState({
              settingsMaximum:
                typeof value === 'number' ? value : Number(value) || 0,
            })
          }
        />
      </Group>
    );
  }

  private get displayedTitle() {
    return (
      this.state.title ||
      this.state.keywordLabel ||
      getI18n()?.t('widgets.types.thermometer') ||
      'Thermometer'
    );
  }

  render() {
    const { value, minimum, maximum } = this.state;
    const ratio =
      value === null
        ? 0
        : maximum === minimum
          ? 0
          : Math.max(
              0,
              Math.min(1, (value - minimum) / (maximum - minimum))
            );
    const displayedValue =
      value === null
        ? '--'
        : `${Number.isInteger(value) ? value : value.toFixed(1)}${this.state.unitSymbol}`;

    return (
      <Widget
        id={this.props.id}
        title={this.state.title}
        defaultTitle={this.state.keywordLabel}
        hideTitle={this.state.hideTitle}
        keywordId={this.configuration?.keywordId}
        keywordAccessMode={AccessMode.Get}
        keywordUnits={[
          'degrees',
          'degreesCelcius',
          'degreesFarenheit',
        ]}
        onSettingsChanged={this.handleSettingsChanged}
        onSettingsClick={this.handleSettingsClick}
        renderSettings={this.renderSettings}
        size={this.props.size ?? 'small'}
        editMode={this.props.editMode}
        creation={this.props.creation}
        onDelete={this.props.onDelete}
      >
        <div
          style={{
            margin: '10px',
            height: '100%',
            width: '100%',
            textAlign: 'center',
          }}
        >
          {!this.state.hideTitle && <h2>{this.displayedTitle}</h2>}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              marginTop: 8,
            }}
          >
            <div
              aria-label="Thermometer"
              style={{
                width: 18,
                height: 82,
                borderRadius: 9,
                border: '2px solid var(--mantine-color-red-6)',
                display: 'flex',
                alignItems: 'flex-end',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: `${ratio * 100}%`,
                  background: 'var(--mantine-color-red-6)',
                }}
              />
            </div>
            <Text
              fw={700}
              style={{
                fontSize: '2rem',
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {displayedValue}
            </Text>
          </div>
        </div>
      </Widget>
    );
  }
}

export default ThermometerWidget;
