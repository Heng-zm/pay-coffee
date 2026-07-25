import React from 'react';
import config from '../config/config';

const Header = React.memo(({ isOnline = true }) => {
  const [stickerFailed, setStickerFailed] = React.useState(false);
  const stickerSrc = config.assets?.getImageUrl?.('moneySticker') || '/money.png';

  return (
    <header className="header no-timer-header">
      <div className="header-main">
        <div className="header-brand-block">
          <span className="header-eyebrow">Donation Page</span>
          <span className="header-brand">OZO. DESIGNER</span>
          <span className="header-khqr-logo" aria-label="KHQR payment supported">KHQR</span>
        </div>

        <div className="header-right-zone">
          <span
            className={`connection-indicator ${isOnline ? 'online' : 'offline'}`}
            role="status"
            aria-live="polite"
            title={isOnline ? 'Internet connection available' : 'No internet connection'}
          >
            <span className="connection-dot" aria-hidden="true" />
            {isOnline ? 'Online' : 'Offline'}
          </span>

          {!stickerFailed && stickerSrc && (
            <img
              src={stickerSrc}
              alt=""
              className="header-money-sticker"
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              width="112"
              height="112"
              draggable="false"
              onError={() => setStickerFailed(true)}
            />
          )}
        </div>
      </div>
    </header>
  );
});

Header.displayName = 'Header';

export default Header;
