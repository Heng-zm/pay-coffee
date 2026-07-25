import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import config from '../config/config';
import { fetchSupporters, readSupporterCache } from '../services/supportersService';

const getInitialSupporters = () => {
  const cached = readSupporterCache();
  if (cached.length > 0) return cached;
  return Array.isArray(config.app?.supporters) ? config.app.supporters : [];
};

const formatMoney = (amount, currency = 'USD') => {
  const safeAmount = Number(amount || 0);
  const safeCurrency = /^[A-Z]{3}$/.test(String(currency || '').toUpperCase())
    ? String(currency).toUpperCase()
    : 'USD';

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      maximumFractionDigits: safeCurrency === 'KHR' ? 0 : 2,
    }).format(Number.isFinite(safeAmount) ? safeAmount : 0);
  } catch (_error) {
    return `${safeCurrency} ${(Number.isFinite(safeAmount) ? safeAmount : 0).toFixed(2)}`;
  }
};

const DonationsList = ({ isOnline = true }) => {
  const initialSupportersRef = useRef(getInitialSupporters());
  const [donations, setDonations] = useState(initialSupportersRef.current);
  const [isLoading, setIsLoading] = useState(initialSupportersRef.current.length === 0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const mountedRef = useRef(false);
  const hasDataRef = useRef(initialSupportersRef.current.length > 0);
  const requestInFlightRef = useRef(false);
  const requestIdRef = useRef(0);

  const loadSupporters = useCallback(async ({ signal, silent = false } = {}) => {
    if (requestInFlightRef.current) return;

    if (!isOnline) {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
        setError('You are offline. Showing saved supporters when available.');
      }
      return;
    }

    requestInFlightRef.current = true;
    const requestId = ++requestIdRef.current;
    if (mountedRef.current) {
      if (silent) setIsRefreshing(true);
      else if (!hasDataRef.current) setIsLoading(true);
    }

    try {
      const rows = await fetchSupporters({ signal, allowCache: false });
      if (!mountedRef.current || signal?.aborted) return;
      hasDataRef.current = rows.length > 0;
      setDonations(rows);
      setLastUpdatedAt(new Date());
      setError('');
    } catch (requestError) {
      if (requestError?.name === 'AbortError') return;

      if (!mountedRef.current) return;
      const cached = readSupporterCache();
      if (cached.length > 0) {
        hasDataRef.current = true;
        setDonations(cached);
      }
      setError('Unable to refresh supporters. Showing the latest saved data.');
    } finally {
      if (requestId === requestIdRef.current) {
        requestInFlightRef.current = false;
        if (mountedRef.current && !signal?.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    }
  }, [isOnline]);

  useEffect(() => {
    if (!config.app?.showSupporters) return undefined;

    mountedRef.current = true;
    const controller = new AbortController();
    loadSupporters({ signal: controller.signal });

    const refreshMs = Math.max(10000, Number(config.app?.supportersRefreshMs || 60000));
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadSupporters({ silent: true });
      }
    }, refreshMs);

    const handleOnline = () => loadSupporters({ silent: true });
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadSupporters({ silent: true });
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      requestInFlightRef.current = false;
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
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

  const handleRetry = useCallback(() => {
    loadSupporters({ silent: donations.length > 0 });
  }, [donations.length, loadSupporters]);

  const statusText = useMemo(() => {
    if (!isOnline) return 'Offline';
    if (isLoading) return 'Loading live data…';
    if (isRefreshing) return 'Refreshing…';
    if (lastUpdatedAt) {
      return `Updated ${lastUpdatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    return 'Live from backend';
  }, [isLoading, isOnline, isRefreshing, lastUpdatedAt]);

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

      <div className="supporters-meta" aria-live="polite">
        <span className={`supporters-status-dot ${isOnline ? 'is-online' : 'is-offline'}`} aria-hidden="true" />
        <span>{statusText}</span>
        <button
          type="button"
          className="supporters-refresh-button"
          onClick={handleRetry}
          disabled={isLoading || isRefreshing || !isOnline}
          aria-label="Refresh supporters"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="supporters-error" role="status">
          <span>{error}</span>
          {isOnline && (
            <button type="button" onClick={handleRetry} disabled={isLoading || isRefreshing}>
              Try again
            </button>
          )}
        </div>
      )}

      {isLoading && sortedDonations.length === 0 ? (
        <div className="supporters-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span>Loading supporters…</span>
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
            const initial = String(donation.name).trim().charAt(0).toUpperCase() || '?';

            return (
              <li key={key} className="donor-item" style={{ '--item-index': index }}>
                <span className="donor-rank">#{index + 1}</span>
                <span className="supporter-avatar" aria-hidden="true">
                  {donation.avatarUrl ? (
                    <img
                      src={donation.avatarUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                        event.currentTarget.nextElementSibling?.removeAttribute('hidden');
                      }}
                    />
                  ) : null}
                  <span hidden={Boolean(donation.avatarUrl)}>{initial}</span>
                </span>
                <span className="donor-name" tabIndex={0} aria-describedby={popupId}>
                  {donation.name}
                  <span className="supporter-popup" id={popupId} role="tooltip">
                    <span className="popup-supporter-copy">
                      <span className="popup-supporter-name">{donation.name}</span>
                      {donation.message && <span className="popup-supporter-message">{donation.message}</span>}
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
