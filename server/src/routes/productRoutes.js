const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Order = require("../models/Order");
const User = require("../models/User");
const { optionalAuth, requireAuth, requireStudent } = require("../middleware/requireAuth");
const createNotification = require("../utils/createNotification");
const Message = require("../models/Message");

const router = express.Router();

function validId(id) {
  return mongoose.isValidObjectId(id);
}

// GET /api/products — lahat ng products
router.get("/", optionalAuth, async (req, res) => {
  try {
    const filter = req.user?.role === "admin"
  ? {}
  : req.user
    ? {
        status: "available",
        $or: [
          { moderationStatus: "approved" },
          { sellerId: String(req.user._id) },
        ],
      }
    : {
        status: "available",
        moderationStatus: "approved",
      };
    const products = await Product.find(filter).sort({ createdAt: -1 });
    res.status(200).json(products);
  } catch {
    res.status(500).json({ message: "Failed to get products" });
  }
});

// GET /api/products/seller/:sellerId — public, approved listings for a seller profile.
router.get("/seller/:sellerId", async (req, res) => {
  if (!validId(req.params.sellerId)) {
    return res.status(400).json({ message: "Invalid seller ID" });
  }

  try {
    const products = await Product.find({
      sellerId: req.params.sellerId,
      moderationStatus: "approved",
    }).sort({ createdAt: -1 });
    res.status(200).json(products);
  } catch {
    res.status(500).json({ message: "Failed to get seller listings" });
  }
});

// GET /api/products/seller/:sellerId/reviews — reviews from a seller's completed orders.
router.get("/seller/:sellerId/reviews", async (req, res) => {
  if (!validId(req.params.sellerId)) {
    return res.status(400).json({ message: "Invalid seller ID" });
  }

  try {
    const sellerId = new mongoose.Types.ObjectId(req.params.sellerId);
    const [reviews, [summary]] = await Promise.all([
      Order.find({ sellerId, buyerRating: { $gte: 1 } })
        .select("title buyerName buyerRating buyerReview reviewedAt")
        .sort({ reviewedAt: -1 })
        .limit(50)
        .lean(),
      Order.aggregate([
        { $match: { sellerId, buyerRating: { $gte: 1 } } },
        { $group: { _id: null, average: { $avg: "$buyerRating" }, count: { $sum: 1 } } },
      ]),
    ]);

    return res.status(200).json({
      reviews,
      ratingAverage: Math.round((summary?.average || 0) * 10) / 10,
      ratingCount: summary?.count || 0,
    });
  } catch {
    return res.status(500).json({ message: "Could not load seller reviews" });
  }
});

// GET /api/products/:id — isang product
router.get("/:id", optionalAuth, async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }

  try {
    const product = await Product.findById(req.params.id);

    if (!product || (product.moderationStatus !== "approved" && String(product.sellerId) !== String(req.user?._id) && req.user?.role !== "admin")) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.status(200).json(product);
  } catch {
    res.status(500).json({ message: "Failed to get product" });
  }
});

// GET /api/products/:id/reviews — public ratings left after completed handovers.
router.get("/:id/reviews", async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid product ID" });
  try {
    const reviews = await Order.find({ productId: req.params.id, buyerRating: { $gte: 1 } })
      .select("buyerName buyerRating buyerReview reviewedAt")
      .sort({ reviewedAt: -1 })
      .limit(50)
      .lean();
    return res.status(200).json(reviews);
  } catch {
    return res.status(500).json({ message: "Could not load item reviews." });
  }
});

// POST /api/products — gumawa ng product
router.post("/", requireAuth, requireStudent, async (req, res) => {
  try {
    const {
      title,
      description,
      price,
      type,
      availableFor,
      salePrice,
      rentalPricePerDay,
      stock,
      category,
      condition,
      imageUrl,
      images,
      meetupLocations,
      availableMeetups,
    } = req.body;

    if (images !== undefined && (!Array.isArray(images) || images.length > 6 || images.some((image) => typeof image !== "string"))) {
      return res.status(400).json({ message: "A listing can include up to 6 valid photos." });
    }
    const listingImages = images === undefined ? (imageUrl ? [imageUrl] : []) : images;

    const product = await Product.create({
      title,
      description,
      price,
      type,
      availableFor,
      salePrice,
      rentalPricePerDay,
      stock,
      category,
      condition,
      imageUrl: listingImages[0] || "",
      images: listingImages,
      sellerName: req.user.name,
      sellerId: String(req.user._id),
      moderationStatus: "pending",
      meetupLocations,
      availableMeetups,
    });

    try {
      const admins = await User.find({ role: "admin", status: "active" }).select("_id").lean();
      await Promise.all([
        createNotification({ userId: req.user._id, type: "listing_pending", title: "Listing submitted", message: `${product.title} is waiting for admin approval.`, link: "/app/profile/listings" }),
        ...admins.map((admin) => createNotification({ userId: admin._id, type: "listing_submitted", title: "Listing needs review", message: `${product.title} was submitted by ${req.user.name}.`, link: "/admin/listings" })),
      ]);
    } catch {}

    res.status(201).json(product);
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    res.status(500).json({ message: "Failed to create product" });
  }
});

