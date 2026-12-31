import { fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { widgetsApi } from '@yadoms/domain/widgets';
import { AccessMode, keywordsApi } from '@yadoms/domain/keywords';
import { Widget, WidgetCreation, saveWidget } from './Widget';

vi.mock('@yadoms/domain/widgets', () => ({
  widgetsApi: { updateWidget: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('@yadoms/domain/keywords', () => ({
  AccessMode: { Get: 'Get', GetSet: 'GetSet' },
  keywordsApi: {
    loadKeywords: vi.fn().mockResolvedValue({ keywords: [] }),
  },
  devicesApi: { getFriendlyNames: vi.fn().mockResolvedValue(new Map()) },
  formatKeywordLabel: vi.fn(
    (keyword: { deviceId: number; friendlyName: string }) =>
      `${keyword.deviceId} - ${keyword.friendlyName}`
  ),
}));

beforeAll(() => {
  // Required by Mantine, not implemented by jsdom
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  window.ResizeObserver = vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  }));
});

function makeCreation(): WidgetCreation {
  return {
    configuration: {},
    onCreate: vi.fn().mockResolvedValue(undefined),
    onCancel: vi.fn(),
  };
}

function renderWidget(creation?: WidgetCreation) {
  return render(
    <MantineProvider>
      <Widget id={creation ? undefined : 1} creation={creation} />
    </MantineProvider>
  );
}

describe('Widget', () => {
  it('should not open settings of an existing widget on mount', () => {
    renderWidget();
    expect(screen.queryByText('Widget settings')).toBeNull();
  });

  it('should open settings of a widget being created on mount', async () => {
    renderWidget(makeCreation());
    expect(await screen.findByText('Widget settings')).toBeTruthy();
  });

  it('should exclude keywords outside the configured access mode', async () => {
    vi.mocked(keywordsApi.loadKeywords).mockResolvedValueOnce({
      keywords: [
        {
          id: 1,
          deviceId: 1,
          capacityName: 'switch',
          accessMode: AccessMode.GetSet,
          friendlyName: 'Writable',
          type: 'integer',
          units: 'noUnit',
          typeInfo: {},
          KeywordUnits: 'Absolute',
          detail: {},
          blacklisted: false,
          lastAcquisitionValue: '',
          lastAcquisitionDate: '',
          historyDepth: 'Default',
        },
        {
          id: 2,
          deviceId: 1,
          capacityName: 'switch',
          accessMode: AccessMode.Get,
          friendlyName: 'Read only',
          type: 'integer',
          units: 'noUnit',
          typeInfo: {},
          KeywordUnits: 'Absolute',
          detail: {},
          blacklisted: false,
          lastAcquisitionValue: '',
          lastAcquisitionDate: '',
          historyDepth: 'Default',
        },
      ],
      paging: { currentPage: 1, totalPage: 1, pageSize: 2 },
    });

    render(
      <MantineProvider>
        <Widget
          creation={makeCreation()}
          keywordAccessMode={AccessMode.GetSet}
        />
      </MantineProvider>
    );

    fireEvent.click(await screen.findByPlaceholderText('Choose a keyword'));
    expect(await screen.findByText('1 - Writable')).toBeTruthy();
    expect(screen.queryByText('1 - Read only')).toBeNull();
  });

  it('should show the delete button only in edit mode', () => {
    const { rerender } = render(
      <MantineProvider>
        <Widget id={1} onDelete={vi.fn()} />
      </MantineProvider>
    );
    expect(screen.queryByRole('button', { name: /supprimer/i })).toBeNull();

    rerender(
      <MantineProvider>
        <Widget id={1} editMode onDelete={vi.fn()} />
      </MantineProvider>
    );
    expect(screen.getByRole('button', { name: /supprimer/i })).toBeTruthy();
  });

  it('should call onDelete when the delete button is clicked', () => {
    const onDelete = vi.fn();
    render(
      <MantineProvider>
        <Widget id={1} editMode onDelete={onDelete} />
      </MantineProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /supprimer/i }));
    expect(onDelete).toHaveBeenCalled();
  });

  it('should allow saving without keywords when hasKeywords is false', async () => {
    const onSettingsChanged = vi.fn().mockResolvedValue(undefined);
    render(
      <MantineProvider>
        <Widget
          creation={makeCreation()}
          hasKeywords={false}
          defaultTitle="Heure système"
          onSettingsChanged={onSettingsChanged}
        />
      </MantineProvider>
    );

    expect(await screen.findByText('Widget settings')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Choose a keyword')).toBeNull();

    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect((saveButton as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(saveButton);
    expect(onSettingsChanged).toHaveBeenCalledWith([], '', false);
  });

  it('should disable the Title field when Hide is checked and pass hideTitle on save', async () => {
    const onSettingsChanged = vi.fn().mockResolvedValue(undefined);
    render(
      <MantineProvider>
        <Widget
          creation={makeCreation()}
          hasKeywords={false}
          title="Mon titre"
          onSettingsChanged={onSettingsChanged}
        />
      </MantineProvider>
    );

    const titleInput = (await screen.findByLabelText(
      'Title'
    )) as HTMLInputElement;
    const hideCheckbox = screen.getByLabelText('Hide') as HTMLInputElement;

    expect(titleInput.disabled).toBe(false);
    expect(hideCheckbox.checked).toBe(false);

    fireEvent.click(hideCheckbox);
    expect(hideCheckbox.checked).toBe(true);
    expect(titleInput.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSettingsChanged).toHaveBeenCalledWith([], 'Mon titre', true);
  });

  it('should initialize Hide checkbox and disabled Title from hideTitle prop', async () => {
    render(
      <MantineProvider>
        <Widget
          id={1}
          editMode
          hasKeywords={false}
          title="Mon titre"
          hideTitle
        />
      </MantineProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Paramètres' }));

    const titleInput = (await screen.findByLabelText(
      'Title'
    )) as HTMLInputElement;
    const hideCheckbox = screen.getByLabelText('Hide') as HTMLInputElement;

    expect(hideCheckbox.checked).toBe(true);
    expect(titleInput.disabled).toBe(true);
  });
});

describe('saveWidget', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should create the widget being created', async () => {
    const creation = makeCreation();
    await saveWidget(
      { creation },
      { title: 'title', configuration: { keywordId: 3 } }
    );
    expect(creation.onCreate).toHaveBeenCalledWith('title', { keywordId: 3 });
    expect(widgetsApi.updateWidget).not.toHaveBeenCalled();
  });

  it('should update an existing widget', async () => {
    await saveWidget(
      { id: 5 },
      { title: 'title', configuration: { keywordId: 3 } }
    );
    expect(widgetsApi.updateWidget).toHaveBeenCalledWith(5, {
      title: 'title',
      configuration: { keywordId: 3 },
    });
  });
});
