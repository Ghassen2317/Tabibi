import { z } from "zod";
import {
  createAppointment,
  cancelAppointment,
} from "../services/appointmentService.js";
import { getAvailableSlots } from "../services/slotService.js";

const createAppointmentSchema = z.object({
  medecin: z.string().min(1),
  patient: z.string().min(1),
  debut: z.string().datetime(),
  fin: z.string().datetime(),
  motif: z.string().max(500).optional().default(""),
});

const cancelAppointmentSchema = z.object({
  motif: z.string().max(500).optional().default(""),
});

const slotsQuerySchema = z.object({
  doctorId: z.string().min(1),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function listSlots(req, res, next) {
  try {
    const query = slotsQuerySchema.parse(req.query);
    const days = await getAvailableSlots(query);
    res.json({ doctorId: query.doctorId, timezone: "Africa/Tunis", days });
  } catch (err) {
    next(err);
  }
}

export async function bookAppointment(req, res, next) {
  try {
    const data = createAppointmentSchema.parse(req.body);
    const appointment = await createAppointment({
      actor: req.user,
      doctorId: data.medecin,
      patientId: data.patient,
      debut: data.debut,
      fin: data.fin,
      motif: data.motif,
    });
    res.status(201).json({ appointment });
  } catch (err) {
    next(err);
  }
}

export async function cancelBooking(req, res, next) {
  try {
    const data = cancelAppointmentSchema.parse(req.body || {});
    const result = await cancelAppointment({
      actor: req.user,
      appointmentId: req.params.id,
      motif: data.motif,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
