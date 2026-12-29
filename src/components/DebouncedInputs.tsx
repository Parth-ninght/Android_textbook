import React, { useState, useCallback, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';

function useDebouncedValue(defaultValue: string, onChange: (value: string) => void, delay: number) {
  const [localValue, setLocalValue] = useState(defaultValue);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const latestValueRef = useRef(defaultValue);
  const latestOnChangeRef = useRef(onChange);
  const isPendingRef = useRef(false);

  latestOnChangeRef.current = onChange;

  const scheduleChange = useCallback((newValue: string) => {
    latestValueRef.current = newValue;
    isPendingRef.current = true;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      isPendingRef.current = false;
      latestOnChangeRef.current(newValue);
    }, delay);
  }, [delay]);

  const flushPending = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (isPendingRef.current) {
      isPendingRef.current = false;
      latestOnChangeRef.current(latestValueRef.current);
    }
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushPending();
    };
  }, [flushPending]);

  const change = useCallback((value: string) => {
    setLocalValue(value);
    scheduleChange(value);
  }, [scheduleChange]);

  return { localValue, change, flushPending };
}

interface DebouncedTextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'defaultValue'> {
  defaultValue: string;
  onChange: (value: string) => void;
  delay?: number;
  autoIndent?: boolean;
}

export const DebouncedTextarea = forwardRef<HTMLTextAreaElement, DebouncedTextareaProps>(({ defaultValue, onChange, delay = 500, autoIndent = false, onBlur, ...props }, ref) => {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => internalRef.current!);
  const { localValue, change, flushPending } = useDebouncedValue(defaultValue, onChange, delay);

  const handleBlur = useCallback((e: React.FocusEvent<HTMLTextAreaElement>) => {
    flushPending();
    onBlur?.(e);
  }, [flushPending, onBlur]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const target = e.target as HTMLTextAreaElement;
    if (e.key === 'Enter') {
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const textBeforeCursor = localValue.substring(0, start);
      const lines = textBeforeCursor.split('\n');
      const currentLine = lines[lines.length - 1];

      // Auto-continue checklist
      const checklistMatch = currentLine.match(/^(\s*-\s*\[[ xX]\]\s+)(.*)$/);
      if (checklistMatch) {
         e.preventDefault();
         const prefix = checklistMatch[1];
         const content = checklistMatch[2];
         
         if (content.trim() === '') {
             // Empty checklist item, remove the marker
             const newValue = localValue.substring(0, start - prefix.length) + '\n' + localValue.substring(end);
             change(newValue);

             setTimeout(() => {
                 target.selectionStart = target.selectionEnd = start - prefix.length + 1;
             }, 0);
         } else {
             // Continue checklist
             const newPrefix = prefix.replace(/\[[xX]\]/, '[ ]');
             const newValue = localValue.substring(0, start) + '\n' + newPrefix + localValue.substring(end);
             change(newValue);

             setTimeout(() => {
                 target.selectionStart = target.selectionEnd = start + 1 + newPrefix.length;
             }, 0);
         }
         return;
      }

      if (autoIndent) {
        e.preventDefault();
        // Insert newline and 4 spaces
        const newValue = localValue.substring(0, start) + '\n    ' + localValue.substring(end);
        change(newValue);

        // Update cursor position after render
        setTimeout(() => {
          target.selectionStart = target.selectionEnd = start + 5;
        }, 0);
        return;
      }
    }

    if (props.onKeyDown) {
      props.onKeyDown(e);
    }
  }, [autoIndent, localValue, change, props]);

  return (
    <textarea
      ref={internalRef}
      {...props}
      value={localValue}
      onChange={event => change(event.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );
});

interface DebouncedInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'defaultValue'> {
  defaultValue: string;
  onChange: (value: string) => void;
  delay?: number;
}

export const DebouncedInput: React.FC<DebouncedInputProps> = ({ defaultValue, onChange, delay = 500, onBlur, ...props }) => {
  const { localValue, change, flushPending } = useDebouncedValue(defaultValue, onChange, delay);
  const handleBlur = useCallback((e: React.FocusEvent<HTMLInputElement>) => {
    flushPending();
    onBlur?.(e);
  }, [flushPending, onBlur]);

  return <input {...props} value={localValue} onChange={event => change(event.target.value)} onBlur={handleBlur} />;
};
