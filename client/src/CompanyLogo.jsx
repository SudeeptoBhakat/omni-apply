import { useState } from 'react';

export default function CompanyLogo({ name, logoUrl }) {
  const [failed, setFailed] = useState(false);
  const initial = (name || '?').trim().charAt(0).toUpperCase();

  if (logoUrl && !failed) {
    return (
      <img
        className="company-logo"
        src={logoUrl}
        alt=""
        width={28}
        height={28}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span className="company-logo company-logo-fallback" aria-hidden="true">
      {initial}
    </span>
  );
}
