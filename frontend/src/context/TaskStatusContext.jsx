import React, { createContext, useContext, useState, useCallback } from 'react';
import { TASK_STATUS } from '../constants/statuses';

export const DEFAULT_TASK_STATUSES = [
  { key: TASK_STATUS.TODO, label: 'To Do', color: '#6B7280', isDefault: true },
  { key: TASK_STATUS.IN_PROGRESS, label: 'In Progress', color: '#FB6600', isDefault: true },
  { key: TASK_STATUS.BLOCKED, label: 'Blocked', color: '#EF4444', isDefault: true },
  { key: TASK_STATUS.DONE, label: 'Done', color: '#22C55E', isDefault: true },
];

const STORAGE_KEY = 'bmc_custom_task_statuses';

function loadStatuses() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TASK_STATUSES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_TASK_STATUSES;
  } catch {
    return DEFAULT_TASK_STATUSES;
  }
}

export const TaskStatusContext = createContext({
  statuses: DEFAULT_TASK_STATUSES,
  addStatus: () => {},
  removeStatus: () => {},
  resetStatuses: () => {},
});

export function TaskStatusProvider({ children }) {
  const [statuses, setStatuses] = useState(loadStatuses);

  const persist = (next) => {
    setStatuses(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const addStatus = useCallback((label, color = '#6366F1') => {
    const cleanLabel = String(label || '').trim();
    if (!cleanLabel) return null;
    const key = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    let created = null;
    setStatuses((prev) => {
      if (prev.some((s) => s.key === key || s.label.toLowerCase() === cleanLabel.toLowerCase())) {
        return prev;
      }
      created = { key, label: cleanLabel, color, isDefault: false };
      const next = [...prev, created];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    return created;
  }, []);

  const removeStatus = useCallback((key) => {
    setStatuses((prev) => {
      const next = prev.filter((s) => s.isDefault || s.key !== key);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const resetStatuses = useCallback(() => {
    persist(DEFAULT_TASK_STATUSES);
  }, []);

  return (
    <TaskStatusContext.Provider value={{ statuses, addStatus, removeStatus, resetStatuses }}>
      {children}
    </TaskStatusContext.Provider>
  );
}

export function useTaskStatuses() {
  return useContext(TaskStatusContext);
}
