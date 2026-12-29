import mongoose from "mongoose";
import { connectDb, syncAllIndexes } from "../config/db.js";

await connectDb();
await syncAllIndexes();
console.log("MongoDB collections and indexes synced.");
await mongoose.disconnect();
