const express = require("express");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const Message = require("../models/Message");
const { requireAuth, requireStudent } = require("../middleware/requireAuth");
const createNotification = require("../utils/createNotification");

const router = express.Router();
router.use(requireAuth, requireStudent);

function serialize(order) {
  const value = order.toObject ? order.toObject() : order;
  return { ...value, orderId: String(value._id) };
}

function getPrice(product, offerType) {
  if (offerType === "buy") {
    return product.salePrice ?? (product.type !== "rent" ? product.price : null);
  }
  return product.rentalPricePerDay ?? (product.type === "rent" ? product.price : null);
}

function canUseOffer(product, offerType) {
  const offers = Array.isArray(product.availableFor) && product.availableFor.length
    ? product.availableFor
    : product.type === "both" ? ["buy", "rent"] : [product.type === "rent" ? "rent" : "buy"];
  return offers.includes(offerType);
}

// GET /api/orders — orders where the signed-in user is buyer or seller.
router.get("/", async (req, res) => {
  try {
    const orders = await Order.find({ $or: [{ buyerId: req.user._id }, { sellerId: req.user._id }] })
      .sort({ createdAt: -1 })
      .limit(500);
    return res.status(200).json(orders.map(serialize));
  } catch {
    return res.status(500).json({ message: "Could not load orders." });
  }
});

