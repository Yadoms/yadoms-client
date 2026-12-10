import { Component } from 'react';
import {
  YadomsConnectionContext,
  Acquisition,
  AcquisitionListener,
  formatElapsedTime,
  getServerNow,
  parseYadomsDate,
  subscribeServerTimeOffset,
} from '@yadoms/shared';
import { v4 as uuidv4 } from 'uuid';
import { Button, Checkbox, Group, Switch, Text } from '@mantine/core';
import { openConfirmModal } from '@mantine/modals';
import { getI18n } from 'react-i18next';
import { WidgetProps, Widget, loadWidget, saveWidget } from './Widget';
import {
  AccessMode,
  devicesApi,
  formatKeywordLabel,
  keywordsApi,
} from '@yadoms/domain/keywords';
import { connect } from 'react-redux';

const SENT_MESSAGE_DURATION_MS = 2000;

interface ButtonState {
  isPressed: boolean;
  title: string;
  hideTitle: boolean;
  keywordLabel?: string;
  keywordCapacityName?: string;
  showSentMessage: boolean;
  settingsInvert: boolean;
  settingsAskConfirmation: boolean;
  lastUpdate?: Date;
  now: number;
}

interface ButtonConfiguration {
  keywordId: number;
  hideTitle?: boolean;
  askConfirmation?: boolean;
  invert: boolean;
  kind: {
    activeSection: 'toggle' | 'pushButton'; //TODO à gérer
    content: {
      toggle?: {
        radio: boolean;
      };
      pushButton?: {
        content: {
          icon: string; //TODO à gérer
        };
        radio: boolean;
      };
    };
  };
}

class ButtonStateAcquisitionListener implements AcquisitionListener {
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

// Renommer YButton en switch ? (pour être cohérent avec le type de widget connu du serveur)
class YButton extends Component<WidgetProps, ButtonState> {
  static contextType = YadomsConnectionContext;
  context!: React.ContextType<typeof YadomsConnectionContext>;

  acquisitionListener: ButtonStateAcquisitionListener;
  configuration?: ButtonConfiguration;
  private sentMessageTimeout?: ReturnType<typeof setTimeout>;
  private elapsedTimeInterval?: ReturnType<typeof setInterval>;
  private unsubscribeServerTime?: () => void;

  constructor(props: WidgetProps) {
    super(props);
    console.log('yButton creation #' + props.id);

    this.state = {
      isPressed: false,
      title: '',
      hideTitle: false,
      showSentMessage: false,
      settingsInvert: false,
      settingsAskConfirmation: false,
      now: getServerNow(),
    };

    this.acquisitionListener = new ButtonStateAcquisitionListener(
      this.onNewAcquisition.bind(this)
    );

    this.onNewAcquisition = this.onNewAcquisition.bind(this);
    this.applyKeywordsToListen = this.applyKeywordsToListen.bind(this);
    this.onClick = this.onClick.bind(this);
    this.handleSettingsChanged = this.handleSettingsChanged.bind(this);
    this.handleSettingsClick = this.handleSettingsClick.bind(this);
    this.renderSettings = this.renderSettings.bind(this);
  }

  async componentDidMount() {
    this.unsubscribeServerTime = subscribeServerTimeOffset(() =>
      this.setState({ now: getServerNow() })
    );
    this.elapsedTimeInterval = setInterval(
      () => this.setState({ now: getServerNow() }),
      1000
    );
    try {
      const widget = await loadWidget<ButtonConfiguration>(this.props);
      this.configuration = widget.configuration;
      console.debug(
        'yButton configuration for widget #' + this.props.id,
        this.configuration
      );
      this.setState({
        title: widget.title,
        hideTitle: widget.configuration?.hideTitle ?? false,
      });
      await Promise.all([this.loadKeyword(), this.loadLastState()]);
    } catch (error) {
      console.error('Failed to load configuration:', error);
      // Handle error, e.g., set default state or show error UI
    }

    this.applyKeywordsToListen();
  }

