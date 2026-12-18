import { useCallback, useEffect, useRef, useState } from 'react';

type CopyStatus = 'idle' | 'copied' | 'failed';

export const COPY_ANNOUNCEMENTS: Record<CopyStatus, string> = {
  idle: '',
  copied: 'Copied',
  failed: 'Copy failed',
};

const FEEDBACK_MS = 1200;

export function useClipboardCopy(): { status: CopyStatus; copy: (text: string) => void } {
  const [status, setStatus] = useState<CopyStatus>('idle');
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimeoutRef.current !== null) clearTimeout(feedbackTimeoutRef.current);
    };
  }, []);

  const copy = useCallback((text: string) => {
    if (feedbackTimeoutRef.current !== null) clearTimeout(feedbackTimeoutRef.current);

    const settle = (outcome: CopyStatus) => {
      setStatus(outcome);
      feedbackTimeoutRef.current = setTimeout(() => setStatus('idle'), FEEDBACK_MS);
    };

    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => settle('copied'),
        () => settle('failed'),
      );
  }, []);

  return { status, copy };
}
