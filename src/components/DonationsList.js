import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import config from '../config/config';
import { fetchSupporters, readSupporterCache } from '../services/backendService';

const KHMER_TEXT_PATTERN = /[\u1780-\u17FF\u19E0-\u19FF]/u;
const DEFAULT_REFRESH_MS = 60000;
const MIN_REFRESH_MS = 10000;
const DEFAULT_MAX_SUPPORTERS = 100;

const hasKhmerText = (value) => KHMER_TEXT_PATTERN.test(String(value || ''));

const normalizeCurrency = (currency) => {
  const normalized = String(currency || 'USD').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(normalized) ? normalized : 'USD';
};

const safeReadSupporterCache = () => {
  try {
    const cached = readSupporterCache();
    return Array.isArray(cached) ? cached : [];
  } catch (_error) {
    return [];
  }
};

const getInitialSupporters = () => {
  if (!config.app?.showSupporters) return [];

  const cached = safeReadSupporterCache();
  if (cached.length > 0) return cached;

  return Array.isArray(config.app?.supporters) ? config.app.supporters : [];
};

const getRefreshIntervalMs = () => {
  const configuredValue = Number(config.app?.supportersRefreshMs);
  if (!Number.isFinite(configuredValue)) return DEFAULT_REFRESH_MS;

  return Math.max(MIN_REFRESH_MS, Math.floor(configuredValue));
};

const getMaxSupporters = () => {
  const configuredValue = Number(config.app?.maxSupporters);
  if (!Number.isFinite(configuredValue) || configuredValue <= 0) {
    return DEFAULT_MAX_SUPPORTERS;
  }

  return Math.floor(configuredValue);
};

