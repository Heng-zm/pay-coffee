import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import config from '../config/config';
import PaymentLauncherDrawer from './PaymentLauncherDrawer';

const BankIcon = React.memo(({ src, fallback, alt }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <span className="bank-icon-wrap" aria-hidden="true">
      {src && !failed && (
        <img
          className="bank-icon"
          src={src}
          alt={alt}
          width="30"
          height="30"
          loading="lazy"
          decoding="async"
          draggable="false"
          onError={() => setFailed(true)}
        />
      )}
      {(failed || !src) && <span className="bank-icon-fallback">{fallback}</span>}
    </span>
  );
});

BankIcon.displayName = 'BankIcon';

const BLOCKED_PROTOCOL_PATTERN = /^(?:javascript|data|vbscript|file)$/i;

const isSafeLaunchUrl = (value = '') => {
  if (!value || typeof value !== 'string') return false;

  try {
    const url = new URL(value, window.location.origin);
    const protocolName = url.protocol.replace(/:$/, '');
    return Boolean(protocolName) && !BLOCKED_PROTOCOL_PATTERN.test(protocolName);
  } catch (_error) {
    return false;
  }
};

const launchInCurrentContext = (url) => {
  const launcher = document.createElement('a');
  launcher.href = url;
  launcher.target = '_self';
  launcher.rel = 'noopener';
  launcher.setAttribute('aria-hidden', 'true');
  launcher.style.display = 'none';

  document.body.appendChild(launcher);
  launcher.click();
  launcher.remove();
};

const PaymentButtons = React.memo(({ onPaymentStart, paymentInProgress = false, isOnline = true }) => {
  const [selectedBank, setSelectedBank] = useState(null);

  const banks = useMemo(() => ([
    {
      id: 'open-aba-scanner-btn',
      className: 'aba-pay-btn',
      name: 'ABA PAY',
      method: 'ABA',
      helper: 'Open ABA app',
      url: config.payment?.aba?.url || '',
      icon: config.assets?.getImageUrl?.('aba') || '/aba.PNG',
      fallback: 'ABA',
      alt: 'ABA Bank icon',
    },
    {
      id: 'open-acleda-scanner-btn',
      className: 'acleda-pay-btn',
      name: 'ACLEDA PAY',
      method: 'ACLEDA',
      helper: 'Open ACLEDA app',
      url: config.payment?.acleda?.fullUrl || '',
      icon: config.assets?.getImageUrl?.('acleda') || '/acleda.PNG',
      fallback: 'A',
      alt: 'ACLEDA Bank icon',
    },
    {
      id: 'open-wing-scanner-btn',
      className: 'wing-pay-btn',
      name: 'WING PAY',
      method: 'Wing Bank',
      helper: 'Open Wing app',
      url: config.payment?.wing?.url || '',
      icon: config.assets?.getImageUrl?.('wing') || '/wing.png',
      fallback: 'W',
      alt: 'Wing Bank icon',
    },
  ]), []);

  useEffect(() => {
    if (!isOnline) setSelectedBank(null);
  }, [isOnline]);

  const getDisabledReason = useCallback((bank) => {
    if (!isOnline) return 'offline';
    if (paymentInProgress) return 'another payment app is opening';
    if (!bank.url) return 'payment link not configured';
    if (!isSafeLaunchUrl(bank.url)) return 'invalid payment link';
    return '';
  }, [isOnline, paymentInProgress]);

  const content = useCallback((bank) => (
    <>
      <BankIcon src={bank.icon} fallback={bank.fallback} alt={bank.alt} />
      <span className="bank-button-text">
        <strong>{bank.name}</strong>
        <small>{bank.helper}</small>
      </span>
      <span className="button-arrow" aria-hidden="true">›</span>
    </>
  ), []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedBank(null);
  }, []);

  const handleBankClick = useCallback((bank) => {
    // Commit the drawer immediately, then launch the URL during this same
    // trusted user click. This avoids a second confirmation click while
    // preserving the in-page launcher status if the app cannot open.
    flushSync(() => {
      setSelectedBank(bank);
    });

    onPaymentStart?.({ method: bank.method, url: bank.url });
    launchInCurrentContext(bank.url);
  }, [onPaymentStart]);

  return (
    <div className="payment-actions">
      <div className="instructions">
        <div className="scan-text">SCAN TO PAY</div>
        <div className="or-text">OR OPEN YOUR BANK APP</div>
      </div>

      <div className="payment-button-grid" aria-busy={paymentInProgress}>
        {banks.map((bank) => {
          const disabledReason = getDisabledReason(bank);

          return (
            <button
              key={bank.id}
              id={bank.id}
              className={`bank-scanner-link ${bank.className}${disabledReason ? ' disabled' : ''}`}
              aria-label={disabledReason
                ? `Pay with ${bank.method}: ${disabledReason}`
                : `Open ${bank.method} payment app`}
              title={disabledReason || `Open ${bank.method} payment app`}
              disabled={Boolean(disabledReason)}
              type="button"
              onClick={() => handleBankClick(bank)}
            >
              {content(bank)}
            </button>
          );
        })}
      </div>

      <p className="payment-disclaimer">
        Confirm the recipient and amount inside your bank app before paying.
      </p>

      <PaymentLauncherDrawer
        key={selectedBank?.id || 'payment-launcher'}
        bank={selectedBank}
        open={Boolean(selectedBank)}
        onClose={handleCloseDrawer}
      />
    </div>
  );
});

PaymentButtons.displayName = 'PaymentButtons';

export default PaymentButtons;
