import mongoose from "mongoose";

const waitlistSchema = new mongoose.Schema(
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
    },
    jour: { type: String, required: true },
    rang: { type: Number, required: true, min: 1 },
    notifieLe: { type: Date, default: null },
    expireLe: { type: Date, default: null },
  },
  { timestamps: true },
);

waitlistSchema.index({ medecin: 1, jour: 1, patient: 1 }, { unique: true });
waitlistSchema.index({ medecin: 1, jour: 1, rang: 1 });

export default mongoose.model("Waitlist", waitlistSchema);
