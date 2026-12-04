import { Link } from "react-router-dom";
import { getOfferPrice, getOfferTypes, getListingStock } from "../data/productUtils";

export default function ProductCard({ product, isFavorite = false, onToggleFavorite, showFavorite = true, linkToDetails = true }) {
  const offers = getOfferTypes(product);
  const stock = getListingStock(product);
  const coverImage = product.imageUrl || product.images?.[0];
  const rentalUnavailable = offers.includes("rent") && ["reserved", "rented"].includes(product.status);
  const soldOut = stock <= 0 || ["sold", "unavailable"].includes(product.status);
  const photo = <div className={`product-photo ${product.photoTone || "tone-paper"}`}>
    {coverImage ? (
      <img src={coverImage} alt={product.title} />
    ) : (
      <span className="photo-placeholder" aria-hidden="true">{product.symbol || "□"}</span>
    )}
    <span className={`listing-tag ${offers.length > 1 ? "both" : offers[0]}`}>{offers.length > 1 ? "For sale + rent" : offers[0] === "rent" ? "For rent" : "For sale"}</span>
    <span className={`item-condition-tag ${product.condition === "New" ? "new" : "used"}`}>{product.condition === "New" ? "Brand new" : "Second-hand"}</span>
    {(rentalUnavailable || soldOut) && <span className="listing-stock-overlay">{product.status === "sold" ? "Sold" : product.status === "rented" ? "Rented" : rentalUnavailable ? "Currently unavailable" : product.condition === "New" ? "Out of stock" : "Sold out"}</span>}
  </div>;
  return (
    <article className="product-card">
      {linkToDetails ? <Link className="product-photo-link" to={`/app/products/${product.id}`}>{photo}</Link> : <div className="product-photo-link">{photo}</div>}
      {showFavorite && <button
        className={`favorite-button ${isFavorite ? "saved" : ""}`}
        type="button"
        aria-label={isFavorite ? "Remove from favorites" : "Save to favorites"}
        aria-pressed={isFavorite}
        onClick={() => onToggleFavorite?.(product.id)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11a4.8 4.8 0 0 1 8.8-2.6 4.8 4.8 0 0 1 8.8 2.6Z" /></svg>
      </button>}
      <div className="product-info">
        {linkToDetails ? <Link to={`/app/products/${product.id}`} className="product-title">{product.title}</Link> : <span className="product-title">{product.title}</span>}
        {offers.length > 1 ? <div className="product-price product-price-both"><span>Buy ₱{getOfferPrice(product, "buy").toLocaleString("en-PH")}</span><span>Rent ₱{getOfferPrice(product, "rent").toLocaleString("en-PH")}<small> / day</small></span></div> : <p className="product-price">₱{getOfferPrice(product, offers[0]).toLocaleString("en-PH")}{offers[0] === "rent" ? <small> / day</small> : null}</p>}
        {product.ratingCount > 0 && <p className="product-rating-summary"><span>★</span> {Number(product.ratingAverage).toFixed(1)} <small>({product.ratingCount})</small></p>}
        <p className="product-meta">{product.categoryLabel || product.category} · {product.sellerName} · {product.status === "sold" ? "Sold" : product.status === "rented" ? "Rented" : rentalUnavailable ? "Currently unavailable" : soldOut ? product.condition === "New" ? "Out of stock" : "Sold out" : `${stock} in stock`}</p>
      </div>
    </article>
  );
}
