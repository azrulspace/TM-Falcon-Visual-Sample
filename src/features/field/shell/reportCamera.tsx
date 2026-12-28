import { createContext, useContext, useRef } from 'react';
import type { ReactNode } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { photoFile, takePhoto, useHasCamera } from '../media';
import { draftStore, EMPTY_REPORT, type ReportDraft } from '../useDraft';

const REPORT = 'report';
const ReportCameraContext = createContext<() => void>(() => undefined);

/**
 * The camera behind "Report a problem". It opens over the report screen, so a photo is one tap away, and
 * a photo already taken is never replaced. The input belongs to the shell and not to the button: the
 * button goes away when the report opens, and an input that is gone never gives its photo.
 */
export function ReportCameraProvider({ children }: { children: ReactNode }) {
  const { addToast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const camera = useHasCamera();
  const open = () => {
    if (camera && !draftStore.read<ReportDraft>(REPORT)?.value.evidence.photo) input.current?.click();
  };
  const keep = async (file: File | undefined) => {
    if (!file) return;
    const result = await takePhoto(file);
    if ('error' in result) {
      addToast('error', result.error);
      return;
    }
    const now = draftStore.read<ReportDraft>(REPORT)?.value ?? EMPTY_REPORT;
    draftStore.write<ReportDraft>(REPORT, { ...now, evidence: { ...now.evidence, photo: photoFile(result.url) } });
  };
  return (
    <ReportCameraContext.Provider value={open}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        capture="environment"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(event) => {
          void keep(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {children}
    </ReportCameraContext.Provider>
  );
}

/** Opens the camera for a new report. Does nothing on a laptop, where the report screen takes a file. */
export const useReportCamera = () => useContext(ReportCameraContext);
