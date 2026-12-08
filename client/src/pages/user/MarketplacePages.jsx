import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { MapContainer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import ProductCard from "../../components/ProductCard";
import MapLayers from "../../components/MapLayers";
import { formatMeetupDate, formatMeetupTime, getAvailableMeetupTimes, getListingStock, getOfferPrice, getOfferTypes, getUpcomingMeetupDates } from "../../data/productUtils";
import { getProductReviews, submitListingReport } from "../../services/api";

const categories = ["Books", "Uniforms", "Electronics", "School supplies", "Others"];

function CheckoutMeetupMap({ locations, selectedId, onSelect }) {
  const center = locations.length ? [Number(locations[0].latitude), Number(locations[0].longitude)] : [14.198758, 120.881493];
  return <MapContainer center={center} zoom={16} scrollWheelZoom className="checkout-meetup-map">
    <MapLayers />
    {locations.map((location, index) => {
      const id = String(location._id || location.id || location.name);
      return <Marker key={id} position={[Number(location.latitude), Number(location.longitude)]} icon={L.divIcon({ className: `checkout-pin ${id === selectedId ? "selected" : ""}`, html: `<span>${index + 1}</span>`, iconSize: [30, 36], iconAnchor: [15, 30] })} eventHandlers={{ click: () => onSelect(id) }}>
        <Popup>{location.name}</Popup>
      </Marker>;
    })}
  </MapContainer>;
}

function CategoryIcon({ index }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" };
  if (index === 0) return <svg viewBox="0 0 24 24" {...common}><path d="M4 5.5h5a3 3 0 0 1 3 3v11a3 3 0 0 0-3-2.5H4z"/><path d="M20 5.5h-5a3 3 0 0 0-3 3v11a3 3 0 0 1 3-2.5h5z"/></svg>;
  if (index === 1) return <svg viewBox="0 0 24 24" {...common}><path d="m8 4 4 2 4-2 4 3-2 4-2-1v10H8V10l-2 1-2-4z"/><path d="M10 7h4"/></svg>;
  if (index === 2) return <svg viewBox="0 0 24 24" {...common}><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 6h4M11 18h2"/></svg>;
  if (index === 3) return <svg viewBox="0 0 24 24" {...common}><path d="m4 17 12-12 4 4L8 21H4z"/><path d="m13 8 3 3M10 11l2 2M7 14l2 2"/></svg>;
  return <svg viewBox="0 0 24 24" {...common}><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>;
}

function ListingTypeIcon({ type }) {
  if (type === "sale") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 13H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>;
  if (type === "rent") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>;
  return null;
}

export function HomePage() {
  return <MarketplacePage isHome />;
}

export function MarketplacePage({ isHome = true }) {
  const { query, favorites, toggleFavorite, listingType, setListingType, listings, getStock, listingsLoading, listingError, profile } = useOutletContext();
  const [category, setCategory] = useState("All categories");
  const [maximumPrice, setMaximumPrice] = useState("");
  const [sort, setSort] = useState("newest");

  const products = useMemo(() => {
    const result = listings.map((product) => ({ ...product, stock: getStock(product) })).filter((product) => {
      if (product.moderationStatus !== "approved") return false;
      const rentalTemporarilyUnavailable = product.availableFor?.includes("rent") && ["reserved", "rented"].includes(product.status);
      const newProductOutOfStock = product.condition === "New" && (product.status === "unavailable" || getListingStock(product) <= 0);
      if (product.status !== "available" && !rentalTemporarilyUnavailable && !newProductOutOfStock) return false;
      if (getListingStock(product) <= 0 && !rentalTemporarilyUnavailable && !newProductOutOfStock) return false;
      const matchesText = `${product.title} ${product.category} ${product.sellerName}`.toLowerCase().includes(query.toLowerCase());
      const offers = getOfferTypes(product);
      const matchesType = listingType === "all" || offers.includes(listingType === "sale" ? "buy" : "rent");
      const matchesCategory = category === "All categories" || product.category === category;
      const matchesPrice = !maximumPrice || offers.some((offer) => getOfferPrice(product, offer) <= Number(maximumPrice));
      return matchesText && matchesType && matchesCategory && matchesPrice;
    });
    const lowestPrice = (product) => Math.min(...getOfferTypes(product).map((offer) => getOfferPrice(product, offer)));
    if (sort === "low") result.sort((a, b) => lowestPrice(a) - lowestPrice(b));
    if (sort === "high") result.sort((a, b) => lowestPrice(b) - lowestPrice(a));
    return result;
  }, [query, listingType, category, maximumPrice, sort, listings, getStock]);

  return (
    <section className={`market-page ${isHome ? "is-home" : ""}`}>
      <div className={`market-heading ${isHome ? "shop-hero" : ""}`}>
        <div>
          <p className="eyebrow">{isHome ? "MADE FOR KABSUHENYOS" : "CVSU INDANG"}</p>
          <h1>{isHome ? <>Good finds, <span>from Kabsuhenyos.</span></> : "All listings"}</h1>
          <p className="page-intro">{isHome ? "Books, uniforms, and campus essentials posted by fellow students. Got something to sell or rent? List it here." : "See what students around campus are selling or renting."}</p>
          {isHome && <div className="shop-hero-actions">
            <Link className="button button-secondary post-link" to="/app/profile/new">Post an item <span aria-hidden="true">↗</span></Link>
            <span>Buy, sell &amp; rent with fellow students</span>
          </div>}
        </div>
        {isHome && <div className="shop-hero-art" aria-hidden="true">
          <div className="shop-hero-orbit" />
          <div className="shop-hero-item shop-hero-book"><CategoryIcon index={0} /></div>
          <div className="shop-hero-item shop-hero-shirt"><CategoryIcon index={1} /></div>
          <div className="shop-hero-item shop-hero-phone"><CategoryIcon index={2} /></div>
          <span className="shop-hero-sparkle">✳</span>
        </div>}
      </div>

      <div className="filter-section"><p>Browse listings</p><div className="listing-filter" aria-label="Listing type">
        {[ ["all", "All items"], ["sale", "Buy items"], ["rent", "Rental items"] ].map(([id, label]) => (
          <button key={id} className={listingType === id ? "selected" : ""} onClick={() => setListingType(id)}><ListingTypeIcon type={id} />{label}</button>
        ))}
      </div></div>

      <div className="category-heading"><h2>Shop by category</h2>{category !== "All categories" && <button className="text-link" onClick={() => setCategory("All categories")}>Clear</button>}</div>
      <div className="category-row">
        {categories.map((name, index) => (
          <button key={name} className={`category-tile category-${index} ${category === name ? "selected" : ""}`} onClick={() => setCategory(category === name ? "All categories" : name)}>
            <CategoryIcon index={index} /><small>{name}</small>
          </button>
        ))}
      </div>

      <div className="results-heading"><div><h2>{isHome ? "Worth a look" : "All campus listings"}</h2><small>{products.length} {products.length === 1 ? "item" : "items"} available</small></div>
        <div className="result-controls"><label>Up to ₱<input type="number" min="0" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} placeholder="Any price" /></label><select aria-label="Sort listings" value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></div>
      </div>

      {listingError && <p className="market-error-note" role="alert"><span aria-hidden="true">!</span> Could not load listings. {listingError} Make sure the server and MongoDB are running.</p>}
      {listingsLoading ? <p className="empty-state">Loading listings…</p> : products.length ? <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} isFavorite={favorites.includes(product.id)} onToggleFavorite={toggleFavorite} showFavorite={!profile?.id || String(product.sellerId) !== String(profile.id)} />)}</div> : <div className={`empty-state marketplace-empty ${listingError ? "has-error" : ""}`}>
        <div className="market-empty-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M10 18h28l-2.5 23h-23L10 18Z" /><path d="M17 19v-5a7 7 0 0 1 14 0v5M19 27c2 2 8 2 10 0" /><path d="m36 7 1.5 3.5L41 12l-3.5 1.5L36 17l-1.5-3.5L31 12l3.5-1.5L36 7Z" /></svg></div>
        <p className="eyebrow">{listingError ? "HAVING TROUBLE" : "THE FIRST POST IS YOURS"}</p>
        <h2>{listingError ? "Listings didn’t load" : "Nothing posted yet"}</h2>
        <p>{listingError ? "Check your connection and give it another try." : "Got something another student could use? Put it up for sale or rent."}</p>
        {!listingError && <Link className="button button-primary" to="/app/profile/new">Post the first item <span aria-hidden="true">↗</span></Link>}
      </div>}
    </section>
  );
}

