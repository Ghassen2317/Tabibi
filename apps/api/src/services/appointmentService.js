import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import {
  Absence,
  Appointment,
  Cabinet,
  Doctor,
  Patient,
  Schedule,
  Waitlist,
} from "../models/index.js";
import { AppError } from "../middlewares/errorHandler.js";
import { DISPLAY_TZ } from "../config/timezone.js";

dayjs.extend(utc);
dayjs.extend(timezone);

const ACTIVE_STATUSES = ["RESERVE", "CONFIRME", "HONORE", "ABSENT"];
const UPCOMING_STATUSES = ["RESERVE", "CONFIRME"];
const WAITLIST_WINDOW_MINUTES = 30;

function extractErrorChain(err) {
  return [
    err,
    err?.cause,
    err?.originalError,
    err?.errorResponse,
    err?.cause?.originalError,
    err?.errorResponse?.originalError,
  ].filter(Boolean);
}

function isReplicaSetTransactionUnsupported(err) {
  return extractErrorChain(err).some(
    (e) =>
      e?.code === 20 ||
      e?.codeName === "IllegalOperation" ||
      /Transaction numbers are only allowed on a replica set member or mongos/i.test(
        e?.message || e?.errmsg || "",
      ),
  );
}

function hasDuplicateKeyError(err) {
  return extractErrorChain(err).some(
    (e) => e?.code === 11000 || e?.codeName === "DuplicateKey",
  );
}

async function assertPatientCanBookOnline(patient, nowUtc) {
  const sixMonthsAgo = dayjs(nowUtc).subtract(6, "month").toDate();
  const recentAbsences = (patient.absences || []).filter(
    (d) => new Date(d) >= sixMonthsAgo,
  );

  if (recentAbsences.length >= 3) {
    const latestAbsence = dayjs(
      recentAbsences.sort((a, b) => new Date(b) - new Date(a))[0],
    );
    const banUntil = latestAbsence.add(30, "day");
    if (dayjs(nowUtc).isBefore(banUntil)) {
      throw new AppError(
        403,
        `Online booking suspended until ${banUntil.tz(DISPLAY_TZ).format("YYYY-MM-DD HH:mm")} (Africa/Tunis) due to 3 absences in 6 months`,
        "PATIENT_SUSPENDED_ABSENCES",
      );
    }
  }
}

async function assertSlotIsInScheduleAndFree({ doctorId, debutDate, finDate }) {
  const debutTunis = dayjs(debutDate).tz(DISPLAY_TZ);
  const finTunis = dayjs(finDate).tz(DISPLAY_TZ);

  if (!finTunis.isAfter(debutTunis)) {
    throw new AppError(
      400,
      "Appointment end must be after start",
      "INVALID_SLOT",
    );
  }

  const schedule = await Schedule.findOne({
    medecin: doctorId,
    jourSemaine: debutTunis.day(),
  }).lean();

  if (!schedule) {
    throw new AppError(
      409,
      "Doctor has no schedule on this day",
      "SLOT_UNAVAILABLE",
    );
  }

  const [startH, startM] = schedule.heureDebut.split(":").map(Number);
  const [endH, endM] = schedule.heureFin.split(":").map(Number);

  const dayBase = debutTunis.startOf("day");
  const winStart = dayBase.hour(startH).minute(startM).second(0).millisecond(0);
  const winEnd = dayBase.hour(endH).minute(endM).second(0).millisecond(0);

  if (debutTunis.isBefore(winStart) || finTunis.isAfter(winEnd)) {
    throw new AppError(
      409,
      "Slot outside doctor working hours",
      "SLOT_UNAVAILABLE",
    );
  }

  const absenceConflict = await Absence.exists({
    medecin: doctorId,
    debut: { $lt: finDate },
    fin: { $gt: debutDate },
  });
  if (absenceConflict) {
    throw new AppError(
      409,
      "Doctor is absent during this slot",
      "SLOT_UNAVAILABLE",
    );
  }

  const overlapConflict = await Appointment.exists({
    medecin: doctorId,
    statut: { $in: ACTIVE_STATUSES },
    debut: { $lt: finDate },
    fin: { $gt: debutDate },
  });
  if (overlapConflict) {
    throw new AppError(409, "Slot is already booked", "SLOT_CONFLICT");
  }
}

