const express = require("express");
const crypto = require("crypto");
const User = require("../models/User");
const { hashPassword, verifyPassword, signToken } = require("../utils/auth");
const { isEmailConfigured, sendPasswordResetEmail } = require("../utils/email");
const { requireAuth } = require("../middleware/requireAuth");

const router = express.Router();

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    studentNumber: user.studentNumber,
    campus: user.campus,
    role: user.role,
  };
}

// POST /api/auth/register — public registration always creates a regular user.
router.post("/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = req.body.password;
  const studentNumber = String(req.body.studentNumber || "").trim();

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ message: "Name must be between 2 and 100 characters." });
  }
  if (!/^[^\s@]+@cvsu\.edu\.ph$/.test(email)) {
    return res.status(400).json({ message: "Use a CvSU email address to register (for example, name@cvsu.edu.ph)." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be 8 to 128 characters." });
  }

  try {
    const passwordHash = await hashPassword(password);
    const user = await User.create({ name, email, studentNumber, passwordHash, role: "user" });
    return res.status(201).json({ token: signToken(user._id), user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "An account with that email already exists." });
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    return res.status(500).json({ message: "Could not create account." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = req.body.password;
  if (!email || typeof password !== "string") {
    return res.status(400).json({ message: "Email and password are required." });
  }

  try {
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || user.status !== "active" || !(await verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ message: "Incorrect email or password." });
    }
    return res.status(200).json({ token: signToken(user._id), user: publicUser(user) });
  } catch (error) {
    if (error.message?.includes("JWT_SECRET")) {
      return res.status(500).json({ message: "Authentication is not configured on the server." });
    }
    return res.status(500).json({ message: "Could not log in." });
  }
});

// POST /api/auth/forgot-password
router.post("/forgot-password", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ message: "Password reset email is not configured. Please contact support." });
  }

  let clientUrl;
  try {
    clientUrl = new URL(process.env.CLIENT_URL || "http://localhost:5173");
    if (!["http:", "https:"].includes(clientUrl.protocol)) throw new Error("CLIENT_URL must use HTTP or HTTPS.");
  } catch {
    return res.status(500).json({ message: "Password reset links are not configured correctly." });
  }

  const genericResponse = {
    message: "If an account exists for that email, a password reset link will be sent.",
  };

  try {
    const user = await User.findOne({ email, status: "active" });
    if (!user) return res.status(200).json(genericResponse);

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt } }
    );

    const resetUrl = new URL("/reset-password", clientUrl);
    resetUrl.searchParams.set("token", token);
    try {
      await sendPasswordResetEmail(email, resetUrl.toString());
    } catch (error) {
      await User.updateOne(
        { _id: user._id, passwordResetTokenHash: tokenHash },
        { $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 } }
      );
      console.error("Password reset email delivery failed:", error.message);
      return res.status(503).json({ message: "Could not send the reset email. Please try again later." });
    }

    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Password reset request failed:", error.message);
    return res.status(500).json({ message: "Could not process the password reset request." });
  }
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  const token = String(req.body.token || "");
  const password = req.body.password;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ message: "This password reset link is invalid or expired." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be 8 to 128 characters." });
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const now = new Date();
    const resetQuery = {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: now },
      status: "active",
    };
    const user = await User.findOne(resetQuery).select("_id");
    if (!user) return res.status(400).json({ message: "This password reset link is invalid or expired." });

    const passwordHash = await hashPassword(password);
    const updatedUser = await User.findOneAndUpdate(
      { ...resetQuery, _id: user._id },
      {
        $set: { passwordHash },
        $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
      },
      { new: false }
    );
    if (!updatedUser) return res.status(400).json({ message: "This password reset link is invalid or expired." });

    return res.status(200).json({ message: "Password reset. You can now sign in." });
  } catch (error) {
    console.error("Password reset failed:", error.message);
    return res.status(500).json({ message: "Could not reset the password." });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  res.status(200).json({ user: publicUser(req.user) });
});

// PATCH /api/auth/me — update the signed-in user's name.
router.patch("/me", requireAuth, async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ message: "Name must be between 2 and 100 characters." });
  }

  try {
    req.user.name = name;
    await req.user.save();
    return res.status(200).json({ user: publicUser(req.user) });
  } catch {
    return res.status(500).json({ message: "Could not update profile." });
  }
});

module.exports = router;
