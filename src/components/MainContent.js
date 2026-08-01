import React from 'react';
import QRCode from './QRCode';
import PaymentButtons from './PaymentButtons';

const MainContent = ({ isOnline = true }) => (
  <main className="content">
    <section className="payment-panel" aria-label="Payment QR and bank buttons">
      <div className="qr-panel">
        <QRCode />
      </div>

      <PaymentButtons isOnline={isOnline} />
    </section>

    {!isOnline && (
      <div className="offline-notice" role="alert">
        <span aria-hidden="true">⚠️</span>
        <span>No internet connection. Bank links are temporarily unavailable.</span>
      </div>
    )}
  </main>
);

export default MainContent;
