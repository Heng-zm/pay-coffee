import React from 'react';
import config from '../config/config';

const CONTACT_ITEMS = [
  {
    key: 'facebook',
    href: () => config.social?.facebook,
    icon: () => config.assets?.getImageUrl?.('facebook') || '/facebook.png',
    label: 'Facebook',
    fallback: 'f',
  },
  {
    key: 'telegramBot',
    href: () => config.social?.telegramBot,
    icon: () => config.assets?.getImageUrl?.('telegramBot') || '/telegram-bot.png',
    label: 'Telegram Bot',
    fallback: 'TG',
  },
  {
    key: 'telegramChannel',
    href: () => config.social?.telegramChannel,
    icon: () => config.assets?.getImageUrl?.('telegramChannel') || '/telegram-channel.png',
    label: 'Telegram Channel',
    fallback: 'TG',
  },
  {
    key: 'telegramPersonal',
    href: () => config.social?.telegramPersonal,
    icon: () => config.assets?.getImageUrl?.('telegramPersonal') || '/telegram-personal.png',
    label: 'Telegram',
    fallback: 'TG',
  },
  {
    key: 'behance',
    href: () => config.social?.behance,
    icon: () => config.assets?.getImageUrl?.('behance') || '/behance.png',
    label: 'Behance',
    fallback: 'Be',
  },
];

const isConfiguredLink = (href) => {
  if (!href || href === '#') return false;

  try {
    const baseUrl = typeof window !== 'undefined'
      ? window.location.origin
      : 'https://example.invalid';
    const url = new URL(href, baseUrl);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
  } catch (_error) {
    return false;
  }
};

const getConfiguredContactItems = () => CONTACT_ITEMS
  .map((item) => ({
    ...item,
    href: item.href() || '',
    icon: item.icon() || '',
  }))
  .filter((item) => isConfiguredLink(item.href));

const FooterIcon = React.memo(({ item }) => {
  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [item.icon]);

  return (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      className="contact-icon-link"
      data-platform={item.key}
      aria-label={item.label}
      title={item.label}
    >
      <span className="contact-icon-inner" aria-hidden="true">
        {!imageFailed && item.icon ? (
          <img
            src={item.icon}
            alt=""
            aria-hidden="true"
            className="contact-icon-img"
            loading="lazy"
            decoding="async"
            width="24"
            height="24"
            draggable="false"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span className="contact-icon-fallback" aria-hidden="true">
            {item.fallback}
          </span>
        )}
      </span>
      <span className="contact-icon-tooltip" aria-hidden="true">
        {item.label}
      </span>
    </a>
  );
});

FooterIcon.displayName = 'FooterIcon';

const Footer = React.memo(() => {
  const contactItems = React.useMemo(getConfiguredContactItems, []);

  if (contactItems.length === 0) return null;

  return (
    <footer className="footer-social icon-only-footer">
      <div className="footer-copy">
        <div className="footer-label">Contact</div>
        <div className="footer-subtitle">OZO. DESIGNER</div>
      </div>
      <nav className="footer-links icon-only-links" aria-label="Contact links">
        {contactItems.map((item) => (
          <FooterIcon key={item.key} item={item} />
        ))}
      </nav>
    </footer>
  );
});

Footer.displayName = 'Footer';

export default Footer;
