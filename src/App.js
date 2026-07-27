import React, { useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import MoneyRain from './components/MoneyRain';
import MainContent from './components/MainContent';
import DonationsList from './components/DonationsList';
import Footer from './components/Footer';
import { validateConfig } from './config/config';
import { sendWebsiteOpenNotification } from './services/telegramVisitService';
import './style.css';

function App() {
  const notificationStartedRef = useRef(false);
  const [isOnline, setIsOnline] = useState(() => (
    typeof navigator !== 'undefined' ? navigator.onLine : true
  ));
  const [configValid] = useState(() => validateConfig());

  useEffect(() => {
    if (!configValid || !isOnline || notificationStartedRef.current) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      if (notificationStartedRef.current) return;
      notificationStartedRef.current = true;

      sendWebsiteOpenNotification().then((sent) => {
        if (!sent) notificationStartedRef.current = false;
      }).catch(() => {
        notificationStartedRef.current = false;
      });
    }, 700);

    return () => window.clearTimeout(timer);
  }, [configValid, isOnline]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div
      className={`container${!isOnline ? ' offline' : ''}${!configValid ? ' config-invalid' : ''}`}
      id="payment-container"
    >
      <MoneyRain />
      <Header />

      {!configValid && (
        <div className="config-warning" role="alert">
          Payment configuration needs attention. Some payment buttons may be unavailable.
        </div>
      )}

      <MainContent isOnline={isOnline} />
      <DonationsList isOnline={isOnline} />
      <Footer />
    </div>
  );
}

export default App;
