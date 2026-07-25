import React, { useMemo, useState } from 'react';
import config from '../config/config';

const QRCode = React.memo(() => {
  const [imageFailed, setImageFailed] = useState(false);
  const qrCodeUrl = useMemo(() => config.assets?.getImageUrl?.('qr') || '', []);

  return (
    <figure className="qr-code-container">
      <div className="qr-glow" aria-hidden="true" />
      {qrCodeUrl && !imageFailed ? (
        <img
          className="qr-code-img"
          src={qrCodeUrl}
          alt="KHQR payment QR code"
          width="360"
          height="360"
          fetchPriority="high"
          loading="eager"
          decoding="async"
          draggable="false"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="qr-fallback-card" role="img" aria-label="KHQR image is not configured">
          <div>
            <strong>KHQR</strong>
            <span>Add the QR image to public/qr.PNG or set REACT_APP_QR_IMAGE_URL.</span>
          </div>
        </div>
      )}
      <figcaption className="qr-caption">Scan using any KHQR-supported banking app</figcaption>
    </figure>
  );
});

QRCode.displayName = 'QRCode';

export default QRCode;
