import express from 'express';
import bcrypt from 'bcryptjs';
import {
  createUser,
  findUserByEmail,
  findUserById,
  updateUser,
} from '../config/store.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import {
  generateVerificationTokenValue,
  hashVerificationToken,
  sendVerificationEmailViaResend,
} from '../services/emailVerification.js';
import { createVerificationToken } from '../config/store.js';

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await createUser({ name, email, passwordHash });
    const token = signToken(user);

    let verificationSent = false;
    let verificationMessage = '';
    try {
      const rawToken = generateVerificationTokenValue();
      const tokenHash = hashVerificationToken(rawToken);
      await createVerificationToken({ userId: user.uid || user.id, email: user.email, tokenHash });
      const baseUrl =
        (process.env.APP_URL || process.env.PUBLIC_APP_URL || '').trim().replace(/\/$/, '') ||
        `${req.protocol}://${req.headers.host || 'localhost:5173'}`;
      const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
      await sendVerificationEmailViaResend({
        toEmail: user.email,
        userName: user.name,
        verifyUrl,
      });
      verificationSent = true;
      verificationMessage = 'Verification email sent! Please check your inbox and Spam folder.';
    } catch (emailErr) {
      verificationSent = false;
      verificationMessage = emailErr.message || 'Unable to send verification email automatically.';
    }

    res.status(201).json({
      token,
      verificationSent,
      verificationMessage,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: Boolean(user.email_verified),
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Registration failed.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Sign in failed.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    res.json({
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load profile.' });
  }
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { name, currentPassword, newPassword } = req.body || {};
    const user = await findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const updates = {};
    if (name && name.trim().length >= 2) {
      updates.name = name.trim();
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ error: 'Current password is required to set a new password.' });
      }
      const matches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matches) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      }
      updates.passwordHash = await bcrypt.hash(newPassword, 10);
    }

    const updated = await updateUser(user.id, updates);
    const token = signToken(updated);

    res.json({
      token,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update profile.' });
  }
});

export default router;
