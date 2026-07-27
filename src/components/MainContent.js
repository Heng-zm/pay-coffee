import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from './QRCode';
import PaymentButtons from './PaymentButtons';

const MainContent = ({ isOnline = true }) => {
  const [handoff, setHandoff] = useState({ active: false, message: '' });
  const statusTimeoutRef = useRef(null);
  const mountedRef = useRef(false);
  const paymentGuardRef = useRef(false);

  const clearStatusTimer = useCallback(() => {
    if (statusTimeoutRef.current) {
      window.clearTimeout(statusTimeoutRef.current);
      statusTimeoutRef.current = null;
    }
  }, []);

  const handlePaymentStart = useCallback(({ method } = {}) => {
    if (paymentGuardRef.current) return;

    paymentGuardRef.current = true;
    clearStatusTimer();
    const bankName = method || 'bank';
    setHandoff({ active: true, message: `Opening the ${bankName} payment link…` });

    statusTimeoutRef.current = window.setTimeout(() => {
      paymentGuardRef.current = false;
      if (!mountedRef.current) return;

      setHandoff({
        active: false,
        message: `Continue in ${bankName} if the app or payment page opened.`,
      });

      statusTimeoutRef.current = window.setTimeout(() => {
        if (mountedRef.current) setHandoff({ active: false, message: '' });
      }, 4500);
    }, 1400);
  }, [clearStatusTimer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      paymentGuardRef.current = false;
      clearStatusTimer();
    };
  }, [clearStatusTimer]);

  useEffect(() => {
    if (!isOnline) {
      paymentGuardRef.current = false;
      clearStatusTimer();
      setHandoff({ active: false, message: '' });
    }
  }, [clearStatusTimer, isOnline]);

  return (
    <main className="content">
      <section className="payment-panel" aria-label="Payment QR and bank buttons">
        <div className="qr-panel">
          <QRCode />
        </div>

        <PaymentButtons
          onPaymentStart={handlePaymentStart}
          paymentInProgress={handoff.active}
          isOnline={isOnline}
        />
      </section>

      {handoff.message && (
        <div
          className={`payment-status ${handoff.active ? 'processing' : 'ready'}`}
          role="status"
          aria-live="polite"
        >
          {handoff.active && <div className="spinner" aria-hidden="true" />}
          <span>{handoff.message}</span>
        </div>
      )}

      {!isOnline && (
        <div className="offline-notice" role="alert">
          <span aria-hidden="true">⚠️</span>
          <span>No internet connection. Bank links are temporarily unavailable.</span>
        </div>
      )}
    </main>
  );
};

export default MainContent;
