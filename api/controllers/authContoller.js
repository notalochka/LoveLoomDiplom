import User from "../models/User.js";
import jwt from "jsonwebtoken";
import { forcePresenceOffline } from "../socket/socket.server.js";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateAge,
  validateEmail,
  validateGender,
  validateGenderPreference,
  validateName,
  validatePassword,
} from "../utils/userValidation.js";

const signToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
};

const sanitizeUser = (user) => {
  if (!user) return user;
  const plain = typeof user.toObject === "function" ? user.toObject() : { ...user };
  delete plain.password;
  return plain;
};

export const signup = async (req, res) => {
  const { name, email, password, age, gender, genderPreference } = req.body;
  try {
    const nameCheck = validateName(name, { required: true });
    if (!nameCheck.ok) {
      return res.status(400).json({ success: false, message: nameCheck.message });
    }

    const emailCheck = validateEmail(email, { required: true });
    if (!emailCheck.ok) {
      return res.status(400).json({ success: false, message: emailCheck.message });
    }

    const ageCheck = validateAge(age, { required: true });
    if (!ageCheck.ok) {
      return res.status(400).json({ success: false, message: ageCheck.message });
    }

    const genderCheck = validateGender(gender, { required: true });
    if (!genderCheck.ok) {
      return res.status(400).json({ success: false, message: genderCheck.message });
    }

    const genderPreferenceCheck = validateGenderPreference(genderPreference, {
      required: true,
    });
    if (!genderPreferenceCheck.ok) {
      return res
        .status(400)
        .json({ success: false, message: genderPreferenceCheck.message });
    }

    const passwordCheck = validatePassword(password, {
      required: true,
      name: nameCheck.value,
      email: emailCheck.value,
    });
    if (!passwordCheck.ok) {
      return res.status(400).json({ success: false, message: passwordCheck.message });
    }

    const existingUser = await User.findOne({ email: emailCheck.value });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "User with this email already exists",
      });
    }

    const newUser = await User.create({
      name: nameCheck.value,
      email: emailCheck.value,
      password: passwordCheck.value,
      age: ageCheck.value,
      gender: genderCheck.value,
      genderPreference: genderPreferenceCheck.value,
    });

    const token = signToken(newUser._id);

    res.cookie("jwt", token, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });

    res.status(201).json({
      success: true,
      user: sanitizeUser(newUser),
    });
  } catch (error) {
    console.log("Error in signup controller:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const emailCheck = validateEmail(email, { required: true });
    if (!emailCheck.ok) {
      return res.status(400).json({
        success: false,
        message: emailCheck.message,
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Password is required",
      });
    }

    if (
      typeof password !== "string" ||
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH
    ) {
      return res.status(400).json({
        success: false,
        message: `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters long`,
      });
    }

    const user = await User.findOne({ email: emailCheck.value }).select("+password");
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }
    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Your account is blocked. Access denied",
      });
    }

    const token = signToken(user._id);

    res.cookie("jwt", token, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    });

    res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.log("Error in login controller:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const logout = async (req, res) => {
  let userId = null;
  try {
    const token = req.cookies?.jwt;
    if (token && process.env.JWT_SECRET) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded?.id) userId = String(decoded.id);
    }
  } catch {
    /* expired/invalid token — still clear cookie */
  }

  res.clearCookie("jwt");
  if (userId) forcePresenceOffline(userId);

  res.status(200).json({ success: true, message: "Logged out successfully" });
};