// POST /api/orders — create cash-on-delivery orders and reserve available stock.
router.post("/", async (req, res) => {
  const items = req.body.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    return res.status(400).json({ message: "Select at least one item to order." });
  }

  const created = [];
  const skipped = [];

  for (const item of items) {
    const { productId, offerType, quantity } = item || {};
    if (!mongoose.isValidObjectId(productId) || !["buy", "rent"].includes(offerType) || !Number.isInteger(quantity) || quantity < 1) {
      skipped.push({ productId, message: "Invalid cart item." });
      continue;
    }

    let reservedProduct;
    try {
      const product = await Product.findById(productId);
      if (!product || product.status !== "available" || product.moderationStatus !== "approved") {
        skipped.push({ productId, message: "This listing is no longer available." });
        continue;
      }
      if (String(product.sellerId) === String(req.user._id)) {
        skipped.push({ productId, message: "You cannot order your own listing." });
        continue;
      }
      if (!mongoose.isValidObjectId(product.sellerId)) {
        skipped.push({ productId, message: "This listing is not linked to a seller account yet." });
        continue;
      }
      if (!canUseOffer(product, offerType)) {
        skipped.push({ productId, message: "This listing is not available for that option." });
        continue;
      }
      const price = getPrice(product, offerType);
      if (!Number.isFinite(price) || price < 0) {
        skipped.push({ productId, message: "This listing does not have a valid price." });
        continue;
      }

      if (offerType === "rent" && !Number.isInteger(item.rentalDays)) {
        skipped.push({ productId, message: "Choose a rental duration in whole days." });
        continue;
      }
      const meetup = (product.meetupLocations || []).find((location) => String(location._id || location.id || location.name) === String(item.meetupLocationId));
      if (!meetup || !meetup.name || !Number.isFinite(Number(meetup.latitude)) || !Number.isFinite(Number(meetup.longitude))) {
        skipped.push({ productId, message: "Choose one of this seller’s saved meetup locations." });
        continue;
      }
      const arrangeInChat = item.meetupSchedule === "chat";
      let meetupDate = null;
      let meetupTime = "";
      if (!arrangeInChat) {
        const meetupDateKey = String(item.meetupDate || "").slice(0, 10);
        meetupDate = new Date(item.meetupDate);
        if (!Number.isFinite(meetupDate.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(meetupDateKey) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(item.meetupTime || ""))) {
          skipped.push({ productId, message: "Choose a valid meetup date and time." });
          continue;
        }
        const today = new Date();
        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        if (meetupDateKey < todayKey) {
          skipped.push({ productId, message: "Meetup date must be today or later." });
          continue;
        }
        const validSellerSlot = (product.availableMeetups || []).some((slot) => {
          if (slot.date !== meetupDateKey) return false;
          if (slot.startTime && slot.endTime) {
            return /^([01]\d|2[0-3]):(00|30)$/.test(String(item.meetupTime))
              && String(item.meetupTime) >= slot.startTime
              && String(item.meetupTime) <= slot.endTime;
          }
          return slot.time === String(item.meetupTime);
        });
        if (!validSellerSlot) {
          skipped.push({ productId, message: "Choose one of the seller’s available meetup dates and times." });
          continue;
        }
        meetupTime = String(item.meetupTime);
      }

      reservedProduct = await Product.findOne({ _id: product._id, status: "available", stock: { $gte: quantity } });
      if (!reservedProduct) {
        skipped.push({ productId, message: "There is not enough stock available." });
        continue;
      }

      const order = await Order.create({
        buyerId: req.user._id,
        buyerName: req.user.name,
        sellerId: product.sellerId,
        sellerName: product.sellerName,
        productId: product._id,
        title: product.title,
        imageUrl: product.imageUrl,
        category: product.category,
        condition: product.condition,
        type: product.type,
        offerType,
        transactionPrice: price,
        quantity,
        paymentMethod: "Cash on meet-up",
        orderStatus: "Pending",
        meetupLocation: meetup.name,
        meetupCoordinates: { latitude: Number(meetup.latitude), longitude: Number(meetup.longitude) },
        meetupSchedule: arrangeInChat ? "chat" : "seller_availability",
        meetupDate,
        meetupTime,
        rentalDays: offerType === "rent" ? item.rentalDays : null,
        returnDate: offerType === "rent" && meetupDate ? new Date(meetupDate.getTime() + item.rentalDays * 86400000) : null,
      });
      created.push(serialize(order));
      await Promise.all([
        createNotification({ userId: req.user._id, type: "order_placed", title: "Order placed", message: arrangeInChat ? `${product.title} request sent. Contact the seller in chat to agree on a meet-up date.` : `${product.title} request sent. Waiting for seller confirmation.`, link: "/app/orders" }),
        createNotification({ userId: product.sellerId, type: "new_order", title: "New order request", message: arrangeInChat ? `${req.user.name} requested ${product.title} and wants to arrange a meet-up date in chat.` : `${req.user.name} requested ${product.title} for ${meetup.name} on ${meetupDate.toLocaleDateString("en-PH")} at ${meetupTime}.`, link: "/app/orders" }),
      ]).catch(() => {});
    } catch (error) {
      if (error.name === "ValidationError") {
        skipped.push({ productId, message: error.message });
      } else {
        return res.status(500).json({ message: "Could not place the order.", orders: created, skipped });
      }
    }
  }

  if (!created.length) return res.status(409).json({ message: "No selected items could be ordered.", orders: [], skipped });
  return res.status(201).json({ orders: created, skipped });
});

// DELETE /api/orders/:id — remove a cancelled order from buyer or seller history.
router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid order ID." });

  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found." });
    const isBuyer = String(order.buyerId) === String(req.user._id);
    const isSeller = String(order.sellerId) === String(req.user._id);
    if (!isBuyer && !isSeller) return res.status(403).json({ message: "You cannot access this order." });
    if (order.orderStatus !== "Cancelled") return res.status(409).json({ message: "Only cancelled orders can be removed." });

    await order.deleteOne();
    return res.status(200).json({ message: "Cancelled order removed." });
  } catch {
    return res.status(500).json({ message: "Could not remove the cancelled order." });
  }
});

