import mongoose from "mongoose";

/**
 * Stable pair key for a two-user conversation (matches regardless of who opened the chat).
 * @param {string|mongoose.Types.ObjectId} idA
 * @param {string|mongoose.Types.ObjectId} idB
 * @returns {[mongoose.Types.ObjectId, mongoose.Types.ObjectId]}
 */
export function sortedParticipantIds(idA, idB) {
  const s1 = String(idA);
  const s2 = String(idB);
  if (s1 === s2) {
    throw new Error("participants must be two distinct users");
  }
  return s1 < s2
    ? [new mongoose.Types.ObjectId(s1), new mongoose.Types.ObjectId(s2)]
    : [new mongoose.Types.ObjectId(s2), new mongoose.Types.ObjectId(s1)];
}
