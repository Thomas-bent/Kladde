import { beforeEach, describe, expect, it } from 'vitest';
import { confirmDialog, promptDialog, useDialogStore } from '../useDialogStore';

describe('useDialogStore', () => {
  beforeEach(() => {
    useDialogStore.setState({ queue: [] });
  });

  it('resolves confirmDialog true on confirm and false on cancel', async () => {
    const p1 = confirmDialog('Eintrag löschen?', { danger: true });
    expect(useDialogStore.getState().queue[0]?.kind).toBe('confirm');
    useDialogStore.getState().resolveCurrent(true);
    expect(await p1).toBe(true);

    const p2 = confirmDialog('Wirklich fortfahren?');
    useDialogStore.getState().resolveCurrent(false);
    expect(await p2).toBe(false);
  });

  it('resolves promptDialog with entered string or null on cancel and keeps defaultValue', async () => {
    const p1 = promptDialog('Name:', 'Standard');
    const active1 = useDialogStore.getState().queue[0];
    expect(active1?.kind).toBe('prompt');
    if (active1?.kind === 'prompt') {
      expect(active1.defaultValue).toBe('Standard');
    }
    useDialogStore.getState().resolveCurrent('Kapitel 1');
    expect(await p1).toBe('Kapitel 1');

    const p2 = promptDialog('Kommentar:');
    useDialogStore.getState().resolveCurrent(null);
    expect(await p2).toBeNull();
  });

  it('queues multiple dialogs and resolves them strictly in FIFO order', async () => {
    const first = confirmDialog('Erster Dialog');
    const second = promptDialog('Zweiter Dialog', 'Wert');
    const third = confirmDialog('Dritter Dialog');

    expect(useDialogStore.getState().queue.length).toBe(3);
    expect(useDialogStore.getState().queue[0]?.message).toBe('Erster Dialog');

    useDialogStore.getState().resolveCurrent(true);
    expect(await first).toBe(true);
    expect(useDialogStore.getState().queue[0]?.message).toBe('Zweiter Dialog');

    useDialogStore.getState().resolveCurrent('Antwort');
    expect(await second).toBe('Antwort');
    expect(useDialogStore.getState().queue[0]?.message).toBe('Dritter Dialog');

    useDialogStore.getState().resolveCurrent(false);
    expect(await third).toBe(false);
    expect(useDialogStore.getState().queue.length).toBe(0);
  });
});
