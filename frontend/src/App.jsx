import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ColorModeProvider } from './theme/ColorModeContext';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { TaskStatusProvider } from './context/TaskStatusContext';
import AppRoutes from './routes/AppRoutes';

export function App() {
  return (
    <BrowserRouter>
      <ColorModeProvider>
        <AuthProvider>
          <NotificationProvider>
            <TaskStatusProvider>
              <AppRoutes />
            </TaskStatusProvider>
          </NotificationProvider>
        </AuthProvider>
      </ColorModeProvider>
    </BrowserRouter>
  );
}

export default App;

