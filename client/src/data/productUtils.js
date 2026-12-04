export function getOfferTypes(product) {
  if (Array.isArray(product.availableFor) && product.availableFor.length) return product.availableFor;
  if (product.type === "both") return ["buy", "rent"];
  return [product.type === "rent" ? "rent" : "buy"];
}

export function getOfferPrice(product, offerType) {
  if (offerType === "rent") return Number(product.rentalPricePerDay ?? (product.type === "rent" ? product.price : 0));
  return Number(product.salePrice ?? product.price ?? 0);
}

export function getListingStock(product) {
  return Math.max(0, Number(product.stock ?? 1));
}

export const meetupTimeOptions = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2);
  const minute = index % 2 ? "30" : "00";
  const value = `${String(hour).padStart(2, "0")}:${minute}`;
  return { value, label: formatMeetupTime(value) };
});

export function formatMeetupTime(time) {
  const [hourText, minute = "00"] = String(time || "").split(":");
  const hour = Number(hourText);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return time;
  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
}

export function getNextMeetupTime(time) {
  const [hourText, minuteText] = String(time || "").split(":");
  const totalMinutes = Number(hourText) * 60 + Number(minuteText) + 30;
  if (!Number.isFinite(totalMinutes) || totalMinutes > 23 * 60 + 30) return "";
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
}

export function getAvailableMeetupTimes(slots, date) {
  const available = new Set();
  (slots || []).filter((slot) => slot.date === date).forEach((slot) => {
    if (slot.startTime && slot.endTime) {
      meetupTimeOptions.forEach(({ value }) => {
        if (value >= slot.startTime && value <= slot.endTime) available.add(value);
      });
    } else if (slot.time) {
      available.add(slot.time);
    }
  });
  return meetupTimeOptions.filter(({ value }) => available.has(value)).map(({ value }) => value);
}

export function getUpcomingMeetupDates(slots, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const toDateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const firstDate = toDateKey(start);
  const lastDate = toDateKey(end);

  return [...new Set((slots || [])
    .map(({ date }) => date)
    .filter((date) => typeof date === "string" && date >= firstDate && date <= lastDate))]
    .sort();
}
