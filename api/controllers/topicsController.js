import mongoose from "mongoose";
import User from "../models/User.js";
import TopicGeneration from "../models/TopicGeneration.js";
import { generateTopics } from "../services/topicsService.js";
import { getPublicTrendHints } from "../services/trendsService.js";
import { ALLOWED_TOPIC_CATEGORIES } from "../config/topicCategories.js";
import { normalizeTopicGenerationLanguage } from "../config/topicGenerationLanguages.js";
import { sortedParticipantIds } from "../utils/conversationParticipants.js";
import { applyCategorySelectionToUser, applyTopicSignalToUser } from "../services/topicPrefsService.js";
import {
  TOPIC_GENERATIONS_IN_DEDUPE_WINDOW,
  TOPIC_GENERATIONS_IN_PROMPT_WINDOW,
  TOPIC_HISTORY_MAX_PAGE_SIZE,
  TOPIC_HISTORY_PAGE_SIZE,
  getTopicGenerateCooldownMs,
  getTopicGeneratePerDayLimit,
  getTopicGeneratePerHourLimit,
} from "../config/topicHistoryLimits.js";

const FEEDBACK_DELTA = 0.25;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;


async function applyTopicFeedbackToPrefs(userId, item, delta) {
  if (!delta) return;
  const user = await User.findById(userId);
  if (!user) return;
  applyTopicSignalToUser(user, item, delta, {
    categorySecondaryMultiplier: 0.5,
    tagMultiplier: 0.35,
  });
  await user.save();
}

function prefsDeltaForFeedbackChange(oldFeedback, newFeedback) {
  let delta = 0;
  if (oldFeedback === "like") delta -= FEEDBACK_DELTA;
  if (oldFeedback === "dislike") delta += FEEDBACK_DELTA;
  if (newFeedback === "like") delta += FEEDBACK_DELTA;
  if (newFeedback === "dislike") delta -= FEEDBACK_DELTA;
  return delta;
}

async function getTopicGenerationWindowLimitHit({
  userId,
  limit,
  windowMs,
  label,
}) {
  const since = new Date(Date.now() - windowMs);
  const filter = {
    initiatedBy: userId,
    createdAt: { $gte: since },
  };

  const count = await TopicGeneration.countDocuments(filter);
  if (count < limit) return null;

  const oldestInWindow = await TopicGeneration.findOne(filter)
    .sort({ createdAt: 1 })
    .select({ createdAt: 1 })
    .lean();

  const retryAfterSeconds = oldestInWindow?.createdAt
    ? Math.max(
        1,
        Math.ceil(
          (new Date(oldestInWindow.createdAt).getTime() + windowMs - Date.now()) /
            1000
        )
      )
    : Math.ceil(windowMs / 1000);

  return {
    retryAfterSeconds,
    message: `Topic generation limit reached: max ${limit} generations per ${label}. Try again in ${retryAfterSeconds}s.`,
  };
}

