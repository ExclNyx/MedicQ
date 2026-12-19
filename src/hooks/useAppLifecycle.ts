import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';

interface UseAppLifecycleOptions {
  onForeground?: () => void;
  onBackground?: () => void;
  onInactive?: () => void;
}

export function useAppLifecycle(options: UseAppLifecycleOptions) {
  const onChange = useEffectEvent((previous: string | null | undefined, next: string) => {
    if (next === 'active' && (previous === 'inactive' || previous === 'background')) {
      options.onForeground?.();
    }
    if (next === 'background') options.onBackground?.();
    if (next === 'inactive') options.onInactive?.();
  });

  useEffect(() => {
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      onChange(previous, next);
      previous = next;
    });
    return () => subscription.remove();
  }, []);
}
