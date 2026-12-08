import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import ProductCard from "../../components/ProductCard";
import ProductForm from "../../components/ProductForm";
import { getSellerListings, getSellerReviews } from "../../services/api";

function ProfileTabs({ active }) {
  return <nav className="profile-tabs" aria-label="Profile sections">
    <Link className={active === "profile" ? "active" : ""} to="/app/profile">Profile</Link>
    <Link className={active === "listings" ? "active" : ""} to="/app/profile/listings">My listings</Link>
    <Link className={active === "favorites" ? "active" : ""} to="/app/profile/favorites">Favorites</Link>
    <Link className={active === "history" ? "active" : ""} to="/app/profile/history">History</Link>
    <Link className={active === "settings" ? "active" : ""} to="/app/profile/settings">Settings</Link>
  </nav>;
}

export function ProfilePage() {
  const { myListings, favorites, profile } = useOutletContext();
  return <section className="profile-page">
    <p className="eyebrow">YOUR ACCOUNT</p><h1>Your profile</h1><p className="page-intro">Your details, listings, and saved items—all in one place.</p>
    <ProfileTabs active="profile" />
    <div className="profile-summary-card"><div className="profile-avatar">{profile.fullName?.[0] || "S"}</div><div><p className="verified-label">Student account</p><h2>{profile.fullName}</h2><p>{profile.campus}</p><small>{profile.email} · {profile.studentNumber}</small></div><Link className="button button-secondary" to={`/app/sellers/${profile.id}`}>View public profile</Link></div>
    <div className="profile-shortcuts"><Link to="/app/profile/listings"><span>My listings</span><b>{myListings.length}</b></Link><Link to="/app/profile/favorites"><span>Favorites</span><b>{favorites.length}</b></Link><Link to="/app/profile/history"><span>Transaction history</span><b>View</b></Link></div>
    <div className="profile-post-prompt"><div><h2>Got something you don’t use?</h2><p>Sell it or rent it out to a fellow Kabsuhenyo.</p></div><Link className="button button-primary" to="/app/profile/new">Post an item</Link></div>
  </section>;
}

