import { Router } from "express";
import { login, refresh, register } from "../controllers/authController.js";
import { authLimiter } from "../middlewares/rateLimit.js";

const router = Router();
router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/refresh", authLimiter, refresh);

export default router;
