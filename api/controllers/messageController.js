import mongoose from "mongoose";
import Message from "../models/Message.js";
import User from "../models/User.js";
import TopicGeneration from "../models/TopicGeneration.js";
import { emitToUser } from "../socket/socket.server.js";
import { ALLOWED_TOPIC_CATEGORIES } from "../config/topicCategories.js";
import { sortedParticipantIds } from "../utils/conversationParticipants.js";
import { applyTopicSignalToUser, SEND_TOPIC_DELTA } from "../services/topicPrefsService.js";

function normalizeMsgContent(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

export const sendMessage = async (req, res) => {
  try {
    const {
      content,
      receiverId,
      isGeneratedTopic = false,
      generatedTopicCategory = "",
      topicGenerationId,
      topicItemId,
    } = req.body;

    const normalizedIsGeneratedTopic = Boolean(isGeneratedTopic);

    const me = await User.findById(req.user.id).select("matches");
    if (!me) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const isMatch = me.matches.some((mId) => String(mId) === String(receiverId));
    if (!isMatch) {
      return res.status(403).json({
        success: false,
        message: "You can only message matched users",
      });
    }

    let normalizedCategory =
      typeof generatedTopicCategory === "string"
        ? generatedTopicCategory.trim().toLowerCase()
        : "";

    let topicGenOid = null;
    let topicItemOid = null;    
    let topicRow = null;

    if (normalizedIsGeneratedTopic) {
      if (
        !topicGenerationId ||
        typeof topicGenerationId !== "string" ||
        !topicItemId ||
        typeof topicItemId !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Generated topics require topicGenerationId and topicItemId",
        });
      }

      if (!mongoose.Types.ObjectId.isValid(topicGenerationId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid topicGenerationId",
        });
      }
      if (!mongoose.Types.ObjectId.isValid(topicItemId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid topicItemId",
        });
      }

      topicGenOid = new mongoose.Types.ObjectId(topicGenerationId);
      topicItemOid = new mongoose.Types.ObjectId(topicItemId);

      const participants = sortedParticipantIds(req.user.id, receiverId);
      const gen = await TopicGeneration.findOne({
        _id: topicGenOid,
        participants,
        initiatedBy: req.user.id,
      });

      if (!gen) {
        return res.status(400).json({
          success: false,
          message: "Topic generation not found for this chat",
        });
      }

      topicRow = gen.topics.id(topicItemOid);
      if (!topicRow) {
        return res.status(400).json({
          success: false,
          message: "Topic item not found",
        });
      }

      if (topicRow.messageId) {
        return res.status(400).json({
          success: false,
          message: "This topic was already sent to the chat",
        });
      }

      if (normalizeMsgContent(content) !== normalizeMsgContent(topicRow.text)) {
        return res.status(400).json({
          success: false,
          message: "Content must match the suggested topic when sending as generated",
        });
      }

      normalizedCategory = topicRow.category;
      if (!ALLOWED_TOPIC_CATEGORIES.has(normalizedCategory)) {
        return res.status(400).json({
          success: false,
          message: "Invalid topic category stored for this suggestion",
        });
      }
    } else if (
      normalizedCategory &&
      !ALLOWED_TOPIC_CATEGORIES.has(normalizedCategory)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid generated topic category",
      });
    }

    const newMessage = await Message.create({
      sender: req.user.id,
      receiver: receiverId,
      content,
      isGeneratedTopic: normalizedIsGeneratedTopic,
      generatedTopicCategory: normalizedIsGeneratedTopic ? normalizedCategory : "",
      topicGenerationId: normalizedIsGeneratedTopic ? topicGenOid : null,
      topicItemId: normalizedIsGeneratedTopic ? topicItemOid : null,
    });

    if (normalizedIsGeneratedTopic) {
      await TopicGeneration.updateOne(
        {
          _id: topicGenOid,
          participants: sortedParticipantIds(req.user.id, receiverId),
          initiatedBy: req.user.id,
          topics: {
            $elemMatch: {
              _id: topicItemOid,
              messageId: null,
            },
          },
        },
        {
          $set: {
            "topics.$.usedAt": new Date(),
            "topics.$.messageId": newMessage._id,
          },
        }
      );

      const senderUser = await User.findById(req.user.id);
      if (senderUser && topicRow) {
        applyTopicSignalToUser(senderUser, topicRow, SEND_TOPIC_DELTA, {
          categorySecondaryMultiplier: 0.35,
          tagMultiplier: 0.25,
        });
        await senderUser.save();
      }
    }

    const plain =
      typeof newMessage.toJSON === "function"
        ? newMessage.toJSON()
        : newMessage;
    emitToUser(receiverId, "newMessage", { message: plain });

    res.status(201).json({
      success: true,
      message: newMessage,
    });
  } catch (error) {
    console.log("Error in sendMessage: ", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getConversation = async (req, res) => {
  const { userId } = req.params;
  try {
    const messages = await Message.find({
      $or: [
        { sender: req.user._id, receiver: userId },
        { sender: userId, receiver: req.user._id },
      ],
    }).sort("createdAt");

    res.status(200).json({
      success: true,
      messages,
    });
  } catch (error) {
    console.log("Error in getConversation: ", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
