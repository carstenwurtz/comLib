import { useMemo, useState } from 'react';

export default function LoansTab({ items, currentUser, onReturnItem }) {
  const [loanFilter, setLoanFilter] = useState('all'); // 'all' | 'mine' | 'lent'
  const [returningId, setReturningId] = useState(null);

  // All items currently checked out
  const checkedOutItems = useMemo(
    () => items.filter((item) => item.status === 'checked_out'),
    [items]
  );

  // Items borrowed by the signed-in user
  const myBorrows = useMemo(
    () => checkedOutItems.filter((item) => item.borrowerId === currentUser.$id),
    [checkedOutItems, currentUser.$id]
  );

  // Items owned by the signed-in user that are currently checked out
  const lentOut = useMemo(
    () =>
      checkedOutItems.filter(
        (item) =>
          item.userId === currentUser.$id ||
          item.ownerName?.toLowerCase() === 'you'
      ),
    [checkedOutItems, currentUser.$id]
  );

  const visibleLoans = useMemo(() => {
    if (loanFilter === 'mine') return myBorrows;
    if (loanFilter === 'lent') return lentOut;
    return checkedOutItems;
  }, [loanFilter, checkedOutItems, myBorrows, lentOut]);

  const handleReturn = async (item) => {
    setReturningId(item.$id);
    try {
      await onReturnItem(item);
    } finally {
      setReturningId(null);
    }
  };

  // Format a fallback 14-day due date from $updatedAt if dueDate isn't stored
  const formatDueDate = (item) => {
    if (item.dueDate) return item.dueDate;
    const base = item.$updatedAt ? new Date(item.$updatedAt) : new Date();
    base.setDate(base.getDate() + 14);
    return base.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="loans-view">
      {/* Header */}
      <header className="loans-header">
        <h1 className="catalog-title">Circulation &amp; Loans</h1>
        <p className="catalog-subtitle">
          {checkedOutItems.length} currently out &middot; {myBorrows.length}{' '}
          held by you &middot; {lentOut.length} of yours borrowed
        </p>
      </header>

      {/* Filter Pills */}
      <div className="pill-row">
        <button
          type="button"
          className={`pill ${loanFilter === 'all' ? 'active-type' : ''}`}
          onClick={() => setLoanFilter('all')}
        >
          All Checked Out ({checkedOutItems.length})
        </button>
        <button
          type="button"
          className={`pill ${loanFilter === 'mine' ? 'active-type' : ''}`}
          onClick={() => setLoanFilter('mine')}
        >
          My Borrows ({myBorrows.length})
        </button>
        <button
          type="button"
          className={`pill ${loanFilter === 'lent' ? 'active-type' : ''}`}
          onClick={() => setLoanFilter('lent')}
        >
          Lent Out ({lentOut.length})
        </button>
      </div>

      {/* Empty State or Checked-Out List */}
      {visibleLoans.length === 0 ? (
        <section className="loans-empty-card">
          <div className="loans-empty-icon">🕒</div>
          <h2 className="loans-empty-title">Everything is on the shelf</h2>
          <p className="loans-empty-sub">
            Checked-out items appear here immediately with the borrower&apos;s
            name, RFID tag, and due date.
          </p>
        </section>
      ) : (
        visibleLoans.map((item) => {
          const borrowerLabel =
            item.borrowerId === currentUser.$id
              ? currentUser.name || 'You'
              : item.borrowerName || 'Library Member';

          return (
            <article className="loan-card" key={item.$id}>
              <div className="loan-card-top">
                <div style={{ minWidth: 0 }}>
                  <span className="book-genre-tag">{item.genre}</span>
                  <h3 className="book-title">{item.title}</h3>
                  <p className="book-author" style={{ marginBottom: 0 }}>
                    {item.author} &middot; Owner: {item.ownerName}
                  </p>
                </div>

                <button
                  type="button"
                  className="return-btn"
                  disabled={returningId === item.$id}
                  onClick={() => handleReturn(item)}
                >
                  {returningId === item.$id ? 'Returning...' : 'Return'}
                </button>
              </div>

              <div className="loan-meta-row">
                <span>
                  Borrower: <strong style={{ color: '#edf2ef' }}>{borrowerLabel}</strong>
                </span>
                <span className="rfid-chip">回 {item.rfid}</span>
                <span>Due: {formatDueDate(item)}</span>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
