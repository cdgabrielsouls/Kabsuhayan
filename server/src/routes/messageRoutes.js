const express = require("express");
const mongoose = require("mongoose");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const Product = require("../models/Product");
const User = require("../models/User");
const { requireAuth } = require("../middleware/requireAuth");
const createNotification = require("../utils/createNotification");

const router = express.Router();
router.use(requireAuth);

const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
const allowedAttachmentTypes = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp",
  "video/mp4", "video/webm", "video/quicktime",
  "audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav",
]);

function serialize(message) {
  const value = message.toObject ? message.toObject() : message;
  const result = { ...value, messageId: String(value._id) };
  if (result.attachment?.data) {
    result.attachment = {
      name: result.attachment.name,
      mimeType: result.attachment.mimeType,
    };
  }
  return result;
}

router.get("/", async (req, res) => {
  try {
    const messages = await Message.find({ $or: [{ senderId: req.user._id }, { recipientId: req.user._id }] })
      .sort({ createdAt: -1 })
      .limit(500);
    return res.status(200).json(messages.map(serialize));
  } catch {
    return res.status(500).json({ message: "Could not load messages." });
  }
});

router.get("/thread", async (req, res) => {
  const { with: otherUserId, product: productId } = req.query;
  if (!mongoose.isValidObjectId(otherUserId) || !mongoose.isValidObjectId(productId)) {
    return res.status(400).json({ message: "A valid user and listing are required." });
  }

  try {
    const product = await Product.findById(productId);
    const otherUser = await User.findById(otherUserId);
    if (!product || !otherUser) return res.status(404).json({ message: "Conversation not found." });
    const participants = [String(req.user._id), String(otherUserId)];
    const isSellerThread = String(product.sellerId) === String(req.user._id) || String(product.sellerId) === String(otherUserId);
    const priorMessage = await Message.exists({ productId, senderId: { $in: participants }, recipientId: { $in: participants } });
    if (product.moderationStatus !== "approved" || (!isSellerThread && !priorMessage) || String(req.user._id) === String(otherUserId)) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    const threadFilter = {
      productId,
      $or: [
        { senderId: req.user._id, recipientId: otherUserId },
        { senderId: otherUserId, recipientId: req.user._id },
      ],
    };
    const messages = await Message.find(threadFilter).sort({ createdAt: 1 }).limit(500);
    const readAt = new Date();
    await Promise.all([
      Message.updateMany({ ...threadFilter, recipientId: req.user._id, readAt: null }, { $set: { readAt } }),
      Notification.updateMany({
        userId: req.user._id,
        type: "new_message",
        link: `/app/messages?with=${otherUserId}&product=${productId}`,
        readAt: null,
      }, { $set: { readAt } }),
    ]);
    return res.status(200).json({
      product: { id: String(product._id), title: product.title },
      otherUser: { id: String(otherUser._id), name: otherUser.name },
      messages: messages.map(serialize),
    });
  } catch {
    return res.status(500).json({ message: "Could not load this conversation." });
  }
});

router.get("/:id/attachment", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid message ID." });

  try {
    const message = await Message.findById(req.params.id).select("+attachment.data");
    if (!message?.attachment?.data) return res.status(404).json({ message: "Attachment not found." });
    const isParticipant = [message.senderId, message.recipientId].some((id) => String(id) === String(req.user._id));
    if (!isParticipant) return res.status(403).json({ message: "You cannot access this attachment." });

    const safeName = message.attachment.name.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 180) || "attachment";
    res.set({
      "Content-Type": message.attachment.mimeType,
      "Content-Length": message.attachment.data.length,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return res.status(200).send(message.attachment.data);
  } catch {
    return res.status(500).json({ message: "Could not load this attachment." });
  }
});

router.post("/", async (req, res) => {
  const recipientId = req.body.recipientId;
  const productId = req.body.productId;
  const body = String(req.body.body || "").trim();
  const rawAttachment = req.body.attachment;
  let attachment;

  if (rawAttachment !== undefined) {
    if (!rawAttachment || typeof rawAttachment !== "object"
      || typeof rawAttachment.name !== "string"
      || typeof rawAttachment.mimeType !== "string"
      || typeof rawAttachment.dataUrl !== "string") {
      return res.status(400).json({ message: "Choose a valid image, video, or voice message." });
    }

    const match = rawAttachment.dataUrl.match(/^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[1] !== rawAttachment.mimeType || !allowedAttachmentTypes.has(match[1])) {
      return res.status(400).json({ message: "This attachment type is not supported." });
    }
    const data = Buffer.from(match[2], "base64");
    if (!data.length || data.length > MAX_ATTACHMENT_BYTES || data.toString("base64") !== match[2]) {
      return res.status(400).json({ message: "Attachments must be 3 MB or smaller." });
    }
    attachment = {
      name: rawAttachment.name.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 180) || "attachment",
      mimeType: match[1],
      data,
    };
  }

  if (!mongoose.isValidObjectId(recipientId) || !mongoose.isValidObjectId(productId)) {
    return res.status(400).json({ message: "A valid recipient and listing are required." });
  }
  if ((!body && !attachment) || body.length > 2000) return res.status(400).json({ message: "Add a message or an attachment. Text must be 2,000 characters or less." });
  if (String(req.user._id) === String(recipientId)) return res.status(400).json({ message: "You cannot message yourself." });

  try {
    const [product, recipient] = await Promise.all([Product.findById(productId), User.findById(recipientId)]);
    if (!product || product.moderationStatus !== "approved" || !recipient) {
      return res.status(404).json({ message: "Listing or recipient not found." });
    }
    const isBuyerStartingThread = String(product.sellerId) === String(recipientId);
    const hasThread = await Message.exists({
      productId,
      $or: [
        { senderId: req.user._id, recipientId },
        { senderId: recipientId, recipientId: req.user._id },
      ],
    });
    if (!isBuyerStartingThread && !hasThread) {
      return res.status(403).json({ message: "Messages must be about a listing you own or contacted its seller about." });
    }

    const message = await Message.create({
      senderId: req.user._id,
      senderName: req.user.name,
      recipientId,
      recipientName: recipient.name,
      productId: product._id,
      productTitle: product.title,
      body,
      attachment,
    });
    await createNotification({
      userId: recipientId,
      type: "new_message",
      title: "New message",
      message: `${req.user.name} sent you a message about ${product.title}.`,
      link: `/app/messages?with=${req.user._id}&product=${product._id}`,
    }).catch(() => {});
    return res.status(201).json({ message: serialize(message) });
  } catch {
    return res.status(500).json({ message: "Could not send message." });
  }
});

module.exports = router;