export function MyListingsPage() {
  const { myListings, updateListing, deleteListing, listingError, confirmAction } = useOutletContext();
  const [editing, setEditing] = useState(null);
  const completedListings = myListings.filter((item) => ["sold", "rented"].includes(item.status));
  const activeListings = myListings.filter((item) => !["sold", "rented"].includes(item.status));
  const saveEdit = async (values) => {
    if (!await confirmAction({
      title: "Submit listing changes?",
      message: "Your updated listing will go back to admin review and won’t be visible publicly until approved.",
      confirmText: "Submit for review",
    })) return;
    if (await updateListing(editing.id, values)) setEditing(null);
  };
  const renderListings = (items) => <div className="product-grid">{items.map((item) => <div key={item.id}><ProductCard product={item} showFavorite={false} />{item.moderationStatus !== "approved" && <p className={`listing-review-status ${item.moderationStatus === "rejected" ? "rejected" : "pending"}`}>{item.moderationStatus === "rejected" ? `Rejected${item.moderationNote ? `: ${item.moderationNote}` : ". Edit and resubmit for review."}` : "Pending admin approval. Only you can see this listing."}</p>}<div className="listing-manage"><label>Status<select value={item.status || "available"} onChange={(event) => updateListing(item.id, { status: event.target.value })}><option value="available">Available</option><option value="sold">Sold</option><option value="rented">Rented</option></select></label>{item.moderationStatus === "approved" && item.status !== "sold" && item.status !== "rented" && <button type="button" className="mark-sold" onClick={async () => { if (await confirmAction({ title: "Mark listing as sold?", message: `Mark “${item.title}” as sold? Buyers will no longer be able to order it.`, confirmText: "Mark as sold" })) updateListing(item.id, { status: "sold" }); }}>Mark as sold</button>}<button type="button" onClick={() => { setEditing(item); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button type="button" className="danger-link" onClick={() => deleteListing(item.id)}>Delete</button></div></div>)}</div>;
  return <section className="profile-page"><p className="eyebrow">YOUR ACCOUNT</p><h1>Your listings</h1><p className="page-intro">Keep track of what you’re selling or renting around campus.</p><ProfileTabs active="listings" />
    {listingError && <p className="form-notice" role="alert">{listingError}</p>}
    {editing && <ProductForm key={editing.id} initialValues={editing} onSubmit={saveEdit} onCancel={() => setEditing(null)} />}
    {myListings.length ? <>
      {activeListings.length > 0 && <section className="my-listing-section"><h2>Still available</h2>{renderListings(activeListings)}</section>}
      {completedListings.length > 0 && <section className="my-listing-section"><h2>Sold or rented</h2>{renderListings(completedListings)}</section>}
    </> : !editing && <div className="empty-state"><h2>You haven’t posted anything yet</h2><p>Got an item another student could use? Put it up for sale or rent.</p><Link className="button button-primary" to="/app/profile/new">Post an item</Link></div>}
  </section>;
}

export function SellerProfilePage() {
  const { sellerId } = useParams();
  const { favorites, toggleFavorite } = useOutletContext();
  const [sellerListings, setSellerListings] = useState([]);
  const [sellerReviews, setSellerReviews] = useState({ reviews: [], ratingAverage: 0, ratingCount: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([getSellerListings(sellerId), getSellerReviews(sellerId)])
      .then(([products, reviews]) => {
        if (active) {
          setSellerListings(products);
          setSellerReviews(reviews);
        }
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sellerId]);

  const seller = sellerListings[0];
  const availableListings = sellerListings.filter((item) => item.status === "available");
  const completedListings = sellerListings.filter((item) => ["sold", "rented"].includes(item.status));

  return <section className="profile-page seller-profile-page">
    <Link className="text-link" to="/app/marketplace">‹ Marketplace</Link>
    <div className="seller-profile-hero">
      <div className="profile-avatar">{seller?.sellerName?.[0]?.toUpperCase() || "S"}</div>
      <div><p className="eyebrow">SELLER PROFILE</p><h1>{seller?.sellerName || "CvSU seller"}</h1><p>Listings from a fellow CvSU Indang student.</p></div>
    </div>
    {error && <p className="form-notice" role="alert">{error}</p>}
    {loading ? <div className="empty-state"><p>Loading seller profile…</p></div> : !sellerListings.length ? <div className="empty-state"><h2>No listings to show</h2><p>There aren’t any approved posts on this profile right now.</p></div> : <>
      <section className="product-reviews seller-profile-reviews">
        <div className="product-reviews-heading"><h2>Buyer ratings &amp; reviews</h2><strong>{sellerReviews.ratingCount ? `★ ${Number(sellerReviews.ratingAverage).toFixed(1)} · ${sellerReviews.ratingCount} ${sellerReviews.ratingCount === 1 ? "review" : "reviews"}` : "No ratings yet"}</strong></div>
        {sellerReviews.reviews.length ? <div className="product-review-list">{sellerReviews.reviews.map((review) => <article key={`${review._id}-${review.reviewedAt}`}>
          <div><b>{review.buyerName || "Student buyer"} · {review.title}</b><span className="review-stars" aria-label={`${review.buyerRating} out of 5 stars`}>{"★".repeat(review.buyerRating)}{"☆".repeat(5 - review.buyerRating)}</span></div>
          {review.buyerReview && <p>{review.buyerReview}</p>}
          <small>{review.reviewedAt ? new Date(review.reviewedAt).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" }) : "Verified order"}</small>
        </article>)}</div> : <p className="field-hint">Reviews from buyers will appear after they confirm receiving an item.</p>}
      </section>
      <section className="my-listing-section"><h2>Still available <span>{availableListings.length}</span></h2>
        {availableListings.length ? <div className="product-grid">{availableListings.map((item) => <ProductCard key={item.id} product={item} isFavorite={favorites.includes(item.id)} onToggleFavorite={() => toggleFavorite(item.id)} />)}</div> : <p className="field-hint">No items available right now.</p>}
      </section>
      <section className="my-listing-section"><h2>Sold or rented <span>{completedListings.length}</span></h2>
        {completedListings.length ? <div className="product-grid">{completedListings.map((item) => <ProductCard key={item.id} product={item} showFavorite={false} linkToDetails={false} />)}</div> : <p className="field-hint">Completed sales and rentals will appear here.</p>}
      </section>
    </>}
  </section>;
}

export function FavoritesPage() {
  const { favorites, toggleFavorite, listings, profile } = useOutletContext();
  const products = listings.filter((item) => favorites.includes(item.id) && String(item.sellerId) !== String(profile.id));
  return <section className="profile-page"><p className="eyebrow">YOUR ACCOUNT</p><h1>Saved for later</h1><p className="page-intro">The items you’ve saved are waiting here.</p><ProfileTabs active="favorites" />
    {products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} isFavorite onToggleFavorite={() => toggleFavorite(product.id)} />)}</div> : <div className="empty-state"><h2>No saved items yet</h2><p>Tap the heart on anything you’d like to come back to.</p><Link className="text-link" to="/app/marketplace">Browse Marketplace</Link></div>}
  </section>;
}

export function TransactionHistoryPage() {
  const { orders, ordersError, profile } = useOutletContext();
  const [expandedTransactions, setExpandedTransactions] = useState({});
  const transactions = orders
    .filter((order) => order.orderStatus === "Completed" && (String(order.buyerId) === String(profile.id) || String(order.sellerId) === String(profile.id)))
    .sort((a, b) => new Date(b.completedAt || b.createdAt) - new Date(a.completedAt || a.createdAt));
  return <section className="profile-page"><p className="eyebrow">YOUR ACCOUNT</p><h1>Your transactions</h1><p className="page-intro">Completed purchases, sales, and rentals will show up here.</p><ProfileTabs active="history" />
    {ordersError && <p className="form-notice" role="alert">{ordersError}</p>}
    {transactions.length ? <div className="transaction-history-list">{transactions.map((order) => {
      const isSeller = String(order.sellerId) === String(profile.id);
      const unitPrice = Number(order.transactionPrice ?? order.price ?? 0);
      const quantity = Number(order.quantity || 1);
      const total = unitPrice * quantity * (order.offerType === "rent" ? Number(order.rentalDays || 1) : 1);
      const completedDate = new Date(order.completedAt || order.createdAt);
      const dateLabel = Number.isNaN(completedDate.getTime()) ? "—" : completedDate.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
      const expanded = Boolean(expandedTransactions[order.orderId]);
      return <article className="transaction-history-card" key={order.orderId}>
        <div className="transaction-history-heading"><div><span className={`history-role ${isSeller ? "seller" : "buyer"}`}>{isSeller ? "Seller transaction" : "Buyer transaction"}</span><span className={`order-type-badge ${order.offerType}`}>{order.offerType === "rent" ? "Rental" : "Purchase"}</span></div><span className="history-status complete">Completed</span></div>
        <div className="transaction-history-compact"><div><h2>{order.title}</h2><small>{isSeller ? `Buyer: ${order.buyerName}` : `Seller: ${order.sellerName}`} · {dateLabel}</small></div><strong>Total ₱{total.toLocaleString("en-PH")}</strong><button className="history-view-button" type="button" aria-expanded={expanded} onClick={() => setExpandedTransactions((current) => ({ ...current, [order.orderId]: !current[order.orderId] }))}>{expanded ? "Hide" : "View"}</button></div>
        {expanded && <>
        <div className="transaction-history-details">
          <p><span>{isSeller ? "Buyer" : "Seller"}</span><strong>{isSeller ? order.buyerName : order.sellerName}</strong></p>
          <p><span>Completed</span><strong>{dateLabel}</strong></p>
          <p><span>Quantity</span><strong>{quantity}</strong></p>
          <p><span>Unit price</span><strong>₱{unitPrice.toLocaleString("en-PH")}{order.offerType === "rent" ? " / day" : ""}</strong></p>
          {order.offerType === "rent" && <p><span>Rental duration</span><strong>{order.rentalDays || 1} day(s)</strong></p>}
          <p><span>Meet-up</span><strong>{order.meetupLocation || "—"}{order.meetupDate ? ` · ${new Date(order.meetupDate).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" })}` : ""}{order.meetupTime ? ` · ${order.meetupTime}` : ""}</strong></p>
          <p><span>Payment</span><strong>{order.paymentMethod || "Cash on meet-up"} · {order.paymentStatus || "Paid"}</strong></p>
        </div>
        <div className="transaction-history-total"><small>Order #{String(order.orderId).slice(-8).toUpperCase()}</small></div>
        </>}
      </article>;
    })}</div> : <div className="empty-state"><h2>No completed transactions yet</h2><p>Once an order is complete, you’ll find it here.</p><Link className="button button-secondary" to="/app/marketplace">Browse items</Link></div>}
  </section>;
}

export function NewListingPage() {
  const { addListing, listingError, confirmAction } = useOutletContext();
  const navigate = useNavigate();
  const submit = async (listing) => {
    const confirmed = await confirmAction({
      title: "Submit this listing?",
      message: "Your listing will be sent to the admin for review. It won’t appear publicly until approved.",
      confirmText: "Submit for review",
    });
    if (!confirmed) return false;
    if (await addListing(listing)) navigate("/app/profile/listings");
  };
  return <section className="profile-page new-listing-page">{listingError && <p className="form-notice" role="alert">Could not save the listing: {listingError}</p>}<ProductForm onSubmit={submit} onCancel={() => navigate("/app/profile")} /></section>;
}


export function SettingsPage() {
  const { profile, saveProfile, logout, confirmAction } = useOutletContext();
  const [fullName, setFullName] = useState(profile.fullName);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setNotice("");
    setSaving(true);
    try {
      await saveProfile({ fullName: fullName.trim() });
      setSaved(true);
    } catch (error) {
      setNotice(error.message);
      setSaved(false);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (await confirmAction({ title: "Log out?", message: "Are you sure you want to log out of KabsuHayan?", confirmText: "Log out" })) {
      logout();
    }
  };

  return (
    <section className="profile-page">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h1>Account settings</h1>
      <p className="page-intro">
        Update your name and keep your account details current.
      </p>

      <ProfileTabs active="settings" />

      <form className="settings-form" onSubmit={submit}>
        <label>
          Full name
          <input
            value={fullName}
            onChange={(event) => {
              setFullName(event.target.value);
              setSaved(false);
            }}
            required
          />
        </label>

        <label>
          Student number
          <input value={profile.studentNumber} readOnly />
        </label>

        <label>
          CvSU email
          <input type="email" value={profile.email} readOnly />
        </label>

        <label className="check-row">
          <input type="checkbox" defaultChecked />
          Email me when I get a new message
        </label>

        <button className="button button-primary" disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>

        <small>
          {notice || (saved ? "Profile changes saved to your account." : "Your account details come from your profile.")}
        </small>
      </form>

      <div className="settings-logout">
        <h3>Account</h3>
        <p>Ready to leave KabsuHayan?</p>

        <button
          type="button"
          className="button"
          onClick={handleLogout}
        >
          Log Out
        </button>
      </div>
    </section>
  );
}
