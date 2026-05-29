import mongoose from "mongoose";

const topicItemSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    category: { type: String, required: true },
    categories: {
      type: [String],
      default: [],
    },
    interestTags: {
      type: [String],
      default: [],
    },
    usedAt: { type: Date, default: null },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    feedback: { type: String, default: null },
    feedbackAt: { type: Date, default: null },
  },
  { _id: true }
);

const topicGenerationSchema = new mongoose.Schema(
  {
    participants: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
      ],
      validate: [(val) => Array.isArray(val) && val.length === 2, "two participants"],
    },
    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    batchCategory: { type: String, default: "" },
    language: { type: String, default: "en" },
    topics: {
      type: [topicItemSchema],
      validate: [(val) => Array.isArray(val) && val.length === 7, "seven topics"],
    },
    modelUsed: { type: String, default: "" },
  },
  { timestamps: true }
);

topicGenerationSchema.index({ participants: 1, createdAt: -1 });
topicGenerationSchema.index({ participants: 1, initiatedBy: 1, createdAt: -1 });

const TopicGeneration = mongoose.model("TopicGeneration", topicGenerationSchema);

export default TopicGeneration;
