import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { databases, ID, Permission, Role, Query } from '../lib/appwrite';
import RfidScan from '../components/RfidScan';
import LoansTab from '../components/LoansTab';
import './Catalog.css';


const DATABASE_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const BOOKS_COLLECTION_ID = import.meta.env.VITE_APPWRITE_BOOKS_COLLECTION_ID;

export default function Catalog() {
  const { user } = useAuth();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'book' | 'magazine'
  const [groupBy, setGroupBy] = useState('genre'); // 'all' | 'genre' | 'author' | 'status' | 'ownerName'
  const [activeTab, setActiveTab] = useState('catalog');

  // Add-item modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    title: '',
    author: '',
    genre: 'Comics',
    type: 'book',
    rfid: '',
    ownerName: 'You',
  });

	// Default 14-day due date in YYYY-MM-DD format for <input type="date" />
	const getDefaultDueDate = () => {
	  const date = new Date();
	  date.setDate(date.getDate() + 14);
	  return date.toISOString().split('T')[0];
	};

	// Checkout prompt modal state
	const [checkoutItem, setCheckoutItem] = useState(null);
	const [checkoutForm, setCheckoutForm] = useState({
	  borrowerName: user?.name || 'You',
	  dueDate: getDefaultDueDate(),
	});
	const [checkingOut, setCheckingOut] = useState(false);

  // Load items from Appwrite
  useEffect(() => {
    const loadCatalog = async () => {
      try {
        const res = await databases.listDocuments(
          DATABASE_ID,
          BOOKS_COLLECTION_ID,
          [Query.orderDesc('$createdAt')]
        );
        setItems(res.documents);
      } catch (err) {
        console.error('Failed to load catalog:', err);
      } finally {
        setLoading(false);
      }
    };

    loadCatalog();
  }, []);

  // Compute summary stats
  const stats = useMemo(() => {
    const books = items.filter((i) => i.type === 'book').length;
    const magazines = items.filter((i) => i.type === 'magazine').length;
    const available = items.filter((i) => i.status === 'available').length;
    const checkedOut = items.filter((i) => i.status === 'checked_out').length;
    const myBorrows = items.filter((i) => i.borrowerId === user.$id).length;
    return { books, magazines, available, checkedOut, myBorrows };
  }, [items, user.$id]);

  // Filter items by search query and type
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        item.title?.toLowerCase().includes(q) ||
        item.author?.toLowerCase().includes(q) ||
        item.genre?.toLowerCase().includes(q) ||
        item.ownerName?.toLowerCase().includes(q) ||
        item.rfid?.toLowerCase().includes(q)
      );
    });
  }, [items, typeFilter, search]);

  // Group filtered items dynamically
  const groupedItems = useMemo(() => {
    if (groupBy === 'all') {
      return { 'All Items': filteredItems };
    }
    return filteredItems.reduce((acc, item) => {
      let key = item[groupBy] || 'Uncategorized';
      if (groupBy === 'status') {
        key = key === 'available' ? 'Available' : 'Checked Out';
      }
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    }, {});
  }, [filteredItems, groupBy]);

  // Create a new book or magazine in Appwrite
  const handleAddItem = async (e) => {
    e.preventDefault();
    try {
      const created = await databases.createDocument(
        DATABASE_ID,
        BOOKS_COLLECTION_ID,
        ID.unique(),
        {
          title: form.title.trim(),
          author: form.author.trim(),
          genre: form.genre.trim(),
          type: form.type,
          status: 'available',
          rfid:
            form.rfid.trim() ||
            `RF-${Math.random().toString(16).slice(2, 14).toUpperCase()}`,
          ownerName: form.ownerName.trim() || 'You',
          borrowerId: '',
          userId: user.$id,
        },
        [
          Permission.read(Role.users()),
          Permission.update(Role.users()),
          Permission.delete(Role.user(user.$id)),
        ]
      );
      setItems((prev) => [created, ...prev]);
      setForm({
        title: '',
        author: '',
        genre: 'Comics',
        type: 'book',
        rfid: '',
        ownerName: 'You',
      });
      setShowAddModal(false);
    } catch (err) {
      alert(err.message);
    }
  };

  // Toggle Available <-> Checked Out status
	// Open checkout modal if Available; return immediately if Checked Out
	const handleToggleStatus = async (item) => {
	  if (item.status === 'available') {
		setCheckoutForm({
		  borrowerName: user?.name || 'You',
		  dueDate: getDefaultDueDate(),
		});
		setCheckoutItem(item);
		return;
	  }

	  // Return item to shelf
	  try {
		const updated = await databases.updateDocument(
		  DATABASE_ID,
		  BOOKS_COLLECTION_ID,
		  item.$id,
		  {
			status: 'available',
			borrowerId: '',
			borrowerName: '',
			dueDate: '',
		  }
		);
		setItems((prev) =>
		  prev.map((doc) => (doc.$id === item.$id ? updated : doc))
		);
	  } catch (err) {
		alert(err.message);
	  }
	};

	// Confirm checkout with borrower name and due date
	const handleConfirmCheckout = async (e) => {
	  e.preventDefault();
	  if (!checkoutItem) return;
	  setCheckingOut(true);

	  const borrower = checkoutForm.borrowerName.trim() || 'You';
	  const formattedDue = checkoutForm.dueDate
		? new Date(`${checkoutForm.dueDate}T00:00:00`).toLocaleDateString(
			undefined,
			{ month: 'short', day: 'numeric', year: 'numeric' }
		  )
		: '';

	  // Track under My Borrows if checked out to yourself
	  const isSelf =
		borrower.toLowerCase() === 'you' ||
		(user?.name && borrower.toLowerCase() === user.name.toLowerCase());

	  try {
		const updated = await databases.updateDocument(
		  DATABASE_ID,
		  BOOKS_COLLECTION_ID,
		  checkoutItem.$id,
		  {
			status: 'checked_out',
			borrowerId: isSelf ? user.$id : '',
			borrowerName: borrower,
			dueDate: formattedDue,
		  }
		);
		setItems((prev) =>
		  prev.map((doc) => (doc.$id === checkoutItem.$id ? updated : doc))
		);
		setCheckoutItem(null);
	  } catch (err) {
		alert(err.message);
	  } finally {
		setCheckingOut(false);
	  }
	};

	return (
    <div className="catalog-shell">
		{activeTab === 'scan' ? (
			<RfidScan
			items={items}
			onToggleStatus={handleToggleStatus}
			onRegisterNewTag={(scannedRfid) => {
				setForm((prev) => ({ ...prev, rfid: scannedRfid }));
				setShowAddModal(true);
          }}
        />
      ) : 
		activeTab === 'loans' ? (
			<LoansTab
			items={items}
			currentUser={user}
			onReturnItem={handleToggleStatus}
     />
   ) :
	  (
        <>
      {/* Header */}
      <header className="catalog-header">
        <div>
          <h1 className="catalog-title">Library Catalog</h1>
          <p className="catalog-subtitle">
            {stats.books} books &middot; {stats.magazines} magazines &middot;{' '}
            {stats.available} on shelf
          </p>
        </div>
        <button
          className="scan-btn"
          onClick={() => setActiveTab('scan')}
          type="button"
        >
          <span>回</span> Scan
        </button>
      </header>

      {/* Top Stat Cards */}
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-value green">{stats.available}</div>
          <div className="stat-label">Available</div>
        </div>
        <div className="stat-card">
          <div className="stat-value orange">{stats.checkedOut}</div>
          <div className="stat-label">Checked Out</div>
        </div>
        <div className="stat-card">
          <div className="stat-value teal">{stats.myBorrows}</div>
          <div className="stat-label">My Borrows</div>
        </div>
      </section>

      {/* Search Bar */}
      <div className="search-row">
        <div className="search-input-wrap">
          <span>🔍</span>
          <input
            type="text"
            placeholder="Search title, author, genre, owner..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button className="filter-icon-btn" type="button" title="Filters">
          ☰
        </button>
      </div>

      {/* Type Filter Pills */}
      <div className="pill-row">
        <button
          type="button"
          className={`pill ${typeFilter === 'all' ? 'active-type' : ''}`}
          onClick={() => setTypeFilter('all')}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          className={`pill ${typeFilter === 'book' ? 'active-type' : ''}`}
          onClick={() => setTypeFilter('book')}
        >
          Books ({stats.books})
        </button>
        <button
          type="button"
          className={`pill ${typeFilter === 'magazine' ? 'active-type' : ''}`}
          onClick={() => setTypeFilter('magazine')}
        >
          Magazines ({stats.magazines})
        </button>
      </div>

      {/* Group By Pills */}
      <div className="pill-row">
        <span className="group-label">GROUP:</span>
        {[
          { id: 'all', label: 'All' },
          { id: 'genre', label: 'Genre' },
          { id: 'author', label: 'Author' },
          { id: 'status', label: 'Status' },
          { id: 'ownerName', label: 'Owner' },
        ].map((grp) => (
          <button
            key={grp.id}
            type="button"
            className={`pill ${groupBy === grp.id ? 'active-group' : ''}`}
            onClick={() => setGroupBy(grp.id)}
          >
            {grp.label}
          </button>
        ))}
      </div>

      {/* Grouped Catalog List */}
      {loading ? (
        <p className="catalog-subtitle">Loading catalog...</p>
      ) : Object.keys(groupedItems).length === 0 ? (
        <p className="catalog-subtitle">No items found. Tap + to add one.</p>
      ) : (
        Object.entries(groupedItems).map(([groupName, groupList]) => (
          <section className="group-section" key={groupName}>
            <div className="group-header">
              <h2 className="group-title">{groupName}</h2>
              <span className="group-count">
                {groupList.length} {groupList.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {groupList.map((item) => (
              <article className="book-card" key={item.$id}>
                <div className="book-cover">
                  <span className="book-cover-badge">
                    {item.type === 'magazine' ? 'MAG' : 'BOOK'}
                  </span>
                  <span className="book-cover-title">{item.title}</span>
                  <span />
                </div>

                <div className="book-info">
                  <div>
                    <div className="book-top-row">
                      <span className="book-genre-tag">{item.genre}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        className={`status-badge ${item.status}`}
                        title="Click to toggle status"
                      >
                        <span className="status-dot" />
                        {item.status === 'available'
                          ? 'Available'
                          : 'Checked Out'}
                      </button>
                    </div>
                    <h3 className="book-title">{item.title}</h3>
                    <p className="book-author">{item.author}</p>
                  </div>

                  <div className="book-bottom-row">
                    <span className="rfid-chip">回 {item.rfid}</span>
                    <span className="owner-text">Owner: {item.ownerName}</span>
                  </div>
                </div>
              </article>
            ))}
          </section>
        ))
      )}
		</>
		)}
		
      {/* Floating + Button */}
      <button
        type="button"
        className="fab-add"
        onClick={() => setShowAddModal(true)}
        aria-label="Add book"
      >
        +
      </button>

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        {[
          { id: 'catalog', label: 'Catalog', icon: '📖' },
          { id: 'scan', label: 'RFID Scan', icon: '回' },
          { id: 'loans', label: 'Loans', icon: '🕒' },
          { id: 'owners', label: 'Owners', icon: '👥' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Add Item Modal */}
      {showAddModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAddModal(false)}
        >
          <form
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddItem}
          >
            <h3>Add to Library</h3>
            <input
              type="text"
              placeholder="Title (e.g. Asterix The Gaul)"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
            <input
              type="text"
              placeholder="Author (e.g. Goscinny & Uderzo)"
              value={form.author}
              onChange={(e) => setForm({ ...form, author: e.target.value })}
              required
            />
            <input
              type="text"
              placeholder="Genre (e.g. Comics, Asterix)"
              value={form.genre}
              onChange={(e) => setForm({ ...form, genre: e.target.value })}
              required
            />
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              <option value="book">Book</option>
              <option value="magazine">Magazine</option>
            </select>
            <input
              type="text"
              placeholder="RFID Tag (leave blank to auto-generate)"
              value={form.rfid}
              onChange={(e) => setForm({ ...form, rfid: e.target.value })}
            />
            <input
              type="text"
              placeholder="Owner (e.g. You)"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              required
            />
            <div className="modal-actions">
              <button
                type="button"
                className="pill"
                onClick={() => setShowAddModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="pill active-group">
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}
    
	   {/* Checkout Borrower Prompt Modal */}
   {checkoutItem && (
     <div
       className="modal-backdrop"
       onClick={() => setCheckoutItem(null)}
     >
       <form
         className="modal-card"
         onClick={(e) => e.stopPropagation()}
         onSubmit={handleConfirmCheckout}
       >
         <h3>Check Out Item</h3>
         <p className="catalog-subtitle" style={{ margin: '0 0 4px' }}>
           {checkoutItem.title} ({checkoutItem.rfid})
         </p>

         <label className="scan-entry-label" style={{ marginBottom: 0 }}>
           Borrower Name
         </label>
         <input
           type="text"
           placeholder="e.g. You, Sarah, Alex"
           value={checkoutForm.borrowerName}
           onChange={(e) =>
             setCheckoutForm({ ...checkoutForm, borrowerName: e.target.value })
           }
           required
         />

         <label className="scan-entry-label" style={{ marginBottom: 0 }}>
           Due Date
         </label>
         <input
           type="date"
           value={checkoutForm.dueDate}
           onChange={(e) =>
             setCheckoutForm({ ...checkoutForm, dueDate: e.target.value })
           }
           required
         />

         <div className="modal-actions">
           <button
             type="button"
             className="pill"
             onClick={() => setCheckoutItem(null)}
           >
             Cancel
           </button>
           <button
             type="submit"
             className="pill active-group"
             disabled={checkingOut}
           >
             {checkingOut ? 'Saving...' : 'Confirm Checkout'}
           </button>
         </div>
       </form>
     </div>
   )}
</div>
  );
}

