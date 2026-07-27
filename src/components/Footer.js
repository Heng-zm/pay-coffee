import React from 'react';
import config from '../config/config';

const getContactItems = () => ([
  {
    key: 'facebook',
    href: config.social?.facebook || '#',
    icon: config.assets?.getImageUrl?.('facebook') || '/facebook.png',
    label: 'Facebook',
    fallback: 'f',
  },
  {
    key: 'telegramBot',
    href: config.social?.telegramBot || '#',
    icon: config.assets?.getImageUrl?.('telegramBot') || '/telegram-bot.png',
    label: 'Telegram Bot',
    fallback: 'BOT',
  },
  {
    key: 'telegramChannel',
    href: config.social?.telegramChannel || '#',
    icon: config.assets?.getImageUrl?.('telegramChannel') || '/telegram-channel.png',
    label: 'Telegram Channel',
    fallback: 'TG',
  },
  {
    key: 'telegramPersonal',
    href: config.social?.telegramPersonal || '#',
    icon: config.assets?.getImageUrl?.('telegramPersonal') || '/telegram-personal.png',
    label: 'Telegram',
    fallback: 'TG',
  },
  {
    key: 'behance',
    href: config.social?.behance || '#',
    icon: config.assets?.getImageUrl?.('behance') || '/behance.png',
    label: 'Behance',
    fallback: 'Be',
  },
]);

const parseConfiguredUrl = (href) => {
  if (!href || href === '#') return null;

  try {
    const baseUrl = typeof window !== 'undefined'
      ? window.location.origin
      : 'https://example.invalid';
    const url = new URL(href, baseUrl);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol) ? url : null;
  } catch (_error) {
    return null;
  }
};

const FooterIcon = React.memo(({ item }) => {
  const [imageFailed, setImageFailed] = React.useState(false);
  const parsedUrl = parseConfiguredUrl(item.href);
  const enabled = Boolean(parsedUrl);
  const opensNewTab = parsedUrl && ['http:', 'https:'].includes(parsedUrl.protocol);
  const className = `contact-icon-link ${item.key === 'behance' ? 'behance-link' : ''}${enabled ? '' : ' is-disabled'}`;

  const icon = (
    <>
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
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span className="contact-icon-fallback" aria-hidden="true">{item.fallback}</span>
      )}
      <span className="sr-only">{item.label}</span>
    </>
  );

  if (!enabled) {
    return (
      <span className={className} aria-label={`${item.label} link not configured`} aria-disabled="true">
        {icon}
      </span>
    );
  }

  return (
    <a
      href={item.href}
      target={opensNewTab ? '_blank' : undefined}
      rel={opensNewTab ? 'noopener noreferrer' : undefined}
      className={className}
      aria-label={item.label}
      title={item.label}
    >
      {icon}
    </a>
  );
});

FooterIcon.displayName = 'FooterIcon';

const Footer = React.memo(() => {
  const contactItems = React.useMemo(getContactItems, []);

  return (
    <footer className="footer-social icon-only-footer">
      <div>
        <div className="footer-label">Contact</div>
        <div className="footer-subtitle">OZO. DESIGNER</div>
      </div>
      <nav className="footer-links icon-only-links" aria-label="Contact links">
        {contactItems.map((item) => <FooterIcon key={item.key} item={item} />)}
      </nav>
    </footer>
  );
});

Footer.displayName = 'Footer';

export default Footer;
