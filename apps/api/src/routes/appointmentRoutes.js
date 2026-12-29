import { Router } from "express";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import {
  bookAppointment,
  cancelBooking,
  listSlots,
} from "../controllers/appointmentController.js";

const router = Router();

router.get("/slots", listSlots);

router.post(
  "/",
  requireAuth,
  requireRole("patient", "secretaire", "admin"),
  bookAppointment,
);

router.post("/:id/cancel", requireAuth, cancelBooking);

export default router;
