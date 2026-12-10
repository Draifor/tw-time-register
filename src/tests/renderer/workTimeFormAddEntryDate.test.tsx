// @vitest-environment jsdom
/**
 * Cover for the date rolled by the "Add entry" action on the Register tab.
 *
 * The Register form chains each new row to the previous one. When the draft
 * rows for the current date already fill the configured workday, a new row must
 * land on the next workable day at the configured default start time — the user
 * should not have to change date and start time by hand the next morning.
 *
 * Reuses the harness established by `workTimeFormSwitches.test.tsx`: same i18n
 * import, `useTasks` mock and `timesService` mock restoring a draft.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '../../renderer/plugins/i18n';

/** Thursday 2026-10-01 → Friday 2026-10-02 is the next workday. */
const H = vi.hoisted(() => ({
  anchorDate: '2026-10-01',
  nextWorkday: '2026-10-02',
  /** Configured workday (8.5 h) and the persisted minutes for the date. */
  daily: { maxMinutes: 510, totalMinutes: 0, remainingMinutes: 0 },
  draftRows: [] as Array<Record<string, unknown>>
}));

vi.mock('../../renderer/hooks/useTasks', () => {
  const tasks: unknown[] = [];
  return { default: () => ({ data: tasks }) };
});

vi.mock('../../renderer/services/timesService', () => ({
  getNextAvailableSlot: vi.fn(async () => ({
    date: H.anchorDate,
    startTime: '09:00',
    dayOfWeek: 4,
    maxHoursForDay: 8.5
  })),
  getDailyTimeInfo: vi.fn(async () => ({
    date: H.anchorDate,
    totalMinutes: H.daily.totalMinutes,
    maxMinutes: H.daily.maxMinutes,
    remainingMinutes: H.daily.remainingMinutes,
    lastEndTime: null
  })),
  getWorkSettings: vi.fn(async () => ({
    defaultStartTime: '09:00',
    workDays: [1, 2, 3, 4, 5]
  })),
  isWorkDay: vi.fn(async (date: string) => {
    const dayOfWeek = new Date(`${date}T12:00:00`).getDay();
    return dayOfWeek >= 1 && dayOfWeek <= 5;
  }),
  getWorkTimeDraft: vi.fn(async () => ({ entries: H.draftRows })),
  saveWorkTimeDraft: vi.fn(async () => undefined),
  clearWorkTimeDraft: vi.fn(async () => undefined),
  addTimeEntries: vi.fn(async () => []),
  minutesToHoursMinutes: (minutes: number) => ({ hours: Math.floor(minutes / 60), minutes: minutes % 60 })
}));

import WorkTimeForm from '../../renderer/components/WorkTimeForm';

/** Build `count` consecutive one-hour draft rows on the anchor date. */
function buildRows(count: number, fromHour = 9): Array<Record<string, unknown>> {
  const pad = (n: number) => String(n).padStart(2, '0');
  return Array.from({ length: count }, (_, i) => {
    const hour = fromHour + i;
    return {
      date: H.anchorDate,
      description: '',
      startTime: [`1970-01-01T${pad(hour)}:00:00`],
      endTime: [`1970-01-01T${pad(hour + 1)}:00:00`],
      hours: ['1970-01-01T01:00:00'],
      task: '',
      isBillable: false,
      afterLunch: false,
      manualStartTime: false
    };
  });
}

/** Build rows with explicit durations (minutes), chained back to back from 09:00. */
function buildMixedRows(durations: number[]): Array<Record<string, unknown>> {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toTime = (totalMinutes: number) =>
    `1970-01-01T${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}:00`;
  let cursor = 9 * 60;
  return durations.map((minutes) => {
    const start = cursor;
    cursor += minutes;
    return {
      date: H.anchorDate,
      description: '',
      startTime: [toTime(start)],
      endTime: [toTime(cursor)],
      hours: [toTime(minutes)],
      task: '',
      isBillable: false,
      afterLunch: false,
      manualStartTime: false
    };
  });
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <WorkTimeForm />
    </QueryClientProvider>
  );
}

/**
 * Row dates as the form stores them (ISO `Y-m-d`).
 *
 * Flatpickr's visible input carries the localised display format, while the
 * original input it hides keeps the ISO value, so the ISO values are the only
 * stable row-date signal in the DOM.
 */
const rowDates = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLInputElement>('input'))
    .map((input) => input.value)
    .filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value));

async function waitForRows(container: HTMLElement, count: number) {
  await waitFor(() => {
    expect(rowDates(container).length).toBe(count);
  });
}

