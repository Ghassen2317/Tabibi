import mongoose from "mongoose";

export const APPOINTMENT_STATUSES = [
  "RESERVE",
  "CONFIRME",
  "HONORE",
  "ABSENT",
  "ANNULE_PATIENT",
  "ANNULE_CABINET",
];

const historyEntrySchema = new mongoose.Schema(
  {
    statut: { type: String, enum: APPOINTMENT_STATUSES, required: true },
    par: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: Date, default: Date.now },
    motif: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const appointmentSchema = new mongoose.Schema(
  {
    medecin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
      index: true,
    },
    debut: { type: Date, required: true },
    fin: { type: Date, required: true },
    motif: { type: String, trim: true, default: "" },
    statut: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: "RESERVE",
      index: true,
    },
    creePar: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    historique: { type: [historyEntrySchema], default: [] },
  },
  { timestamps: true },
);

appointmentSchema.index(
  { medecin: 1, debut: 1 },
  {
    unique: true,
    partialFilterExpression: {
      statut: { $in: ["RESERVE", "CONFIRME", "HONORE", "ABSENT"] },
    },git add apps/api/src/models/Appointment.js \
        apps/api/src/models/ConsultationNote.js \
        apps/api/src/services/appointmentService.js
  },
);

export default mongoose.model("Appointment", appointmentSchema);
