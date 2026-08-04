import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import MoneyRain from './components/MoneyRain';
import TimeBackground from './components/TimeBackground';
import WeatherRain from './components/WeatherRain';
import MainContent from './components/MainContent';
import CelebrationPopup from './components/CelebrationPopup';
import useAppearance from './hooks/useAppearance';
import { validateConfig } from './config/config';
import { sendWebsiteOpenNotification } from './services/telegramVisitService';
import './style.css';

const DonationsList = lazy(() => import('./components/DonationsList'));
const Footer = lazy(() => import('./components/Footer'));

const scheduleWhenIdle = (callback) => {
  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(callback, { timeout: 1200 });
    return () => window.cancelIdleCallback?.(idleId);
  }

  const timeoutId = window.setTimeout(callback, 0);
  return () => window.clearTimeout(timeoutId);
};

const SupportersPlaceholder = () => (
  <section
    className="deferred-supporters-placeholder"
    aria-label="Supporters are loading"
    aria-busy="true"
  >
    <div className="deferred-placeholder-heading" />
    <div className="supporter-skeleton-row">
      <span className="supporter-skeleton-avatar" />
      <span className="supporter-skeleton-copy">
        <span />
        <span />
      </span>
      <span className="supporter-skeleton-amount" />
    </div>
    <div className="supporter-skeleton-row">
      <span className="supporter-skeleton-avatar" />
      <span className="supporter-skeleton-copy">
        <span />
        <span />
      </span>
      <span className="supporter-skeleton-amount" />
    </div>
    <div className="supporter-skeleton-row">
      <span className="supporter-skeleton-avatar" />
      <span className="supporter-skeleton-copy">
        <span />
        <span />
      </span>
      <span className="supporter-skeleton-amount" />
    </div>
  </section>
);

const FooterPlaceholder = () => (
  <div className="deferred-footer-placeholder" aria-hidden="true" />
);