export function CartPage({ directCheckout = false }) {
  const {
    cartItems,
    listings,
    removeFromCart,
    setCartQuantity,
    checkoutCart,
    getStock,
  } = useOutletContext();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [selectedKeys, setSelectedKeys] = useState(() => cartItems.map((item) => `${item.productId}:${item.offerType}`));
  const [notice, setNotice] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [checkoutDetails, setCheckoutDetails] = useState({});
  const [dateRefresh, setDateRefresh] = useState(0);
  const directProductId = directCheckout ? searchParams.get("productId") : "";
  const directProduct = listings.find((listing) => String(listing.id) === String(directProductId));

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setDateRefresh((current) => current + 1), nextMidnight.getTime() - now.getTime());
    return () => window.clearTimeout(timer);
  }, [dateRefresh]);

  const items = directCheckout
    ? directProduct && searchParams.get("offerType") === "buy"
      ? [{ productId: directProduct.id, offerType: "buy", quantity: 1, product: directProduct, key: `${directProduct.id}:buy` }]
      : []
    : cartItems.map((item) => {
    const product = listings.find((listing) => listing.id === item.productId);
    return product ? { ...item, product, key: `${item.productId}:${item.offerType}` } : null;
    }).filter(Boolean);
  const allSelected = items.length > 0 && items.every((item) => selectedKeys.includes(item.key));
  const selectedItems = directCheckout ? items : items.filter((item) => selectedKeys.includes(item.key));
  const total = selectedItems.reduce((sum, item) => sum + getOfferPrice(item.product, item.offerType) * item.quantity, 0);
  const updateCheckoutDetail = (key, field, value) => setCheckoutDetails((current) => ({ ...current, [key]: { ...current[key], [field]: value } }));

  const toggleItem = (key) => setSelectedKeys((current) => current.includes(key)
    ? current.filter((itemKey) => itemKey !== key)
    : [...current, key]);

  const checkout = async () => {
    for (const item of selectedItems) {
      const detail = checkoutDetails[item.key] || {};
      const arrangeInChat = detail.meetupDate === "custom";
      if (!arrangeInChat && !getUpcomingMeetupDates(item.product.availableMeetups).includes(detail.meetupDate)) {
        setNotice(`Choose one of the dates selected by the seller for ${item.product.title}.`);
        return;
      }
      if (!detail.meetupLocationId || (!arrangeInChat && !detail.meetupSlotId) || (item.offerType === "rent" && (!Number.isInteger(Number(detail.rentalDays)) || Number(detail.rentalDays) < 1))) {
        setNotice(`Choose a seller meetup location${item.offerType === "rent" ? " and rental duration" : ""} for ${item.product.title}.`);
        return;
      }
    }
    setCheckingOut(true);
    const directItems = directCheckout ? selectedItems.map(({ productId, offerType, quantity }) => ({ productId, offerType, quantity })) : null;
    const result = await checkoutCart(selectedKeys, checkoutDetails, directItems);
    setCheckingOut(false);
    if (result.error) {
      setNotice(result.error);
      return;
    }
    if (result.addedCount) {
      const customScheduleRequested = selectedItems.some((item) => checkoutDetails[item.key]?.meetupDate === "custom");
      setNotice(`${result.addedCount} ${result.addedCount === 1 ? "order request was" : "order requests were"} sent. Waiting for seller confirmation.${customScheduleRequested ? " Use Contact seller in Orders to agree on a meet-up date." : ""}`);
      if (directCheckout) setOrderPlaced(true);
      else setSelectedKeys([]);
    } else {
      setNotice("The selected item is no longer available. Refresh the page and try again.");
    }
    if (result.skippedCount) setNotice(result.skipped?.[0]?.message || `${result.addedCount} item(s) ordered. Some were unavailable and stayed in your cart.`);
  };

  return <section className="cart-page">
    <p className="eyebrow">{directCheckout ? "CHECKOUT" : "YOUR BAG"}</p>
    <h1>{directCheckout ? "Buy this item" : "Your cart"}</h1>
    <p className="page-intro">{directCheckout ? "Choose a meet-up and send your request to the seller." : "Take a look at your picks before you send an order."}</p>
    {notice && <p className="form-notice" role="status">{notice}</p>}
    {!items.length ? <div className="empty-state"><h2>{directCheckout ? "This item isn’t available" : "Nothing in your cart yet"}</h2><p>{directCheckout ? "It may have been removed or someone else may have bought it." : "Browse around and add something when you find it."}</p><Link className="button button-primary" to="/app/marketplace">Browse items</Link></div> : orderPlaced ? <div className="empty-state"><h2>Request sent to the seller</h2><p>You can check for updates in your orders.</p><Link className="button button-primary" to="/app/orders">View my orders</Link></div> : <>
      {!directCheckout && <div className="cart-select-all">
        <label><input type="checkbox" checked={allSelected} onChange={() => setSelectedKeys(allSelected ? [] : items.map((item) => item.key))} /> Select all</label>
        <span>{selectedItems.length} selected</span>
      </div>}
      <div className="shopping-cart-list">
        {items.map((item) => {
          const { product, offerType, quantity, key } = item;
          const unitPrice = getOfferPrice(product, offerType);
          return <article className="shopping-cart-item" key={key}>
            <label className="cart-item-select"><input type="checkbox" checked={selectedKeys.includes(key)} onChange={() => toggleItem(key)} aria-label={`Select ${product.title}`} /></label>
            <div className={`cart-item-photo ${product.photoTone || "tone-paper"}`}>{product.imageUrl ? <img src={product.imageUrl} alt={product.title} /> : <span>{product.symbol || "▱"}</span>}</div>
            <div className="cart-item-info">
              <span className={`order-type-badge ${offerType}`}>{offerType === "rent" ? "Rent" : "Buy"}</span>
              <h2>{product.title}</h2>
              <p>{product.category} · {product.condition}</p>
              <strong>₱{unitPrice.toLocaleString("en-PH")}{offerType === "rent" ? <small> / day</small> : null}</strong>
              <div className="checkout-details-block">
                <h3>Pick a meet-up spot</h3><p>Choose one of the places the seller listed.</p>
                {(product.meetupLocations || []).length ? <>
                  <CheckoutMeetupMap locations={product.meetupLocations} selectedId={checkoutDetails[key]?.meetupLocationId || ""} onSelect={(id) => updateCheckoutDetail(key, "meetupLocationId", id)} />
                  <div className="checkout-location-list">{product.meetupLocations.map((location, index) => { const id = String(location._id || location.id || location.name); return <label key={id}><input type="radio" name={`meetup-${key}`} checked={checkoutDetails[key]?.meetupLocationId === id} onChange={() => updateCheckoutDetail(key, "meetupLocationId", id)} /><span className="checkout-pin-number">{index + 1}</span>{location.name}</label>; })}</div>
                </> : <p className="form-notice">This listing has no saved meet-up locations. Ask the seller to update the listing.</p>}
                <h3>When works for you?</h3>
                <div className="cart-meetup-options">
                  <label>Preferred date<select value={checkoutDetails[key]?.meetupDate || ""} onChange={(event) => { const date = event.target.value; const time = getAvailableMeetupTimes(product.availableMeetups, date)[0] || ""; updateCheckoutDetail(key, "meetupDate", date); updateCheckoutDetail(key, "meetupTime", time); updateCheckoutDetail(key, "meetupSlotId", date && time ? `${date}-${time}` : ""); }} required><option value="">Select date</option>{getUpcomingMeetupDates(product.availableMeetups).map((date) => <option key={date} value={date}>{formatMeetupDate(date)}</option>)}<option value="custom">Arrange date in chat</option></select></label>
                  <label>Preferred time<select value={checkoutDetails[key]?.meetupTime || ""} disabled={checkoutDetails[key]?.meetupDate === "custom"} onChange={(event) => { const time = event.target.value; updateCheckoutDetail(key, "meetupTime", time); updateCheckoutDetail(key, "meetupSlotId", checkoutDetails[key]?.meetupDate && time ? `${checkoutDetails[key].meetupDate}-${time}` : ""); }} required={checkoutDetails[key]?.meetupDate !== "custom"}><option value="">{checkoutDetails[key]?.meetupDate === "custom" ? "Arrange in chat" : "Select time"}</option>{getAvailableMeetupTimes(product.availableMeetups, checkoutDetails[key]?.meetupDate).map((time) => <option key={time} value={time}>{formatMeetupTime(time)}</option>)}</select></label>
                  {offerType === "rent" && <label>Rental duration (days)<input type="number" min="1" step="1" value={checkoutDetails[key]?.rentalDays || ""} onChange={(event) => updateCheckoutDetail(key, "rentalDays", Number(event.target.value))} required /></label>}
                </div>
              </div>
              {!directCheckout && <div className="cart-item-controls">
                <div className="quantity-control" aria-label={`Quantity for ${product.title}`}>
                  <button type="button" onClick={() => setCartQuantity(key, quantity - 1)} aria-label="Decrease quantity">−</button>
                  <span>{quantity}</span>
                  <button type="button" disabled={quantity >= getStock(product)} onClick={() => setCartQuantity(key, quantity + 1)} aria-label="Increase quantity">+</button>
                </div>
                <button type="button" className="text-link" onClick={() => removeFromCart(key)}>Remove</button>
              </div>}
            </div>
            <strong className="cart-item-subtotal">₱{(unitPrice * quantity).toLocaleString("en-PH")}</strong>
          </article>;
        })}
      </div>
      <aside className="cart-checkout-bar">
        <div><span>{selectedItems.reduce((sum, item) => sum + item.quantity, 0)} item(s) {directCheckout ? "· Buy now" : "selected"} · Cash on meet-up</span><strong>₱{total.toLocaleString("en-PH")}</strong></div>
        <button className="button button-primary" type="button" onClick={checkout} disabled={!selectedItems.length || checkingOut}>{checkingOut ? "Sending request…" : directCheckout ? "Place order" : "Confirm checkout"}</button>
      </aside>
    </>}
  </section>;
}