// PATCH /api/products/:id/sold — mark product as sold
router.patch("/:id/sold", requireAuth, async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }

  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (String(product.sellerId) !== String(req.user._id)) {
      return res.status(403).json({
        message: "Only the seller can mark this listing as sold.",
      });
    }

    if (product.status === "sold") {
      return res.status(400).json({ message: "This listing is already sold." });
    }

    product.status = "sold";
    await product.save();

    // Find buyers who sent or received messages about this product.
    const messages = await Message.find({
      productId: product._id,
    }).select("senderId recipientId");

    const sellerId = String(product.sellerId);
    const buyerIds = new Set();

    messages.forEach((message) => {
      const senderId = String(message.senderId);
      const recipientId = String(message.recipientId);

      if (senderId !== sellerId) buyerIds.add(senderId);
      if (recipientId !== sellerId) buyerIds.add(recipientId);
    });

    await Promise.all(
      [...buyerIds].map((buyerId) =>
        createNotification({
          userId: buyerId,
          type: "listing_sold",
          title: "Item marked as sold",
          message: `${product.title} has been marked as sold by the seller.`,
          link: `/app/marketplace`,
        })
      )
    );

    return res.status(200).json({
      message: "Listing marked as sold.",
      product,
    });
  } catch (error) {
    console.error("Mark sold error:", error);
    return res.status(500).json({ message: "Failed to mark listing as sold." });
  }
});

// PATCH /api/products/:id — mag-update ng product
router.patch("/:id", requireAuth, async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }

  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (String(product.sellerId) !== String(req.user._id) && req.user.role !== "admin") {
      return res.status(403).json({ message: "You cannot edit someone else’s listing." });
    }

    const allowedFields = [
      "title",
      "description",
      "price",
      "type",
      "availableFor",
      "salePrice",
      "rentalPricePerDay",
      "stock",
      "category",
      "condition",
      "imageUrl",
      "images",
      "meetupLocations",
      "availableMeetups",
      "status",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }
    if (req.body.images !== undefined && (!Array.isArray(req.body.images) || req.body.images.length > 6 || req.body.images.some((image) => typeof image !== "string"))) {
      return res.status(400).json({ message: "A listing can include up to 6 valid photos." });
    }
    if (updates.images !== undefined) {
      updates.imageUrl = updates.images[0] || "";
    } else if (updates.imageUrl !== undefined) {
      updates.images = updates.imageUrl ? [updates.imageUrl] : [];
    }

    const sellerEditedListing = req.user.role !== "admin" && Object.keys(updates).some((field) => field !== "status");
    if (sellerEditedListing) {
      product.moderationStatus = "pending";
      product.moderationNote = "";
      product.reviewedBy = null;
      product.reviewedAt = null;
    }

    product.set(updates);
    await product.save();

    if (sellerEditedListing) {
      try {
        const admins = await User.find({ role: "admin", status: "active" }).select("_id").lean();
        await Promise.all([
          createNotification({ userId: req.user._id, type: "listing_pending", title: "Listing resubmitted", message: `${product.title} is waiting for admin approval.`, link: "/app/profile/listings" }),
          ...admins.map((admin) => createNotification({ userId: admin._id, type: "listing_submitted", title: "Listing needs review", message: `${product.title} was updated by ${req.user.name}.`, link: "/admin/listings" })),
        ]);
      } catch {}
    }

    res.status(200).json(product);
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    res.status(500).json({ message: "Failed to update product" });
  }
});

// DELETE /api/products/:id — mag-delete ng product
router.delete("/:id", requireAuth, async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid product ID" });
  }

  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    if (String(product.sellerId) !== String(req.user._id) && req.user.role !== "admin") {
      return res.status(403).json({ message: "You cannot delete someone else’s listing." });
    }
    await product.deleteOne();

    res.status(200).json({ message: "Product deleted successfully" });
  } catch {
    res.status(500).json({ message: "Failed to delete product" });
  }
});

module.exports = router;