// PATCH /api/orders/:id — buyer and seller have different status transitions.
router.post("/:id/review", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid order ID." });
  const rating = Number(req.body.rating);
  const review = typeof req.body.review === "string" ? req.body.review.trim() : "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: "Choose a rating from 1 to 5 stars." });
  if (review.length > 1000) return res.status(400).json({ message: "Reviews must be 1,000 characters or less." });

  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found." });
    if (String(order.buyerId) !== String(req.user._id)) return res.status(403).json({ message: "Only the buyer can review this order." });
    const isReceived = order.offerType === "rent"
      ? order.orderStatus === "Completed"
      : Boolean(order.buyerReceivedAt) && ["To review", "Completed"].includes(order.orderStatus);
    if (!isReceived) return res.status(409).json({ message: "You can review this item after confirming that you received it." });
    if (order.buyerRating) return res.status(409).json({ message: "You already reviewed this item." });

    order.buyerRating = rating;
    order.buyerReview = review;
    order.reviewedAt = new Date();
    await order.save();

    const [summary] = await Order.aggregate([
      { $match: { productId: order.productId, buyerRating: { $gte: 1 } } },
      { $group: { _id: null, average: { $avg: "$buyerRating" }, count: { $sum: 1 } } },
    ]);
    const ratingAverage = Math.round((summary?.average || 0) * 10) / 10;
    const ratingCount = summary?.count || 0;
    await Product.updateOne({ _id: order.productId }, { $set: { ratingAverage, ratingCount } });
    return res.status(200).json({ order: serialize(order), ratingAverage, ratingCount });
  } catch {
    return res.status(500).json({ message: "Could not submit your review." });
  }
});