export function OrdersPage() {
  const { orders, ordersError, updateOrder, deleteOrder, submitOrderReview, profile, confirmAction } = useOutletContext();
  const [view, setView] = useState("purchases");
  const [activeTab, setActiveTab] = useState("All");
  const [showDetails, setShowDetails] = useState({});
  const [scheduleDrafts, setScheduleDrafts] = useState({});
  const [reviewOpen, setReviewOpen] = useState({});
  const [reviewDrafts, setReviewDrafts] = useState({});
  const orderTabs = ["All", "Pending", "Confirmed", "Ongoing", "Completed", "Cancelled"];
  const unfinishedOrders = orders.filter((order) => !["Completed", "Cancelled"].includes(order.orderStatus));
  const purchaseBadge = unfinishedOrders.filter((order) => String(order.buyerId) === String(profile.id) && order.offerType === "buy").length;
  const rentalBadge = unfinishedOrders.filter((order) => String(order.buyerId) === String(profile.id) && order.offerType === "rent").length;
  const sellerBadge = unfinishedOrders.filter((order) => String(order.sellerId) === String(profile.id)).length;
  const roleOrders = orders.filter((order) => view === "sales"
    ? String(order.sellerId) === String(profile.id)
    : String(order.buyerId) === String(profile.id));
  const filteredOrders = view === "sales" ? roleOrders : roleOrders.filter((order) => (view === "rentals") === (order.offerType === "rent"));
  const ongoingStatuses = ["Awaiting meet-up", "Rental ongoing", "Awaiting return", "To review", "Returns"];
  const visibleOrders = activeTab === "All" ? filteredOrders : activeTab === "Ongoing"
    ? filteredOrders.filter((order) => ongoingStatuses.includes(order.orderStatus))
    : filteredOrders.filter((order) => order.orderStatus === activeTab);

  return <section className="cart-page">
    <p className="eyebrow">YOUR ACTIVITY</p>
    <h1>{view === "sales" ? "Orders for your listings" : "Your orders"}</h1>
    <p className="page-intro">{view === "sales" ? "See who wants to buy or rent your listings, and sort out the details here." : "Follow your orders and meet-up plans here."}</p>
    {ordersError && <p className="form-notice" role="alert">{ordersError}</p>}
    <nav className="order-tabs" aria-label="Order type">
      <button type="button" className={`order-tab ${view === "purchases" ? "active" : ""}`} aria-pressed={view === "purchases"} onClick={() => { setView("purchases"); setActiveTab("All"); }}>Purchases{purchaseBadge > 0 && <span className="order-count-badge">{purchaseBadge}</span>}</button>
      <button type="button" className={`order-tab ${view === "rentals" ? "active" : ""}`} aria-pressed={view === "rentals"} onClick={() => { setView("rentals"); setActiveTab("All"); }}>Rentals{rentalBadge > 0 && <span className="order-count-badge">{rentalBadge}</span>}</button>
      <button type="button" className={`order-tab ${view === "sales" ? "active" : ""}`} aria-pressed={view === "sales"} onClick={() => { setView("sales"); setActiveTab("All"); }}>Seller orders{sellerBadge > 0 && <span className="order-count-badge">{sellerBadge}</span>}</button>
    </nav>
    <nav className="order-tabs" aria-label="Filter orders">
      {orderTabs.map((tab) => {
        const count = tab === "All" ? filteredOrders.length : tab === "Ongoing" ? filteredOrders.filter((order) => ongoingStatuses.includes(order.orderStatus)).length : filteredOrders.filter((order) => order.orderStatus === tab).length;
        return <button key={tab} type="button" className={`order-tab ${activeTab === tab ? "active" : ""}`} aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}>{tab}<span>{count}</span></button>;
      })}
    </nav>
    {view === "sales" && <div className="seller-order-summary"><article><small>Pending</small><strong>{roleOrders.filter((order) => order.orderStatus === "Pending").length}</strong></article><article><small>Confirmed</small><strong>{roleOrders.filter((order) => order.orderStatus === "Confirmed").length}</strong></article><article><small>Completed</small><strong>{roleOrders.filter((order) => order.orderStatus === "Completed").length}</strong></article></div>}
    {!visibleOrders.length ? <div className="empty-state"><h2>{filteredOrders.length ? `No ${activeTab.toLowerCase()} orders right now` : view === "sales" ? "No one’s sent an order yet" : view === "rentals" ? "No rentals yet" : "No purchases yet"}</h2><p>{filteredOrders.length ? "They’ll show up here when there’s an update." : view === "sales" ? "Requests for your listings will show up here." : "Your orders will show up here once you place one."}</p>{view !== "sales" && <Link className="button button-primary" to="/app/marketplace">Browse items</Link>}</div> :
      <div className="order-list">{visibleOrders.map((order) => {
        const isSeller = String(order.sellerId) === String(profile.id);
        const reviewDraft = reviewDrafts[order.orderId] || { rating: 0, review: "" };
        const scheduleDraft = scheduleDrafts[order.orderId] || {};
        const meetupDateDraft = scheduleDraft.date ?? (order.meetupDate ? new Date(order.meetupDate).toISOString().slice(0, 10) : "");
        const meetupTimeDraft = scheduleDraft.time ?? order.meetupTime ?? "";
        const canReview = !isSeller && (
          Boolean(order.buyerRating)
          || (order.offerType === "rent" && order.orderStatus === "Completed")
          || (order.offerType === "buy" && Boolean(order.buyerReceivedAt) && ["To review", "Completed"].includes(order.orderStatus))
        );
        return <article className="order-card" key={order.orderId}>
          <div className={`order-photo ${order.photoTone || "tone-paper"}`}>{order.imageUrl ? <img src={order.imageUrl} alt={order.title} /> : <span>{order.symbol || "▱"}</span>}</div>
          <div className="order-main"><div className="order-title-row"><div><span className={`order-type-badge ${order.offerType}`}>{order.offerType === "rent" ? "Rent" : "Buy"}</span><h2>{order.title}</h2></div><div className="order-side-actions"><strong className="order-price">₱{(Number(order.transactionPrice ?? order.price) * Number(order.quantity || 1)).toLocaleString("en-PH")}<small>{order.quantity || 1} × ₱{Number(order.transactionPrice ?? order.price).toLocaleString("en-PH")}{order.offerType === "rent" ? " / day" : ""}</small></strong>{order.orderStatus === "Cancelled" && <button className="order-remove-button" type="button" aria-label={`Remove cancelled order for ${order.title}`} title="Remove from cancelled orders" onClick={async () => { if (await confirmAction({ title: "Remove cancelled order?", message: `Remove ${order.title} from your cancelled orders?`, confirmText: "Remove", cancelText: "Keep", danger: true })) deleteOrder(order.orderId); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V3h8v3m-9 0 1 15h8l1-15M10 10v7M14 10v7" /></svg></button>}</div></div>
            <p className="order-seller">Order #{String(order.orderId).slice(-8).toUpperCase()} · {isSeller ? `Buyer: ${order.buyerName}` : `Seller: ${order.sellerName}`} · {new Date(order.createdAt || order.orderedAt).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" })}</p>
            <p className="order-seller">Payment: Cash on meet-up · {order.paymentStatus || "Pending"}</p>
            <p className="order-seller">Meet-up: {order.meetupLocation} · {order.meetupDate ? new Date(order.meetupDate).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" }) : order.meetupSchedule === "chat" ? "Date to be arranged in chat" : "Schedule pending"} {order.meetupTime}</p>
            {order.offerType === "rent" && <p className="order-seller">Rental: {order.rentalDays || "—"} day(s) · Return by {order.returnDate ? new Date(order.returnDate).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" }) : "to be arranged"}</p>}
            <span className="order-status"><i />{order.orderStatus}</span>
            <div className="transaction-complete-row"><button type="button" className="button button-secondary" onClick={() => setShowDetails((current) => ({ ...current, [order.orderId]: !current[order.orderId] }))}>{showDetails[order.orderId] ? "Hide order details" : "View order details / pinned location"}</button><Link className="button button-secondary" to={`/app/messages?with=${isSeller ? order.buyerId : order.sellerId}&product=${order.productId}`}>{isSeller ? "Contact buyer" : "Contact seller"}</Link></div>
            {!isSeller && ["Pending", "Confirmed"].includes(order.orderStatus) && <div className="transaction-complete-row"><button className="button button-secondary" type="button" onClick={async () => { if (await confirmAction({ title: "Cancel this order?", message: `Cancel your order for ${order.title}? This action cannot be undone.`, confirmText: "Cancel order", cancelText: "Keep order", danger: true })) { const cancelled = await updateOrder(order.orderId, { orderStatus: "Cancelled" }); if (cancelled) setActiveTab("Cancelled"); } }}>Cancel order</button></div>}
            {isSeller && ["Pending", "Confirmed"].includes(order.orderStatus) && <details className="order-reschedule"><summary>{order.meetupSchedule === "chat" && !order.meetupDate ? "Set agreed meet-up" : "Reschedule meet-up"}</summary><div><input type="date" min={new Date().toISOString().slice(0, 10)} value={meetupDateDraft} onChange={(event) => setScheduleDrafts((current) => ({ ...current, [order.orderId]: { ...current[order.orderId], date: event.target.value } }))} /><input type="time" value={meetupTimeDraft} onChange={(event) => setScheduleDrafts((current) => ({ ...current, [order.orderId]: { ...current[order.orderId], time: event.target.value } }))} /><button className="button button-secondary" type="button" disabled={!meetupDateDraft || !meetupTimeDraft} onClick={async () => { const saved = await updateOrder(order.orderId, { meetupDate: meetupDateDraft, meetupTime: meetupTimeDraft }); if (saved) setScheduleDrafts((current) => ({ ...current, [order.orderId]: undefined })); }}>Save schedule</button></div></details>}
            {isSeller && order.orderStatus === "Pending" && <div className="transaction-complete-row"><button className="button button-primary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "Confirmed" })}>Confirm order</button><button className="button button-secondary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "Cancelled" })}>Decline</button></div>}
            {isSeller && order.orderStatus === "Confirmed" && <div className="transaction-complete-row"><button className="button button-primary" type="button" disabled={!order.meetupDate || !order.meetupTime} onClick={() => updateOrder(order.orderId, { orderStatus: "Awaiting meet-up" })}>Ready for meet-up</button><small>Payment: Cash on meet-up</small></div>}
            {isSeller && order.orderStatus === "Confirmed" && (!order.meetupDate || !order.meetupTime) && <p className="field-hint">Agree on a date with the buyer in chat and save the schedule before the meet-up.</p>}
            {!isSeller && order.orderStatus === "Awaiting meet-up" && order.offerType === "buy" && <div className="transaction-complete-row"><button className="button button-primary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "To review" })}>Confirm item received</button></div>}
            {!isSeller && order.orderStatus === "Awaiting meet-up" && order.offerType === "rent" && <p className="field-hint">Meet the seller to pick up your rental.</p>}
            {isSeller && order.orderStatus === "Awaiting meet-up" && order.offerType === "rent" && <div className="transaction-complete-row"><button className="button button-primary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "Rental ongoing" })}>Confirm handover</button></div>}
            {!isSeller && order.orderStatus === "Rental ongoing" && <div className="transaction-complete-row"><button className="button button-secondary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "Awaiting return" })}>Request item return</button></div>}
            {isSeller && order.orderStatus === "Awaiting return" && <div className="transaction-complete-row"><button className="button button-primary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "Completed" })}>Confirm return &amp; inspection</button></div>}
            {!isSeller && order.orderStatus === "To review" && <div className="transaction-complete-row"><span className="field-hint">Waiting for seller to confirm handover and payment.</span></div>}
            {!isSeller && order.orderStatus === "To review" && <div className="transaction-complete-row"><button className="button button-secondary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "Returns" })}>Request a return</button></div>}
            {isSeller && order.orderStatus === "To review" && <div className="transaction-complete-row"><button className="button button-primary" type="button" onClick={async () => { if (await confirmAction({ title: "Confirm transaction completion?", message: "Confirm that the item was handed over and cash payment was received?", confirmText: "Complete transaction" })) updateOrder(order.orderId, { orderStatus: "Completed" }); }}>Confirm handover &amp; payment</button></div>}
            {order.orderStatus === "Returns" && !isSeller && <div className="transaction-complete-row"><span className="field-hint">Return requested</span><button className="button button-secondary" type="button" onClick={() => updateOrder(order.orderId, { orderStatus: "To review" })}>Cancel return</button></div>}
            {order.orderStatus === "Returns" && isSeller && <p className="field-hint">The buyer requested a return.</p>}
            {order.orderStatus === "Completed" && <p className="transaction-complete-note">Successful · Cash on delivery received · {new Date(order.completedAt || order.createdAt).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" })}</p>}
            {canReview && <section className="order-review" aria-label={`Review ${order.title}`}>
              {order.buyerRating ? <><div className="order-review-heading"><b>Your review</b><span className="review-stars" aria-label={`${order.buyerRating} out of 5 stars`}>{"★".repeat(order.buyerRating)}{"☆".repeat(5 - order.buyerRating)}</span></div>{order.buyerReview && <p>{order.buyerReview}</p>}</> : <>
                <div className="order-review-heading"><b>How was this item?</b><span>Optional</span></div>
                {!reviewOpen[order.orderId] ? <button className="button button-secondary" type="button" onClick={() => setReviewOpen((current) => ({ ...current, [order.orderId]: true }))}>Rate item</button> : <form className="order-review-form" onSubmit={async (event) => { event.preventDefault(); if (!reviewDraft.rating) return; const saved = await submitOrderReview(order.orderId, { rating: Number(reviewDraft.rating), review: reviewDraft.review }); if (saved) setReviewOpen((current) => ({ ...current, [order.orderId]: false })); }}>
                  <div className="review-rating-picker" role="group" aria-label="Choose a rating from 1 to 5 stars">{[1, 2, 3, 4, 5].map((rating) => <button key={rating} type="button" className={Number(reviewDraft.rating) >= rating ? "selected" : ""} aria-label={`${rating} star${rating === 1 ? "" : "s"}`} aria-pressed={Number(reviewDraft.rating) === rating} onClick={() => setReviewDrafts((current) => ({ ...current, [order.orderId]: { ...reviewDraft, rating } }))}>★</button>)}</div>
                  <label>Review (optional)<textarea value={reviewDraft.review} maxLength={1000} placeholder="Share a few words about the item." onChange={(event) => setReviewDrafts((current) => ({ ...current, [order.orderId]: { ...reviewDraft, review: event.target.value } }))} /></label>
                  <div className="transaction-complete-row"><button className="button button-primary" type="submit" disabled={!reviewDraft.rating}>Submit review</button><button className="button button-secondary" type="button" onClick={() => setReviewOpen((current) => ({ ...current, [order.orderId]: false }))}>Not now</button></div>
                </form>}
              </>}
            </section>}
            {showDetails[order.orderId] && <div className="meetup-card"><div className="meetup-heading"><span className="map-pin-icon">⌖</span><div><b>Selected seller meet-up location</b><small>{order.meetupLocation}</small></div></div>
              {Number.isFinite(Number(order.meetupCoordinates?.latitude)) && Number.isFinite(Number(order.meetupCoordinates?.longitude)) && <MapContainer center={[Number(order.meetupCoordinates.latitude), Number(order.meetupCoordinates.longitude)]} zoom={17} scrollWheelZoom className="order-location-map"><MapLayers /><Marker position={[Number(order.meetupCoordinates.latitude), Number(order.meetupCoordinates.longitude)]}><Popup>{order.meetupLocation}</Popup></Marker></MapContainer>}
            </div>}
          </div>
        </article>;
      })}</div>}
    <p className="order-info-caption">Orders are saved to your account. Payment is cash on delivery only.</p>
  </section>;
}

export function ProductDetailsPage() {
  const { id } = useParams();
  const { favorites, toggleFavorite, listings, requireLogin, addToCart, getStock, profile, updateListing, markListingAsSold, confirmAction } = useOutletContext();
  const [notice, setNotice] = useState("");
  const [reviews, setReviews] = useState([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Misleading listing");
  const [reportDetails, setReportDetails] = useState("");
  const [reporting, setReporting] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const navigate = useNavigate();
  const product = listings.find((item) => item.id === id);
  useEffect(() => {
    if (!product?.id) return undefined;
    setActivePhotoIndex(0);
    let active = true;
    getProductReviews(product.id).then((items) => { if (active) setReviews(items); }).catch(() => {});
    return () => { active = false; };
  }, [product?.id]);
  if (!product) return <section className="simple-page"><h1>We can’t find that listing</h1><Link to="/app/marketplace">Back to Marketplace</Link></section>;
  const isSeller = Boolean(profile.id) && String(product.sellerId) === String(profile.id);
  const offers = getOfferTypes(product);
  const stock = getStock(product);
  const rentalUnavailable = product.availableFor?.includes("rent") && ["reserved", "rented"].includes(product.status);
  const unavailable = stock <= 0 || Boolean(product.status && product.status !== "available");
  const unavailableLabel = rentalUnavailable
    ? "Currently unavailable"
    : product.condition === "New" ? "Out of stock" : "Sold out";
  const productPhotos = Array.isArray(product.images) && product.images.length
    ? product.images.slice(0, 6)
    : product.imageUrl ? [product.imageUrl] : [];
  const selectedPhotoIndex = productPhotos[activePhotoIndex] ? activePhotoIndex : 0;
  const activePhoto = productPhotos[selectedPhotoIndex];

  const addItem = (offerType) => {
    if (unavailable) {
      setNotice("This listing is out of stock.");
      return;
    }
    const added = addToCart(product, offerType);
    setNotice(added ? "Added to your cart." : "You’ve added all available stock to your cart.");
  };
  const buyNow = () => {
    if (unavailable) {
      setNotice("This listing is out of stock.");
      return;
    }
    const checkoutPath = `/app/checkout?productId=${encodeURIComponent(product.id)}&offerType=buy`;
    if (requireLogin(checkoutPath)) navigate(checkoutPath);
  };
  const messageSeller = () => {
    const messagePath = `/app/messages?with=${encodeURIComponent(product.sellerId)}&product=${encodeURIComponent(product.id)}`;
    if (requireLogin(messagePath)) navigate(messagePath);
  };

  const submitReport = async (event) => {
    event.preventDefault();
    if (!requireLogin(`/app/products/${id}`)) return;
    setReporting(true);
    setNotice("");
    try {
      await submitListingReport({ productId: product.id, reason: reportReason, details: reportDetails });
      setNotice("Thanks. Your report was sent to the admin team.");
      setReportOpen(false);
      setReportDetails("");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setReporting(false);
    }
  };

  return <section className="details-page shop-details-page">
    <nav className="product-breadcrumb" aria-label="Breadcrumb"><Link to="/app/marketplace">Marketplace</Link><span>/</span><span>{product.category}</span><span>/</span><span>{product.title}</span></nav>
    <div className="details-grid product-detail-layout">
      <div className="product-gallery">
        <div className={`product-main-image ${product.photoTone || "tone-paper"}`}>
          {activePhoto ? <img src={activePhoto} alt={`${product.title} photo ${selectedPhotoIndex + 1}`} /> : <div className="product-image-placeholder"><span>{product.symbol || "▱"}</span><small>{product.category || "Campus item"}</small></div>}
          <span className="product-image-tag">{offers.length > 1 ? "For sale + rent" : offers[0] === "rent" ? "For rent" : "For sale"}</span>
        </div>
        {productPhotos.length > 1 && <div className="product-gallery-thumbnails" role="group" aria-label="Product photos">{productPhotos.map((photo, index) => <button key={`${product.id}-photo-${index}`} type="button" className={index === selectedPhotoIndex ? "active" : ""} aria-label={`Show photo ${index + 1}`} aria-pressed={index === selectedPhotoIndex} onClick={() => setActivePhotoIndex(index)}><img src={photo} alt="" /></button>)}</div>}
        <div className="product-gallery-caption"><span>Listed by a CvSU student</span><span>Indang Main Campus</span></div>
      </div>
      <div className="details-copy product-purchase-panel">
        <p className="product-category-line">{product.category} <span>·</span> {product.condition === "New" ? "Brand new" : "Second-hand"}</p>
        <h1>{product.title}</h1>
        <div className="product-price-list">{offers.map((offer) => <div className="product-detail-price" key={offer}><span>{offer === "buy" ? "Buy" : "Rent"}</span><strong>₱{getOfferPrice(product, offer).toLocaleString("en-PH")}{offer === "rent" && <small> / day</small>}</strong></div>)}</div>
        <div className={`product-availability ${unavailable ? "unavailable" : ""}`}><i />{unavailable ? unavailableLabel : `${stock} ${stock === 1 ? "item" : "items"} available`} · Meet-up only</div>
        <div className="product-description-block"><h2>About this item</h2><p className="details-description">{product.description}</p></div>
        <section className="product-reviews"><div className="product-reviews-heading"><h2>Ratings &amp; reviews</h2><strong>{product.ratingCount ? `★ ${Number(product.ratingAverage).toFixed(1)} · ${product.ratingCount} ${product.ratingCount === 1 ? "review" : "reviews"}` : "No ratings yet"}</strong></div>
          {reviews.length ? <div className="product-review-list">{reviews.map((review) => <article key={`${review._id}-${review.reviewedAt}`}><div><b>{review.buyerName || "Student buyer"}</b><span className="review-stars">{"★".repeat(review.buyerRating)}{"☆".repeat(5 - review.buyerRating)}</span></div>{review.buyerReview && <p>{review.buyerReview}</p>}<small>{review.reviewedAt ? new Date(review.reviewedAt).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" }) : "Verified order"}</small></article>)}</div> : <p className="field-hint">Reviews from buyers will appear here after their orders are received.</p>}
        </section>
        <Link className="seller-card" to={`/app/sellers/${product.sellerId}`}><span className="person-mark">{product.sellerName?.[0] || "S"}</span><span><small>Seller</small><b>{product.sellerName}</b><em>CvSU student · Indang Main Campus</em></span><span className="seller-arrow" aria-hidden="true">›</span></Link>
        <div className="product-shop-actions">
        {isSeller ? (
  <div className="details-actions">
    <button
      className="button button-primary"
      disabled={
        unavailable ||
        product.moderationStatus !== "approved" ||
        product.status === "sold"
      }
      onClick={async () => {
        if (await confirmAction({ title: "Mark listing as sold?", message: `Mark “${product.title}” as sold? Buyers will no longer be able to order it.`, confirmText: "Mark as sold" })) {
          try {
            const saved = await markListingAsSold(product.id);

            setNotice(
              saved
                ? "Listing marked as sold. Buyers who messaged you about this item will be notified."
                : "Could not mark this listing as sold."
            );
          } catch {
            setNotice("Could not mark this listing as sold.");
          }
        }
      }}
    >
      {product.moderationStatus !== "approved"
        ? product.moderationStatus === "rejected"
          ? "Rejected · edit to resubmit"
          : "Pending admin approval"
        : product.status === "sold"
          ? "Marked as sold"
          : "Mark as sold"}
    </button>

    <button
      className="button button-secondary"
      onClick={() => navigate("/app/profile/listings")}
    >
      Manage listing
    </button>
  </div>
) : (
  <>            <div className="product-buy-actions">{offers.map((offer) => <div className="product-offer-actions" key={offer}><button className={`button ${offer === offers[0] ? "button-primary" : "button-secondary"}`} disabled={unavailable} onClick={() => addItem(offer)}>{unavailable ? "Out of stock" : `Add to cart · ₱${getOfferPrice(product, offer).toLocaleString("en-PH")}${offer === "rent" ? "/day" : ""}`}</button>{offer === "buy" && <button className="button button-secondary" disabled={unavailable} onClick={buyNow}>Buy now</button>}</div>)}</div>
            <div className="product-secondary-actions"><button className="button button-secondary" onClick={messageSeller}>Message seller</button><button className={`button button-secondary ${favorites.includes(product.id) ? "is-saved" : ""}`} onClick={() => toggleFavorite(product.id)}>{favorites.includes(product.id) ? "♥ Saved" : "♡ Save listing"}</button></div>
            <button className="report-listing-link" type="button" onClick={() => { if (requireLogin(`/app/products/${id}`)) setReportOpen((open) => !open); }}>Report this listing</button>
            </>
        )}
        </div>
        <div className="shop-promise"><span aria-hidden="true">✓</span><p><strong>Student-to-student transaction</strong><small>Arrange a safe campus meetup and pay in person.</small></p></div>
        {reportOpen && <form className="listing-report-form" onSubmit={submitReport}>
          <h2>Report this listing</h2>
          <label>Reason<select value={reportReason} onChange={(event) => setReportReason(event.target.value)}><option>Prohibited item</option><option>Misleading listing</option><option>Incorrect information</option><option>Suspicious activity</option><option>Other</option></select></label>
          <label>Details (optional)<textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={1000} placeholder="Share a little more so the admin team can review it." /></label>
          <div className="admin-review-actions"><button className="button button-primary" type="submit" disabled={reporting}>{reporting ? "Sending…" : "Submit report"}</button><button className="button button-secondary" type="button" onClick={() => setReportOpen(false)}>Cancel</button></div>
        </form>}
        {product.moderationStatus === "rejected" && isSeller && product.moderationNote && <p className="form-notice">Admin note: {product.moderationNote}</p>}
        {notice && <p className="order-notice" role="status">{notice}</p>}
      </div>
    </div>
  </section>;
}
