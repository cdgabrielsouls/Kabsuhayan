
import { useEffect, useState } from "react";
import { FiUploadCloud } from "react-icons/fi";
import CampusMap from "./CampusMap";
import { getNextMeetupTime, meetupTimeOptions } from "../data/productUtils";

const MAX_LISTING_PHOTOS = 6;
const MAX_SOURCE_PHOTO_SIZE = 20 * 1024 * 1024;
const MAX_COMPRESSED_PHOTO_SIZE = 350 * 1024;

function loadImage(source, name) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not read ${name}. Choose another image.`));
    image.src = source;
  });
}

function imageToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not prepare the selected photo."));
    reader.readAsDataURL(blob);
  });
}

async function compressImage(image, name) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error(`Could not process ${name}.`);

  const initialScale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
  let scale = initialScale;
  let compressedBlob;

  for (const quality of [0.82, 0.74, 0.66, 0.58, 0.5]) {
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    compressedBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!compressedBlob) throw new Error(`Could not process ${name}.`);
    if (compressedBlob.size <= MAX_COMPRESSED_PHOTO_SIZE) return imageToDataUrl(compressedBlob);
    scale *= 0.82;
  }

  throw new Error(`${name} is too large to compress. Choose a smaller photo.`);
}

async function compressPhoto(file) {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`);
  if (file.size > MAX_SOURCE_PHOTO_SIZE) throw new Error(`${file.name} must be 20 MB or smaller.`);

  const source = URL.createObjectURL(file);
  try {
    const image = await loadImage(source, file.name);
    return await compressImage(image, file.name);
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function compressDataUrl(source, name) {
  const image = await loadImage(source, name);
  return compressImage(image, name);
}

export default function ProductForm({ onSubmit, onCancel, initialValues = {} }) {
  const [form, setForm] = useState(() => ({
    title: "",
    description: "",
    category: "Books",
    type: "sale",
    condition: "Good",
    ...initialValues,
    availableFor: initialValues.availableFor || (initialValues.type === "both" ? ["buy", "rent"] : [initialValues.type === "rent" ? "rent" : "buy"]),
    salePrice: initialValues.salePrice ?? (initialValues.type !== "rent" ? initialValues.price ?? "" : ""),
    rentalPricePerDay: initialValues.rentalPricePerDay ?? (initialValues.type === "rent" ? initialValues.price ?? "" : ""),
    stock: initialValues.stock ?? 1,
  }));
  const [formNotice, setFormNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [meetupLocations, setMeetupLocations] = useState(
    initialValues.meetupLocations || []
  );
  const [activeDialog, setActiveDialog] = useState(null);
  const [photos, setPhotos] = useState(() => {
    const sources = Array.isArray(initialValues.images) && initialValues.images.length
      ? initialValues.images
      : initialValues.imageUrl ? [initialValues.imageUrl] : [];
    return sources.slice(0, MAX_LISTING_PHOTOS).map((dataUrl, index) => ({
      id: `existing-${index}`,
      name: `Photo ${index + 1}`,
      dataUrl,
      compressed: false,
    }));
  });
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [availableMeetups, setAvailableMeetups] = useState(() => (initialValues.availableMeetups || []).map((slot) => ({
    ...slot,
    startTime: slot.startTime || slot.time || "",
    endTime: slot.endTime || getNextMeetupTime(slot.time || ""),
  })));

  useEffect(() => {
    if (!activeDialog) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setActiveDialog(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [activeDialog]);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handlePhotoSelection = async (event) => {
    const selectedFiles = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = "";
    if (!selectedFiles.length) return;

    const remaining = MAX_LISTING_PHOTOS - photos.length;
    if (remaining <= 0) {
      setFormNotice("A listing can have up to 6 photos.");
      return;
    }

    const exceededLimit = selectedFiles.length > remaining;
    setIsProcessingPhotos(true);
    try {
      const newPhotos = [];
      for (const [index, file] of selectedFiles.slice(0, remaining).entries()) {
        newPhotos.push({
          id: `${file.name}-${file.lastModified}-${Date.now()}-${index}`,
          name: file.name,
          dataUrl: await compressPhoto(file),
          compressed: true,
        });
      }
      setPhotos((current) => [...current, ...newPhotos].slice(0, MAX_LISTING_PHOTOS));
      setFormNotice(exceededLimit ? "Only 6 photos can be added. Extra files were skipped." : "");
    } catch (error) {
      setFormNotice(error instanceof Error ? error.message : "Could not process the selected photos.");
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (!form.availableFor.length) {
      setFormNotice("Choose at least one option: Buy or Rent.");
      return;
    }
    if (meetupLocations.length < 2) {
      setFormNotice("Choose and label at least two meetup locations on the map.");
      return;
    }
    if (meetupLocations.some((location) => !location.name?.trim())) {
      setFormNotice("Add a clear label for each meetup location.");
      return;
    }
    const type = form.availableFor.length === 2 ? "both" : form.availableFor[0] === "rent" ? "rent" : "sale";
    const salePrice = form.availableFor.includes("buy") ? Number(form.salePrice) : null;
    const rentalPricePerDay = form.availableFor.includes("rent") ? Number(form.rentalPricePerDay) : null;
    if (!availableMeetups.length || availableMeetups.some((slot) => !slot.date || !slot.startTime || !slot.endTime || slot.startTime >= slot.endTime)) {
      setFormNotice("Add at least one valid date and time range when you can meet buyers.");
      return;
    }
    setIsSubmitting(true);
    setIsProcessingPhotos(true);
    try {
      const savedPhotos = await Promise.all(photos.map(async (photo) => (
        !photo.compressed && photo.dataUrl.startsWith("data:image/")
          ? { ...photo, dataUrl: await compressDataUrl(photo.dataUrl, photo.name), compressed: true }
          : photo
      )));
      setPhotos(savedPhotos);
      setIsProcessingPhotos(false);
      await onSubmit({
        ...form,
        type,
        price: salePrice ?? rentalPricePerDay,
        salePrice,
        rentalPricePerDay,
        stock: Number(form.stock),
        images: savedPhotos.map((photo) => photo.dataUrl),
        imageUrl: savedPhotos[0]?.dataUrl || "",
        meetupLocations,
        availableMeetups: availableMeetups.map(({ date, startTime, endTime }) => ({ date, startTime, endTime })),
      });
    } catch (error) {
      setFormNotice(error instanceof Error ? error.message : "Could not prepare the selected photos.");
    } finally {
      setIsProcessingPhotos(false);
      setIsSubmitting(false);
    }
  };

  return (
    <form className="listing-form" onSubmit={submit}>
      <aside className="listing-photo-panel">
        <div className="listing-panel-kicker"><span>01</span> PHOTO</div>
        <div className="listing-photo-heading"><h2>Photos</h2><span>{photos.length}/{MAX_LISTING_PHOTOS}</span></div>
        <div className="listing-photo-grid" aria-label="Listing photos">
          {photos.map((photo, index) => (
            <div className="listing-photo-tile" key={photo.id}>
              <img src={photo.dataUrl} alt={`Listing photo ${index + 1}`} />
              <button
                type="button"
                aria-label={`Remove photo ${index + 1}`}
                disabled={isProcessingPhotos}
                onClick={() => setPhotos((current) => current.filter((entry) => entry.id !== photo.id))}
              >
                ×
              </button>
            </div>
          ))}
          {Array.from({ length: MAX_LISTING_PHOTOS - photos.length }, (_, index) => (
            <label
              className={`listing-photo-add${isProcessingPhotos ? " is-disabled" : ""}`}
              htmlFor="listing-photo-upload"
              key={`empty-${index}`}
            >
              <FiUploadCloud aria-hidden="true" />
              {photos.length === 0 && index === 0 && <small>Add photos</small>}
            </label>
          ))}
        </div>
        <input
          id="listing-photo-upload"
          className="listing-photo-input"
          type="file"
          accept="image/*"
          multiple
          disabled={isProcessingPhotos || photos.length >= MAX_LISTING_PHOTOS}
          onChange={handlePhotoSelection}
          aria-label="Add up to 6 listing photos"
        />
        {isProcessingPhotos && <p className="listing-photo-status" role="status">Preparing photos…</p>}
      </aside>

      <section className="listing-details-panel">
        <header className="listing-form-header">
          <div>
            <p className="eyebrow">{initialValues.id ? "YOUR LISTING" : "SELL OR RENT ON CAMPUS"}</p>
            <h2>{initialValues.id ? "Update your listing" : "List an item"}</h2>
          </div>
          <button className="quiet-button" type="button" onClick={onCancel}>Cancel</button>
        </header>

        {formNotice && <p className="form-notice" role="alert">{formNotice}</p>}

        <section className="listing-item-section">
          <fieldset className="choice-field">
            <legend>Available for</legend>
            <label className={form.availableFor.includes("buy") ? "choice selected" : "choice"}>
              <input type="checkbox" checked={form.availableFor.includes("buy")} onChange={(event) => { setForm((current) => ({ ...current, availableFor: event.target.checked ? [...new Set([...current.availableFor, "buy"])] : current.availableFor.filter((offer) => offer !== "buy") })); setFormNotice(""); }} />
              Buy
            </label>
            <label className={form.availableFor.includes("rent") ? "choice selected" : "choice"}>
              <input type="checkbox" checked={form.availableFor.includes("rent")} onChange={(event) => { setForm((current) => ({ ...current, availableFor: event.target.checked ? [...new Set([...current.availableFor, "rent"])] : current.availableFor.filter((offer) => offer !== "rent") })); setFormNotice(""); }} />
              Rent
            </label>
          </fieldset>
          <label className="field-label">Item name
            <input name="title" value={form.title} onChange={update} required placeholder="e.g. Calculus textbook" />
          </label>
          <div className="form-two-column">
            <label className="field-label">Category
              <select name="category" value={form.category} onChange={update}>
                <option>Books</option><option>Uniforms</option><option>Electronics</option><option>School supplies</option><option>Others</option>
              </select>
            </label>
            <label className="field-label">Condition
              <select name="condition" value={form.condition} onChange={update}>
                <option>New</option><option>Like new</option><option>Good</option><option>Fair</option>
              </select>
            </label>
          </div>
          <div className="listing-pricing-grid">
            {form.availableFor.includes("buy") && <label className="field-label">Buy price<span className="price-input"><span>₱</span><input name="salePrice" value={form.salePrice} onChange={update} type="number" min="0" required placeholder="250" /></span></label>}
            {form.availableFor.includes("rent") && <label className="field-label">Rental price per day<span className="price-input"><span>₱</span><input name="rentalPricePerDay" value={form.rentalPricePerDay} onChange={update} type="number" min="0" required placeholder="30" /></span></label>}
            <label className="field-label">Stock available<input name="stock" value={form.stock} onChange={update} type="number" min="1" step="1" required /></label>
          </div>
          <label className="field-label">Description
            <textarea name="description" value={form.description} onChange={update} rows="2" required placeholder="Item details" />
          </label>
        </section>

        <section className="listing-settings-section" aria-label="Meetup settings">
          <article className="listing-setting-card">
            <div>
              <h3>When can you meet?</h3>
              <p>{availableMeetups.length ? `${availableMeetups.length} time${availableMeetups.length === 1 ? "" : "s"} added` : "Not set"}</p>
            </div>
            <button className="listing-setting-action" type="button" onClick={() => setActiveDialog("availability")}>
              {availableMeetups.length ? "Edit" : "Set times"}
            </button>
          </article>
          <article className="listing-setting-card">
            <div>
              <h3>Where can you meet?</h3>
              <p>{meetupLocations.length ? `${meetupLocations.length} selected` : "Not set"}</p>
            </div>
            <button className="listing-setting-action" type="button" onClick={() => setActiveDialog("locations")}>
              {meetupLocations.length ? "Edit" : "Select"}
            </button>
          </article>
        </section>

        <footer className="listing-form-footer">
          <button className="button button-primary" type="submit" disabled={isProcessingPhotos || isSubmitting}>{isSubmitting ? "Submitting…" : initialValues.id ? "Save changes" : "Submit listing"}</button>
        </footer>
      </section>

      {activeDialog === "availability" && (
        <div className="listing-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveDialog(null); }}>
          <section className="listing-dialog availability-dialog" role="dialog" aria-modal="true" aria-labelledby="availability-dialog-title">
            <header className="listing-dialog-header">
              <div><h2 id="availability-dialog-title">When are you free?</h2><p>Add a date and time that works for you.</p></div>
              <button type="button" className="listing-dialog-close" onClick={() => setActiveDialog(null)} aria-label="Close availability">×</button>
            </header>
            <div className="availability-dialog-content">
              {availableMeetups.map((slot, index) => <div className="availability-slot" key={slot.id || index}>
                <label>Date<input type="date" value={slot.date} min={new Date().toISOString().slice(0, 10)} onChange={(event) => setAvailableMeetups((current) => current.map((entry, i) => i === index ? { ...entry, date: event.target.value } : entry))} required /></label>
                <label>From<select value={slot.startTime} onChange={(event) => setAvailableMeetups((current) => current.map((entry, i) => i === index ? { ...entry, startTime: event.target.value, endTime: entry.endTime > event.target.value ? entry.endTime : "" } : entry))} required><option value="">Select time</option>{meetupTimeOptions.map((time) => <option key={time.value} value={time.value}>{time.label}</option>)}</select></label>
                <label>To<select value={slot.endTime} onChange={(event) => setAvailableMeetups((current) => current.map((entry, i) => i === index ? { ...entry, endTime: event.target.value } : entry))} required><option value="">Select time</option>{meetupTimeOptions.filter((time) => !slot.startTime || time.value > slot.startTime).map((time) => <option key={time.value} value={time.value}>{time.label}</option>)}</select></label>
                <div className="availability-slot-actions">
                  <button type="button" className="quiet-button" disabled={!slot.date} onClick={() => setAvailableMeetups((current) => [...current, { date: slot.date, startTime: "", endTime: "" }])}>Add time range</button>
                  <button type="button" className="quiet-button" onClick={() => setAvailableMeetups((current) => current.filter((_, i) => i !== index))}>Remove</button>
                </div>
              </div>)}
              <button type="button" className="button button-secondary availability-add" onClick={() => setAvailableMeetups((current) => [...current, { date: "", startTime: "", endTime: "" }])}>Add date</button>
            </div>
            <footer className="listing-dialog-footer"><button type="button" className="button button-primary" onClick={() => setActiveDialog(null)}>Done</button></footer>
          </section>
        </div>
      )}

      {activeDialog === "locations" && (
        <div className="listing-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveDialog(null); }}>
          <section className="listing-dialog location-dialog" role="dialog" aria-modal="true" aria-labelledby="location-dialog-title">
            <header className="listing-dialog-header">
              <div><h2 id="location-dialog-title">Pick meet-up spots</h2><p>Choose and label 2 to 6 places that are easy to find.</p></div>
              <button type="button" className="listing-dialog-close" onClick={() => setActiveDialog(null)} aria-label="Close meetup locations">×</button>
            </header>
            <CampusMap className="campus-map-editor" initialLocations={meetupLocations} onLocationsChange={setMeetupLocations} />
            <footer className="listing-dialog-footer"><button type="button" className="button button-primary" onClick={() => setActiveDialog(null)}>Done</button></footer>
          </section>
        </div>
      )}
    </form>
  );
}