function App() {
  const notificationStartedRef = useRef(false);
  const deferredSectionsRef = useRef(null);
  const glassPointerFrameRef = useRef(null);
  const glassPointerUsesTimeoutRef = useRef(false);
  const pendingGlassPointerRef = useRef(null);
  const [loadDeferredSections, setLoadDeferredSections] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (
    typeof navigator !== 'undefined' ? navigator.onLine : true
  ));
  const [configValid] = useState(() => validateConfig());
  const [celebration, setCelebration] = useState({
    open: false,
    title: 'Thank you so much!',
    message: 'Your support means a lot to OZO. DESIGNER.',
  });
  const appearance = useAppearance();

  const cancelGlassPointerFrame = useCallback(() => {
    if (glassPointerFrameRef.current === null) return;

    if (glassPointerUsesTimeoutRef.current) {
      window.clearTimeout(glassPointerFrameRef.current);
    } else {
      window.cancelAnimationFrame?.(glassPointerFrameRef.current);
    }

    glassPointerFrameRef.current = null;
    glassPointerUsesTimeoutRef.current = false;
  }, []);

  const handleGlassPointerMove = useCallback((event) => {
    if (event.pointerType === 'touch') return;

    const surface = event.currentTarget;
    const x = Math.max(0, Math.min(100, (event.clientX / window.innerWidth) * 100));
    const y = Math.max(0, Math.min(100, (event.clientY / window.innerHeight) * 100));
    pendingGlassPointerRef.current = { surface, x, y };

    if (glassPointerFrameRef.current !== null) return;

    const paintGlassHighlight = () => {
      const pending = pendingGlassPointerRef.current;
      if (pending) {
        pending.surface.style.setProperty('--glass-x', `${pending.x.toFixed(1)}%`);
        pending.surface.style.setProperty('--glass-y', `${pending.y.toFixed(1)}%`);
      }

      pendingGlassPointerRef.current = null;
      glassPointerFrameRef.current = null;
      glassPointerUsesTimeoutRef.current = false;
    };

    if (typeof window.requestAnimationFrame === 'function') {
      glassPointerFrameRef.current = window.requestAnimationFrame(paintGlassHighlight);
    } else {
      glassPointerUsesTimeoutRef.current = true;
      glassPointerFrameRef.current = window.setTimeout(paintGlassHighlight, 16);
    }
  }, []);

  const resetGlassPointer = useCallback((event) => {
    cancelGlassPointerFrame();
    pendingGlassPointerRef.current = null;
    event.currentTarget.style.setProperty('--glass-x', '50%');
    event.currentTarget.style.setProperty('--glass-y', '0%');
  }, [cancelGlassPointerFrame]);

  const openCelebration = useCallback((detail = {}) => {
    setCelebration({
      open: true,
      title: detail.title || 'Thank you so much!',
      message: detail.message || 'Your support means a lot to OZO. DESIGNER.',
    });
  }, []);

  const closeCelebration = useCallback(() => {
    setCelebration((current) => ({ ...current, open: false }));
  }, []);

  useEffect(() => {
    const handleCelebration = (event) => openCelebration(event.detail || {});
    window.addEventListener('ozo:celebrate', handleCelebration);
    return () => window.removeEventListener('ozo:celebrate', handleCelebration);
  }, [openCelebration]);

  useEffect(() => {
    if (!configValid || notificationStartedRef.current) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      if (notificationStartedRef.current) return;
      notificationStartedRef.current = true;
      Promise.resolve(sendWebsiteOpenNotification()).catch(() => undefined);
    }, 700);

    return () => window.clearTimeout(timer);
  }, [configValid]);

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

  useEffect(() => {
    if (loadDeferredSections) return undefined;

    const deferredSections = deferredSectionsRef.current;
    let cancelScheduledLoad = null;

    const beginDeferredLoad = () => {
      cancelScheduledLoad?.();
      cancelScheduledLoad = scheduleWhenIdle(() => {
        setLoadDeferredSections(true);
      });
    };

    if (!deferredSections || typeof window.IntersectionObserver !== 'function') {
      beginDeferredLoad();
      return () => cancelScheduledLoad?.();
    }

    const observer = new window.IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      beginDeferredLoad();
    }, {
      root: null,
      rootMargin: '240px 0px',
      threshold: 0.01,
    });

    observer.observe(deferredSections);

    return () => {
      observer.disconnect();
      cancelScheduledLoad?.();
    };
  }, [loadDeferredSections]);

  useEffect(() => () => {
    cancelGlassPointerFrame();
    pendingGlassPointerRef.current = null;
  }, [cancelGlassPointerFrame]);

  return (
    <>
      <TimeBackground />
      <WeatherRain />
      <div
        className={`container${!isOnline ? ' offline' : ''}${!configValid ? ' config-invalid' : ''}`}
        id="payment-container"
        onPointerMove={handleGlassPointerMove}
        onPointerLeave={resetGlassPointer}
      >
        <MoneyRain
          theme={appearance.animationTheme}
          paused={celebration.open}
          className="container-particle-overlay"
        />

        <Header />

        {!configValid && (
          <div className="config-warning" role="alert">
            Payment configuration needs attention. Some payment buttons may be unavailable.
          </div>
        )}

        <div className="payment-area-observer">
          <MainContent isOnline={isOnline} />
        </div>

        <div className="deferred-supporters-slot" ref={deferredSectionsRef}>
          {loadDeferredSections ? (
            <Suspense fallback={<SupportersPlaceholder />}>
              <DonationsList isOnline={isOnline} />
            </Suspense>
          ) : (
            <SupportersPlaceholder />
          )}
        </div>

        {loadDeferredSections ? (
          <Suspense fallback={<FooterPlaceholder />}>
            <Footer />
          </Suspense>
        ) : (
          <FooterPlaceholder />
        )}
      </div>

      <CelebrationPopup
        open={celebration.open}
        title={celebration.title}
        message={celebration.message}
        onClose={closeCelebration}
      />
    </>
  );
}

export default App;