  componentWillUnmount() {
    clearTimeout(this.sentMessageTimeout);
    clearInterval(this.elapsedTimeInterval);
    this.unsubscribeServerTime?.();
  }

  private async loadLastState() {
    if (!this.configuration?.keywordId) return;
    const acquisition = await keywordsApi.getLatestAcquisition(
      this.configuration.keywordId
    );
    const lastState = Number(acquisition?.value) === 1;
    const acquisitionDate = acquisition?.date
      ? parseYadomsDate(acquisition.date)
      : undefined;
    console.debug(
      'yButton acquisitions for widget #' + this.props.id,
      lastState
    );

    this.setState({
      isPressed: lastState || false,
      lastUpdate:
        acquisitionDate && !isNaN(acquisitionDate.getTime())
          ? acquisitionDate
          : undefined,
    });
  }

  private async loadKeyword() {
    if (!this.configuration?.keywordId) return;
    try {
      const [keyword] = await keywordsApi.getKeywords([
        this.configuration.keywordId,
      ]);
      if (!keyword) return;
      const deviceFriendlyName = await devicesApi.getFriendlyName(
        keyword.deviceId
      );
      this.setState({
        keywordLabel: formatKeywordLabel(keyword, deviceFriendlyName),
        keywordCapacityName: keyword.capacityName,
      });
    } catch (error) {
      console.error('Failed to load keyword:', error);
    }
  }

  private get isPushButton() {
    return this.state.keywordCapacityName === 'event';
  }

  private get displayedTitle() {
    return (
      this.state.title || this.state.keywordLabel || `Button #${this.props.id}`
    );
  }

  private onNewAcquisition(newAcquisition: Acquisition) {
    this.setState({
      isPressed: parseInt(newAcquisition.value) !== 0,
      lastUpdate: newAcquisition.date,
    });
  }

  private applyKeywordsToListen() {
    if (!this.configuration?.keywordId) return;
    this.context?.subscribeToKeywordAcquisitions(
      [this.configuration.keywordId],
      this.acquisitionListener
    );
  }

  private handleSettingsClick() {
    this.setState({
      settingsInvert: this.configuration?.invert ?? false,
      settingsAskConfirmation: this.configuration?.askConfirmation ?? false,
    });
  }

  private async handleSettingsChanged(
    keywordIds: number[],
    title: string,
    hideTitle: boolean
  ) {
    if (!this.configuration)
      throw new Error('Widget configuration is not loaded');

    const newConfiguration: ButtonConfiguration = {
      ...this.configuration,
      keywordId: keywordIds[0],
      invert: this.state.settingsInvert,
      askConfirmation: this.state.settingsAskConfirmation,
      hideTitle,
    };
    await saveWidget(this.props, { title, configuration: newConfiguration });
    if (this.props.creation) return;

    this.configuration = newConfiguration;
    this.setState({
      title,
      hideTitle,
      keywordLabel: undefined,
      keywordCapacityName: undefined,
      lastUpdate: undefined,
    });

    this.applyKeywordsToListen();
    await this.loadKeyword();
    try {
      await this.loadLastState();
    } catch (error) {
      console.error('Failed to load last state:', error);
      this.forceUpdate();
    }
  }

  private onClick() {
    const apply = () => (this.isPushButton ? this.push() : this.toggle());

    if (!this.configuration?.askConfirmation) {
      apply();
      return;
    }

    const t = getI18n()?.t;
    const name = this.displayedTitle;
    const message = this.isPushButton
      ? t?.('widgets.button.confirmPush', { name }) ??
        `Envoyer la commande à "${name}" ?`
      : t?.('widgets.button.confirmToggle', {
          name,
          state: this.isOn ? 'OFF' : 'ON',
        }) ?? `Passer "${name}" à ${this.isOn ? 'OFF' : 'ON'} ?`;

    openConfirmModal({
      title: t?.('widgets.button.confirmTitle') ?? 'Confirmation',
      centered: true,
      children: <Text size="sm">{message}</Text>,
      labels: {
        confirm: t?.('widgets.button.confirm') ?? 'Confirmer',
        cancel: t?.('widgets.button.cancel') ?? 'Annuler',
      },
      onConfirm: apply,
    });
  }

