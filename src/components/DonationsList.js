import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import config from '../config/config';
import { fetchSupporters, readSupporterCache } from '../services/backendService';

const KHMER_TEXT_PATTERN = /[\u1780-\u17FF\u19E0-\u19FF]/u;

const hasKhmerText = (value) => KHMER_TEXT_PATTERN.test(String(value || ''));

const getInitialSupporters = () => {
  const cached = readSupporterCache();
  if (cached.length > 0) return cached;
  return Array.isArray(config.app?.supporters) ? config.app.supporters : [];
};

const formatMoney = (amount, currency = 'USD') => {
  const parsedAmount = Number(amount || 0);
  const safeAmount = Number.isFinite(parsedAmount) ? parsedAmount : 0;
  const safeCurrency = /^[A-Z]{3}$/.test(String(currency || '').toUpperCase())
    ? String(currency).toUpperCase()
    : 'USD';

  if (safeCurrency === 'KHR') {
    const formattedRiel = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(safeAmount);

    return `៛ ${formattedRiel}`;
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch (_error) {
    return `${safeCurrency} ${safeAmount.toFixed(2)}`;
  }
};

const SupporterAvatar = React.memo(({ name, avatarUrl }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const initial = String(name || '').trim().charAt(0).toUpperCase() || '?';
  const showImage = Boolean(avatarUrl) && !imageFailed;

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  return (
    <span className="supporter-avatar" aria-hidden="true">
      {showImage && (
        <img
          src={avatarUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      )}
      {!showImage && <span>{initial}</span>}
    </span>
  );
});

SupporterAvatar.displayName = 'SupporterAvatar';

const DonationsList = ({ isOnline = true }) => {
  const initialSupportersRef = useRef(getInitialSupporters());
  const [donations, setDonations] = useState(initialSupportersRef.current);
  const [isLoading, setIsLoading] = useState(initialSupportersRef.current.length === 0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const mountedRef = useRef(false);
  const hasDataRef = useRef(initialSupportersRef.current.length > 0);
  const activeControllerRef = useRef(null);
  const requestIdRef = useRef(0);

  const loadSupporters = useCallback(async ({ silent = false } = {}) => {
    if (!isOnline) {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
      return;
    }

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;
    const requestId = ++requestIdRef.current;

    if (mountedRef.current) {
      if (silent) setIsRefreshing(true);
      else if (!hasDataRef.current) setIsLoading(true);
    }

    try {
      const rows = await fetchSupporters({ signal: controller.signal, allowCache: false });
      if (
        !mountedRef.current
        || controller.signal.aborted
        || requestId !== requestIdRef.current
      ) {
        return;
      }

      hasDataRef.current = rows.length > 0;
      setDonations(rows);
    } catch (requestError) {
      if (
        requestError?.name === 'AbortError'
        || !mountedRef.current
        || requestId !== requestIdRef.current
      ) {
        return;
      }

      const cached = readSupporterCache();
      if (cached.length > 0) {
        hasDataRef.current = true;
        setDonations(cached);
      }
    } finally {
      if (requestId === requestIdRef.current && mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [isOnline]);

  useEffect(() => {
    if (!config.app?.showSupporters) return undefined;

    mountedRef.current = true;
    loadSupporters();

    const refreshMs = Math.max(10000, Number(config.app?.supportersRefreshMs || 60000));
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadSupporters({ silent: true });
      }
    }, refreshMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadSupporters({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadSupporters]);

  const sortedDonations = useMemo(() => (
    [...donations]
      .filter((item) => item?.name && Number(item.amount) > 0)
      .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0))
      .slice(0, config.app?.maxSupporters || 100)
  ), [donations]);

  const totalsByCurrency = useMemo(() => {
    const totals = new Map();
    sortedDonations.forEach((donation) => {
      const currency = String(donation.currency || 'USD').toUpperCase();
      totals.set(currency, (totals.get(currency) || 0) + Number(donation.amount || 0));
    });
    return totals;
  }, [sortedDonations]);

  const totalLabel = useMemo(() => {
    if (totalsByCurrency.size === 0) return formatMoney(0, 'USD');
    if (totalsByCurrency.size === 1) {
      const [[currency, total]] = totalsByCurrency.entries();
      return formatMoney(total, currency);
    }
    return `${totalsByCurrency.size} currencies`;
  }, [totalsByCurrency]);

  if (!config.app?.showSupporters) return null;

  return (
    <section
      id="supporter-list-section"
      className="donations-list-section animate-in"
      aria-labelledby="supporters-title"
      aria-busy={isLoading || isRefreshing}
    >
      <div className="donations-header">
        <div>
          <span className="section-kicker">Community</span>
          <h2 id="supporters-title" className="donations-list-title">SUPPORTERS</h2>
        </div>
        <div className="supporter-stats" aria-label="Supporter summary">
          <strong>{sortedDonations.length}</strong>
          <span>{totalLabel}</span>
        </div>
      </div>

      {isLoading && sortedDonations.length === 0 ? (
        <div className="supporters-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span className="sr-only">Loading supporters</span>
        </div>
      ) : sortedDonations.length === 0 ? (
        <p id="no-donations-message" className="no-donations-message">
          No supporters yet. Be the first!
        </p>
      ) : (
        <ul id="donors-list" className="donors-list">
          {sortedDonations.map((donation, index) => {
            const amount = formatMoney(donation.amount, donation.currency);
            const popupId = `supporter-popup-${donation.id || index}`;
            const key = donation.id || `${donation.name}-${donation.amount}-${index}`;
            const nameHasKhmer = hasKhmerText(donation.name);
            const nameClassName = `donor-name${nameHasKhmer ? ' khmer-text' : ''}`;
            const popupNameClassName = `popup-supporter-name${nameHasKhmer ? ' khmer-text' : ''}`;

            return (
              <li key={key} className="donor-item" style={{ '--item-index': index }}>
                <span className="donor-rank">#{index + 1}</span>
                <SupporterAvatar name={donation.name} avatarUrl={donation.avatarUrl} />
                <span
                  className={nameClassName}
                  lang={nameHasKhmer ? 'km' : undefined}
                  tabIndex={0}
                  aria-describedby={popupId}
                >
                  {donation.name}
                  <span className="supporter-popup" id={popupId} role="tooltip">
                    <span className="popup-supporter-copy">
                      <span
                        className={popupNameClassName}
                        lang={nameHasKhmer ? 'km' : undefined}
                      >
                        {donation.name}
                      </span>
                      {donation.message && (
                        <span className="popup-supporter-message">{donation.message}</span>
                      )}
                      {donation.paymentMethod && (
                        <span className="popup-supporter-method">Via {donation.paymentMethod}</span>
                      )}
                    </span>
                    <span className="popup-supporter-amount">{amount}</span>
                  </span>
                </span>
                <span className="donation-amount">{amount}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default DonationsList;
