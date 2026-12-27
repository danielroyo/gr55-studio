import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_USER_SETTINGS,
  loadUserSettings,
  saveUserSettings,
  UserSettings,
} from '../core/userSettings';

export function useUserSettings() {
  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());

  useEffect(() => {
    saveUserSettings(settings);
  }, [settings]);

  const updateSettings = useCallback((partial: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_USER_SETTINGS });
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}
