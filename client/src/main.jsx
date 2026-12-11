import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/allura/400.css';
import './styles/global.css';
import App from './App';
import { AuthProvider, CartProvider, ConfigProvider, ToastProvider } from './context/Store';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ConfigProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </ConfigProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
);