export async function createAppointment({
  actor,
  doctorId,
  patientId,
  debut,
  fin,
  motif = "",
  enforceOnlineRules = true,
}) {
  const nowUtc = new Date();
  const debutDate = new Date(debut);
  const finDate = new Date(fin);

  const [doctor, patient] = await Promise.all([
    Doctor.findById(doctorId).select("_id valide cabinet").lean(),
    Patient.findById(patientId).select("_id user titulaire absences").lean(),
  ]);

  if (!doctor || !doctor.valide) {
    throw new AppError(404, "Validated doctor not found", "DOCTOR_NOT_FOUND");
  }
  if (!patient) {
    throw new AppError(404, "Patient profile not found", "PATIENT_NOT_FOUND");
  }

  if (actor.role === "patient") {
    const allowedOwners = [
      patient.user?.toString(),
      patient.titulaire?.toString(),
    ].filter(Boolean);
    if (!allowedOwners.includes(actor.id)) {
      throw new AppError(
        403,
        "Cannot book for a patient outside your household",
        "FORBIDDEN",
      );
    }
  } else if (actor.role === "secretaire") {
    const ownsCabinet = await Cabinet.exists({
      _id: doctor.cabinet,
      secretaires: actor.id,
    });
    if (!ownsCabinet) {
      throw new AppError(
        403,
        "Secretary not assigned to this doctor cabinet",
        "FORBIDDEN",
      );
    }
  }

  if (enforceOnlineRules && actor.role === "patient") {
    await assertPatientCanBookOnline(patient, nowUtc);
  }

  const upcomingCount = await Appointment.countDocuments({
    medecin: doctorId,
    patient: patientId,
    statut: { $in: UPCOMING_STATUSES },
    debut: { $gte: nowUtc },
  });
  if (upcomingCount >= 2) {
    throw new AppError(
      409,
      "Patient already has the maximum of 2 upcoming appointments with this doctor",
      "MAX_UPCOMING_REACHED",
    );
  }

  await assertSlotIsInScheduleAndFree({ doctorId, debutDate, finDate });

  const docPayload = {
    medecin: doctorId,
    patient: patientId,
    debut: debutDate,
    fin: finDate,
    motif,
    statut: "RESERVE",
    creePar: actor.id,
    historique: [{ statut: "RESERVE", par: actor.id, date: nowUtc, motif }],
  };

  const session = await Appointment.startSession();
  let created;
  try {
    try {
      await session.withTransaction(async () => {
        const [appt] = await Appointment.create([docPayload], { session });
        created = appt;
      });
    } catch (err) {
      if (hasDuplicateKeyError(err)) {
        throw new AppError(
          409,
          "Slot already reserved by another booking",
          "SLOT_CONFLICT",
        );
      }
      if (!isReplicaSetTransactionUnsupported(err)) {
        throw err;
      }
      created = await Appointment.create(docPayload);
    }

    const jour = dayjs(debutDate).tz(DISPLAY_TZ).format("YYYY-MM-DD");
    await Waitlist.deleteOne({ medecin: doctorId, patient: patientId, jour });

    return created.toObject();
  } catch (err) {
    if (hasDuplicateKeyError(err)) {
      throw new AppError(
        409,
        "Slot already reserved by another booking",
        "SLOT_CONFLICT",
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

export async function cancelAppointment({ actor, appointmentId, motif = "" }) {
  const appt = await Appointment.findById(appointmentId);
  if (!appt) {
    throw new AppError(404, "Appointment not found", "NOT_FOUND");
  }

  if (
    ["HONORE", "ABSENT", "ANNULE_PATIENT", "ANNULE_CABINET"].includes(
      appt.statut,
    )
  ) {
    throw new AppError(
      409,
      `Cannot cancel appointment in state ${appt.statut}`,
      "INVALID_TRANSITION",
    );
  }

  const nowUtc = new Date();
  let nextStatus = "ANNULE_CABINET";

  if (actor.role === "patient") {
    const patient = await Patient.findById(appt.patient)
      .select("user titulaire")
      .lean();
    const isOwner =
      patient &&
      [patient.user?.toString(), patient.titulaire?.toString()].includes(
        actor.id,
      );
    if (!isOwner) {
      throw new AppError(403, "Forbidden", "FORBIDDEN");
    }

    const hoursUntil = dayjs(appt.debut).diff(dayjs(nowUtc), "hour", true);
    if (hoursUntil < 12) {
      throw new AppError(
        409,
        "Patients can only cancel online up to 12 hours before the appointment",
        "CANCEL_WINDOW_PASSED",
      );
    }
    nextStatus = "ANNULE_PATIENT";
  } else if (actor.role === "secretaire") {
    const doctor = await Doctor.findById(appt.medecin).select("cabinet").lean();
    const ownsCabinet =
      doctor &&
      (await Cabinet.exists({ _id: doctor.cabinet, secretaires: actor.id }));
    if (!ownsCabinet) {
      throw new AppError(403, "Forbidden", "FORBIDDEN");
    }
  } else if (actor.role === "medecin") {
    const doctor = await Doctor.findById(appt.medecin).select("user").lean();
    if (!doctor || doctor.user.toString() !== actor.id) {
      throw new AppError(403, "Forbidden", "FORBIDDEN");
    }
  } else if (actor.role !== "admin") {
    throw new AppError(403, "Forbidden", "FORBIDDEN");
  }

  appt.statut = nextStatus;
  appt.historique.push({
    statut: nextStatus,
    par: actor.id,
    date: nowUtc,
    motif,
  });
  await appt.save();

  const jour = dayjs(appt.debut).tz(DISPLAY_TZ).format("YYYY-MM-DD");
  const nextCandidate = await Waitlist.findOne({
    medecin: appt.medecin,
    jour,
    $or: [{ expireLe: null }, { expireLe: { $lt: nowUtc } }],
  }).sort({ rang: 1 });

  let notifiedWaitlist = null;
  if (nextCandidate) {
    nextCandidate.notifieLe = nowUtc;
    nextCandidate.expireLe = dayjs(nowUtc)
      .add(WAITLIST_WINDOW_MINUTES, "minute")
      .toDate();
    await nextCandidate.save();
    notifiedWaitlist = {
      waitlistId: nextCandidate._id,
      patientId: nextCandidate.patient,
      expireLe: nextCandidate.expireLe.toISOString(),
    };
  }

  return { appointment: appt.toObject(), notifiedWaitlist };
}