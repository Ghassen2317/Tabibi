import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    nom: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    telephone: { type: String, trim: true },
    motDePasse: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["patient", "medecin", "secretaire", "admin"],
      required: true,
    },
    actif: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export default mongoose.model("User", userSchema);