export const generateTopicsForChat = async (req, res) => {
  try {
    const { otherUserId, category, language: languageRaw } = req.body;
    const language = normalizeTopicGenerationLanguage(languageRaw);

    if (!otherUserId || typeof otherUserId !== "string") {
      return res.status(400).json({
        success: false,
        message: "otherUserId is required",
      });
    }

    const normalizedCategory =
      typeof category === "string" ? category.trim().toLowerCase() : "";

    if (normalizedCategory && !ALLOWED_TOPIC_CATEGORIES.has(normalizedCategory)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category",
      });
    }

    const currentUser = await User.findById(req.user.id);
    const otherUser = await User.findById(otherUserId);

    if (!currentUser || !otherUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isMatch = currentUser.matches.some(
      (mId) => String(mId) === String(otherUserId)
    );
    if (!isMatch) {
      return res.status(403).json({
        success: false,
        message: "You can only generate topics for a matched user",
      });
    }

    if (normalizedCategory) {
      applyCategorySelectionToUser(currentUser, normalizedCategory);
      await currentUser.save();
    }

    const participants = sortedParticipantIds(req.user.id, otherUserId);

    const cooldownMs = getTopicGenerateCooldownMs();
    const lastGen = await TopicGeneration.findOne({
      participants,
      initiatedBy: req.user.id,
    })
      .sort({ createdAt: -1 })
      .select({ createdAt: 1 })
      .lean();

    if (lastGen?.createdAt) {
      const elapsed = Date.now() - new Date(lastGen.createdAt).getTime();
      if (elapsed < cooldownMs) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((cooldownMs - elapsed) / 1000)
        );
        return res.status(429).json({
          success: false,
          message: `Please wait ${retryAfterSeconds}s before generating topics again.`,
          retryAfterSeconds,
        });
      }
    }

    const perHourLimit = getTopicGeneratePerHourLimit();
    const hourlyLimitHit = await getTopicGenerationWindowLimitHit({
      userId: req.user.id,
      limit: perHourLimit,
      windowMs: HOUR_MS,
      label: "hour",
    });
    if (hourlyLimitHit) {
      return res.status(429).json({
        success: false,
        message: hourlyLimitHit.message,
        retryAfterSeconds: hourlyLimitHit.retryAfterSeconds,
      });
    }

    const perDayLimit = getTopicGeneratePerDayLimit();
    const dailyLimitHit = await getTopicGenerationWindowLimitHit({
      userId: req.user.id,
      limit: perDayLimit,
      windowMs: DAY_MS,
      label: "24 hours",
    });
    if (dailyLimitHit) {
      return res.status(429).json({
        success: false,
        message: dailyLimitHit.message,
        retryAfterSeconds: dailyLimitHit.retryAfterSeconds,
      });
    }

    const recentDocs = await TopicGeneration.find({
      participants,
      initiatedBy: req.user.id,
    })
      .sort({ createdAt: -1 })
      .limit(TOPIC_GENERATIONS_IN_DEDUPE_WINDOW)
      .select({ topics: 1 })
      .lean();

    const recentTopicTextsForDedup = [];
    const recentTopicTextsForPrompt = [];
    for (let d = 0; d < recentDocs.length; d += 1) {
      const doc = recentDocs[d];
      for (const row of doc.topics || []) {
        if (typeof row.text !== "string") continue;
        const trimmed = row.text.trim();
        if (!trimmed) continue;
        recentTopicTextsForDedup.push(trimmed);
        if (d < TOPIC_GENERATIONS_IN_PROMPT_WINDOW) {
          recentTopicTextsForPrompt.push(trimmed);
        }
      }
    }

    const publicTrendHints = await getPublicTrendHints({
      currentUser,
      otherUser,
      category: normalizedCategory || "",
      language,
    });

    const { topics, modelUsed } = await generateTopics({
      currentUser,
      otherUser,
      category: normalizedCategory || "",
      language,
      recentTopicTextsForPrompt,
      recentTopicTextsForDedup,
      currentUserTopicPrefs: currentUser?.topicPrefs || null,
      otherUserTopicPrefs: otherUser?.topicPrefs || null,
      publicTrendHints,
    });

    const doc = await TopicGeneration.create({
      participants,
      initiatedBy: req.user.id,
      batchCategory: normalizedCategory || "",
      language,
      topics: topics.map((t) => ({
        text: t.text,
        category: t.category,
        categories:
          Array.isArray(t.categories) && t.categories.length > 0
            ? t.categories
            : [t.category],
        interestTags: Array.isArray(t.interestTags) ? t.interestTags : [],
      })),
      modelUsed: modelUsed || "",
    });

    res.status(200).json({
      success: true,
      generationId: doc._id,
      language,
      batchCategory: normalizedCategory || "",
      topics: doc.topics.map((t) => ({
        _id: t._id,
        text: t.text,
        category: t.category,
        categories:
          Array.isArray(t.categories) && t.categories.length > 0
            ? t.categories
            : [t.category],
        interestTags: Array.isArray(t.interestTags) ? t.interestTags : [],
        feedback: t.feedback ?? null,
        usedAt: t.usedAt,
        messageId: t.messageId,
      })),
    });
  } catch (error) {
    console.error("Error in generateTopicsForChat:", error);
    const status = error?.status ?? error?.response?.status;
    if (status === 429) {
      return res.status(429).json({
        success: false,
        message:
          "LLM API quota exceeded (Gemini and Groq). Wait a minute or check your API limits, then try again.",
      });
    }
    if (status === 503 || status === 502 || status === 504) {
      return res.status(503).json({
        success: false,
        message:
          "LLM service is temporarily unavailable. Please try again in a minute.",
      });
    }
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getTopicHistory = async (req, res) => {
  try {
    const { otherUserId } = req.params;
    if (!otherUserId) {
      return res.status(400).json({ success: false, message: "otherUserId required" });
    }

    const me = await User.findById(req.user.id).select("matches");
    if (!me) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const isMatch = me.matches.some((mId) => String(mId) === String(otherUserId));
    if (!isMatch) {
      return res.status(403).json({ success: false, message: "Not matched" });
    }

    const participants = sortedParticipantIds(req.user.id, otherUserId);

    const rawLimit = parseInt(String(req.query.limit ?? ""), 10);
    const pageSize = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), TOPIC_HISTORY_MAX_PAGE_SIZE)
      : TOPIC_HISTORY_PAGE_SIZE;

    const rawSkip = parseInt(String(req.query.skip ?? ""), 10);
    const skip =
      Number.isFinite(rawSkip) && rawSkip >= 0 ? Math.floor(rawSkip) : 0;

    const historyFilter = { participants, initiatedBy: req.user.id };

    const total = await TopicGeneration.countDocuments(historyFilter);

    const generations = await TopicGeneration.find(historyFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .lean();

    const hasMore = skip + generations.length < total;

    res.status(200).json({
      success: true,
      generations,
      hasMore,
      total,
      pageSize,
      skip,
    });
  } catch (error) {
    console.error("Error in getTopicHistory:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateTopicItemFeedback = async (req, res) => {
  try {
    const { generationId, topicItemId } = req.params;
    let { feedback } = req.body;

    if (
      !mongoose.Types.ObjectId.isValid(generationId) ||
      !mongoose.Types.ObjectId.isValid(topicItemId)
    ) {
      return res.status(400).json({ success: false, message: "Invalid id" });
    }

    if (feedback === "") feedback = null;
    if (
      feedback !== undefined &&
      feedback !== null &&
      feedback !== "like" &&
      feedback !== "dislike"
    ) {
      return res.status(400).json({
        success: false,
        message: 'feedback must be "like", "dislike", or null',
      });
    }

    const gen = await TopicGeneration.findById(generationId);
    if (!gen) {
      return res.status(404).json({ success: false, message: "Generation not found" });
    }

    const uid = String(req.user.id);
    const allowed = gen.participants.some((p) => String(p) === uid);
    if (!allowed) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    if (String(gen.initiatedBy) !== uid) {
      return res.status(403).json({
        success: false,
        message: "You can only update feedback on generations you started",
      });
    }

    const item = gen.topics.id(topicItemId);
    if (!item) {
      return res.status(404).json({ success: false, message: "Topic item not found" });
    }

    const oldFeedback = item.feedback || null;
    const newFeedback =
      feedback === undefined ? oldFeedback : feedback === null ? null : feedback;

    const delta = prefsDeltaForFeedbackChange(oldFeedback, newFeedback);
    await applyTopicFeedbackToPrefs(req.user.id, item, delta);

    item.feedback = newFeedback;
    item.feedbackAt = newFeedback ? new Date() : null;
    await gen.save();

    res.status(200).json({
      success: true,
      topicItem: {
        _id: item._id,
        feedback: item.feedback,
        feedbackAt: item.feedbackAt,
        category: item.category,
        categories:
          Array.isArray(item.categories) && item.categories.length > 0
            ? item.categories
            : [item.category],
        interestTags: Array.isArray(item.interestTags) ? item.interestTags : [],
      },
    });
  } catch (error) {
    console.error("Error in updateTopicItemFeedback:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};