  private toggle() {
    const localIsPressed = !this.state.isPressed;

    this.setState({
      isPressed: localIsPressed,
    });

    if (this.configuration?.keywordId) {
      keywordsApi.sendCommand(
        this.configuration.keywordId,
        localIsPressed ? '1' : '0'
      );
    }
  }

  private async push() {
    if (!this.configuration?.keywordId) return;

    try {
      await keywordsApi.sendCommand(this.configuration.keywordId, '1');
    } catch (error) {
      console.error('Failed to send event command:', error);
      return;
    }

    clearTimeout(this.sentMessageTimeout);
    this.setState({ showSentMessage: true });
    this.sentMessageTimeout = setTimeout(
      () => this.setState({ showSentMessage: false }),
      SENT_MESSAGE_DURATION_MS
    );
  }

  private get isOn() {
    return this.configuration?.invert
      ? !this.state.isPressed
      : this.state.isPressed;
  }

  private renderToggle() {
    return (
      <Group gap="sm" wrap="nowrap">
        <Switch
          size="xl"
          onLabel="ON"
          offLabel="OFF"
          checked={this.isOn}
          onChange={this.onClick}
        />
        {this.renderLastUpdate()}
      </Group>
    );
  }

  private renderPushButton() {
    return (
      <Group gap="sm" wrap="nowrap">
        <Button onClick={this.onClick}>
          {getI18n()?.t('widgets.button.push') ?? 'Envoyer'}
        </Button>
        {this.state.showSentMessage && (
          <Text c="green" size="sm">
            {getI18n()?.t('widgets.button.sent') ?? 'Envoyé !'}
          </Text>
        )}
        {this.renderLastUpdate()}
      </Group>
    );
  }

  private renderLastUpdate() {
    const date = this.state.lastUpdate;
    if (!date) return null;

    const locale = getI18n()?.language ?? 'en';
    return (
      <Text size="xs" c="dimmed">
        {formatElapsedTime(
          date,
          this.state.now,
          locale,
          getI18n()?.t('devices.modal.justNow') ?? 'just now'
        )}
      </Text>
    );
  }

  private renderSettings(selectedKeywordCapacities: (string | undefined)[]) {
    const t = getI18n()?.t;
    return (
      <>
        {selectedKeywordCapacities[0] === 'switch' && (
          <Checkbox
            mt="xs"
            label={t?.('widgets.button.invert') ?? "Inversion de l'état"}
            checked={this.state.settingsInvert}
            onChange={(event) =>
              this.setState({ settingsInvert: event.currentTarget.checked })
            }
          />
        )}
        <Checkbox
          mt="xs"
          label={
            t?.('widgets.button.askConfirmation') ?? 'Demande de confirmation'
          }
          checked={this.state.settingsAskConfirmation}
          onChange={(event) =>
            this.setState({
              settingsAskConfirmation: event.currentTarget.checked,
            })
          }
        />
      </>
    );
  }

  render() {
    return (
      <Widget
        id={this.props.id}
        title={this.state.title}
        defaultTitle={this.state.keywordLabel}
        hideTitle={this.state.hideTitle}
        keywordId={this.configuration?.keywordId}
        keywordCapacities={['switch', 'event']}
        keywordAccessMode={AccessMode.GetSet}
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
          {this.isPushButton ? this.renderPushButton() : this.renderToggle()}
        </div>
      </Widget>
    );
  }
}

const connector = connect();
export default connector(YButton);
