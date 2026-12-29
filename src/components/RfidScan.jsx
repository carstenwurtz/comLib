import { useEffect, useRef, useState } from 'react';

export default function RfidScan({
  items,
  onToggleStatus,
  onRegisterNewTag,
}) {
  const [tagInput, setTagInput] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [recentReads, setRecentReads] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const recordRead = (rfidText) => {
    setRecentReads((prev) => {
      const filtered = prev.filter(
        (r) => r.rfid.toLowerCase() !== rfidText.toLowerCase()
      );
      return [{ rfid: rfidText, tech: 'NfcA · Ndef' }, ...filtered].slice(0, 5);
    });
  };

  const handleLookupTag = async (rawTag) => {
    const clean = rawTag.trim();
    if (!clean || busy) return;

    recordRead(clean);

    const match = items.find(
      (item) => item.rfid?.trim().toLowerCase() === clean.toLowerCase()
    );

    if (!match) {
      setFeedback({
        type: 'warn',
        message: `Unrecognized tag "${clean}".`,
        unrecognizedTag: clean,
      });
      setTagInput('');
      inputRef.current?.focus();
      return;
    }

    setBusy(true);
    const checkingOut = match.status === 'available';

    try {
      await onToggleStatus(match);
      setFeedback({
        type: 'success',
        message: `${checkingOut ? 'Checked Out' : 'Returned to shelf'}: ${match.title}`,
      });
    } catch {
      setFeedback({
        type: 'warn',
        message: `Could not update "${match.title}".`,
      });
    } finally {
      setBusy(false);
      setTagInput('');
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleLookupTag(tagInput);
  };

  return (
    <div className="scan-view">
      {/* Top Illustrated Hero Card */}
      <section className="scan-hero-card">
        <div className="scan-illustration" aria-hidden="true">
          <svg width="150" height="105" viewBox="0 0 150 105" fill="none">
            {/* Upright Book */}
            <rect x="28" y="10" width="38" height="82" rx="3" fill="#D96B27" />
            <rect x="60" y="10" width="8" height="82" rx="1" fill="#F8FAFC" />
            <rect x="33" y="16" width="23" height="70" rx="2" fill="#E67E3C" />
            {/* NFC Waves */}
            <path
              d="M73 36C78 42 78 52 73 58"
              stroke="#B45309"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M79 31C86 40 86 54 79 63"
              stroke="#B45309"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Tilted Green Book / Reader */}
            <g transform="rotate(-24 105 52)">
              <rect x="82" y="18" width="46" height="66" rx="4" fill="#1B4D3E" />
              <rect x="87" y="23" width="36" height="56" rx="2" fill="#256652" />
              <circle cx="105" cy="46" r="9" fill="#D97736" />
              <rect x="93" y="61" width="24" height="4" rx="2" fill="#A7F3D0" />
            </g>
          </svg>
        </div>

        <h2 className="scan-hero-title">Ready to read tag</h2>
        <p className="scan-hero-sub">
          Reading a cataloged tag opens instant checkout or return. Unrecognized
          tags can be registered as a new item.
        </p>
      </section>

      {/* Enter RFID Tag Code Card */}
      <section className="scan-entry-card">
        <label htmlFor="rfid-code-input" className="scan-entry-label">
          Enter RFID Tag Code
        </label>
        <form className="scan-entry-row" onSubmit={handleSubmit}>
          <div className="scan-code-box">
            <span className="scan-code-icon">⊞</span>
            <input
              id="rfid-code-input"
              ref={inputRef}
              type="text"
              placeholder="e.g. RF-04A8B2"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              disabled={busy}
            />
          </div>
          <button
            type="submit"
            className={`lookup-btn ${tagInput.trim() ? 'ready' : ''}`}
            disabled={busy || !tagInput.trim()}
          >
            Look Up
          </button>
        </form>
      </section>

      {/* Status / Unrecognized Tag Banner */}
      {feedback && (
        <div className={`scan-feedback ${feedback.type}`}>
          <span>{feedback.message}</span>
          {feedback.unrecognizedTag && onRegisterNewTag && (
            <button
              type="button"
              className="pill active-group"
              onClick={() => onRegisterNewTag(feedback.unrecognizedTag)}
            >
              + Register Item
            </button>
          )}
        </div>
      )}

      {/* Quick Tag Check-In / Out */}
      {items.length > 0 && (
        <section>
          <div className="quick-tag-header">
            <h3 className="quick-tag-title">Quick Tag Check-In / Out</h3>
            <p className="quick-tag-sub">
              Tap any cataloged RFID tag below to test instant checkout or
              return.
            </p>
          </div>

          <div className="quick-tag-list">
            {items.map((item) => (
              <button
                key={item.$id}
                type="button"
                className="quick-tag-card"
                onClick={() => handleLookupTag(item.rfid)}
                disabled={busy}
              >
                <div className="quick-tag-badge">回</div>
                <div className="quick-tag-meta">
                  <div className="quick-tag-book">{item.title}</div>
                  <div className="quick-tag-status">
                    {item.status === 'available' ? 'On shelf' : 'Checked out'}{' '}
                    &middot; {item.ownerName}
                  </div>
                </div>
                <span className="quick-tag-pill">回 {item.rfid}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Physical Reads */}
      {recentReads.length > 0 && (
        <section>
          <h4 className="recent-reads-title">Recent Physical Reads</h4>
          {recentReads.map((read) => (
            <button
              key={read.rfid}
              type="button"
              className="recent-read-card"
              onClick={() => handleLookupTag(read.rfid)}
            >
              <div>
                <div className="recent-read-rfid">{read.rfid}</div>
                <div className="recent-read-tech">{read.tech}</div>
              </div>
              <span className="tap-open-label">Tap to open</span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
