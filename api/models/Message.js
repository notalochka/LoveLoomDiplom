import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    isGeneratedTopic: {
      type: Boolean,
      default: false,
    },
    generatedTopicCategory: {
      type: String,
      default: "",
    },
    topicGenerationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TopicGeneration",
      default: null,
    },
    topicItemId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
  },
  { timestamps: true }
);

const Message = mongoose.model("Message", messageSchema);

export default Message;
