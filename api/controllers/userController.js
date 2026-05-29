import cloudinary from "../config/cloudinary.js";
import User from "../models/User.js";
import Complaint from "../models/Complaint.js";
import {
  PROFILE_INTEREST_CATEGORIES,
  buildProfileInterestWhitelist,
} from "../config/profileInterestCatalog.js";
import { syncTopicPrefsWithProfile } from "../services/topicPrefsService.js";
import { validateProfileImageDataUrl } from "../utils/profileImageUpload.js";
import {
  validateAge,
  validateAgeSearchRange,
  validateBio,
  validateEmail,
  validateGender,
  validateGenderPreference,
  validateName,
  validatePassword,
} from "../utils/userValidation.js";

const PROFILE_INTEREST_WHITELIST = buildProfileInterestWhitelist();
const MAX_TAGS_PER_CATEGORY = 5;
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;
const MAX_TOTAL_INTEREST_TAGS = 30;

function sanitizeUser(user) {
  if (!user) return user;
  const plain = typeof user.toObject === "function" ? user.toObject() : { ...user };
  delete plain.password;
  return plain;
}

function normalizeProfileInterests(input) {
  if (!input || typeof input !== "object") return null;

  const categoriesInput = Array.isArray(input.categories) ? input.categories : [];
  const tagsByCategoryInput =
    input.tagsByCategory && typeof input.tagsByCategory === "object"
      ? input.tagsByCategory
      : {};

  const allowedCategories = new Set(PROFILE_INTEREST_CATEGORIES);
  const normalized = {
    categories: [],
    tagsByCategory: {},
  };
  let totalTags = 0;

  for (const rawCategory of categoriesInput) {
    if (typeof rawCategory !== "string") continue;
    const category = rawCategory.trim().toLowerCase();
    if (!allowedCategories.has(category)) continue;
    if (normalized.categories.includes(category)) continue;

    const rawTags = tagsByCategoryInput[category];
    const tagsArr = Array.isArray(rawTags) ? rawTags : [];
    const whitelist = PROFILE_INTEREST_WHITELIST[category];

    const tags = [];
    for (const rawTag of tagsArr) {
      if (typeof rawTag !== "string") continue;
      const tag = rawTag.trim().toLowerCase();
      if (!tag) continue;
      if (!whitelist?.has(tag)) continue;
      if (tags.includes(tag)) continue;
      if (totalTags >= MAX_TOTAL_INTEREST_TAGS) break;
      tags.push(tag);
      totalTags += 1;
      if (tags.length >= MAX_TAGS_PER_CATEGORY) break;
    }

    if (tags.length === 0) continue;

    normalized.categories.push(category);
    normalized.tagsByCategory[category] = tags;
  }

  return normalized;
}

function normalizeCountryCode(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (!code) return "";
  if (!COUNTRY_CODE_RE.test(code)) return null;
  return code;
}

