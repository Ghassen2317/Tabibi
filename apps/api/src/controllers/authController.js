import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";
import { Patient, User } from "../models/index.js";
import { AppError } from "../middlewares/errorHandler.js";
import { signAccessToken, signRefreshToken } from "../middlewares/auth.js";

const registerSchema = z.object({
  nom: z.string().min(2),
  email: z.string().email(),
  telephone: z.string().optional(),
  motDePasse: z.string().min(8),
  dateNaissance: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  motDePasse: z.string().min(1),
});

export async function register(req, res, next) {
  try {
    const data = registerSchema.parse(req.body);
    const exists = await User.exists({ email: data.email.toLowerCase() });
    if (exists) {
      throw new AppError(409, "Email already registered", "EMAIL_EXISTS");
    }

    const hash = await bcrypt.hash(data.motDePasse, 12);
    const user = await User.create({
      nom: data.nom,
      email: data.email.toLowerCase(),
      telephone: data.telephone,
      motDePasse: hash,
      role: "patient",
      actif: true,
    });

    await Patient.create({
      user: user._id,
      titulaire: user._id,
      dateNaissance: data.dateNaissance
        ? new Date(data.dateNaissance)
        : new Date("1990-01-01T00:00:00Z"),
    });

    res.status(201).json({
      user: { id: user._id, nom: user.nom, email: user.email, role: user.role },
      accessToken: signAccessToken(user),
      refreshToken: signRefreshToken(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email.toLowerCase() }).select(
      "+motDePasse nom email role actif",
    );

    if (!user || !user.actif) {
      throw new AppError(401, "Invalid credentials", "INVALID_CREDENTIALS");
    }

    const ok = await bcrypt.compare(data.motDePasse, user.motDePasse);
    if (!ok) {
      throw new AppError(401, "Invalid credentials", "INVALID_CREDENTIALS");
    }

    res.json({
      user: { id: user._id, nom: user.nom, email: user.email, role: user.role },
      accessToken: signAccessToken(user),
      refreshToken: signRefreshToken(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken) {
      throw new AppError(400, "Missing refreshToken", "BAD_REQUEST");
    }

    const payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    if (payload.typ !== "refresh") {
      throw new AppError(401, "Invalid refresh token", "UNAUTHORIZED");
    }

    const user = await User.findById(payload.sub)
      .select("_id nom email role actif")
      .lean();
    if (!user || !user.actif) {
      throw new AppError(401, "Account inactive", "UNAUTHORIZED");
    }

    res.json({
      accessToken: signAccessToken(user),
      refreshToken: signRefreshToken(user),
    });
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, "Invalid or expired refresh token", "UNAUTHORIZED"));
  }
}
