import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Keeps a dashboard's active tab synchronized with the `?tab=` URL query parameter
 * so both the left sidebar menu and horizontal TabPanelSet tabs stay in sync.
 */
export function useSyncedTab(defaultIndex = 0, maxIndex = 10) {
  const [searchParams, setSearchParams] = useSearchParams();

  const parseTab = useCallback(() => {
    const raw = searchParams.get('tab');
    if (raw === null) return defaultIndex;
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 0 || num > maxIndex) return defaultIndex;
    return num;
  }, [searchParams, defaultIndex, maxIndex]);

  const [activeTab, setActiveTab] = useState(parseTab);

  useEffect(() => {
    const next = parseTab();
    if (next !== activeTab) {
      setActiveTab(next);
    }
  }, [parseTab, activeTab]);

  const handleTabChange = useCallback(
    (_event, newValue) => {
      setActiveTab(newValue);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('tab', String(newValue));
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const setTab = useCallback(
    (index) => {
      handleTabChange(null, index);
    },
    [handleTabChange]
  );

  return [activeTab, handleTabChange, setTab];
}

export default useSyncedTab;
