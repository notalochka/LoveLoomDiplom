import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import {
  AGE_MAX,
  AGE_MIN,
  BIO_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../utils/userValidation.js";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: NAME_MAX_LENGTH,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: EMAIL_MAX_LENGTH,
    },
    password: {
      type: String,
      required: true,
      minlength: PASSWORD_MIN_LENGTH,
      maxlength: PASSWORD_MAX_LENGTH,
      select: false,
    },
    age: {
      type: Number,
      required: true,
      min: AGE_MIN,
      max: AGE_MAX,
    },
    gender: {
      type: String,
      required: true,
      enum: ["woman", "man"],
    },
    bio: {
      type: String,
      default: "",
      maxlength: BIO_MAX_LENGTH,
    },
    image: { type: String, default: "" },

    location: {
      countryCode: {
        type: String,
        default: "",
        trim: true,
        uppercase: true,
        maxlength: 2,
      },
    },

    profileInterests: {
      categories: {
        type: [String],
        default: [],
      },
      tagsByCategory: {
        type: Map,
        of: [String],
        default: {},
      },
    },

    topicPrefs: {
      weightsByTopicCategory: {
        type: Map,
        of: Number,
        default: {},
      },
      weightsByInterestTag: {
        type: Map,
        of: Number,
        default: {},
      },
      updatedAt: { type: Date },
    },

    genderPreference: {
      type: String,
      required: true,
      enum: ["woman", "man", "everyone"],
    },
    ageSearchMin: {
      type: Number,
      default: 18,
      min: AGE_MIN,
      max: AGE_MAX,
    },
    ageSearchMax: {
      type: Number,
      default: 99,
      min: AGE_MIN,
      max: AGE_MAX,
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    dislikes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    matches: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    blocked: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    isBlocked: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.path("ageSearchMax").validate(function validateAgeSearchMax(value) {
  if (typeof value !== "number") return true;
  if (typeof this.ageSearchMin !== "number") return true;
  return this.ageSearchMin <= value;
}, "ageSearchMin must be less than or equal to ageSearchMax");

userSchema.pre("save", async function (next) {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 10);
  }
  next();
});
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
