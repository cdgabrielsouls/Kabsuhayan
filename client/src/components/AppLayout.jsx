import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { MdOutlineSwipe } from "react-icons/md";
import { AuthDialog, Brand } from "../pages/public/PublicPages";
import ConfirmDialog from "./ConfirmDialog";
import { getListingStock } from "../data/productUtils";
import { clearAuthSession, createOrders, createProduct, deleteOrder as deleteOrderRequest, deleteProduct as deleteProductRequest, getAuthToken, getCurrentUser, getMessages, getNotifications, getOrders, getProducts, getStoredUser, markAllNotificationsRead, markNotificationRead, submitOrderReview as submitOrderReviewRequest, updateCurrentUser, updateOrder as updateOrderRequest, updateProduct, markProductAsSold } from "../services/api";

const navigation = [
  ["/app/marketplace", "Home", "home"],
  ["/app/orders", "Orders", "orders"],
  ["/app/swipe", "Swipe", "swipe"],
  ["/app/messages", "Chat", "chat"],
  ["/app/profile", "Profile", "profile"],
];

function NavIcon({ name }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" };
  if (name === "home") return <svg viewBox="0 0 24 24" {...common}><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></svg>;
  if (name === "orders") return <svg viewBox="0 0 24 24" {...common}><rect x="4" y="5" width="16" height="17" rx="2" /><path d="M9 5V3h6v2M8 11h8M8 15h8M8 19h8" /></svg>;
  if (name === "swipe") return <MdOutlineSwipe aria-hidden="true" />;
  if (name === "chat") return <svg viewBox="0 0 24 24" {...common}><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.8 8.8 0 0 1-3.5-.7L4 20l1.2-3.5A7.2 7.2 0 0 1 4 12c0-4.1 3.6-7.5 8-7.5s8 3.1 8 7z" /><circle cx="8.5" cy="12" r=".6" /><circle cx="12" cy="12" r=".6" /><circle cx="15.5" cy="12" r=".6" /></svg>;
  return <svg viewBox="0 0 24 24" {...common}><circle cx="12" cy="7.5" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
}

function toProfile(user) {
  return {
    id: user?.id || "",
    fullName: user?.name || "",
    studentNumber: user?.studentNumber || "",
    email: user?.email || "",
    campus: user?.campus || "Indang Main Campus",
    role: user?.role || "user",
  };
}

function getCartStorageKey(accountId) {
  return accountId ? `kabsuhayan-cart:${accountId}` : "kabsuhayan-cart:guest";
}

