import { Header } from "../components/Header";
import { useEffect, useRef, useState } from "react";
import { useAuthStore } from "../store/useAuthStore";
import { useUserStore } from "../store/useUserStore";
import {
  MAX_TAGS_PER_CATEGORY,
  PROFILE_INTEREST_CATALOG,
  PROFILE_INTEREST_CATEGORIES,
} from "../config/profileInterestCatalog";
import { PROFILE_IMAGE_ACCEPT, profileImageUploadHint } from "../config/profileImageUpload";
import {
  validateProfileImageDataUrl,
  validateProfileImageFile,
} from "../lib/profileImageUpload";
import {
  AGE_MAX,
  AGE_MIN,
  BIO_MAX_LENGTH,
  NAME_MAX_LENGTH,
  validateAge,
  validateAgeSearchRange,
  validateBio,
  validateGender,
  validateGenderPreference,
  validateName,
} from "../lib/userValidation";
import toast from "react-hot-toast";

const MAX_TOTAL_INTEREST_TAGS = 30;

const ProfilePage = () => {
  const { authUser } = useAuthStore();
  const [name, setName] = useState(authUser.name || "");
  const [bio, setBio] = useState(authUser.bio || "");
  const [age, setAge] = useState(authUser.age || "");
  const [gender, setGender] = useState(authUser.gender || "");
  const [genderPreference, setGenderPreference] = useState(
    authUser.genderPreference || ""
  );
  const [ageSearchMin, setAgeSearchMin] = useState(authUser.ageSearchMin || 18);
  const [ageSearchMax, setAgeSearchMax] = useState(authUser.ageSearchMax || 99);

  const [image, setImage] = useState(authUser.image || null);

  const [countryCode, setCountryCode] = useState(
    authUser.location?.countryCode || ""
  );
  const [countries, setCountries] = useState([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [countriesError, setCountriesError] = useState("");

  const initialProfileInterests = authUser.profileInterests || {};
  const [interestCategories, setInterestCategories] = useState(
    Array.isArray(initialProfileInterests.categories)
      ? initialProfileInterests.categories
      : []
  );
  const [interestTagsByCategory, setInterestTagsByCategory] = useState(() => {
    const source = initialProfileInterests.tagsByCategory || {};
    if (source && typeof source === "object") return source;
    return {};
  });

  const fileInputRef = useRef(null);
  const { loading, updateProfile } = useUserStore();

  const toggleCategory = (category) => {
    setInterestCategories((prev) => {
      const exists = prev.includes(category);
      if (exists) {
        setInterestTagsByCategory((prevTags) => {
          const next = { ...prevTags };
          delete next[category];
          return next;
        });
        return prev.filter((c) => c !== category);
      }
      return [...prev, category];
    });
  };

  const toggleTag = (category, tag) => {
    setInterestTagsByCategory((prev) => {
      const current = Array.isArray(prev[category]) ? prev[category] : [];
      const exists = current.includes(tag);

      if (exists) {
        return { ...prev, [category]: current.filter((t) => t !== tag) };
      }

      if (current.length >= MAX_TAGS_PER_CATEGORY) {
        return prev;
      }

      return { ...prev, [category]: [...current, tag] };
    });
  };

  useEffect(() => {
    let isMounted = true;
    const loadCountries = async () => {
      try {
        setCountriesLoading(true);
        setCountriesError("");
        const res = await fetch(
          "https://restcountries.com/v3.1/all?fields=cca2,name"
        );
        if (!res.ok) throw new Error("Failed to load countries");
        const data = await res.json();

        const next = (Array.isArray(data) ? data : [])
          .map((c) => ({
            code: c?.cca2,
            name: c?.name?.common,
          }))
          .filter(
            (c) =>
              typeof c.code === "string" &&
              /^[A-Z]{2}$/.test(c.code) &&
              typeof c.name === "string" &&
              c.name.length > 0
          )
          .sort((a, b) => a.name.localeCompare(b.name));

        if (isMounted) setCountries(next);
      } catch (e) {
        if (isMounted) setCountriesError("Failed to load countries");
      } finally {
        if (isMounted) setCountriesLoading(false);
      }
    };

    loadCountries();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();

    const nameCheck = validateName(name, { required: true });
    if (!nameCheck.ok) {
      toast.error(nameCheck.message);
      return;
    }

    const bioCheck = validateBio(bio);
    if (!bioCheck.ok) {
      toast.error(bioCheck.message);
      return;
    }

    const ageCheck = validateAge(age, { required: true });
    if (!ageCheck.ok) {
      toast.error(ageCheck.message);
      return;
    }

    const genderCheck = validateGender(gender, { required: true });
    if (!genderCheck.ok) {
      toast.error(genderCheck.message);
      return;
    }

    const genderPreferenceCheck = validateGenderPreference(genderPreference, {
      required: true,
    });
    if (!genderPreferenceCheck.ok) {
      toast.error(genderPreferenceCheck.message);
      return;
    }

    const ageSearchCheck = validateAgeSearchRange(ageSearchMin, ageSearchMax);
    if (!ageSearchCheck.ok) {
      toast.error(ageSearchCheck.message);
      return;
    }

    const totalSelectedTags = Object.values(interestTagsByCategory).reduce(
      (sum, tags) => sum + (Array.isArray(tags) ? tags.length : 0),
      0
    );
    if (totalSelectedTags > MAX_TOTAL_INTEREST_TAGS) {
      toast.error(
        `Select at most ${MAX_TOTAL_INTEREST_TAGS} interest tags in total`
      );
      return;
    }

    if (typeof image === "string" && image.startsWith("data:")) {
      const validation = validateProfileImageDataUrl(image);
      if (!validation.ok) {
        toast.error(validation.message);
        return;
      }
    }

    updateProfile({
      name: nameCheck.value,
      bio: bioCheck.value,
      age: ageCheck.value,
      gender: genderCheck.value,
      genderPreference: genderPreferenceCheck.value,
      ageSearchMin: ageSearchCheck.value.min,
      ageSearchMax: ageSearchCheck.value.max,
      image,
      location: { countryCode },
      profileInterests: {
        categories: interestCategories,
        tagsByCategory: interestTagsByCategory,
      },
    });
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const validation = validateProfileImageFile(file);
    if (!validation.ok) {
      toast.error(validation.message);
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Header />
        <div className="flex-grow flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
          <div className="sm:mx-auto sm:w-full sm:max-w-2xl lg:max-w-4xl">
            <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
              Your Profile
            </h2>
          </div>

          <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-2xl lg:max-w-4xl">
            <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-gray-200">
              <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 lg:grid-cols-2 gap-6"
              >
                {/* NAME */}
                <div>
                  <label
                    htmlFor="name"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Name
                  </label>
                  <div className="mt-1">
                    <input
                      id="name"
                      name="name"
                      type="text"
                      required
                      maxLength={NAME_MAX_LENGTH}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="appearance-none block w-full px-3 py-2 border border-gray-300
										 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-red-500 focus:border-red-500 
										sm:text-sm"
                    />
                  </div>
                </div>

                {/* AGE */}
                <div>
                  <label
                    htmlFor="age"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Age
                  </label>
                  <div className="mt-1">
                    <input
                      id="age"
                      name="age"
                      type="number"
                      required
                      value={age}
                      min={AGE_MIN}
                      max={AGE_MAX}
                      onChange={(e) => setAge(e.target.value)}
                      className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                    />
                  </div>
                </div>

                {/* COUNTRY */}
                <div>
                  <label
                    htmlFor="country"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Country
                  </label>
                  <div className="mt-1">
                    <select
                      id="country"
                      name="country"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                      disabled={countriesLoading}
                    >
                      <option value="">
                        {countriesLoading
                          ? "Loading countries..."
                          : "Select a country"}
                      </option>
                      {countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    {countriesError && (
                      <p className="mt-1 text-xs text-red-600">
                        {countriesError}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-gray-500">
                      Used for region-based trends (ISO2).
                    </p>
                  </div>
                </div>

                {/* GENDER */}
                <div>
                  <span className="block text-sm font-medium text-gray-700 mb-2">
                    Gender
                  </span>
                  <div className="flex space-x-4">
                    {["Man", "Woman"].map((option) => (
                      <label key={option} className="inline-flex items-center">
                        <input
                          type="radio"
                          className="form-radio text-red-600"
                          name="gender"
                          value={option.toLowerCase()}
                          checked={gender === option.toLowerCase()}
                          onChange={() => setGender(option.toLowerCase())}
                        />
                        <span className="ml-2">{option}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* GENDER PREFERENCE */}
                <div>
                  <span className="block text-sm font-medium text-gray-700 mb-2">
                    Interested in
                  </span>
                  <div className="flex space-x-4">
                    {["Man", "Woman", "Everyone"].map((option) => (
                      <label key={option} className="inline-flex items-center">
                        <input
                          type="radio"
                          className="form-radio text-red-600"
                          name="genderPreference"
                          value={option.toLowerCase()}
                          checked={
                            genderPreference.toLowerCase() ===
                            option.toLowerCase()
                          }
                          onChange={(e) => setGenderPreference(e.target.value)}
                        />
                        <span className="ml-2">{option}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* AGE SEARCH */}
                <div className="lg:col-span-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Age range Search
                  </label>
                  <div className="mt-1 flex space-x-4">
                    {/* Min Age */}
                    <div className="flex-1">
                      <label
                        htmlFor="min-age"
                        className="block text-xs font-medium text-gray-500"
                      >
                        Min age
                      </label>
                      <input
                        id="min-age"
                        name="min"
                        type="number"
                        min={AGE_MIN}
                        max={AGE_MAX}
                        value={ageSearchMin}
                        onChange={(e) => setAgeSearchMin(e.target.value)}
                        className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                      />
                    </div>

                    {/* Max Age */}
                    <div className="flex-1">
                      <label
                        htmlFor="max-age"
                        className="block text-xs font-medium text-gray-500"
                      >
                        Max age
                      </label>
                      <input
                        id="max-age"
                        name="max"
                        type="number"
                        min={AGE_MIN}
                        max={AGE_MAX}
                        value={ageSearchMax}
                        onChange={(e) => setAgeSearchMax(e.target.value)}
                        className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* BIO */}
                <div className="lg:col-span-2">
                  <label
                    htmlFor="bio"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Bio
                  </label>
                  <div className="mt-1">
                    <textarea
                      id="bio"
                      name="bio"
                      rows={3}
                      maxLength={BIO_MAX_LENGTH}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {bio.length}/{BIO_MAX_LENGTH}
                  </p>
                </div>

                {/* INTERESTS */}
                <div className="lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="block text-sm font-medium text-gray-700">
                      Interests
                    </span>
                    <span className="text-xs text-gray-500">
                      Pick categories and up to {MAX_TAGS_PER_CATEGORY} tags each
                    </span>
                  </div>

                  <div className="mt-3 space-y-3">
                    {PROFILE_INTEREST_CATEGORIES.map((category) => {
                      const enabled = interestCategories.includes(category);
                      const selectedTags = Array.isArray(
                        interestTagsByCategory[category]
                      )
                        ? interestTagsByCategory[category]
                        : [];

                      return (
                        <div
                          key={category}
                          className="border border-gray-200 rounded-lg p-3"
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              className="form-checkbox text-red-600"
                              checked={enabled}
                              onChange={() => toggleCategory(category)}
                            />
                            <span className="font-medium text-gray-800 capitalize">
                              {category.replace("_", " ")}
                            </span>
                            {enabled && (
                              <span className="ml-auto text-xs text-gray-500">
                                {selectedTags.length}/{MAX_TAGS_PER_CATEGORY}
                              </span>
                            )}
                          </label>

                          {enabled && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {PROFILE_INTEREST_CATALOG[category].map((tag) => {
                                const isSelected = selectedTags.includes(tag);
                                const disabled =
                                  !isSelected &&
                                  selectedTags.length >= MAX_TAGS_PER_CATEGORY;

                                return (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => toggleTag(category, tag)}
                                    disabled={disabled}
                                    className={`px-3 py-1 rounded-full text-sm border transition ${
                                      isSelected
                                        ? "bg-red-500 text-white border-red-500"
                                        : "bg-white text-gray-700 border-gray-300 hover:border-red-400"
                                    } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                                    title={tag}
                                  >
                                    {tag.replaceAll("_", " ")}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* IMAGE */}
                <div className="lg:col-span-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Cover Image
                  </label>
                  <div className="mt-1 flex items-center">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current.click()}
                      className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    >
                      Upload Image
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={PROFILE_IMAGE_ACCEPT}
                      className="hidden"
                      onChange={handleImageChange}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {profileImageUploadHint()}
                  </p>
                </div>
                {image && (
                  <div className="mt-4 lg:col-span-2">
                    <img
                      src={image}
                      alt="User Image"
                      className="w-48 h-full object-cover rounded-md"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full lg:col-span-2 flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-500 hover:bg-red-600 
								focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                  disabled={loading}
                >
                  {loading ? "Saving..." : "Save"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
