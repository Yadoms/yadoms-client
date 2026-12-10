import { Component } from 'react';
import { Radio, Stack, Text } from '@mantine/core';
import { getI18n } from 'react-i18next';
import { getServerNow, subscribeServerTimeOffset } from '@yadoms/shared';
import { Widget, WidgetProps, loadWidget, saveWidget } from './Widget';

export type ClockDisplayStyle = 'analog' | 'digital';

export interface ClockConfiguration {
  displayStyle: ClockDisplayStyle;
  hideTitle?: boolean;
}

interface ClockState {
  title: string;
  hideTitle: boolean;
  displayStyle: ClockDisplayStyle;
  settingsDisplayStyle: ClockDisplayStyle;
  now: number;
}

function AnalogClock({ date, ariaLabel }: { date: Date; ariaLabel: string }) {
  const seconds = date.getSeconds();
  const minutes = date.getMinutes();
  const hours = date.getHours() % 12;

  const secondAngle = seconds * 6;
  const minuteAngle = (minutes + seconds / 60) * 6;
  const hourAngle = (hours + minutes / 60) * 30;

  return (
    <svg
      width={110}
      height={110}
      viewBox="0 0 120 120"
      role="img"
      aria-label={ariaLabel}
    >
      <circle
        cx="60"
        cy="60"
        r="56"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        opacity="0.35"
      />
      {Array.from({ length: 12 }, (_, index) => {
        const isQuarter = index % 3 === 0;
        const angle = index * 30;
        return (
          <line
            key={index}
            x1="60"
            y1={isQuarter ? 8 : 10}
            x2="60"
            y2={isQuarter ? 16 : 14}
            stroke="currentColor"
            strokeWidth={isQuarter ? 2.5 : 1.5}
            strokeLinecap="round"
            opacity={isQuarter ? 0.85 : 0.45}
            transform={`rotate(${angle} 60 60)`}
          />
        );
      })}
      <line
        x1="60"
        y1="60"
        x2="60"
        y2="32"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        transform={`rotate(${hourAngle} 60 60)`}
      />
      <line
        x1="60"
        y1="60"
        x2="60"
        y2="20"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        transform={`rotate(${minuteAngle} 60 60)`}
      />
      <line
        x1="60"
        y1="66"
        x2="60"
        y2="16"
        stroke="var(--mantine-color-red-6, #fa5252)"
        strokeWidth="1.5"
        strokeLinecap="round"
        transform={`rotate(${secondAngle} 60 60)`}
      />
      <circle cx="60" cy="60" r="3.5" fill="currentColor" />
    </svg>
  );
}

export class ClockWidget extends Component<WidgetProps, ClockState> {
  configuration?: ClockConfiguration;
  private tickInterval?: ReturnType<typeof setInterval>;
  private unsubscribeServerTime?: () => void;

  constructor(props: WidgetProps) {
    super(props);

    this.state = {
      title: '',
      hideTitle: false,
      displayStyle: 'digital',
      settingsDisplayStyle: 'digital',
      now: getServerNow(),
    };

    this.handleSettingsChanged = this.handleSettingsChanged.bind(this);
    this.handleSettingsClick = this.handleSettingsClick.bind(this);
    this.renderSettings = this.renderSettings.bind(this);
  }

  async componentDidMount() {
    this.unsubscribeServerTime = subscribeServerTimeOffset(() =>
      this.setState({ now: getServerNow() })
    );
    this.tickInterval = setInterval(
      () => this.setState({ now: getServerNow() }),
      1000
    );

    try {
      const widget = await loadWidget<ClockConfiguration>(this.props);
      this.configuration = widget.configuration;
      const displayStyle = widget.configuration?.displayStyle ?? 'digital';
      this.setState({
        title: widget.title,
        hideTitle: widget.configuration?.hideTitle ?? false,
        displayStyle,
        settingsDisplayStyle: displayStyle,
      });
    } catch (error) {
      console.error('Failed to load clock configuration:', error);
    }
  }

  componentWillUnmount() {
    clearInterval(this.tickInterval);
    this.unsubscribeServerTime?.();
  }

  private get defaultTitle() {
    return getI18n()?.t('widgets.clock.defaultTitle') ?? 'Heure système';
  }

  private get displayedTitle() {
    return this.state.title || this.defaultTitle;
  }

  private handleSettingsClick() {
    this.setState({
      settingsDisplayStyle: this.configuration?.displayStyle ?? 'digital',
    });
  }

  private async handleSettingsChanged(
    _keywordIds: number[],
    title: string,
    hideTitle: boolean
  ) {
    const newConfiguration: ClockConfiguration = {
      ...(this.configuration ?? {}),
      displayStyle: this.state.settingsDisplayStyle,
      hideTitle,
    };
    await saveWidget(this.props, { title, configuration: newConfiguration });
    if (this.props.creation) return;

    this.configuration = newConfiguration;
    this.setState({
      title,
      hideTitle,
      displayStyle: newConfiguration.displayStyle,
    });
  }

  private renderSettings() {
    const t = getI18n()?.t;
    return (
      <Radio.Group
        label={t?.('widgets.clock.displayStyle') ?? "Style d'affichage"}
        value={this.state.settingsDisplayStyle}
        onChange={(value) =>
          this.setState({ settingsDisplayStyle: value as ClockDisplayStyle })
        }
      >
        <Stack gap="xs" mt="xs">
          <Radio
            value="analog"
            label={t?.('widgets.clock.analog') ?? 'Analogique'}
          />
          <Radio
            value="digital"
            label={t?.('widgets.clock.digital') ?? 'Numérique'}
          />
        </Stack>
      </Radio.Group>
    );
  }

  render() {
    const locale = getI18n()?.language;
    const serverDate = new Date(this.state.now);
    const formattedDate = serverDate.toLocaleDateString(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const formattedTime = serverDate.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    return (
      <Widget
        id={this.props.id}
        title={this.state.title}
        defaultTitle={this.defaultTitle}
        hideTitle={this.state.hideTitle}
        hasKeywords={false}
        showDeviceStatus={false}
        onSettingsChanged={this.handleSettingsChanged}
        onSettingsClick={this.handleSettingsClick}
        renderSettings={this.renderSettings}
        size={this.props.size ?? 'small'}
        editMode={this.props.editMode}
        creation={this.props.creation}
        onDelete={this.props.onDelete}
      >
        <div style={{ margin: '10px', height: '100%', width: '100%' }}>
          {!this.state.hideTitle && <h2>{this.displayedTitle}</h2>}
          <Stack align="center" gap="xs" py="xs" style={{ width: '100%' }}>
            <Text size="xs" c="dimmed" ta="center">
              {formattedDate}
            </Text>
            {this.state.displayStyle === 'analog' ? (
              <AnalogClock date={serverDate} ariaLabel={formattedTime} />
            ) : (
              <Text
                fw={700}
                ta="center"
                style={{
                  fontSize: '2rem',
                  lineHeight: 1.2,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formattedTime}
              </Text>
            )}
          </Stack>
        </div>
      </Widget>
    );
  }
}

export default ClockWidget;
