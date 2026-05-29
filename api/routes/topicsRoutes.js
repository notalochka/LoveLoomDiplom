import express from "express";
import { protectRoute } from "../middleware/auth.js";
import {
  generateTopicsForChat,
  getTopicHistory,
  updateTopicItemFeedback,
} from "../controllers/topicsController.js";

const router = express.Router();

router.use(protectRoute);

router.post("/generate", generateTopicsForChat);
router.get("/history/:otherUserId", getTopicHistory);
router.patch(
  "/generations/:generationId/items/:topicItemId/feedback",
  updateTopicItemFeedback
);

export default router;