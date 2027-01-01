import { create } from 'zustand';

export interface ConfirmDialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface PromptDialogOptions {
  title?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export type DialogRequest =
  | {
      kind: 'confirm';
      id: number;
      title: string;
      message: string;
      confirmLabel: string;
      cancelLabel: string;
      danger: boolean;
      resolve: (value: boolean) => void;
    }
  | {
      kind: 'prompt';
      id: number;
      title: string;
      message: string;
      defaultValue: string;
      placeholder: string;
      confirmLabel: string;
      cancelLabel: string;
      resolve: (value: string | null) => void;
    };

interface DialogStoreState {
  queue: DialogRequest[];
  enqueue: (req: DialogRequest) => void;
  resolveCurrent: (value: boolean | string | null) => void;
}

let nextDialogId = 1;

export const useDialogStore = create<DialogStoreState>((set, get) => ({
  queue: [],
  enqueue: (req) => set((state) => ({ queue: [...state.queue, req] })),
  resolveCurrent: (value) => {
    const [head, ...rest] = get().queue;
    if (!head) return;
    set({ queue: rest });
    if (head.kind === 'confirm') {
      head.resolve(Boolean(value));
    } else {
      head.resolve(typeof value === 'string' ? value : null);
    }
  }
}));

export function confirmDialog(message: string, options?: ConfirmDialogOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const danger = Boolean(options?.danger);
    useDialogStore.getState().enqueue({
      kind: 'confirm',
      id: nextDialogId++,
      title: options?.title ?? 'Bestätigung',
      message,
      confirmLabel: options?.confirmLabel ?? (danger ? 'Löschen' : 'Bestätigen'),
      cancelLabel: options?.cancelLabel ?? 'Abbrechen',
      danger,
      resolve
    });
  });
}

export function promptDialog(
  message: string,
  defaultValue = '',
  options?: PromptDialogOptions
): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    useDialogStore.getState().enqueue({
      kind: 'prompt',
      id: nextDialogId++,
      title: options?.title ?? 'Eingabe',
      message,
      defaultValue,
      placeholder: options?.placeholder ?? '',
      confirmLabel: options?.confirmLabel ?? 'OK',
      cancelLabel: options?.cancelLabel ?? 'Abbrechen',
      resolve
    });
  });
}
