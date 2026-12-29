import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { databases, ID, Permission, Role, Query } from '../lib/appwrite';

const DATABASE_ID = import.meta.env.VITE_APPWRITE_DATABASE_ID;
const COLLECTION_ID = import.meta.env.VITE_APPWRITE_COLLECTION_ID;

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [loadingItems, setLoadingItems] = useState(true);
  const [error, setError] = useState('');

  // READ: Fetch items visible to the signed-in user
  useEffect(() => {
    const fetchItems = async () => {
      try {
        const response = await databases.listDocuments(
          DATABASE_ID,
          COLLECTION_ID,
          [Query.orderDesc('$createdAt')]
        );
        setItems(response.documents);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingItems(false);
      }
    };

    fetchItems();
  }, []);

  // CREATE: Add a new item locked to the current user's $id
    const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError('');

    try {
      const created = await databases.createDocument(
        DATABASE_ID,
        COLLECTION_ID,
        ID.unique(),
        {
          title: newTitle.trim(),
          completed: false,
          userId: user.$id, // <-- Required attribute
        },
        [
          Permission.read(Role.user(user.$id)),
          Permission.update(Role.user(user.$id)),
          Permission.delete(Role.user(user.$id)),
        ]
      );
      setItems((prev) => [created, ...prev]);
      setNewTitle('');
    } catch (err) {
      setError(err.message);
    }
  };


  // UPDATE: Toggle the completed status
  const handleToggle = async (item) => {
    setError('');
    try {
      const updated = await databases.updateDocument(
        DATABASE_ID,
        COLLECTION_ID,
        item.$id,
        { completed: !item.completed }
      );
      setItems((prev) =>
        prev.map((doc) => (doc.$id === item.$id ? updated : doc))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  // DELETE: Remove an item
  const handleDelete = async (itemId) => {
    setError('');
    try {
      await databases.deleteDocument(DATABASE_ID, COLLECTION_ID, itemId);
      setItems((prev) => prev.filter((doc) => doc.$id !== itemId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div>
      <header>
        <h2>Dashboard</h2>
        <p>Welcome, {user.name || user.email}</p>
        <button onClick={handleLogout}>Logout</button>
      </header>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      {/* Create Form */}
      <form onSubmit={handleCreate}>
        <input
          type="text"
          placeholder="Add a new item..."
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>

      {/* Read / Update / Delete List */}
      {loadingItems ? (
        <p>Loading items...</p>
      ) : items.length === 0 ? (
        <p>No items yet. Add one above!</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.$id}>
              <label style={{ textDecoration: item.completed ? 'line-through' : 'none' }}>
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={() => handleToggle(item)}
                />
                {item.title}
              </label>
              <button onClick={() => handleDelete(item.$id)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