export const updateProfile = async (req, res) => {
  try {
    const { image, ...otherData } = req.body;

    let updatedData = { ...otherData };
    const wantsProfileInterestsUpdate = Object.prototype.hasOwnProperty.call(
      otherData,
      "profileInterests"
    );

    if (wantsProfileInterestsUpdate) {
      const normalized = normalizeProfileInterests(otherData.profileInterests);
      updatedData.profileInterests = normalized ?? { categories: [], tagsByCategory: {} };
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "name")) {
      const nameCheck = validateName(otherData.name, { required: true });
      if (!nameCheck.ok) {
        return res.status(400).json({ success: false, message: nameCheck.message });
      }
      updatedData.name = nameCheck.value;
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "bio")) {
      const bioCheck = validateBio(otherData.bio);
      if (!bioCheck.ok) {
        return res.status(400).json({ success: false, message: bioCheck.message });
      }
      updatedData.bio = bioCheck.value;
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "age")) {
      const ageCheck = validateAge(otherData.age, { required: true });
      if (!ageCheck.ok) {
        return res.status(400).json({ success: false, message: ageCheck.message });
      }
      updatedData.age = ageCheck.value;
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "gender")) {
      const genderCheck = validateGender(otherData.gender, { required: true });
      if (!genderCheck.ok) {
        return res.status(400).json({ success: false, message: genderCheck.message });
      }
      updatedData.gender = genderCheck.value;
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "genderPreference")) {
      const genderPreferenceCheck = validateGenderPreference(otherData.genderPreference, {
        required: true,
      });
      if (!genderPreferenceCheck.ok) {
        return res
          .status(400)
          .json({ success: false, message: genderPreferenceCheck.message });
      }
      updatedData.genderPreference = genderPreferenceCheck.value;
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "location")) {
      const input = otherData.location;
      const rawCode =
        input && typeof input === "object" ? input.countryCode : undefined;
      const countryCode = normalizeCountryCode(rawCode);

      if (countryCode === null) {
        return res.status(400).json({
          success: false,
          message: "Invalid country code",
        });
      }

      updatedData.location = { countryCode };
    }

    const wantsAgeSearchMinUpdate = Object.prototype.hasOwnProperty.call(
      otherData,
      "ageSearchMin"
    );
    const wantsAgeSearchMaxUpdate = Object.prototype.hasOwnProperty.call(
      otherData,
      "ageSearchMax"
    );

    if (image) {
      if (typeof image === "string" && image.startsWith("data:")) {
        const validation = validateProfileImageDataUrl(image);
        if (!validation.ok) {
          return res.status(400).json({
            success: false,
            message: validation.message,
          });
        }

        try {
          const uploadResponse = await cloudinary.uploader.upload(image);
          updatedData.image = uploadResponse.secure_url;
        } catch (error) {
          console.error("Error uploading image:", error);

          return res.status(400).json({
            success: false,
            message: "Error uploading image",
          });
        }
      }
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "email")) {
      const emailCheck = validateEmail(otherData.email, { required: true });
      if (!emailCheck.ok) {
        return res.status(400).json({ success: false, message: emailCheck.message });
      }

      const emailChanged = emailCheck.value !== String(user.email || "").toLowerCase();
      if (emailChanged) {
        const existingUser = await User.findOne({
          email: emailCheck.value,
          _id: { $ne: user._id },
        });
        if (existingUser) {
          return res.status(400).json({
            success: false,
            message: "User with this email already exists",
          });
        }
      }

      updatedData.email = emailCheck.value;
    }

    if (Object.prototype.hasOwnProperty.call(otherData, "password")) {
      const passwordCheck = validatePassword(otherData.password, {
        required: false,
        name: updatedData.name ?? user.name,
        email: updatedData.email ?? user.email,
      });
      if (!passwordCheck.ok) {
        return res.status(400).json({ success: false, message: passwordCheck.message });
      }

      if (passwordCheck.value) {
        updatedData.password = passwordCheck.value;
      } else {
        delete updatedData.password;
      }
    }

    if (wantsAgeSearchMinUpdate || wantsAgeSearchMaxUpdate) {
      const ageSearchCheck = validateAgeSearchRange(
        wantsAgeSearchMinUpdate ? otherData.ageSearchMin : user.ageSearchMin,
        wantsAgeSearchMaxUpdate ? otherData.ageSearchMax : user.ageSearchMax
      );
      if (!ageSearchCheck.ok) {
        return res.status(400).json({ success: false, message: ageSearchCheck.message });
      }

      updatedData.ageSearchMin = ageSearchCheck.value.min;
      updatedData.ageSearchMax = ageSearchCheck.value.max;
    }

    Object.assign(user, updatedData);

    if (wantsProfileInterestsUpdate) {
      syncTopicPrefsWithProfile(user, user.profileInterests);
    }

    const updatedUser = await user.save();
    res.status(200).json({
      success: true,
      user: sanitizeUser(updatedUser),
    });
  } catch (error) {
    console.log("Error in updateProfile: ", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const blockUser = async (req, res) => {
  try {
    const { userId, reasons, additionalInfo } = req.body;
    const currentUserId = req.user.id;

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    const currentUser = await User.findById(currentUserId);
    const userToBlock = await User.findById(userId);

    if (!currentUser || !userToBlock) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!currentUser.blocked.includes(userId)) {
      currentUser.blocked.push(userId);
    }

    currentUser.matches = currentUser.matches.filter(
      (matchId) => matchId.toString() !== userId
    );

    userToBlock.matches = userToBlock.matches.filter(
      (matchId) => matchId.toString() !== currentUserId
    );

    const complaint = new Complaint({
      user: currentUserId,
      blockedUser: userId,
      reasons,
      additionalInfo,
    });

    await complaint.save();

    await currentUser.save();
    await userToBlock.save();

    res.status(200).json({ message: "User blocked successfully" });
  } catch (error) {
    console.error("Error blocking user:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
};
