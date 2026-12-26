import type { DriveSyncController } from '../hooks/useDriveAutoSync';
import { AppState, MediaPreview, ViewId } from '../types';
import { OfficialDocumentData } from '../utils/officialExport';

export interface ViewProps {
  state: AppState;
  updateState: (updater: (prev: AppState) => AppState) => void;
  navigate: (view: ViewId) => void;
  toast: (text: string, type?: 'ok' | 'err' | 'info' | 'warn', undo?: { label?: string; fn: () => void }) => void;
  openMedia: (media: MediaPreview) => void;
  openShare: (doc: OfficialDocumentData) => void;
  kasusUnlocked: boolean;
  setKasusUnlocked: (val: boolean) => void;
  driveSync?: DriveSyncController;
}