function addEntryButton(): HTMLButtonElement {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    /Agregar entrada|Add entry/.test(b.textContent ?? '')
  );
  if (!button) throw new Error('Add entry button not found');
  return button;
}

/** The inline "insert entry here" affordances, in DOM order (the last one appends). */
function insertButtons(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('button')).filter((b) =>
    /Insertar entrada aquí|Insert entry here/.test(b.textContent ?? '')
  );
}

function insertAtEndButton(): HTMLButtonElement {
  const buttons = insertButtons();
  const button = buttons[buttons.length - 1];
  if (!button) throw new Error('End-of-list insert button not found');
  return button;
}

describe('WorkTimeForm add-entry date roll', () => {
  beforeEach(() => {
    localStorage.clear();
    H.daily = { maxMinutes: 510, totalMinutes: 0, remainingMinutes: 0 };
    H.draftRows = [];
  });

  it('rolls a new row to the next workday once the drafts fill the configured workday', async () => {
    // 9 h of drafts against an 8.5 h workday: the day is already complete, even
    // though none of it has been persisted yet.
    H.draftRows = buildRows(9);
    H.daily.totalMinutes = 0;
    H.daily.remainingMinutes = 510;

    const { container } = renderForm();
    await waitForRows(container, 9);

    fireEvent.click(addEntryButton());

    await waitForRows(container, 10);
    expect(rowDates(container)[9]).toBe(H.nextWorkday);
  });

  it('rolls a new row to the next workday when the persisted day is already full', async () => {
    H.draftRows = buildRows(1);
    H.daily.totalMinutes = 510;
    H.daily.remainingMinutes = 0;

    const { container } = renderForm();
    await waitForRows(container, 1);

    fireEvent.click(addEntryButton());

    await waitForRows(container, 2);
    expect(rowDates(container)[1]).toBe(H.nextWorkday);
  });

  it('rolls on the exact boundary: drafts summing exactly the configured workday', async () => {
    // 7 x 1 h + 1 x 1.5 h = 510 min = the configured 8.5 h workday, i.e. the
    // real shape of a full day, where remaining - drafts lands exactly on 0.
    H.draftRows = buildMixedRows([60, 60, 90, 60, 60, 60, 60, 60]);
    H.daily.totalMinutes = 0;
    H.daily.remainingMinutes = 510;

    const { container } = renderForm();
    await waitForRows(container, 8);

    fireEvent.click(addEntryButton());

    await waitForRows(container, 9);
    expect(rowDates(container)[8]).toBe(H.nextWorkday);
  });

  it('keeps the new row on the same date while the day still has room', async () => {
    H.draftRows = buildRows(2);
    H.daily.totalMinutes = 0;
    H.daily.remainingMinutes = 510;

    const { container } = renderForm();
    await waitForRows(container, 2);

    fireEvent.click(addEntryButton());

    await waitForRows(container, 3);
    expect(rowDates(container)[2]).toBe(H.anchorDate);
  });

  it('rolls an end-of-list insert to the next workday when the day is full', async () => {
    // Same full day as above, but added through the inline insert affordance that
    // the row list shows after the last row.
    H.draftRows = buildMixedRows([60, 60, 90, 60, 60, 60, 60, 60]);
    H.daily.totalMinutes = 0;
    H.daily.remainingMinutes = 510;

    const { container } = renderForm();
    await waitForRows(container, 8);

    fireEvent.click(insertAtEndButton());

    await waitForRows(container, 9);
    expect(rowDates(container)[8]).toBe(H.nextWorkday);
  });

  it('keeps an end-of-list insert on the same date while the day still has room', async () => {
    H.draftRows = buildRows(2);
    H.daily.totalMinutes = 0;
    H.daily.remainingMinutes = 510;

    const { container } = renderForm();
    await waitForRows(container, 2);

    fireEvent.click(insertAtEndButton());

    await waitForRows(container, 3);
    expect(rowDates(container)[2]).toBe(H.anchorDate);
  });

  it('keeps a mid-list insert inside the day it corrects, even when that day is full', async () => {
    H.draftRows = buildMixedRows([60, 60, 90, 60, 60, 60, 60, 60]);
    H.daily.totalMinutes = 0;
    H.daily.remainingMinutes = 510;

    const { container } = renderForm();
    await waitForRows(container, 8);

    // First inline affordance: a correction inside the existing day, not a new one.
    fireEvent.click(insertButtons()[0]);

    await waitForRows(container, 9);
    expect(rowDates(container).every((date) => date === H.anchorDate)).toBe(true);
  });
});