const formatMoney = (amount, currency = 'USD') => {
  const parsedAmount = Number(amount);
  const safeAmount = Number.isFinite(parsedAmount) ? parsedAmount : 0;
  const safeCurrency = normalizeCurrency(currency);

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
  const [donations, setDonations] = useState(getInitialSupporters);
  const [isLoading, setIsLoading] = useState(() => donations.length === 0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const mountedRef = useRef(false);
  const hasDataRef = useRef(donations.length > 0);
  const activeControllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const donorsListRef = useRef(null);
  const scrollSettleTimerRef = useRef(null);
  const lastScrollTopRef = useRef(0);
  const lastScrollTimeRef = useRef(0);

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
      const response = await fetchSupporters({
        signal: controller.signal,
        allowCache: false,
      });

      if (
        !mountedRef.current
        || controller.signal.aborted
        || requestId !== requestIdRef.current
      ) {
        return;
      }

      if (!Array.isArray(response)) {
        throw new TypeError('Supporter API returned an invalid payload.');
      }

      hasDataRef.current = response.length > 0;
      setDonations(response);
    } catch (requestError) {
      if (
        requestError?.name === 'AbortError'
        || !mountedRef.current
        || requestId !== requestIdRef.current
      ) {
        return;
      }

      const cached = safeReadSupporterCache();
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

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadSupporters({ silent: true });
      }
    }, getRefreshIntervalMs());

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

  const validDonations = useMemo(() => (
    donations.reduce((items, item) => {
      if (!item || typeof item !== 'object') return items;

      const name = String(item.name || '').trim();
      const amount = Number(item.amount);
      if (!name || !Number.isFinite(amount) || amount <= 0) return items;

      items.push({
        ...item,
        name,
        amount,
        currency: normalizeCurrency(item.currency),
      });

      return items;
    }, [])
  ), [donations]);

  const currencyCount = useMemo(() => (
    new Set(validDonations.map((donation) => donation.currency)).size
  ), [validDonations]);

  const displayedDonations = useMemo(() => {
    const ranked = [...validDonations];

    // Raw amounts are comparable only when every item uses the same currency.
    // For mixed currencies, preserve the backend order instead of presenting
    // a misleading cross-currency ranking.
    if (currencyCount <= 1) {
      ranked.sort((a, b) => b.amount - a.amount);
    }

    return ranked.slice(0, getMaxSupporters());
  }, [currencyCount, validDonations]);

  const totalsByCurrency = useMemo(() => {
    const totals = new Map();

    validDonations.forEach((donation) => {
      totals.set(
        donation.currency,
        (totals.get(donation.currency) || 0) + donation.amount,
      );
    });

    return totals;
  }, [validDonations]);

  const totalLabel = useMemo(() => {
    if (totalsByCurrency.size === 0) return formatMoney(0, 'USD');

    if (totalsByCurrency.size === 1) {
      const [[currency, total]] = totalsByCurrency.entries();
      return formatMoney(total, currency);
    }

    return `${totalsByCurrency.size} currencies`;
  }, [totalsByCurrency]);

  const updateScrollEdges = useCallback((list) => {
    if (!list) return;

    const maxScrollTop = Math.max(0, list.scrollHeight - list.clientHeight);
    list.classList.toggle('has-scrolled', list.scrollTop > 4);
    list.classList.toggle('has-more', list.scrollTop < maxScrollTop - 4);
  }, []);

  const handleSupporterScroll = useCallback((event) => {
    const list = event.currentTarget;
    const nextScrollTop = list.scrollTop;
    const delta = nextScrollTop - lastScrollTopRef.current;
    const now = window.performance?.now?.() || Date.now();
    const elapsed = Math.max(8, now - (lastScrollTimeRef.current || now - 16));
    const velocity = delta / elapsed;

    if (Math.abs(delta) > 0.5) {
      list.dataset.scrollDirection = delta > 0 ? 'down' : 'up';
      list.classList.add('is-scrolling', 'has-scroll-motion');
      const springOffset = Math.max(-6, Math.min(6, velocity * -7));
      list.style.setProperty('--supporter-scroll-offset', `${springOffset.toFixed(2)}px`);
    }

    lastScrollTopRef.current = nextScrollTop;
    lastScrollTimeRef.current = now;
    updateScrollEdges(list);

    window.clearTimeout(scrollSettleTimerRef.current);
    scrollSettleTimerRef.current = window.setTimeout(() => {
      list.classList.remove('is-scrolling');
      list.style.setProperty('--supporter-scroll-offset', '0px');
      delete list.dataset.scrollDirection;
    }, 90);
  }, [updateScrollEdges]);

  useEffect(() => {
    const list = donorsListRef.current;
    if (!list) return undefined;

    const items = Array.from(list.querySelectorAll('.supporter-scroll-item'));
    lastScrollTopRef.current = list.scrollTop;
    lastScrollTimeRef.current = window.performance?.now?.() || Date.now();
    list.style.setProperty('--supporter-scroll-offset', '0px');
    updateScrollEdges(list);

    const reducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
    );

    if (reducedMotion || typeof window.IntersectionObserver !== 'function') {
      items.forEach((item) => item.classList.add('is-scroll-visible'));
      return undefined;
    }

    const observer = new window.IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-scroll-visible');
        observer.unobserve(entry.target);
      });
    }, {
      root: list,
      rootMargin: '6px 0px -6px',
      threshold: 0.18,
    });

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [displayedDonations, updateScrollEdges]);

  useEffect(() => () => {
    window.clearTimeout(scrollSettleTimerRef.current);
  }, []);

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
        <div
          className="supporter-stats"
          aria-label={`Supporter summary: ${validDonations.length} supporters, ${totalLabel}`}
        >
          <strong>{validDonations.length}</strong>
          <span>{totalLabel}</span>
        </div>
      </div>

      {isLoading && displayedDonations.length === 0 ? (
        <div className="supporters-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span className="sr-only">Loading supporters</span>
        </div>
      ) : displayedDonations.length === 0 ? (
        <p id="no-donations-message" className="no-donations-message">
          No supporters yet. Be the first!
        </p>
      ) : (
        <ul
          id="donors-list"
          ref={donorsListRef}
          className="donors-list"
          onScroll={handleSupporterScroll}
        >
          {displayedDonations.map((donation, index) => {
            const amount = formatMoney(donation.amount, donation.currency);
            const popupId = `supporter-popup-${donation.id || index}`;
            const key = donation.id || `${donation.name}-${donation.amount}-${index}`;
            const nameHasKhmer = hasKhmerText(donation.name);
            const nameClassName = `donor-name${nameHasKhmer ? ' khmer-text' : ''}`;

            return (
              <li
                key={key}
                className="donor-item supporter-scroll-item"
                style={{
                  '--item-index': index,
                  '--item-delay': `${Math.min(index, 8) * 24}ms`,
                }}
              >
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