function loadCartItems(accountId) {
  try {
    const saved = JSON.parse(localStorage.getItem(getCartStorageKey(accountId)) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function getCartKey(item) {
  return `${item.productId}:${item.offerType}`;
}

export default function AppLayout() {
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [listings, setListings] = useState([]);
  const [listingError, setListingError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [listingsLoading, setListingsLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [profile, setProfile] = useState(() => toProfile(getStoredUser()));
  const [cartItems, setCartItems] = useState(() => loadCartItems(getStoredUser()?.id));
  const [notifications, setNotifications] = useState([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(getAuthToken()));
  const [listingType, setListingType] = useState("all");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [authDialog, setAuthDialog] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const showSearch = ["/", "/app/home", "/app/marketplace"].includes(location.pathname);
  const unreadNotifications = notifications.filter((notification) => !notification.readAt).length;
  const validCartItems = cartItems.filter((item) => {
    const product = listings.find((listing) => String(listing.id) === String(item.productId));
    return product
      && product.moderationStatus === "approved"
      && product.status === "available"
      && String(product.sellerId) !== String(profile.id)
      && Number(item.quantity) > 0;
  });
  const cartCount = validCartItems.reduce((count, item) => count + Number(item.quantity || 0), 0);

  const askConfirmation = (options) => new Promise((resolve) => setConfirmation({ ...options, resolve }));
  const resolveConfirmation = (confirmed) => {
    const resolve = confirmation?.resolve;
    setConfirmation(null);
    resolve?.(confirmed);
  };

  useEffect(() => {
    if (!getAuthToken()) return;
    getCurrentUser()
      .then(({ user }) => setProfile(toProfile(user)))
      .catch(() => {
        clearAuthSession();
        setProfile(toProfile(null));
        setIsLoggedIn(false);
      });
  }, [profile.id]);

  useEffect(() => {
    getProducts()
      .then((products) => {
        setListings(products);
        setListingError("");
      })
      .catch((error) => setListingError(error.message))
      .finally(() => setListingsLoading(false));
  }, [profile.id]);

  useEffect(() => {
    setMyListings(listings.filter((product) => String(product.sellerId) === String(profile.id)));
  }, [listings, profile.id]);

  useEffect(() => {
    setCartItems(loadCartItems(profile.id));
  }, [profile.id]);

  useEffect(() => {
    if (listingsLoading) return;
    setCartItems((current) => current.filter((item) => {
      const product = listings.find((listing) => String(listing.id) === String(item.productId));
      return product
        && product.moderationStatus === "approved"
        && product.status === "available"
        && String(product.sellerId) !== String(profile.id)
        && Number(item.quantity) > 0;
    }));
  }, [listings, listingsLoading, profile.id]);

  useEffect(() => {
    if (!isLoggedIn || !profile.id) {
      setOrders([]);
      setOrdersError("");
      return;
    }
    getOrders()
      .then((savedOrders) => {
        setOrders(savedOrders);
        setOrdersError("");
      })
      .catch((error) => setOrdersError(error.message));
  }, [isLoggedIn, profile.id]);

  useEffect(() => {
    if (!isLoggedIn || !profile.id) {
      setUnreadMessages(0);
      return undefined;
    }

    let active = true;
    const refreshUnreadMessages = () => {
      getMessages()
        .then((items) => {
          if (active) setUnreadMessages(items.filter((message) => String(message.recipientId) === String(profile.id) && !message.readAt).length);
        })
        .catch(() => {});
    };
    refreshUnreadMessages();
    const timer = window.setInterval(refreshUnreadMessages, 10000);
    window.addEventListener("kabsuhayan:messages", refreshUnreadMessages);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("kabsuhayan:messages", refreshUnreadMessages);
    };
  }, [isLoggedIn, profile.id]);

  useEffect(() => {
    if (!isLoggedIn || !profile.id) {
      setNotifications([]);
      return undefined;
    }

    let active = true;
    const refreshNotifications = () => {
      getNotifications()
        .then((items) => { if (active) setNotifications(items); })
        .catch(() => {});
    };
    refreshNotifications();
    const timer = window.setInterval(refreshNotifications, 12000);
    const handleNotificationChange = () => refreshNotifications();
    window.addEventListener("kabsuhayan:notifications", handleNotificationChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("kabsuhayan:notifications", handleNotificationChange);
    };
  }, [isLoggedIn, profile.id]);

  useEffect(() => {
    if (location.pathname === "/") setListingType("all");
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    try {
      localStorage.setItem(getCartStorageKey(profile.id), JSON.stringify(cartItems));
      localStorage.removeItem("kabsuhayan-cart");
      localStorage.removeItem("kabsuhayan-demo-orders");
      localStorage.removeItem("kabsuhayan-demo-stock");
    } catch {
      // Cart persistence is optional when browser storage is unavailable.
    }
  }, [cartItems, profile.id]);

  const markAllRead = async () => {
    try {
      await markAllNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((notification) => ({ ...notification, readAt: notification.readAt || readAt })));
    } catch {}
  };

  const openNotification = async (notification) => {
    try {
      const { notification: updated } = await markNotificationRead(notification._id);
      setNotifications((current) => current.map((item) => item._id === updated._id ? updated : item));
    } catch {}
    setNotificationsOpen(false);
    const target = notification.link?.startsWith("/") ? notification.link : "/app/marketplace";
    navigate(target);
  };

  const openAuthDialog = (nextPath = location.pathname) => {
    setAuthDialog({ nextPath });
  };

  // FUTURE API CONNECTION: pass query to GET /api/products?search=... from the marketplace page.
  const toggleFavorite = (id) => {
    if (!isLoggedIn) {
      openAuthDialog(location.pathname + location.search);
      return false;
    }
    setFavorites((current) => current.includes(id)
      ? current.filter((favoriteId) => favoriteId !== id)
      : [...current, id]);
    // FUTURE API CONNECTION: POST or DELETE /api/favorites/:productId.
    return true;
  };

  const requireLogin = (nextPath = location.pathname) => {
    if (isLoggedIn) return true;
    openAuthDialog(nextPath);
    return false;
  };

  const finishLogin = (account) => {
    if (account?.user) setProfile(toProfile(account.user));
    setIsLoggedIn(true);
  };

  const logout = () => {
    clearAuthSession();
    setIsLoggedIn(false);
    setProfile(toProfile(null));
    setNotifications([]);
    setOrders([]);
    window.location.assign("/");
  };

  const addListing = async (listing) => {
    try {
      const created = await createProduct({
        ...listing,
        status: "available",
      });
      setListings((current) => [created, ...current]);
      setMyListings((current) => [created, ...current]);
      setListingError("");
      return true;
    } catch (error) {
      setListingError(error.message);
      return false;
    }
  };

  const updateListing = async (id, updates) => {
    try {
      const saved = await updateProduct(id, updates);
  
      setListings((current) =>
        current.map((listing) => listing.id === id ? saved : listing)
      );
  
      setMyListings((current) =>
        current.map((listing) => listing.id === id ? saved : listing)
      );
  
      setListingError("");
      return true;
    } catch (error) {
      setListingError(error.message);
      return false;
    }
  };

  const markListingAsSold = async (id) => {
    try {
      const saved = await markProductAsSold(id);
  
      setListings((current) =>
        current.map((listing) => listing.id === id ? saved : listing)
      );
  
      setMyListings((current) =>
        current.map((listing) => listing.id === id ? saved : listing)
      );
  
      setListingError("");
      return true;
    } catch (error) {
      setListingError(error.message);
      return false;
    }
  };
  const deleteListing = async (id) => {
    const listing = listings.find((item) => String(item.id) === String(id));
    const listingName = listing?.title || "this listing";
    if (!await askConfirmation({ title: "Delete listing?", message: `Delete “${listingName}” from your listings?`, confirmText: "Continue", danger: true })) return false;
    if (!await askConfirmation({ title: "Confirm deletion", message: `Delete “${listingName}”? This cannot be undone.`, confirmText: "Delete listing", danger: true })) return false;
    try {
      await deleteProductRequest(id);
      setListings((current) => current.filter((listing) => listing.id !== id));
      setMyListings((current) => current.filter((listing) => listing.id !== id));
      setListingError("");
      return true;
    } catch (error) {
      setListingError(error.message);
      return false;
    }
  };
  const saveProfile = async (updates) => {
    const { user } = await updateCurrentUser({ name: updates.fullName });
    setProfile(toProfile(user));
  };

  const getStock = (product) => getListingStock(product);

  const addToCart = (product, offerType) => {
    const key = `${product.id}:${offerType}`;
    const existing = cartItems.find((item) => getCartKey(item) === key);
    const quantity = existing ? existing.quantity : 0;
    if (quantity >= getStock(product)) return false;

    setCartItems((current) => {
      const currentItem = current.find((item) => getCartKey(item) === key);
      if (currentItem) return current.map((item) => getCartKey(item) === key ? { ...item, quantity: Math.min(item.quantity + 1, getStock(product)) } : item);
      return [{ productId: product.id, offerType, quantity: 1 }, ...current];
    });
    return true;
  };

  const removeFromCart = (key) => setCartItems((current) => current.filter((item) => getCartKey(item) !== key));

  const setCartQuantity = (key, quantity) => {
    if (quantity < 1) return removeFromCart(key);
    const item = cartItems.find((entry) => getCartKey(entry) === key);
    const product = listings.find((entry) => entry.id === item?.productId);
    if (!item || !product || quantity > getStock(product)) return;
    setCartItems((current) => current.map((entry) => getCartKey(entry) === key ? { ...entry, quantity } : entry));
  };

  const checkoutCart = async (selectedKeys, checkoutDetails = {}, itemsOverride = null) => {
    const selected = itemsOverride || cartItems.filter((item) => selectedKeys.includes(getCartKey(item)));
    if (!selected.length) return { addedCount: 0, skippedCount: 0 };
    try {
      const result = await createOrders(selected.map(({ productId, offerType, quantity }) => {
        const details = checkoutDetails[getCartKey({ productId, offerType })] || {};
        const arrangeInChat = details.meetupDate === "custom";
        return {
          productId,
          offerType,
          quantity,
          ...details,
          ...(arrangeInChat
            ? { meetupSchedule: "chat", meetupDate: null, meetupTime: "", meetupSlotId: "" }
            : { meetupSchedule: "seller_availability" }),
        };
      }));
      const newOrders = result.orders || [];
      const orderedKeys = new Set(newOrders.map((order) => `${order.productId}:${order.offerType}`));
      setOrders((current) => [...newOrders, ...current]);
      if (!itemsOverride) setCartItems((current) => current.filter((item) => !orderedKeys.has(getCartKey(item))));
      if (newOrders.length) window.dispatchEvent(new Event("kabsuhayan:notifications"));
      if (newOrders.length) {
        getProducts().then(setListings).catch((error) => setListingError(error.message));
      }
      return { addedCount: newOrders.length, skippedCount: result.skipped?.length || 0, skipped: result.skipped || [] };
    } catch (error) {
      return { addedCount: 0, skippedCount: selected.length, error: error.message };
    }
  };

  const updateOrder = async (orderId, updates) => {
    try {
      const { order } = await updateOrderRequest(orderId, updates);
      setOrders((current) => current.map((item) => item.orderId === orderId ? order : item));
      if (updates.orderStatus === "Cancelled" || updates.orderStatus === "Confirmed") {
        getProducts().then(setListings).catch((error) => setListingError(error.message));
      }
      window.dispatchEvent(new Event("kabsuhayan:notifications"));
      window.dispatchEvent(new Event("kabsuhayan:messages"));
      setOrdersError("");
      return true;
    } catch (error) {
      setOrdersError(error.message);
      return false;
    }
  };

  const deleteOrder = async (orderId) => {
    try {
      await deleteOrderRequest(orderId);
      setOrders((current) => current.filter((item) => item.orderId !== orderId));
      setOrdersError("");
      return true;
    } catch (error) {
      setOrdersError(error.message);
      return false;
    }
  };

  const submitOrderReview = async (orderId, review) => {
    try {
      const result = await submitOrderReviewRequest(orderId, review);
      setOrders((current) => current.map((item) => item.orderId === orderId ? result.order : item));
      getProducts().then(setListings).catch((error) => setListingError(error.message));
      return true;
    } catch (error) {
      setOrdersError(error.message);
      return false;
    }
  };

  const pageContext = {
    query,
    setQuery,
    listingType,
    setListingType,
    favorites,
    toggleFavorite,
    myListings,
    listings,
    listingError,
    listingsLoading,
    addListing,
    updateListing,
    markListingAsSold,
    deleteListing,
    orders,
    ordersError,
    accountId: profile.id,
    cartItems,
    cartCount,
    addToCart,
    removeFromCart,
    setCartQuantity,
    checkoutCart,
    updateOrder,
    deleteOrder,
    submitOrderReview,
    confirmAction: askConfirmation,
    getStock,
    isLoggedIn,
    profile,
    saveProfile,
    requireLogin,
    finishLogin,
    logout,
  };

  if (profile.role === "admin") return <Navigate to="/admin" replace />;

  return (
    <div className={`app-shell${location.pathname === "/app/messages" ? " app-shell-messages" : ""}`}>
      <aside className="desktop-nav" aria-label="Main navigation">
        <Link className="nav-mark" to="/app/home" aria-label="KabsuHayan home">K</Link>
        {navigation.map(([to, label, icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          >
            <span className={`nav-icon nav-icon-${icon}`} aria-hidden="true"><NavIcon name={icon} /></span>
            <span>{label}</span>
            {icon === "chat" && unreadMessages > 0 && <span className="nav-message-badge" aria-label={`${unreadMessages} unread messages`}>{unreadMessages > 99 ? "99+" : unreadMessages}</span>}
          </NavLink>
        ))}
        {isLoggedIn && profile.role === "admin" && <Link className="nav-admin-link" to="/admin">Admin</Link>}
      </aside>

      <header className="app-header">
        <Brand to="/app/home" />
        {showSearch && (
          <div className="search-tools">
            <label className="header-search">
              <span aria-hidden="true" className="search-icon"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3" /><path d="m16 16 4.5 4.5" /></svg></span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search campus items" aria-label="Search campus items" />
            </label>
          </div>
        )}
        <div className="header-actions">
          <Link className="header-cart" to="/app/cart" aria-label={`Open cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.1 11.1a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="10" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/></svg>
            {cartCount > 0 && <span className="cart-count-badge">{cartCount > 99 ? "99+" : cartCount}</span>}
          </Link>
          {isLoggedIn && <button className={`header-notifications${unreadNotifications ? " has-unread" : ""}${notificationsOpen ? " is-open" : ""}`} type="button" aria-label={`${notificationsOpen ? "Close" : "Open"} notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ""}`} aria-expanded={notificationsOpen} onClick={() => { setProfileMenuOpen(false); setNotificationsOpen((open) => !open); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
            {unreadNotifications > 0 && <span className="header-notification-badge">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
          </button>}
          {isLoggedIn && <button className="header-profile" type="button" aria-label="Open profile menu" aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => { setNotificationsOpen(false); setProfileMenuOpen((open) => !open); }}>{profile.fullName?.[0]?.toUpperCase() || "A"}</button>}
          {profileMenuOpen && <div className="profile-menu" role="menu">
            <strong>{profile.fullName || "Your account"}</strong>
            <Link role="menuitem" to="/app/profile/settings" onClick={() => setProfileMenuOpen(false)}>Settings</Link>
            <button type="button" role="menuitem" className="profile-menu-logout" onClick={async () => { if (await askConfirmation({ title: "Log out?", message: "Are you sure you want to log out of KabsuHayan?", confirmText: "Log out" })) logout(); }}>Log out</button>
          </div>}
          {notificationsOpen && <div className="notification-popover"><div className="notification-heading"><strong>Notifications</strong><button type="button" onClick={markAllRead} disabled={!unreadNotifications}>Mark all read</button></div>{notifications.length ? notifications.map((notification) => <article className={`notification-item ${notification.readAt ? "read" : "unread"}`} key={notification._id} role="button" tabIndex={0} onClick={() => openNotification(notification)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") openNotification(notification); }}><b>{notification.title}</b><p>{notification.message}</p><small>{new Date(notification.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</small></article>) : <p>You’re all caught up.</p>}</div>}
        </div>
      </header>

      <main className={`app-content${location.pathname === "/app/messages" ? " messages-app-content" : ""}`}>
        <div key={location.pathname} className="page-transition">
          <Outlet context={pageContext} />
        </div>
      </main>

      <ConfirmDialog open={Boolean(confirmation)} title={confirmation?.title} message={confirmation?.message} confirmText={confirmation?.confirmText} cancelText={confirmation?.cancelText} danger={confirmation?.danger} onCancel={() => resolveConfirmation(false)} onConfirm={() => resolveConfirmation(true)} />

      <nav className="mobile-nav" aria-label="Main navigation">
        {navigation.map(([to, label, icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `mobile-nav-link ${isActive ? "active" : ""}`}
          >
            <span className={`mobile-nav-icon mobile-nav-icon-${icon}`} aria-hidden="true"><NavIcon name={icon} /></span>
            <small>{label}</small>
            {icon === "chat" && unreadMessages > 0 && <span className="nav-message-badge" aria-label={`${unreadMessages} unread messages`}>{unreadMessages > 99 ? "99+" : unreadMessages}</span>}
          </NavLink>
        ))}
      </nav>

      {authDialog && <AuthDialog onClose={() => setAuthDialog(null)} onSuccess={(account) => {
        const nextPath = authDialog.nextPath;
        finishLogin(account);
        setAuthDialog(null);
        navigate(account.user?.role === "admin" ? "/admin" : nextPath);
      }} />}
    </div>
  );
}
 