router.patch("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid order ID." });

  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found." });

    const isBuyer = String(order.buyerId) === String(req.user._id);
    const isSeller = String(order.sellerId) === String(req.user._id);
    if (!isBuyer && !isSeller) return res.status(403).json({ message: "You cannot access this order." });

    const previousStatus = order.orderStatus;
    const { orderStatus, meetupDate, meetupTime } = req.body;
    if (orderStatus !== undefined) {
      const allowed = (isSeller && order.orderStatus === "Pending" && ["Confirmed", "Cancelled"].includes(orderStatus))
        || (isSeller && order.orderStatus === "Confirmed" && orderStatus === "Awaiting meet-up")
        || (isSeller && order.orderStatus === "Awaiting meet-up" && order.offerType === "rent" && orderStatus === "Rental ongoing")
        || (isSeller && order.orderStatus === "Awaiting return" && orderStatus === "Completed")
        || (isBuyer && order.orderStatus === "Awaiting meet-up" && orderStatus === "To review")
        || (isBuyer && order.orderStatus === "Rental ongoing" && orderStatus === "Awaiting return")
        || (isBuyer && ["Pending", "Confirmed"].includes(order.orderStatus) && orderStatus === "Cancelled")
        || (["To ship", "To receive", "To review", "Returns"].includes(order.orderStatus) && ((isSeller && orderStatus === "Completed") || (isBuyer && orderStatus === "To review")));
      if (!allowed) return res.status(409).json({ message: "That order status change is not allowed." });

      if (orderStatus === "Confirmed") {
        const product = order.offerType === "rent"
          ? await Product.findOneAndUpdate({ _id: order.productId, status: "available", stock: { $gte: order.quantity } }, { $set: { status: "reserved" } }, { new: true })
          : await Product.findOneAndUpdate({ _id: order.productId, status: "available", stock: { $gte: order.quantity } }, { $inc: { stock: -order.quantity } }, { new: true });
        if (!product) return res.status(409).json({ message: "This item is no longer available in that quantity." });
        if (order.offerType === "buy" && product.stock === 0) {
          product.status = product.condition === "New" ? "unavailable" : "sold";
          await product.save();
        }
      }
      if (orderStatus === "Cancelled" && previousStatus === "Confirmed") {
        const product = await Product.findById(order.productId);
        if (product) {
          if (order.offerType === "buy") {
            product.stock += order.quantity;
          }
          product.status = "available";
          await product.save();
        }
      }

      order.orderStatus = orderStatus;
      if (orderStatus === "Rental ongoing") order.sellerHandedOverAt = new Date();
      if (orderStatus === "To review") { order.receivedAt = new Date(); order.buyerReceivedAt = new Date(); }
      if (orderStatus === "Completed" && order.offerType === "rent") order.sellerReturnedAt = new Date();
      if (orderStatus === "Rental ongoing") await Product.updateOne({ _id: order.productId, status: "reserved" }, { $set: { status: "rented" } });
      if (orderStatus === "Completed" && order.offerType === "rent") await Product.updateOne({ _id: order.productId, status: { $in: ["rented", "reserved"] } }, { $set: { status: "available" } });
      if (orderStatus === "Completed") {
        order.paymentStatus = "Paid";
        order.completedAt = new Date();
      }
    }

    if (meetupDate !== undefined || meetupTime !== undefined) {
      if (!isSeller || !["Pending", "Confirmed"].includes(order.orderStatus)) return res.status(403).json({ message: "Only the seller may reschedule a pending or confirmed meetup." });
      const date = new Date(meetupDate);
      if (!Number.isFinite(date.getTime()) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(meetupTime || ""))) return res.status(400).json({ message: "Choose a valid meetup date and time." });
      order.meetupDate = date;
      order.meetupTime = meetupTime;
      if (order.offerType === "rent" && order.rentalDays) {
        order.returnDate = new Date(date.getTime() + order.rentalDays * 86400000);
      }
    }

    await order.save();
    if (orderStatus === "Completed" && previousStatus !== "Completed" && isSeller) {
      const thankYouBody = `Thank you for completing the transaction for ${order.title}! I appreciate it. Feel free to message me if you have any questions.`;
      await Message.create({
        senderId: order.sellerId,
        senderName: order.sellerName,
        recipientId: order.buyerId,
        recipientName: order.buyerName,
        productId: order.productId,
        productTitle: order.title,
        body: thankYouBody,
      }).catch(() => {});
      await createNotification({
        userId: order.buyerId,
        type: "new_message",
        title: "Thank-you message from the seller",
        message: `${order.sellerName} sent you a message about ${order.title}.`,
        link: `/app/messages?with=${order.sellerId}&product=${order.productId}`,
      }).catch(() => {});
    }
    if (orderStatus && orderStatus !== previousStatus) {
      const events = {
        Confirmed: {
          userId: order.buyerId,
          type: "order_confirmed",
          title: "Order confirmed",
          message: `The seller confirmed ${order.title}. Meet-up: ${order.meetupLocation}.`,
        },
        "Awaiting meet-up": {
          userId: order.buyerId,
          type: "meetup_scheduled",
          title: "Meet-up scheduled",
          message: `Your meet-up for ${order.title} is scheduled at ${order.meetupLocation}.`,
        },
        Toreview: {
          userId: order.sellerId,
          type: previousStatus === "Returns" ? "return_canceled" : "order_received",
          title: previousStatus === "Returns" ? "Return canceled" : "Order received",
          message: previousStatus === "Returns" ? `The return request for ${order.title} was canceled.` : `The buyer confirmed receiving ${order.title}.`,
        },
        Returns: {
          userId: order.sellerId,
          type: "return_requested",
          title: "Return requested",
          message: `The buyer requested a return for ${order.title}.`,
        },
        Completed: {
          userId: order.buyerId,
          type: "order_successful",
          title: "Order successful",
          message: `The seller confirmed ${order.title} and marked the cash-on-delivery payment as received.`,
        },
        Cancelled: { userId: isBuyer ? order.sellerId : order.buyerId, type: "order_cancelled", title: "Order cancelled", message: `${order.title} order was cancelled.` },
        "Rental ongoing": { userId: order.buyerId, type: "rental_started", title: "Rental started", message: `${order.title} has been handed over. Return by ${order.returnDate?.toLocaleDateString("en-PH") || "the agreed date"}.` },
        "Awaiting return": { userId: order.sellerId, type: "rental_return", title: "Rental return due", message: `${order.buyerName} marked ${order.title} as ready for return.` },
      };
      const event = events[orderStatus] || events[orderStatus.replaceAll(" ", "")];
      if (event) {
        await createNotification({ ...event, link: "/app/orders" }).catch(() => {});
      }
    }
    return res.status(200).json({ order: serialize(order) });
  } catch {
    return res.status(500).json({ message: "Could not update order." });
  }
});

module.exports = router;
